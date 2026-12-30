'use client';
import { useLayoutEffect, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { Group, Mesh, MeshStandardMaterial, type Texture } from 'three';
import { DesignGeometryCache } from '@/libraries/services/threed/design/geometry';
import { designFaceAt, type DesignDocument } from '@/libraries/services/threed/design/document';
import { sceneUnitsPerMetre } from '@/libraries/services/threed/scene-units';

/** Mount inside the existing Scene Canvas. Only this owner's generated resources are changed. */
export function DesignSceneObjects({ document, sky = null, reflections = 1, projectId, metersPerSceneUnit, selected = null, onSelect, masonryLevelId, relief, visibleLevelId, showRoofs = true, visible = true, transparent = false, transparencyValue = 50 }: {
  document: DesignDocument; projectId: number; metersPerSceneUnit: number;
  sky?: Texture | null;
  reflections?: number;
  masonryLevelId?: string;
  relief?: number;
  selected?: string | null; onSelect?: (id: string, side?: 'front' | 'back') => void; visibleLevelId?: string | string[]; showRoofs?: boolean; visible?: boolean; transparent?: boolean; transparencyValue?: number;
}) {
  const host = useRef<Group>(null), cache = useRef<DesignGeometryCache | null>(null);
  useLayoutEffect(() => {
    const owner = new DesignGeometryCache(), parent = host.current!;
    cache.current = owner; parent.add(owner.group);
    return () => { parent.remove(owner.group); owner.dispose(); cache.current = null; };
  }, [projectId]);
  useLayoutEffect(() => {
    cache.current?.setRelief(relief);
  }, [projectId, relief]);
  useLayoutEffect(() => {
    const owner = cache.current; if (!owner) return;
    owner.update(document, selected, visibleLevelId, showRoofs, transparent, transparencyValue, {
      masonryLevelId,
    });
    owner.group.traverse(object => {
      if (typeof object.userData.designEntityId === 'string') {
        object.userData.projectId = projectId;
        object.userData.sceneObjectId = `project:${projectId}:architecture:${object.userData.designEntityId}`;
      }
    });
  }, [document, selected, visibleLevelId, showRoofs, transparent, transparencyValue, projectId, masonryLevelId]);
  useLayoutEffect(() => {
    cache.current?.group.traverse(object => {
      if (!(object instanceof Mesh) || object.name !== 'glazing') return;
      const glass = object.material;
      if (!(glass instanceof MeshStandardMaterial) || !glass.vertexColors) return;
      if (glass.envMap !== sky) {
        glass.envMap = sky;
        glass.needsUpdate = true;
      }
      glass.envMapIntensity = sky ? reflections : 1;
    });
  }, [document, projectId, masonryLevelId, sky, reflections]);
  const select = (event: ThreeEvent<MouseEvent>) => {
    const id = event.object.userData.designEntityId;
    if (typeof id === 'string') { event.stopPropagation(); onSelect?.(id, event.face ? designFaceAt(document, id, event.face) : undefined); }
  };
  return <group visible={visible} ref={host} name={`project:${projectId}:architecture`} userData={{ sceneContextArchitecture: true }} scale={sceneUnitsPerMetre(metersPerSceneUnit)} onClick={select} />;
}
