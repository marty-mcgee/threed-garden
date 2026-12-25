'use client';

import { useRef, type ComponentRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';

// Canvas creates the single perspective camera. Keep controls bound to it
// while the backdrop loads or changes and the Project restores its pose.
export function SceneCamera({ controlsRef, target, maxDistance, autoRotate, onChange, onReady }: {
  controlsRef: RefObject<ComponentRef<typeof OrbitControls> | null>;
  target: [number, number, number];
  maxDistance: number;
  autoRotate: boolean;
  onChange: () => void;
  onReady: () => void;
}) {
  const ready = useRef(false);
  useFrame(() => {
    if (ready.current || !controlsRef.current) return;
    ready.current = true;
    onReady();
  });

  return <OrbitControls
    ref={controlsRef}
    makeDefault
    enableDamping={false}
    minDistance={2}
    maxDistance={maxDistance}
    maxPolarAngle={Math.PI / 2}
    autoRotate={autoRotate}
    autoRotateSpeed={0.8}
    target={target}
    onChange={onChange}
  />;
}
