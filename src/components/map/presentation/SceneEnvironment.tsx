'use client';

import { useLayoutEffect, useRef } from 'react';
import { Environment, useThree } from '@react-three/fiber';
import { Plane, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import type { ThreeDEnvironmentPreset } from '@/libraries/services/threed/environment-presets';
import type { ProjectThreeDViewState, SceneVisualSettings } from '@/libraries/services/threed/markers/project-view-state-core';
import { ACCENT_COLOR, GROUND_COLOR, SKY_COLOR, architecturalLighting } from '@/libraries/services/threed/architectural-lighting';

export function SceneBackdrop({ preset, intensity }: {
  preset: ThreeDEnvironmentPreset;
  intensity: number;
}) {
  // Fiber's color-only branch sets a solid background without an environment
  // map. An empty Environment would load its default cube textures.
  if (preset.lightingPreset === null) return <Environment color="#41464c" />;

  return <>
    <Environment
      preset={preset.lightingPreset}
      background={!preset.backgroundUrl && !preset.proceduralSky}
      environmentIntensity={intensity}
      backgroundBlurriness={0}
    />
    {preset.proceduralSky && <ProceduralDaylightBackground />}
    {preset.backgroundUrl && <HighResolutionEnvironmentBackground url={preset.backgroundUrl} />}
  </>;
}

export function SceneLighting({ preset, sunlight, ambient, settings = {}, sun, shadows, layout, centerX, centerZ }: {
  preset: ThreeDEnvironmentPreset;
  settings?: SceneVisualSettings;
  sunlight: NonNullable<ProjectThreeDViewState['sunlight']>;
  ambient: number;
  sun: number;
  shadows: number;
  layout: object;
  centerX: number;
  centerZ: number;
}) {
  const fill = preset.lightingPreset === null ? architecturalLighting(ambient, sunlight, settings) : null;
  return <>
    <ambientLight intensity={fill?.ambient ?? ambient} />
    <ShadowLight intensity={sun} strength={shadows} layout={layout}
      centerX={centerX} centerZ={centerZ} azimuth={sunlight.azimuth} elevation={sunlight.elevation} />
    {fill ? <>
      <hemisphereLight args={[SKY_COLOR, GROUND_COLOR]} intensity={fill.sky} />
      <directionalLight color={ACCENT_COLOR} position={fill.direction} intensity={fill.accent} />
    </> : <>
      <directionalLight position={[-5, 5, -5]} intensity={0.22 * ambient} />
      <hemisphereLight args={['#87CEEB', '#c1bba7']} intensity={0.4 * ambient} />
    </>}
  </>;
}

// Neutral diffuse tint compensates for the Project light rig on ground textures.
export const groundTextureTint = '#c6c6c6';

type GroundPoint = { x: number; y: number; z: number };
interface InteractiveGroundProps {
  tileSize?: number;
  roughness?: number;
  size: number;
  onClick?: () => void;
  placementActive?: boolean;
  onPlacementHover?: (point: GroundPoint) => void;
  onPlacementLeave?: () => void;
  onPlacementClick?: (point: GroundPoint) => void;
  showVisualGround?: boolean;
  surface?: 'grass' | 'soil';
}

// These consumers stay under the existing Scene Canvas; no new host or state owner.
// ✅ Procedural grass texture generator (canvas-based, no external files needed)
function createGrassTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // A repeatable texture keeps the ground from visibly changing whenever the
  // persistent Scene remounts. Layer broad turf variation beneath fine blades
  // so the surface reads naturally at both overview and Character distances.
  let seed = 0x3d5a1e;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  ctx.fillStyle = '#426b32';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 220; i++) {
    const x = random() * 512;
    const y = random() * 512;
    const radius = 10 + random() * 42;
    const lightPatch = random() > 0.48;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, lightPatch ? 'rgba(126, 158, 77, 0.16)' : 'rgba(28, 65, 31, 0.18)');
    gradient.addColorStop(1, 'rgba(66, 107, 50, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  for (let i = 0; i < 4200; i++) {
    const x = random() * 512;
    const y = random() * 512;
    const height = 1 + random() * 3;
    ctx.strokeStyle = random() > 0.45
      ? `rgba(108, 145, 63, ${0.18 + random() * 0.22})`
      : `rgba(25, 72, 35, ${0.14 + random() * 0.2})`;
    ctx.lineWidth = 0.5 + random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 1.5, y - height);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function HighResolutionEnvironmentBackground({ url }: { url: string }) {
  const scene = useThree((state) => state.scene);
  const texture = useTexture(url);

  // Restore before the next preset captures the outgoing background.
  useLayoutEffect(() => {
    const previousBackground = scene.background;
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    scene.background = texture;
    return () => {
      if (scene.background === texture) scene.background = previousBackground;
    };
  }, [scene, texture]);

  return null;
}

