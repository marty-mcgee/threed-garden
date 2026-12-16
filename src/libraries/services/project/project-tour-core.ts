export const PROJECT_TOUR_STEP_KEYS = ['environment', 'model', 'character', 'review'] as const;

export type ProjectTourStepKey = (typeof PROJECT_TOUR_STEP_KEYS)[number];

export interface ProjectTourSceneReadiness {
  hasGround: boolean;
  hasModel: boolean;
  hasCharacter: boolean;
}

export interface ProjectTourProgressInput {
  hasEnvironment: boolean;
  hasSceneModel: boolean;
  hasCharacter: boolean;
  sceneReadiness?: ProjectTourSceneReadiness;
}

export interface ProjectTourStepState {
  key: ProjectTourStepKey;
  label: string;
  description: string;
  number: number;
  complete: boolean;
  current: boolean;
}

export interface ProjectTourState {
  steps: ProjectTourStepState[];
  completedStepCount: number;
  totalStepCount: number;
  currentStep: ProjectTourStepState | null;
  isComplete: boolean;
}

const PROJECT_TOUR_STEP_DEFINITIONS: ReadonlyArray<{
  key: ProjectTourStepKey;
  label: string;
  description: string;
}> = [
  {
    key: 'environment',
    label: 'Choose Environment',
    description: 'Start with flat ground, a Terrain, or an Environment Model.',
  },
  {
    key: 'model',
    label: 'Place a Model',
    description: 'Choose a prepared Model, set its placement scale, and place it in the Scene.',
  },
  {
    key: 'character',
    label: 'Add a Character',
    description: 'Bring a Character into the Project for movement and Scene interaction.',
  },
  {
    key: 'review',
    label: 'Review Your Scene',
    description: 'Bring the ground and placed assets into view before saving.',
  },
];

/** Places an orbit above the starter surface and frames the placed pair at Project scale. */
export function getProjectTourFrame(
  points: ReadonlyArray<{ x: number; y: number; z: number }>,
  metersPerSceneUnit: number,
  groundY?: number,
) {
  const usable = points.filter(point => [point.x, point.y, point.z].every(Number.isFinite));
  if (!usable.length || !Number.isFinite(metersPerSceneUnit) || metersPerSceneUnit <= 0) return null;
  const xs = usable.map(point => point.x);
  const ys = usable.map(point => Math.max(point.y, groundY ?? point.y));
  const zs = usable.map(point => point.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(groundY ?? Infinity, ...ys), maxY = Math.max(...ys);
  const minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const target = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    z: (minZ + maxZ) / 2,
  };
  const distance = Math.max(4 / metersPerSceneUnit, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 1.6);
  return {
    target,
    camera: {
      x: target.x + distance * 0.72,
      y: target.y + distance * 0.58,
      z: target.z + distance * 0.82,
    },
  };
}

export function createProjectTourState(input: ProjectTourProgressInput): ProjectTourState {
  const scene = input.sceneReadiness;
  const completion: Record<ProjectTourStepKey, boolean> = {
    environment: input.hasEnvironment,
    model: input.hasSceneModel,
    character: input.hasCharacter,
    review: Boolean(input.hasEnvironment && input.hasSceneModel && input.hasCharacter
      && scene?.hasGround && scene.hasModel && scene.hasCharacter),
  };
  const currentStepKey = PROJECT_TOUR_STEP_KEYS.find((key) => !completion[key]) ?? null;
  const steps = PROJECT_TOUR_STEP_DEFINITIONS.map((step, index) => ({
    ...step,
    number: index + 1,
    complete: completion[step.key],
    current: step.key === currentStepKey,
  }));
  const completedStepCount = steps.filter((step) => step.complete).length;

  return {
    steps,
    completedStepCount,
    totalStepCount: steps.length,
    currentStep: steps.find((step) => step.current) ?? null,
    isComplete: completedStepCount === steps.length,
  };
}
