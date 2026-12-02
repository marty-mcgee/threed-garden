import { CONTROLLED_MOVEMENT_KEYS } from '@/libraries/utils/animation';
import type { AnimationClip, Object3D } from 'three';
import { LIBRARY_ACTIONS } from '@/libraries/services/threed/animations/contracts';
import { loadAssignedCharacterAnimations, type CharacterAnimationMapping } from '@/libraries/utils/assignedCharacterAnimations';
import { getExternalAnimationSourcesForModel } from '@/libraries/utils/externalCharacterAnimations';
import { prepareSceneClips, type PlaybackMode } from '@/libraries/utils/sceneAnimationClips';

export type ClipResult = {
  name?: string;
  rule?: string;
  fallback?: string;
  error?: string;
};
export type ClipReport = Record<PlaybackMode, Record<string, ClipResult>>;
type Model = {
  id: number;
  modelName: string;
  filePath: string;
  metadata?: { animationMap?: Record<string, string> };
};

// Keep the loaded clips inside the preview frame. Only labels go back to the editor.
export async function inspectSceneAnimations(
  rig: Object3D,
  model: Model,
  characterId: number,
  mappings: CharacterAnimationMapping,
) {
  const errors = new Map<string, string>();
  const library = await loadAssignedCharacterAnimations(
    characterId, model.id, model.modelName, model.filePath, rig, mappings, errors,
  );
  const bundle = getExternalAnimationSourcesForModel(model.modelName, model.filePath);
  const rows = new Map([...mappings.inherited, ...mappings.assignments].map(row => [row.actionKey, row]));
  const keys = new Set([...LIBRARY_ACTIONS, ...rows.keys(), ...(mappings.slots ?? []).map(slot => slot.actionKey)]);
  const report: ClipReport = { controlled: {}, garden: {} };
  const playable = new Map<string, AnimationClip>();

  for (const mode of ['garden', 'controlled'] as const) {
    const { map, clips, distinctRun } = await prepareSceneClips(rig, rig.animations, library, model.metadata?.animationMap, mode);
    for (const key of keys) {
      const result: ClipResult = {};
      report[mode][key] = result;
      const lower = key.toLowerCase();
      if (library.blocked.has(lower)) {
        result.error = errors.get(key);
        continue;
      }
      // Controlled movement uses the map. Other controlled tasks need an exact
      // key. Garden actions check the exact name before using the map.
      const movement = CONTROLLED_MOVEMENT_KEYS.includes(lower);
      let clip = mode === 'controlled' && movement ? undefined : clips.get(lower);
      if (!clip && (movement || mode === 'garden')) {
        clip = clips.get(map.resolve(key)?.toLowerCase() ?? '');
        const match = map.explainBase?.(key);
        if (clip && match && !library.assigned.has(lower) && clip !== distinctRun) {
          result.rule = match.rule;
          if (match.matchedAction !== lower) result.fallback = match.matchedAction;
        }
      }
      if (!clip && mode === 'controlled' && lower === 'idle') {
        clip = clips.values().next().value;
        if (clip) result.fallback = 'first clip';
      }
      if (!clip) continue;

      playable.set(`${mode}:${key}`, clip);
      if (clip === distinctRun) {
        result.name = 'Running.fbx';
        result.rule = 'App Run substitution';
      } else if (library.assigned.has(clip.name.toLowerCase())) {
        const id = rows.get(clip.name)?.animationId;
        const asset = mappings.animations.find(row => row.id === id);
        result.name = asset?.name ?? `Clip #${id}`;
        result.rule ??= 'Library';
      } else if (library.clips.includes(clip)) {
        const source = bundle.find(row => row.action === clip.name);
        result.name = source?.filePath.split('/').pop() ?? clip.name;
        result.rule = result.rule === 'Model clip map' ? 'Model clip map · Farmer Female bundle' : 'Farmer Female bundle';
      } else {
        result.name = clip.name;
        result.rule = `Embedded · ${result.rule ?? 'Exact name'}`;
      }
    }
  }
  return { report, playable, bundleSize: bundle.length };
}
