import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { billingScenarioRuns as runs } from '@/libraries/schema/billing';
import { project, projectThreed } from '@/libraries/schema/project';
import { threed, threedScenarios, threedSimulations, threedSimulationResults as results } from '@/libraries/schema/threed';
import { parseScenarioSetup, positiveId, ScenarioInputError } from '@/libraries/services/threed/scenarios/scenario-input';
import { simulationRunId } from '@/libraries/services/threed/simulations/simulation-result-input';
import { SimulationInputError } from '@/libraries/services/threed/simulations/simulation-input';

class RunError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

async function handle(request: Request, finish: boolean) {
  const userId = (await auth())?.user?.id;
  if (!userId) return reply({ error: 'Sign in to record Scenario runs.' }, 401);
  try {
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) throw new RunError('Invalid request origin.', 403);
    const raw = await request.text();
    if (raw.length > 8192) throw new RunError('Scenario request is too large.', 413);
    const input = JSON.parse(raw);
    if (!input || typeof input !== 'object') throw new RunError('Invalid Scenario request.', 400);
    const runId = simulationRunId(input.runId);
    const projectId = positiveId(input.projectId, 'Project ID');
    const data = await db.transaction(async tx => {
      const [owner] = await tx.select({ id: project.id }).from(project)
        .innerJoin(User, eq(User.id, project.userId))
        .where(and(eq(project.id, projectId), eq(User.id, userId), eq(User.isActive, true), eq(User.isDeleted, false)));
      if (!owner) throw new RunError('Project unavailable.', 404);
      const scope = and(eq(runs.id, runId), eq(runs.userId, userId), eq(runs.projectId, projectId));
      if (finish) {
        const status = input.status;
        if (status !== 'completed' && status !== 'failed' && status !== 'cancelled') throw new RunError('Invalid outcome.', 400);
        const [run] = await tx.select().from(runs).where(scope).for('update');
        if (!run) throw new RunError('Scenario run unavailable.', 404);
        if (run.status === status) return { status };
        if (run.status !== 'open') throw new RunError('Scenario run already closed.', 409);
        if (status === 'completed') {
          const completed = await tx.select({ runId: results.runId, simulationId: sql<number>`(${results.snapshot}->>'simulationId')::integer` }).from(results)
            .where(and(eq(results.projectId, projectId), eq(results.userId, userId), eq(results.status, 'completed'),
              inArray(results.runId, run.steps.map(step => step.resultRunId))));
          const byRun = new Map(completed.map(row => [row.runId, row.simulationId]));
          if (!run.steps.every(step => byRun.get(step.resultRunId) === step.simulationId)) throw new RunError('Waiting for the saved member Results.', 409);
        }
        await tx.update(runs).set({ status, endedAt: new Date() }).where(scope);
        return { status };
      }

      const setup = parseScenarioSetup({
        version: 1,
        kind: 'outline',
        environmentMarkerId: null,
        sensorGroupId: null,
        simulationIds: input.simulationIds,
        parallelWithPrevious: input.parallelWithPrevious ?? [],
        kickHandoff: input.kickHandoff,
      })!;
      const ids = setup.simulationIds!;
      const parallel = new Set(setup.parallelWithPrevious);
      const scenarioId = input.scenarioId === null ? null : positiveId(input.scenarioId, 'Scenario ID');
      let name = 'Unsaved Scenario';
      let moduleId: number | undefined;
      if (scenarioId !== null) {
        const [scenario] = await tx.select({ setup: threedScenarios.setup, name: threedScenarios.name, threedId: threedScenarios.threedId }).from(threedScenarios).where(and(eq(threedScenarios.id, scenarioId),
          eq(threedScenarios.projectId, projectId), eq(threedScenarios.userId, userId), eq(threedScenarios.isActive, true)));
        if (!scenario) throw new RunError('Scenario unavailable.', 404);
        if (JSON.stringify(ids) !== JSON.stringify(scenario.setup?.simulationIds) ||
          JSON.stringify(setup.parallelWithPrevious) !== JSON.stringify(scenario.setup?.parallelWithPrevious ?? []) ||
          setup.kickHandoff !== scenario.setup?.kickHandoff) throw new RunError('Scenario sequence changed. Refresh before running.', 409);
        name = scenario.name;
        moduleId = scenario.threedId;
      }
      const members = await tx.select({ id: threedSimulations.id, name: threedSimulations.name }).from(threedSimulations)
        .innerJoin(threed, and(eq(threed.id, threedSimulations.threedId), eq(threed.userId, userId), eq(threed.isActive, true)))
        .innerJoin(projectThreed, and(eq(projectThreed.projectId, threedSimulations.projectId), eq(projectThreed.threedId, threedSimulations.threedId),
          eq(projectThreed.userId, userId), eq(projectThreed.isActive, true)))
        .where(and(inArray(threedSimulations.id, ids), eq(threedSimulations.userId, userId), eq(threedSimulations.projectId, projectId),
          eq(threedSimulations.isActive, true), moduleId === undefined ? undefined : eq(threedSimulations.threedId, moduleId)));
      const names = new Map(members.map(row => [row.id, row.name]));
      if (names.size !== new Set(ids).size) throw new RunError('A member Simulation is unavailable.', 409);
      const steps = ids.map((simulationId, index) => ({
        simulationId,
        name: names.get(simulationId)!,
        resultRunId: randomUUID(),
        parallelWithPrevious: parallel.has(index),
      }));
      await tx.insert(runs).values({ id: runId, userId, projectId, scenarioId, name, steps }).onConflictDoNothing();
      const [run] = await tx.select().from(runs).where(scope);
      if (!run || run.status !== 'open' || run.scenarioId !== scenarioId || run.steps.length !== steps.length ||
        !run.steps.every((s, i) => s.simulationId === ids[i] && s.parallelWithPrevious === parallel.has(i))) throw new RunError('Run ID already in use.', 409);
      return { resultRunIds: run.steps.map(step => step.resultRunId) };
    });
    return reply(data);
  } catch (error) {
    if (error instanceof RunError) return reply({ error: error.message }, error.status);
    if (error instanceof SimulationInputError || error instanceof ScenarioInputError || error instanceof SyntaxError) return reply({ error: 'Invalid Scenario run parameters.' }, 400);
    return reply({ error: 'Scenario run history is unavailable. Check the Billing schema and database connection.' }, 503);
  }
}

export const POST = (request: Request) => handle(request, false);
export const PATCH = (request: Request) => handle(request, true);

