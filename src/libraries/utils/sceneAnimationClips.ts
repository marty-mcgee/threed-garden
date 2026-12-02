import type { AnimationClip, Object3D } from 'three';
import { buildAnimationMap } from './animation';
import { assignedAnimationMap, ensureDistinctRun } from './assignedCharacterAnimations';

export type PlaybackMode = 'controlled' | 'garden';
type Library = {
  clips: AnimationClip[];
  blocked: Set<string>;
  assigned: Set<string>;
};

export async function prepareSceneClips(
  root: Object3D,
  embedded: AnimationClip[],
  library: Library,
  overrides: Record<string, string> | undefined,
  mode: PlaybackMode,
) {
  const clips = new Map<string, AnimationClip>();
  // Normalized external clips replace embedded clips with the same name.
  for (const clip of [...embedded, ...library.clips]) {
    const key = clip.name.toLowerCase();
    if (!library.blocked.has(key)) clips.set(key, clip);
  }
  const assigned = new Set(library.assigned);
  const build = () => assignedAnimationMap(
    buildAnimationMap(Array.from(clips.values(), clip => clip.name), overrides),
    library.blocked,
    assigned,
  );
  let map = build();
  const distinctRun = mode === 'controlled' ? await ensureDistinctRun(root, clips, map, assigned) : undefined;
  if (distinctRun) map = build();
  return { clips, map, distinctRun };
}
