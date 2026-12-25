const imagePresets = [
  'sunset',
  'dawn',
  'night',
  'city',
  'forest',
  'park',
  'warehouse',
  'apartment',
  'studio',
  'lobby',
] as const;

export interface ThreeDEnvironmentPreset {
  key: string;
  label: string;
  /** Null leaves illumination entirely to the Scene lights. */
  lightingPreset: typeof imagePresets[number] | null;
  backgroundUrl?: string;
  proceduralSky?: boolean;
}

export const DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY = 'threed-default';

export const THREE_D_ENVIRONMENT_PRESETS: readonly ThreeDEnvironmentPreset[] = [
  {
    key: DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY,
    label: 'ThreeD Default',
    lightingPreset: null,
  },
  {
    key: 'default-daylight',
    label: 'Default Daylight',
    lightingPreset: 'park',
    proceduralSky: true,
  },
  {
    key: 'sunset-forest-hd',
    label: 'Sunset Forest HD',
    lightingPreset: 'forest',
    backgroundUrl: '/assets/environments/sunset-forest-8k.jpg',
  },
  ...imagePresets.map(key => ({
    key,
    label: key.charAt(0).toUpperCase() + key.slice(1),
    lightingPreset: key,
  })),
];

export const THREE_D_ENVIRONMENT_PRESET_KEYS = THREE_D_ENVIRONMENT_PRESETS
  .map((preset) => preset.key);

export function resolveThreeDEnvironmentPreset(key: string): ThreeDEnvironmentPreset {
  return THREE_D_ENVIRONMENT_PRESETS.find((preset) => preset.key === key)
    ?? THREE_D_ENVIRONMENT_PRESETS.find(
      (preset) => preset.key === DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY,
    )!;
}
