'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { Group, MathUtils, type Object3D } from 'three';
import { sceneYawDegrees } from '@/libraries/services/threed/transforms/scene-transform-core';
import { SensorBoxOutline } from '@/components/threed/physics/SensorBoxOutline';
import { useSceneTransform } from './SceneTransformWorkspace';

/** Shared draft-only gizmo. Each object adapter owns persistence and physics. */
export function SceneTransformGizmo() {
  const { session, mode, saving, update } = useSceneTransform();
  const [object] = useState(() => new Group());
  const parent = useRef<Group>(null);
  const scene = useThree(state => state.scene);
  const camera = useThree(state => state.camera);
  const canvas = useThree(state => state.renderer.domElement);
  const invalidate = useThree(state => state.invalidate);
  const orbit = useThree(state => state.controls) as { enabled: boolean } | null;
  const controlsRef = useRef<TransformControls | null>(null);
  const dimensions = session?.dimensions;
  const ownerRef = useRef<Object3D | null>(null);
  useFrame(() => {
    if (!session || !parent.current) return;
    if (!ownerRef.current?.parent) ownerRef.current = scene.getObjectByName(`threed-transform-owner:${session.ownerKey}`) ?? null;
    const owner = ownerRef.current;
    if (!owner) return;
    owner.getWorldPosition(parent.current.position);
    owner.getWorldQuaternion(parent.current.quaternion);
    parent.current.updateMatrixWorld(true);
  });
  useLayoutEffect(() => {
    if (!dimensions) return;
    const controls = new TransformControls(camera, canvas);
    controls.size = 0.9;
    controls.attach(object);
    // Three.js renders the helper separately from the pointer controls.
    const helper = controls.getHelper();
    scene.add(helper);
    controlsRef.current = controls;
    let orbitEnabled: boolean | undefined;
    const restoreOrbit = () => {
      if (orbit && orbitEnabled !== undefined) orbit.enabled = orbitEnabled;
      orbitEnabled = undefined;
    };
    const onDrag = ({ value }: { value: unknown }) => {
      if (value && orbit) {
        orbitEnabled = orbit.enabled;
        orbit.enabled = false;
      } else restoreOrbit();
    };
    const onObjectChange = () => {
      if (controls.mode === 'translate') {
        update({ position: { x: object.position.x, y: object.position.y, z: object.position.z } });
        return;
      }
      if (controls.mode === 'rotate') {
        update({ rotationY: sceneYawDegrees(object.quaternion) });
        return;
      }
      // Clamp each edge length before applying the resize to the draft.
      const [width, height, depth] = dimensions.map((base, axis) =>
        MathUtils.clamp(base * object.scale.getComponent(axis), 0.05, 10_000));
      object.scale.set(width / dimensions[0], height / dimensions[1], depth / dimensions[2]);
      update({ width, height, depth });
    };
    controls.addEventListener('dragging-changed', onDrag);
    controls.addEventListener('objectChange', onObjectChange);
    const onChange = () => invalidate();
    controls.addEventListener('change', onChange);
    invalidate();
    return () => {
      controlsRef.current = null;
      controls.removeEventListener('dragging-changed', onDrag);
      controls.removeEventListener('objectChange', onObjectChange);
      controls.removeEventListener('change', onChange);
      restoreOrbit();
      helper.removeFromParent();
      controls.dispose();
      invalidate();
    };
  }, [camera, canvas, dimensions, invalidate, object, orbit, scene, update]);
  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.mode = mode;
    controls.space = mode === 'translate' ? 'world' : 'local';
    controls.enabled = !saving;
    controls.showX = controls.showZ = mode !== 'rotate';
    controls.showE = controls.showXYZE = mode !== 'rotate';
  }, [camera, canvas, dimensions, mode, orbit, saving, scene]);
  useLayoutEffect(() => {
    if (!session) return;
    const { position, rotationY, width, height, depth } = session.draft;
    object.position.set(position.x, position.y, position.z);
    object.rotation.set(0, MathUtils.degToRad(rotationY), 0);
    object.scale.set(width / session.dimensions[0], height / session.dimensions[1], depth / session.dimensions[2]);
  }, [object, session]);
  if (!session) return null;
  return <>
    <group ref={parent} position={[session.owner.position.x, session.owner.position.y, session.owner.position.z]} rotation={session.owner.rotation}>
      <primitive object={object}>
        <mesh onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
          <boxGeometry args={session.dimensions} />
          <meshBasicMaterial visible={false} />
        </mesh>
        <SensorBoxOutline name="threed-sensor-transform-outline" scale={session.dimensions} />
      </primitive>
    </group>
  </>;
}
