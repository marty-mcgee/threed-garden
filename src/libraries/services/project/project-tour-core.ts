export const PROJECT_TOUR_STEP_KEYS = ['environment', 'model', 'character', 'review'] as const;

export type ProjectTourStepKey = (typeof PROJECT_TOUR_STEP_KEYS)[number];

export interface ProjectTourFrameRequest {
  projectId: number;
  markerId?: string;
  modelOnly?: boolean;
  design?: 'auto' | 'fit';
}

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
    description: 'Start with a small Model such as a watering can. You can choose larger Models under All Models.',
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
  cameraView?: { fov: number; aspect: number },
  overhead = false,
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
  const extent = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
  const direction = overhead ? {
    x: 0.46,
    y: 1.06,
    z: 0.52,
  } : {
    x: 0.72,
    y: 0.58,
    z: 0.82,
  };
  let distance = Math.max(4 / metersPerSceneUnit, extent * 1.6);
  if (cameraView && cameraView.fov > 0 && cameraView.fov < 180
    && Number.isFinite(cameraView.aspect) && cameraView.aspect > 0) {
    const verticalHalfAngle = cameraView.fov * Math.PI / 360;
    const horizontalHalfAngle = Math.atan(Math.tan(verticalHalfAngle) * cameraView.aspect);
    const fitDistance = (extent / 2) * 1.15 / Math.sin(Math.min(verticalHalfAngle, horizontalHalfAngle));
    distance = Math.max(distance, fitDistance / Math.hypot(direction.x, direction.y, direction.z));
  }
  return {
    target,
    camera: {
      x: target.x + distance * direction.x,
      y: target.y + distance * direction.y,
      z: target.z + distance * direction.z,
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