export function ProceduralDaylightBackground() {
  const scene = useThree((state) => state.scene);
  // Match Drei Environment's layout lifecycle so it cannot capture a sky that
  // a later passive cleanup is about to dispose during a preset change.
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const context = canvas.getContext('2d')!;
    const sky = context.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, '#397bb8');
    sky.addColorStop(0.42, '#78add4');
    sky.addColorStop(0.72, '#c7d9df');
    sky.addColorStop(1, '#ead8b9');
    context.fillStyle = sky;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const sun = context.createRadialGradient(1510, 525, 4, 1510, 525, 150);
    sun.addColorStop(0, 'rgba(255, 245, 205, 0.95)');
    sun.addColorStop(0.16, 'rgba(255, 228, 166, 0.5)');
    sun.addColorStop(1, 'rgba(255, 218, 155, 0)');
    context.fillStyle = sun;
    context.fillRect(1360, 375, 300, 300);

    const cloudBands = [
      { x: 90, y: 340, width: 470, height: 54, opacity: 0.16 },
      { x: 640, y: 420, width: 390, height: 38, opacity: 0.12 },
      { x: 1170, y: 300, width: 520, height: 48, opacity: 0.14 },
      { x: 1700, y: 455, width: 300, height: 34, opacity: 0.1 },
    ];
    for (const cloud of cloudBands) {
      const cloudGradient = context.createRadialGradient(
        cloud.x + cloud.width / 2,
        cloud.y,
        0,
        cloud.x + cloud.width / 2,
        cloud.y,
        cloud.width / 2,
      );
      cloudGradient.addColorStop(0, `rgba(255, 255, 255, ${cloud.opacity})`);
      cloudGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      context.fillStyle = cloudGradient;
      context.beginPath();
      context.ellipse(
        cloud.x + cloud.width / 2,
        cloud.y,
        cloud.width / 2,
        cloud.height,
        0,
        0,
        Math.PI * 2,
      );
      context.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    let previousBackground = scene.background;
    const previousTexture = previousBackground instanceof THREE.Texture ? previousBackground : null;
    // A replaced owner can release its texture while this background is active.
    const forgetDisposedBackground = () => { previousBackground = null; };
    previousTexture?.addEventListener('dispose', forgetDisposedBackground);
    scene.background = texture;
    return () => {
      if (scene.background === texture) scene.background = previousBackground;
      previousTexture?.removeEventListener('dispose', forgetDisposedBackground);
      texture.dispose();
    };
  }, [scene]);

  return null;
}

