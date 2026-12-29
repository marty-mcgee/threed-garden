'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ThreeDProjectViewState } from '@/libraries/services/threed/markers/project-view-state-core';

/** Compare workspace preferences, never timestamps or live Sensor readings. */
export function workspaceFingerprint(snapshot: ThreeDProjectViewState): string {
  const { savedAt: _savedAt, threeD, map, ...workspace } = snapshot;
  const { sensorState: _sensorState, ...scene } = threeD ?? {};
  // OrbitControls moves continuously while automatic rotation is enabled.
  return JSON.stringify({
    ...workspace,
    map,
    threeD: {
      ...scene,
      cameraPosition: threeD?.autoRotate ? undefined : threeD?.cameraPosition,
    },
  }, (_key, value) =>
    typeof value === 'number' ? Math.round(value * 10000) / 10000 : value);
}

/** Reads retained camera providers without subscribing React to every frame. */
export function useWorkspaceSaveFeedback(
  projectKey: string,
  ready: boolean,
  capture: () => ThreeDProjectViewState,
  pendingProviders?: () => ('map' | 'threeD' | 'multimedia')[],
) {
  const baseline = useRef<{
    key: string;
    value: string;
    pending: ('map' | 'threeD' | 'multimedia')[];
  } | null>(null);
  const latestCapture = useRef(capture);
  const pending = useRef(pendingProviders);
  useEffect(() => {
    latestCapture.current = capture;
    pending.current = pendingProviders;
  }, [capture, pendingProviders]);
  const compare = useCallback(() => {
    const snapshot = latestCapture.current();
    const value = workspaceFingerprint(snapshot);
    if (baseline.current?.key !== projectKey) {
      baseline.current = {
        key: projectKey,
        value,
        pending: pending.current?.() ?? [],
      };
      return false;
    }
    const saved = baseline.current;
    if (saved.pending.length) {
      const waiting = pending.current?.() ?? [];
      // Replace only the missing provider's placeholder, never intervening edits.
      for (const field of saved.pending) {
        if (waiting.includes(field)) continue;
        const original = JSON.parse(saved.value);
        if (field === 'multimedia') {
          original.multimedia = {
            ...snapshot.multimedia,
            open: original.multimedia.open,
          };
        } else {
          original[field] = snapshot[field];
        }
        saved.value = workspaceFingerprint(original);
      }
      saved.pending = saved.pending.filter(field => waiting.includes(field));
    }
    return value !== saved.value;
  }, [projectKey]);
  const [status, setStatus] = useState({ key: projectKey, dirty: false });
  useEffect(() => {
    if (!ready) { setStatus({ key: projectKey, dirty: false }); return; }
    const check = () => {
      const dirty = compare();
      setStatus(current => current.key === projectKey && current.dirty === dirty ? current : { key: projectKey, dirty });
    };
    // Sample a newly mounted provider before the first gesture can move it.
    const beforeInput = () => {
      if (baseline.current?.key !== projectKey || baseline.current.pending.length) check();
    };
    const inputs = [
      'pointerdown',
      'wheel',
      'keydown',
      'click',
    ];
    for (const type of inputs) window.addEventListener(type, beforeInput, {
      capture: true,
      passive: true,
    });
    // Allow hydration effects to restore providers and inspectors first.
    const initial = window.setTimeout(check, 0);
    const timer = window.setInterval(check, 750);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      for (const type of inputs) window.removeEventListener(type, beforeInput, true);
    };
  }, [compare, projectKey, ready]);
  const acknowledge = useCallback((snapshot: ThreeDProjectViewState) => {
    baseline.current = {
      key: projectKey,
      value: workspaceFingerprint(snapshot),
      pending: [],
    };
    const dirty = workspaceFingerprint(latestCapture.current()) !== baseline.current.value;
    setStatus({
      key: projectKey,
      dirty,
    });
    return dirty;
  }, [projectKey]);
  // Navigation can occur before the next 750 ms toolbar sample.
  const hasPendingChanges = () => ready && baseline.current?.key === projectKey && compare();
  return {
    dirty: ready && status.key === projectKey && status.dirty,
    acknowledge,
    hasPendingChanges,
  };
}
