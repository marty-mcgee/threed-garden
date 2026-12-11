export const soccerKickHandoffLabels = {
  'animation-end': 'After Kick Animation',
  contact: 'At Target Contact',
} as const;

export type SoccerKickHandoff = keyof typeof soccerKickHandoffLabels;

export function isSoccerKickHandoff(value: unknown): value is SoccerKickHandoff {
  return value === 'animation-end' || value === 'contact';
}

export function soccerKickHoldsBall(phase: 'animating' | 'applying' | 'recovering', handoff?: SoccerKickHandoff): boolean {
  // Recovering is entered only after the physics owner confirms the impulse.
  return phase !== 'recovering' || handoff !== 'contact';
}

export const scenarioTargetHandoffHelp = 'At Target Contact lets the next group of Run + Kick Simulations approach the shared target as soon as the current group has made contact. Each Character finishes its kick and returns to Idle.';
