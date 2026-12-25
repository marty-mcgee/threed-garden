// @ts-expect-error Native validation requires the TypeScript extension.
import { sceneVisualControls, type SceneVisualSettings } from './markers/project-view-state-core.ts';

export const SKY_COLOR = '#dcecff';
export const GROUND_COLOR = '#ffe0bc';
export const ACCENT_COLOR = '#fff1dc';

/** Split ThreeD Default's ambient light between uniform fill, sky bounce and a low accent. */
export function architecturalLighting(
  ambient: number,
  sunlight: { elevation: number },
  settings: SceneVisualSettings,
) {
  const fill = settings.skyFill ?? sceneVisualControls.skyFill.initial;
  const strength = settings.accent ?? sceneVisualControls.accent.initial;
  const azimuth = (settings.accentDirection ?? sceneVisualControls.accentDirection.initial) * Math.PI / 180;
  // Match the sun's world axes. Keep the accent low enough to skim vertical edges.
  const angle = Math.min(24, Math.max(12, sunlight.elevation * 0.4)) * Math.PI / 180;
  const direction: [number, number, number] = [
    Math.cos(angle) * Math.sin(azimuth),
    Math.sin(angle),
    Math.cos(angle) * Math.cos(azimuth),
  ];
  // Compensate for the mean diffuse contribution of a directional light and
  // the tinted sky. Turning ambient off extinguishes the whole fill rig.
  const diffuse = ambient * (1 - strength * 0.25);
  return {
    ambient: diffuse * (1 - fill),
    sky: diffuse * fill * 1.16,
    accent: ambient * strength,
    direction,
  };
}
