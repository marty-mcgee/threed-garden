'use client';

import { useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { useRapier } from '@react-three/rapier';
import * as THREE from 'three';

const shadowSize = 64;
const shadowPixels = new Uint8Array(shadowSize * shadowSize * 4);
for (let y = 0; y < shadowSize; y++) {
  for (let x = 0; x < shadowSize; x++) {
    const distance = Math.hypot((2 * x + 1) / shadowSize - 1, (2 * y + 1) / shadowSize - 1);
    shadowPixels[(y * shadowSize + x) * 4 + 3] = Math.round(255 * (1 - THREE.MathUtils.smoothstep(distance, 0, 1)));
  }
}

// Project from the rendered ball center onto the fixed surface beneath it.
export function BallContactShadow({ anchor, radius }: { anchor: RefObject<THREE.Group | null>; radius: number }) {
  const mesh = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>(null);
  const { world, rapier } = useRapier();
  const scratch = useMemo(() => ({
    center: new THREE.Vector3(), normal: new THREE.Vector3(), up: new THREE.Vector3(0, 0, 1),
    ray: new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }),
  }), [rapier]);
  useFrame(() => {
    const patch = mesh.current;
    if (!patch) return;
    patch.visible = false;
    if (!anchor.current || !(radius > 0)) return;
    const center = anchor.current.getWorldPosition(scratch.center);
    Object.assign(scratch.ray.origin, center);
    const hit = world.castRayAndGetNormal(scratch.ray, radius * 3, false,
      rapier.QueryFilterFlags.ONLY_FIXED | rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    if (!hit || hit.normal.y < 0.5) return;
    const lift = THREE.MathUtils.clamp((hit.timeOfImpact * hit.normal.y - radius) / (2 * radius), 0, 1);
    patch.material.opacity = 0.46 * (1 - lift) ** 2;
    scratch.normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
    patch.position.copy(center);
    patch.position.y -= hit.timeOfImpact;
    patch.position.addScaledVector(scratch.normal, radius * 0.015);
    patch.quaternion.setFromUnitVectors(scratch.up, scratch.normal);
    patch.scale.setScalar(radius * (2.15 + lift));
    patch.visible = true;
  });
  return <mesh ref={mesh} visible={false} name="ball-contact-shadow" raycast={() => {}} renderOrder={1}>
    <planeGeometry />
    <meshBasicMaterial transparent opacity={0} depthWrite={false} polygonOffset polygonOffsetFactor={-2} toneMapped={false}>
      <dataTexture attach="map" args={[shadowPixels, shadowSize, shadowSize]}
        minFilter={THREE.LinearFilter} magFilter={THREE.LinearFilter} needsUpdate />
    </meshBasicMaterial>
  </mesh>;
}
