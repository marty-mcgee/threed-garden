import 'server-only';
import { and, asc, count, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { billingScenarioRuns as runs } from '@/libraries/schema/billing';
import { project, projectAssets, projectThreed } from '@/libraries/schema/project';
import { threed, threedModels } from '@/libraries/schema/threed';
import { threedModelFiles as files, threedScenarios as scenarios, threedSimulationResults as results, threedSimulations as simulations } from '@/libraries/schema/threed';

const pageSize = 20;

function fileSizeTotals() {
  return {
    knownBytes: sql<string>`coalesce(sum(${files.fileSize}) filter (where ${files.fileSize} >= 0), 0)::text`,
    unknownSizes: sql<number>`count(${files.id}) filter (where ${files.fileSize} is null or ${files.fileSize} < 0)`.mapWith(Number),
  };
}

export async function readOwnedFileStorage(userId: string): Promise<{
  knownBytes: string;
  unknownSizes: number;
} | null> {
  const [row] = await db.select(fileSizeTotals()).from(User)
    .leftJoin(files, eq(files.userId, User.id))
    .where(and(eq(User.id, userId), eq(User.isActive, true), eq(User.isDeleted, false)))
    .groupBy(User.id);
  return row ?? null;
}

export async function readBillingReports(userId: string, page = 1) {
  const [owner] = await db.select({ id: User.id }).from(User)
    .where(and(eq(User.id, userId), eq(User.isActive, true), eq(User.isDeleted, false)));
  if (!owner) return null;
  // Repeated Model assignments within one Project must not multiply File bytes.
  const assignedFiles = db.selectDistinct({
    projectId: projectAssets.projectId,
    fileId: files.id,
    size: files.fileSize,
  }).from(project)
    .innerJoin(projectAssets, and(
      eq(projectAssets.projectId, project.id),
      eq(projectAssets.userId, userId),
      eq(projectAssets.moduleType, 'threed'),
      eq(projectAssets.assetType, 'threed_models'),
      eq(projectAssets.isActive, true),
    ))
    .innerJoin(projectThreed, and(
      eq(projectThreed.projectId, project.id),
      eq(projectThreed.threedId, projectAssets.moduleId),
      eq(projectThreed.userId, userId),
      eq(projectThreed.isActive, true),
    ))
    .innerJoin(threed, and(eq(threed.id, projectThreed.threedId), eq(threed.userId, userId), eq(threed.isActive, true)))
    .innerJoin(threedModels, and(eq(threedModels.id, projectAssets.assetId), eq(threedModels.userId, userId)))
    .innerJoin(files, and(eq(files.modelId, threedModels.id), eq(files.userId, userId)))
    .where(eq(project.userId, userId)).as('assigned_files');
  const [projects, outcomes, memberOutcomes, fileTypes, runTotals, recent, storage, largestFiles] = await Promise.all([
    db.select({
      id: project.id,
      name: project.name,
      simulations: db.$count(simulations, and(eq(simulations.projectId, project.id), eq(simulations.userId, userId))),
      scenarios: db.$count(scenarios, and(eq(scenarios.projectId, project.id), eq(scenarios.userId, userId))),
      results: db.$count(results, and(eq(results.projectId, project.id), eq(results.userId, userId))),
      runs: db.$count(runs, and(eq(runs.projectId, project.id), eq(runs.userId, userId))),
    }).from(project).where(eq(project.userId, userId)).orderBy(asc(project.name), asc(project.id)),
    db.select({ status: results.status, total: count() }).from(results)
      .where(eq(results.userId, userId)).groupBy(results.status).orderBy(results.status),
    db.select({
      id: scenarios.id,
      name: scenarios.name,
      projectId: scenarios.projectId,
      status: results.status,
      total: count(results.id),
    }).from(scenarios).leftJoin(results, and(eq(results.userId, scenarios.userId), eq(results.projectId, scenarios.projectId),
      eq(results.threedId, scenarios.threedId),
      sql`(${scenarios.setup}->'simulationIds') @> jsonb_build_array(coalesce(${results.simulationId}, (${results.snapshot}->>'simulationId')::integer))`))
      .where(eq(scenarios.userId, userId)).groupBy(scenarios.id, results.status).orderBy(scenarios.name, scenarios.id, results.status),
    db.select({
      type: files.fileType,
      total: count(),
      ...fileSizeTotals(),
    }).from(files).where(eq(files.userId, userId)).groupBy(files.fileType).orderBy(files.fileType),
    db.select({ status: runs.status, total: count() }).from(runs)
      .where(eq(runs.userId, userId)).groupBy(runs.status).orderBy(runs.status),
    db.select().from(runs).where(eq(runs.userId, userId)).orderBy(desc(runs.startedAt), desc(runs.id))
      .limit(pageSize + 1).offset((page - 1) * pageSize),
    db.select({
      projectId: assignedFiles.projectId,
      total: count(),
      knownBytes: sql<string>`coalesce(sum(${assignedFiles.size}) filter (where ${assignedFiles.size} >= 0), 0)::text`,
      unknownSizes: sql<number>`count(*) filter (where ${assignedFiles.size} is null or ${assignedFiles.size} < 0)`.mapWith(Number),
    }).from(assignedFiles).groupBy(assignedFiles.projectId),
    db.select({
      id: files.id,
      name: files.fileName,
      size: files.fileSize,
      modelId: threedModels.id,
      modelName: threedModels.modelName,
    }).from(files).innerJoin(threedModels, and(eq(threedModels.id, files.modelId), eq(threedModels.userId, userId)))
      .where(and(eq(files.userId, userId), gt(files.fileSize, 0)))
      .orderBy(desc(files.fileSize), asc(files.id)).limit(10),
  ]);
  const history = recent.slice(0, pageSize);
  const uuids = history.flatMap(run => run.steps.map(step => step.resultRunId));
  const childResults = uuids.length ? await db.select({
    runId: results.runId,
    projectId: results.projectId,
    simulationId: sql<number>`(${results.snapshot}->>'simulationId')::integer`,
    id: results.id,
    status: results.status,
  }).from(results).where(and(eq(results.userId, userId), inArray(results.runId, uuids))) : [];
  const byRun = new Map(childResults.map(row => [row.runId, row]));
  return {
    projects,
    storage,
    largestFiles,
    outcomes,
    memberOutcomes,
    fileTypes,
    runTotals,
    hasOlder: recent.length > pageSize,
    history: history.map(run => ({
      ...run,
      steps: run.steps.map(step => {
        const row = byRun.get(step.resultRunId);
        return { ...step, result: row?.projectId === run.projectId && row.simulationId === step.simulationId ? row : null };
      }),
    })),
  };
}

