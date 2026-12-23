'use client';

import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Group } from 'three';
import type { GrowthCue } from '@/libraries/services/threed/simulations/plant-growth';

interface Props {
  visual: RefObject<Group | null>;
  height: number;
  cue?: GrowthCue;
}

// Only the selected preview participates. Never change the marker transform or its physics body.
export function PlantGrowthMotion({ visual, height, cue }: Props) {
  const previous = useRef(height);
  const drops = useRef<Group>(null);
  const soil = useRef<Group>(null);
  const elapsed = useRef(0);
  const watering = cue === 'water' || cue === 'water-transplant';
  const transplant = cue === 'transplant' || cue === 'water-transplant';
  useLayoutEffect(() => {
    elapsed.current = 0;
    const group = visual.current;
    return () => {
      group?.scale.setScalar(1);
    };
  }, [visual, cue]);
  useFrame((_, delta) => {
    const group = visual.current;
    if (!group) return;
    const dt = Math.min(delta, 0.08);
    elapsed.current += dt;
    previous.current += (height - previous.current) * (1 - Math.exp(-10 * dt));
    if (Math.abs(previous.current - height) < 0.0001) previous.current = height;
    group.scale.setScalar(previous.current / height);
    if (soil.current) {
      const t = Math.min(elapsed.current / 0.75, 1);
      soil.current.scale.y = 0.4 + 0.6 * t + Math.sin(Math.PI * t);
    }
    drops.current?.children.forEach((drop, i) => {
      const phase = (elapsed.current * 1.6 + i * 0.381966) % 1;
      drop.position.y = 0.04 + 0.88 * (1 - phase * phase);
    });
  });

  return <>
    {(transplant || cue === 'sow') && (
      <group ref={soil}>
        {Array.from({ length: 10 }, (_, i) => {
          const angle = i * Math.PI / 5;
          const radius = transplant ? 0.22 : 0.115;
          return (
            <mesh key={i} raycast={() => null} position={[Math.cos(angle) * radius, 0.012, Math.sin(angle) * radius]}
              scale={[radius * 0.42, 0.035 + (i % 3) * 0.009, radius * 0.42]}>
              <icosahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={i % 2 ? '#765038' : '#563924'} roughness={1} />
            </mesh>
          );
        })}
      </group>
    )}
    {watering && (
      <group ref={drops}>
        {Array.from({ length: 14 }, (_, i) => {
          const radius = 0.12 + (i % 4) * 0.055;
          return (
            <mesh key={i} raycast={() => null} position={[Math.cos(i * 2.4) * radius, 0, Math.sin(i * 2.4) * radius]}
              scale={[0.014, 0.04, 0.014]}>
              <sphereGeometry args={[1, 6, 5]} />
              <meshStandardMaterial color="#68cdfa" roughness={0.15} />
            </mesh>
          );
        })}
      </group>
    )}
  </>;
}
