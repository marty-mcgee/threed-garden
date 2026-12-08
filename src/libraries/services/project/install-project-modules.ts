import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { db } from '@/libraries/db/client';
import { multimedia } from '@/libraries/schema/multimedia';
import { projectMultimedia, projectThreed, projectTraffic } from '@/libraries/schema/project';
import { threed } from '@/libraries/schema/threed';
import { traffic } from '@/libraries/schema/traffic';
import { PROJECT_MODULE_TITLES, type ProjectTemplateModuleType } from './project-templates';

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

export async function updateProjectModules(
  tx: Transaction,
  project: { id: number; name: string; isPublic: boolean | null },
  userId: string,
  changes: Partial<Record<ProjectTemplateModuleType, boolean>>,
) {
  const assignments = {
    threed: { table: projectThreed, module: threed, moduleId: projectThreed.threedId },
    multimedia: { table: projectMultimedia, module: multimedia, moduleId: projectMultimedia.multimediaId },
    traffic: { table: projectTraffic, module: traffic, moduleId: projectTraffic.trafficId },
  };

  for (const type of Object.keys(assignments) as ProjectTemplateModuleType[]) {
    const enabled = changes[type];
    if (enabled === undefined) continue;
    const { table, module, moduleId } = assignments[type];
    const scope = and(eq(table.projectId, project.id), eq(table.userId, userId));

    if (!enabled) {
      await tx.update(table).set({ isActive: false }).where(and(scope, eq(table.isActive, true)));
      continue;
    }

    const attached = await tx.select({ id: table.id, isActive: table.isActive }).from(table)
      .innerJoin(module, eq(moduleId, module.id))
      .where(and(scope, eq(module.userId, userId), eq(module.isActive, true)));

    if (attached.length === 0) {
      await installProjectModules(tx, {
        projectId: project.id, projectName: project.name, userId,
        isPublic: project.isPublic === true, modules: [type],
      });
    } else if (!attached.some(assignment => assignment.isActive)) {
      for (const assignment of attached) {
        await tx.update(table).set({ isActive: true }).where(and(scope, eq(table.id, assignment.id)));
      }
    }
  }
}