'use client';

import type { Dispatch, SetStateAction } from 'react';
import { Palette } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { SceneAdjustment, SceneAppearanceFields, type SceneAppearanceProps } from '@/components/project/SceneAppearanceFields';
import { exteriorLighting } from '@/libraries/services/threed/architectural-lighting';
import { Button } from '@/components/ui/button';
import { DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY } from '@/libraries/services/threed/environment-presets';
import {
  DEFAULT_SCENE_CAMERA_FOV,
  DEFAULT_SCENE_SUNLIGHT,
  sceneVisualControls,
  type ProjectThreeDViewState,
  type SceneVisualSettings,
} from '@/libraries/services/threed/markers/project-view-state-core';
import type { ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';
import { TerrainSummary } from '@/components/threed/terrains/TerrainSummary';

type TerrainLighting = NonNullable<ProjectThreeDViewState['terrainLighting']>;
type Sunlight = NonNullable<ProjectThreeDViewState['sunlight']>;

interface Props extends Omit<SceneAppearanceProps, 'live' | 'source' | 'onAngle' | 'unavailable' | 'invalidWorkspace'> {
  terrain: ProjectTerrainSurface | null;
  terrainLighting: TerrainLighting;
  onTerrainLighting: (value: TerrainLighting) => void;
  onTerrainDetails?: () => void;
  savedTerrainPlacement?: ProjectTerrainSurface['placement'] | null;
  showGraphicsBackend: boolean;
  onShowGraphicsBackend: (enabled: boolean) => void;
  cameraFov: number;
  onCameraFov: (value: number) => void;
  onSunlight: (value: Sunlight) => void;
  settings: SceneVisualSettings;
  setSettings: Dispatch<SetStateAction<SceneVisualSettings>>;
  reducedGraphics: boolean;
  proceduralGrass: boolean;
}

function TerrainColors({ terrain, savedTerrainPlacement, terrainLighting, onTerrainDetails, disabled }: Pick<Props,
  'terrain' | 'savedTerrainPlacement' | 'terrainLighting' | 'onTerrainDetails' | 'disabled'>) {
  if (!terrain) return null;
  return <fieldset className="project-setup-panel" aria-label="Colors">
    <legend className="project-setup-legend flex flex-wrap items-center gap-1.5">
      <Palette aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />
      <h3 className="font-semibold">Colors</h3>
      <ModelFieldHelp label="Terrain colors">Admin Terrains owns the colors and thresholds. Save Project keeps the 3D lighting choice for this Project. Plan and Map use the saved palette.</ModelFieldHelp>
      {onTerrainDetails && <Button type="button" size="xs" variant="outline" className="ml-1 text-xs" onClick={onTerrainDetails}>Terrain details</Button>}
    </legend>
    <TerrainSummary surface={terrain} savedPlacement={savedTerrainPlacement} checkLatest={!disabled} />
    <p className="text-muted-foreground">{terrainLighting === 'palette'
      ? 'Terrain ignores 3D light and shadows. Other objects stay lit.'
      : 'The Terrain responds to Scene lights and shadows.'}</p>
  </fieldset>;
}

export function SceneAppearanceControls(props: Props) {
  const {
    settings, setSettings, reducedGraphics, proceduralGrass, terrain, terrainLighting, onTerrainLighting,
    onTerrainDetails, savedTerrainPlacement, showGraphicsBackend, onShowGraphicsBackend, cameraFov, onCameraFov, onSunlight,
    ...fields
  } = props;
  function update(key: keyof SceneVisualSettings, amount: number) {
    setSettings(current => ({
      ...current,
      [key]: amount,
    }));
  }
  function grass(key: 'grassScale' | 'roughness', label: string) {
    const { min, max, initial } = sceneVisualControls[key];
    return <SceneAdjustment min={min} max={max} label={label} value={settings[key] ?? initial}
      disabled={props.disabled} onChange={amount => update(key, amount)} />;
  }
  return <>
    <SceneAppearanceFields
      {...fields}
      onAngle={(key, input) => onSunlight({
        azimuth: Number(fields.value.azimuth),
        elevation: Number(fields.value.elevation),
        [key]: Number(input),
      })}
      live={{
        settings,
        onAdjustment: update,
        exteriorOptions: (
          <div role="group" aria-label="Exterior lighting" className="flex flex-wrap gap-2">
            {Object.values(exteriorLighting).map(({ label, sunlight, settings: adjustments }) => (
              <Button key={label} type="button" size="sm" variant="outline" disabled={props.disabled}
                onClick={() => {
                  onSunlight({ ...sunlight });
                  setSettings(current => ({
                    ...current,
                    ...adjustments,
                  }));
                }}>
                {label}
              </Button>
            ))}
          </div>
        ),
        reducedGraphics,
        showGraphicsBackend,
        onShowGraphicsBackend,
        cameraFov,
        onCameraFov,
        terrainLighting,
        onTerrainLighting: terrain ? onTerrainLighting : undefined,
        reset: {
          canvas: () => {
            fields.onEnvironment(DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY);
            onShowGraphicsBackend(false);
          },
          lighting: () => {
            onSunlight({ ...DEFAULT_SCENE_SUNLIGHT });
            setSettings(current => {
              const next = { ...current };
              delete next.sun;
              delete next.ambient;
              delete next.reflections;
              delete next.shadow;
              delete next.skyFill;
              delete next.accent;
              delete next.accentDirection;
              delete next.relief;
              return next;
            });
          },
          camera: () => {
            onCameraFov(DEFAULT_SCENE_CAMERA_FOV);
            fields.toggles.autoRotate?.(false);
            fields.toggles.showGizmo?.(false);
          },
        },
      }}
    />
    <TerrainColors terrain={terrain} terrainLighting={terrainLighting} onTerrainDetails={onTerrainDetails}
      savedTerrainPlacement={savedTerrainPlacement} disabled={props.disabled} />
    <details className="project-setup-panel pt-3">
      <summary className="cursor-pointer font-semibold">Grass materials</summary>
      {proceduralGrass && grass('grassScale', 'Grass tile size (m)')}
      {grass('roughness', 'Grass roughness')}
      {!proceduralGrass && <p className="text-muted-foreground">Roughness applies to grass Models. Tile size is available on procedural grass.</p>}
      <Button type="button" size="xs" variant="outline" onClick={() => setSettings(current => {
        const next = { ...current };
        delete next.roughness;
        if (proceduralGrass) delete next.grassScale;
        return next;
      })}>Reset grass</Button>
    </details>
  </>;
}
