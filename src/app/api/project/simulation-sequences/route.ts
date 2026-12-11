import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { projectThreed } from '@/libraries/schema/project';
import { threed, threedScenarios, threedSimulations } from '@/libraries/schema/threed';
import { readableProject } from '@/libraries/services/project/read-access';
import { positiveId, ScenarioInputError } from '@/libraries/services/threed/scenarios/scenario-input';
import { sceneSupportedSteps } from '../simulations/read-scope';
import { simulationPreviewFields, withSceneTargetNames } from '../simulations/target-previews';

import { isSoccerKickHandoff } from '@/libraries/services/threed/physics/soccer-kick-handoff';
import { parseSimulationDefinition } from '@/libraries/services/threed/simulations/simulation-input';
import { describeScenarioGoalAssignment, type ScenarioGoalAssignment } from '@/libraries/services/threed/scenarios/scenario-goal-requirements';

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(request: NextRequest) {
  try {
    const params = new URL(request.url).searchParams;
    const projectId = positiveId(params.get('projectId'), 'Project ID');
    const scenarioId = params.has('scenarioId') ? positiveId(params.get('scenarioId'), 'Scenario ID') : null;
    const session = await auth();
    const accessible = await readableProject(projectId, session?.user?.id);
    if (!accessible?.userId) return reply({ success: false, error: 'Project not found.' }, 404);

    const rows = await db.select({
      id: threedScenarios.id,
      name: threedScenarios.name,
      threedId: threedScenarios.threedId,
      kickHandoff: sql<unknown>`${threedScenarios.setup}->>'kickHandoff'`,
      parallelWithPrevious: sql<number[] | null>`${threedScenarios.setup}->'parallelWithPrevious'`,
      simulationIds: sql<number[]>`${threedScenarios.setup}->'simulationIds'`,
    }).from(threedScenarios)
      .innerJoin(projectThreed, and(eq(projectThreed.projectId, threedScenarios.projectId), eq(projectThreed.threedId, threedScenarios.threedId)))
      .innerJoin(threed, eq(threed.id, threedScenarios.threedId))
      .where(and(
        eq(threedScenarios.projectId, projectId),
        eq(threedScenarios.userId, accessible.userId),
        eq(threedScenarios.isActive, true),
        eq(projectThreed.userId, accessible.userId),
        eq(projectThreed.isActive, true),
        eq(threed.userId, accessible.userId),
        eq(threed.isActive, true),
        sql`jsonb_typeof(${threedScenarios.setup}->'simulationIds') = 'array'`,
        ...(scenarioId ? [eq(threedScenarios.id, scenarioId)] : []),
      ))
      .orderBy(asc(threedScenarios.name), asc(threedScenarios.id));
    const ids = [...new Set(rows.flatMap(row => row.simulationIds))];
    const modules = [...new Set(rows.map(row => row.threedId))];
    const simulations = ids.length ? await db.select({
      ...simulationPreviewFields,
      definition: scenarioId ? threedSimulations.definition : sql<null>`null`,
    }).from(threedSimulations).where(and(
      eq(threedSimulations.projectId, projectId),
      eq(threedSimulations.userId, accessible.userId),
      eq(threedSimulations.isActive, true),
      inArray(threedSimulations.threedId, modules),
      inArray(threedSimulations.id, ids),
      sceneSupportedSteps(),
    )) : [];
    const previews = await withSceneTargetNames(simulations, accessible.userId, projectId);
    const simulationsById = new Map(previews.map(simulation => [simulation.id, simulation]));
    const data = rows.map(({ threedId, kickHandoff, ...sequence }) => ({
      ...sequence,
      ...(isSoccerKickHandoff(kickHandoff) ? { kickHandoff } : {}),
      parallelWithPrevious: sequence.parallelWithPrevious ?? [],
      ...(scenarioId && { goalAssignments: [...new Set(sequence.simulationIds)].flatMap((id): ScenarioGoalAssignment[] => {
        const simulation = simulationsById.get(id);
        if (simulation && simulation.threedId === threedId) {
          try {
            const assignment = describeScenarioGoalAssignment({
              id,
              name: simulation.name,
              definition: parseSimulationDefinition(simulation.definition),
            });
            return assignment ? [assignment] : [];
          } catch {
            // A malformed saved definition cannot verify a Character's assignments.
          }
        }
        return [{ simulationId: id, simulationName: null, actorMarkerId: null, observations: [] }];
      }) }),
      members: sequence.simulationIds.map(id => {
        const simulation = simulationsById.get(id);
        if (!simulation || simulation.threedId !== threedId) return { id, name: null, targetName: null, targetMarkerId: null };
        return {
          id,
          name: simulation.name,
          targetName: simulation.targetName,
          targetMarkerId: simulation.targetMarkerId,
        };
      }),
    }));
    return reply({ success: true, data });
  } catch (error) {
    return error instanceof ScenarioInputError
      ? reply({ success: false, error: error.message }, 400)
      : reply({ success: false, error: 'Project Sequences unavailable.' }, 500);
  }
}
