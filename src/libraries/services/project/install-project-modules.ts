import { and, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { db } from '@/libraries/db/client';
import { multimedia } from '@/libraries/schema/multimedia';
import { projectMultimedia, projectThreed, projectTraffic } from '@/libraries/schema/project';
import { threed } from '@/libraries/schema/threed';
import { traffic } from '@/libraries/schema/traffic';
import { PROJECT_MODULE_TITLES, PROJECT_MODULE_TYPES, type ProjectTemplateModuleType } from './project-templates';
import { ProjectConfigurationConflict, ProjectConfigurationError } from './configuration';
import { validId } from './organization';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function createProjectCreationSlug(label: string): string {
  const base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'project';
  return `${base}-${randomUUID()}`;
}

export async function installProjectModules(
  tx: Transaction,
  { projectId, projectName, userId, isPublic, modules, names = PROJECT_MODULE_TITLES, description, metadata = {} }: {
    projectId: number;
    projectName: string;
    userId: string;
    isPublic: boolean;
    modules: readonly ProjectTemplateModuleType[];
    names?: Record<ProjectTemplateModuleType, string>;
    description?: string;
    metadata?: Record<string, unknown>;
  },
) {
  const moduleIds: Partial<Record<ProjectTemplateModuleType, number>> = {};
  if (modules.includes('threed')) {
    const [createdModule] = await tx.insert(threed).values({
      userId,
      name: names.threed,
      description,
      slug: createProjectCreationSlug(projectName + '-threed'),
      isActive: true,
      isPublic,
      config: {},
      metadata,
    }).returning({ id: threed.id });
    moduleIds.threed = createdModule.id;
    await tx.insert(projectThreed).values({ userId, projectId, threedId: createdModule.id });
  }

  if (modules.includes('traffic')) {
    const [createdModule] = await tx.insert(traffic).values({
      userId,
      name: names.traffic,
      description,
      slug: createProjectCreationSlug(projectName + '-traffic'),
      isActive: true,
      isPublic,
      config: {},
      metadata,
    }).returning({ id: traffic.id });
    moduleIds.traffic = createdModule.id;
    await tx.insert(projectTraffic).values({ userId, projectId, trafficId: createdModule.id });
  }

  if (modules.includes('multimedia')) {
    const [createdModule] = await tx.insert(multimedia).values({
      userId,
      name: names.multimedia,
      description,
      slug: createProjectCreationSlug(projectName + '-multimedia'),
      isActive: true,
      isPublic,
      config: {},
      metadata,
    }).returning({ id: multimedia.id });
    moduleIds.multimedia = createdModule.id;
    await tx.insert(projectMultimedia).values({ userId, projectId, multimediaId: createdModule.id });
  }

  return moduleIds;
}

const assignments = {
  threed: {
    table: projectThreed,
    module: threed,
    moduleId: projectThreed.threedId,
  },
  multimedia: {
    table: projectMultimedia,
    module: multimedia,
    moduleId: projectMultimedia.multimediaId,
  },
  traffic: {
    table: projectTraffic,
    module: traffic,
    moduleId: projectTraffic.trafficId,
  },
};

function isModuleType(type: unknown): type is ProjectTemplateModuleType {
  return typeof type === 'string' && Object.hasOwn(assignments, type);
}

function moduleRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function parseModuleEdits(body: Record<string, unknown>) {
  const {
    moduleChanges = {},
    moduleAdditions = [],
    moduleRemovals = [],
    expectedModules,
  } = body;
  if (!moduleRecord(moduleChanges) || !moduleRecord(expectedModules)
    || !Array.isArray(moduleAdditions) || moduleAdditions.length > 100
    || !Array.isArray(moduleRemovals) || moduleRemovals.length > 100) {
    throw new ProjectConfigurationError('Invalid Project Module changes.');
  }
  const switches: Partial<Record<ProjectTemplateModuleType, boolean>> = {};
  const touched = new Set<ProjectTemplateModuleType>();
  for (const [type, enabled] of Object.entries(moduleChanges)) {
    if (!isModuleType(type) || typeof enabled !== 'boolean') throw new ProjectConfigurationError('Invalid Project Module selection.');
    switches[type] = enabled;
    touched.add(type);
  }
  const additions = moduleAdditions.map(value => {
    if (!moduleRecord(value) || !isModuleType(value.type) || switches[value.type] !== undefined
      || Object.keys(value).some(key => !['type', 'name', 'description'].includes(key))
      || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 255
      || (value.description !== undefined && (typeof value.description !== 'string' || value.description.length > 5000))) {
      throw new ProjectConfigurationError('Invalid Project Module addition.');
    }
    touched.add(value.type);
    return {
      type: value.type,
      name: value.name.trim(),
      description: value.description ?? '',
    };
  });
  const removing = new Set<string>();
  const removals = moduleRemovals.map(value => {
    if (!moduleRecord(value) || !isModuleType(value.type) || switches[value.type] !== undefined
      || Object.keys(value).some(key => !['type', 'moduleId'].includes(key))
      || !validId(value.moduleId) || removing.has(value.type + ':' + value.moduleId)) {
      throw new ProjectConfigurationError('Invalid Project Module removal.');
    }
    removing.add(value.type + ':' + value.moduleId);
    touched.add(value.type);
    return {
      type: value.type,
      moduleId: value.moduleId,
    };
  });
  if (!touched.size || Object.keys(expectedModules).some(type => !isModuleType(type))) {
    throw new ProjectConfigurationError('Invalid Project Module changes.');
  }
  const expected = new Map<ProjectTemplateModuleType, Set<number>>();
  for (const type of PROJECT_MODULE_TYPES) {
    if (!touched.has(type) && !(type in expectedModules)) continue;
    const ids = expectedModules[type];
    if (!Array.isArray(ids) || !ids.every(validId) || new Set(ids).size !== ids.length) {
      throw new ProjectConfigurationError('Reload the Project to check the original Module assignments.');
    }
    if (touched.has(type)) expected.set(type, new Set(ids));
  }
  return {
    switches,
    additions,
    removals,
    expected,
  };
}

/** The caller holds the Project lock. Lock its touched assignments in a stable order too. */
export async function updateProjectModules(
  tx: Transaction,
  project: { id: number; name: string; isPublic: boolean | null },
  userId: string,
  { switches, additions, removals, expected }: ReturnType<typeof parseModuleEdits>,
) {
  const conflict = () => new ProjectConfigurationConflict('Project Module assignments changed. Reload and review your edits before saving.');
  for (const [type, ids] of expected) {
    const { table, module, moduleId } = assignments[type];
    const scope = and(eq(table.projectId, project.id), eq(table.userId, userId));
    const owned = await tx.select({
      id: table.id,
      moduleId: module.id,
      isActive: table.isActive,
      available: module.isActive,
    }).from(table)
      .innerJoin(module, eq(moduleId, module.id))
      .where(and(scope, eq(module.userId, userId)))
      .orderBy(module.id).for('update');
    const attached = owned.filter(row => row.available);
    const active = attached.filter(row => row.isActive);
    if (active.length !== ids.size || active.some(row => !ids.has(row.moduleId))) throw conflict();

    for (const removal of removals.filter(row => row.type === type)) {
      if (!ids.has(removal.moduleId)) throw conflict();
      const [removed] = await tx.delete(table)
        .where(and(scope, eq(moduleId, removal.moduleId), eq(table.isActive, true)))
        .returning({ id: table.id });
      if (!removed) throw conflict();
    }
    const enabled = switches[type];
    if (enabled === undefined) continue;
    if (!enabled) {
      await tx.update(table).set({ isActive: false })
        .where(and(scope, eq(table.isActive, true), inArray(table.id, owned.map(row => row.id))));
    } else if (attached.length === 0) {
      await installProjectModules(tx, {
        projectId: project.id,
        projectName: project.name,
        userId,
        isPublic: project.isPublic === true,
        modules: [type],
      });
    } else if (!active.length) {
      await tx.update(table).set({ isActive: true })
        .where(and(scope, inArray(table.id, attached.map(row => row.id))));
    }
  }
  for (const addition of additions) {
    await installProjectModules(tx, {
      projectId: project.id,
      projectName: project.name,
      userId,
      isPublic: false,
      modules: [addition.type],
      names: {
        ...PROJECT_MODULE_TITLES,
        [addition.type]: addition.name,
      },
      description: addition.description,
    });
  }
  return readActiveProjectModules(tx, project.id, userId);
}

/** The Project editor and its saved response use the same owned, active assignments. */
export async function readActiveProjectModules(reader: Pick<Transaction, 'select'>, projectId: number, userId: string) {
  const activeModules = async (type: ProjectTemplateModuleType) => {
    const { table, module, moduleId } = assignments[type];
    const rows = await reader.select({ entity: module }).from(table)
      .innerJoin(module, eq(moduleId, module.id))
      .where(and(
        eq(table.projectId, projectId),
        eq(table.userId, userId),
        eq(module.userId, userId),
        eq(table.isActive, true),
        eq(module.isActive, true),
      )).orderBy(table.id);
    return rows.map(row => row.entity);
  };
  const [threedRows, multimediaRows, trafficRows] = await Promise.all([
    activeModules('threed'),
    activeModules('multimedia'),
    activeModules('traffic'),
  ]);
  return {
    threed: threedRows,
    multimedia: multimediaRows,
    traffic: trafficRows,
  };
}
