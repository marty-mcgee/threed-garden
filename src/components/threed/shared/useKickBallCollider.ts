'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';
import { useRapier } from '@react-three/rapier';
import type { SoccerBallCenterSource } from '@/libraries/services/threed/physics/soccer-kick-core';

/** Resolve the same physical sphere for navigation, kick readiness and facing. */
export function useKickBallCollider() {
  const { colliderStates } = useRapier();
  const lastHandle = useRef<number | undefined>(undefined);
  return useCallback((markerId: string) => {
    const name = `kick-ball-${markerId}`;
    let entry = lastHandle.current === undefined ? undefined : colliderStates.get(lastHandle.current);
    if (entry?.object.name !== name) {
      entry = undefined;
      for (const candidate of colliderStates.values()) {
        if (candidate.object.name === name) { entry = candidate; break; }
      }
      lastHandle.current = entry?.collider.handle;
    }
    return entry?.collider.isEnabled() ? entry.collider : undefined;
  }, [colliderStates]);
}

export function SoccerBallCenterReader({ source }: { source: SoccerBallCenterSource }) {
  const sphere = useKickBallCollider();
  useLayoutEffect(() => {
    const read = (markerId: string) => sphere(markerId)?.translation() ?? null;
    source.current = read;
    return () => { if (source.current === read) source.current = null; };
  }, [source, sphere]);
  return null;
}
