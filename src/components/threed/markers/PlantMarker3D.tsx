// components/threed/markers/PlantMarker3D.tsx — v0.15.3 "Simplified Static Marker"
'use client';

import { useSceneHoverTitle } from '@/components/threed/shared/SceneHoverTitleContext';

import type { Group } from 'three';
import type { GrowthCue } from '@/libraries/services/threed/simulations/plant-growth';
import { PlantGrowthMotion } from './PlantGrowthMotion';
import { useMemo, useRef, useState } from 'react';
import { Sphere, Cylinder, Html } from '@react-three/drei';
import { ModelMarker3D, type ModelCollisionBounds, type ModelData } from './ModelMarker3D';

interface PlantData {
  id?: number | string;
  name: string;
  species?: string;
  plantType?: string;
  commonName?: string;
  plantName?: string;
  model?: ModelData | null;
  growthStage?: string;
  health?: string | number;
  status?: string;
  plantedDate?: string;
  plantedAt?: string;
  quantity?: number;
  notes?: string;
  x?: number;
  z?: number;
}

interface PlantMarker3DProps {
  plant: PlantData;
  growthCue?: GrowthCue;
  previewGrowth?: boolean;
  position: [number, number, number];
  onCollisionBoundsChange?: (bounds: ModelCollisionBounds | null) => void;
  modelBounds?: ModelCollisionBounds | null;
}

// The procedural fallback and assigned Models share the same stage proportions.
const GROWTH_SHAPES: Record<string, { stemHeight: number; canopySize: number; canopyColor: string }> = {
  seed: { stemHeight: 0.1, canopySize: 0.08, canopyColor: '#D2691E' },
  seedling: { stemHeight: 0.25, canopySize: 0.12, canopyColor: '#90EE90' },
  vegetative: { stemHeight: 0.5, canopySize: 0.22, canopyColor: '#32CD32' },
  flowering: { stemHeight: 0.7, canopySize: 0.28, canopyColor: '#FF69B4' },
  fruiting: { stemHeight: 0.8, canopySize: 0.32, canopyColor: '#FF4500' },
  mature: { stemHeight: 0.9, canopySize: 0.35, canopyColor: '#2E7D32' },
  dormant: { stemHeight: 0.3, canopySize: 0.15, canopyColor: '#A0A0A0' },
};

function plantingStage(growthStage?: string) {
  const stage = growthStage?.toLowerCase() || 'seedling';
  return Object.hasOwn(GROWTH_SHAPES, stage) ? stage : 'seedling';
}

export function calculatePlantMarkerVisualBounds(growthStage?: string) {
  const shape = GROWTH_SHAPES[plantingStage(growthStage)];
  const radius = Math.max(shape.canopySize, 0.05);
  const height = shape.stemHeight + 0.05 + shape.canopySize;
  return { radius, height };
}

export function PlantMarker3D({ plant, growthCue, previewGrowth, position, onCollisionBoundsChange, modelBounds }: PlantMarker3DProps) {
  const visual = useRef<Group>(null);
  const sharedHoverTitle = useSceneHoverTitle();
  const [hovered, setHovered] = useState(false);

  const stage = plantingStage(plant.growthStage);
  const shape = GROWTH_SHAPES[stage];
  const species = plant.species || plant.plantType || plant.commonName || plant.plantName || '';
  // The existing stage proportions describe growth relative to the catalog's mature size.
  // ModelMarker3D scales its fallback too, so compensate only on the procedural branch.
  const growth = shape.stemHeight / GROWTH_SHAPES.mature.stemHeight;
  const placeholder = useMemo(() => (
    <>
      <Cylinder args={[0.03, 0.05, shape.stemHeight]} position={[0, shape.stemHeight / 2, 0]} castShadow>
        <meshStandardMaterial color="#228B22" roughness={0.7} />
      </Cylinder>
      <Sphere args={[shape.canopySize, 8, 8]} position={[0, shape.stemHeight + 0.05, 0]} castShadow>
        <meshStandardMaterial color={shape.canopyColor} roughness={0.6} />
      </Sphere>
    </>
  ), [shape]);
  const fallback = useMemo(() => <group scale={1 / growth}>{placeholder}</group>, [growth, placeholder]);
  const top = modelBounds
    ? modelBounds.center[1] + modelBounds.halfExtents[1]
    : shape.stemHeight + shape.canopySize;

  return (
    <group
      position={position}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {previewGrowth && <PlantGrowthMotion visual={visual} height={shape.stemHeight} cue={growthCue} />}
      <group ref={visual}>
      {plant.model?.filePath ? (
        <ModelMarker3D
          key={JSON.stringify([plant.model.id, plant.model.filePath])}
          model={plant.model}
          // Reuse the fruit-free geometry while retaining the mature plant's scale.
          plantingStage={growthCue === 'harvest' && stage === 'mature' ? 'vegetative' : stage}
          position={[0, 0, 0]}
          scale={growth}
          fallback={fallback}
          onCollisionBoundsChange={onCollisionBoundsChange}
        />
      ) : placeholder}
      </group>

      {/* Tooltip on hover */}
      {hovered && !sharedHoverTitle && (
        <Html position={[0, top + 0.5, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[10, 0]}>
          <div className="threed-hover-title">
            {plant.name}{species ? ` — ${species}` : ''} — {plant.growthStage || 'Unknown'}
          </div>
        </Html>
      )}
    </group>
  );
}
