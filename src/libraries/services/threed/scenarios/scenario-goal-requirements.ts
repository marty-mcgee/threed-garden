import type { SimulationDefinition, SimulationObservation, SimulationSensorReference } from '../simulations/simulation-input';
import { sensorMemberKey } from '../physics/sensor-counter-core';

export type ScenarioGoalAssignment = {
  simulationId: number;
  simulationName: string | null;
  actorMarkerId: string | null;
  observations: readonly SimulationObservation[];
};

type GoalCounter = SimulationSensorReference & { name: string; groupId: string | null };

export function describeScenarioGoalAssignment(
  simulation: { id: number; name: string; definition: SimulationDefinition },
): ScenarioGoalAssignment | null {
  const kick = simulation.definition.steps.find(step => step.action === 'kickBall');
  if (!kick) return null;
  return {
    simulationId: simulation.id,
    simulationName: simulation.name,
    actorMarkerId: kick.actorMarkerId,
    observations: simulation.definition.observations,
  };
}

export function checkScenarioGoalAssignments(assignments: readonly ScenarioGoalAssignment[], groupId: string, counters: readonly GoalCounter[]) {
  const eligible = new Map(counters.filter(counter => counter.groupId === groupId).map(counter => [sensorMemberKey(counter), counter]));
  return assignments.map(assignment => {
    const observation = assignment.observations.find(source => source.sensorGroupId === groupId);
    const selected = observation?.sensors ?? [];
    const valid = [...new Set(selected.map(sensorMemberKey))].flatMap(key => {
      const counter = eligible.get(key);
      return counter ? [counter] : [];
    });
    return {
      ...assignment,
      counters: valid,
      complete: !!assignment.actorMarkerId && selected.length === 2 && valid.length === 2,
    };
  });
}