// Cover the loaded shadow casters, including Environment Models and Architecture.
export function ShadowLight({ centerX, centerZ, azimuth, elevation, layout, intensity, strength }: { intensity: number; strength: number; layout: object; centerX: number; centerZ: number; azimuth: number; elevation: number }) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const { scene } = useThree();
  const shadowsEnabled = strength > 0 && intensity > 0;
  const shadowLayout = shadowsEnabled ? layout : null;
  // Refit when the Project layout changes. Moving casters still draw into
  // the same shadow map on each frame.
  useLayoutEffect(() => {
    const light = lightRef.current;
    if (!light) return;
    const bounds = new THREE.Box3();
    const box = new THREE.Box3();
    function includeCaster(object: THREE.Object3D) {
      if (!object.visible) return;
      const anchor = object.userData.shadowLayoutAnchor;
      if (anchor) {
        // Moving meshes cast normally, but their runtime poses (including falls
        // outside the field) must never reposition the entire Project's shadows.
        bounds.expandByPoint(new THREE.Vector3().fromArray(anchor));
        return;
      }
      if (object instanceof THREE.Mesh && object.castShadow) {
        object.updateWorldMatrix(true, false);
        const source = object instanceof THREE.InstancedMesh ? object : object.geometry;
        if (!source.boundingBox) source.computeBoundingBox();
        if (source.boundingBox) bounds.union(box.copy(source.boundingBox).applyMatrix4(object.matrixWorld));
      }
      object.children.forEach(includeCaster);
    }
    if (shadowLayout) includeCaster(scene);
    if (bounds.isEmpty()) bounds.setFromCenterAndSize(new THREE.Vector3(centerX, 0, centerZ), new THREE.Vector3(60, 10, 60));
    // Include the ground below elevated casters. Round to stable increments
    // so Character motion doesn't continuously rescale the shadow map.
    bounds.min.y = Math.min(0, bounds.min.y);
    const center = bounds.getCenter(new THREE.Vector3()).round();
    const radius = Math.max(32, Math.ceil((bounds.getSize(new THREE.Vector3()).length() / 2 + 8) / 8) * 8);
    const angle = THREE.MathUtils.degToRad(azimuth), height = THREE.MathUtils.degToRad(elevation);
    const camera = light.shadow.camera;
    const position = new THREE.Vector3(Math.cos(height) * Math.sin(angle), Math.sin(height), Math.cos(height) * Math.cos(angle))
      .multiplyScalar(radius * 2).add(center);
    if (camera.right === radius && light.position.equals(position) && light.target.position.equals(center)) return;
    light.target.position.copy(center);
    light.target.updateMatrixWorld();
    light.position.copy(position);
    if (!shadowsEnabled) return;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = 0.5;
    camera.far = radius * 4;
    camera.updateProjectionMatrix();
  }, [scene, shadowLayout, centerX, centerZ, azimuth, elevation, shadowsEnabled]);
  // Warm the direct beam near the horizon while keeping indirect sky light independent.
  const warmth = 1 - THREE.MathUtils.smoothstep(elevation, 5, 40);
  const sunColor = new THREE.Color(0xffffff).lerp(new THREE.Color(0xffb568), warmth);
  return <directionalLight ref={lightRef} color={sunColor} intensity={intensity} shadow-intensity={strength} shadow-normalBias={0.02} shadow-bias={-0.00005} castShadow={shadowsEnabled} shadow-mapSize-width={4096} shadow-mapSize-height={4096} />;
}

// Interactive Ground with shadow catching + left-click deselect
export function InteractiveGround({
  size,
  roughness = 0.85,
  tileSize = 4,
  onClick,
  placementActive,
  onPlacementHover,
  onPlacementLeave,
  onPlacementClick,
  showVisualGround = true,
  surface = 'grass',
}: InteractiveGroundProps) {
  const grassMaterialRef = useRef<THREE.MeshStandardMaterial>(null);
  useLayoutEffect(() => {
    const material = grassMaterialRef.current;
    if (!showVisualGround || !material || surface !== 'grass') return;
    const texture = createGrassTexture();
    material.map = texture;
    material.needsUpdate = true;
    return () => {
      if (material.map === texture) {
        material.map = null;
        material.needsUpdate = true;
      }
      texture.dispose();
    };
  }, [showVisualGround, surface]);
  useLayoutEffect(() => {
    const repeat = Math.max(size / tileSize, 1);
    grassMaterialRef.current?.map?.repeat.set(repeat, repeat);
  }, [size, tileSize, showVisualGround, surface]);

  return (
    <group>
      {/* Shadow catching plane (transparent, catches shadows) */}
      {showVisualGround && <Plane
        args={[size, size]}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.05, 0]}
        receiveShadow
      >
        <shadowMaterial transparent opacity={0.35} />
      </Plane>}
      {/* Visual ground plane with grass texture */}
      {showVisualGround && <Plane
        args={[size, size]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <meshStandardMaterial
          ref={grassMaterialRef}
          roughness={roughness}
          metalness={0}
          color={surface === 'soil' ? '#786048' : groundTextureTint}
        />
      </Plane>}

      {/* ✅ v0.15.3: Invisible click target for left-click deselect */}
      <Plane
        args={[size, size]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={(e) => {
          if (!placementActive) return;
          onPlacementHover?.({ x: e.point.x, y: e.point.y, z: e.point.z });
        }}
        onPointerLeave={() => onPlacementLeave?.()}
        onClick={(e) => {
          if (!placementActive && !onClick) return;
          e.stopPropagation();
          if (placementActive) {
            onPlacementClick?.({ x: e.point.x, y: e.point.y, z: e.point.z });
          } else if (onClick) {
            onClick();
          }
        }}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </Plane>
    </group>
  );
}

