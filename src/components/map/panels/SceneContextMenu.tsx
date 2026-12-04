'use client';

import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { Raycaster, Vector2, type Camera, type Object3D } from 'three';
import type { LucideIcon } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type Position = { x: number; y: number; z: number };
export type SceneContextTarget = { kind: 'marker'; id: string } | { kind: 'design'; id: string; point: Position };
export type SceneContextRequest = {
  x: number;
  y: number;
  target: SceneContextTarget | null;
  restoreFocus: () => void;
};
export type SceneContextAction = { label: string; icon: LucideIcon; disabled?: boolean; run: () => void };
export type SceneMarkerContextActions = { move?: SceneContextAction; duplicate?: SceneContextAction };

function sceneTarget(object: Object3D): { kind: 'marker' | 'design'; id: string } | null {
  const designId = object.userData.designEntityId;
  for (let current: Object3D | null = object; current; current = current.parent) {
    const markerId = current.userData.sceneContextMarkerId;
    if (typeof markerId === 'string') return { kind: 'marker', id: markerId };
    if (current.userData.sceneContextArchitecture === true && typeof designId === 'string') {
      return { kind: 'design', id: designId };
    }
  }
  return null;
}

export function pickSceneContextTarget(scene: Object3D, camera: Camera, pointer: Vector2, raycaster: Raycaster): SceneContextTarget | null {
  const meshes: Object3D[] = [];
  scene.traverseVisible(object => {
    if ('isMesh' in object && object.isMesh && sceneTarget(object)) meshes.push(object);
  });
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(meshes, false)[0];
  if (!hit) return null;
  const target = sceneTarget(hit.object);
  if (!target) return null;
  return target.kind === 'marker'
    ? { kind: 'marker', id: target.id }
    : { kind: 'design', id: target.id, point: { x: hit.point.x, y: hit.point.y, z: hit.point.z } };
}

export function bindSceneContextPointer(
  canvas: HTMLCanvasElement,
  enabled: () => boolean,
  open: (x: number, y: number, keyboard: boolean) => void,
) {
  const doc = canvas.ownerDocument;
  const priorTabIndex = canvas.getAttribute('tabindex');
  const priorLabel = canvas.getAttribute('aria-label');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D Scene Canvas');
  let press: { id: number; x: number; y: number; dragged: boolean } | null = null;
  const down = (event: PointerEvent) => {
    press = event.button === 2 && enabled()
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false } : null;
  };
  const move = (event: PointerEvent) => {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) >= 4) {
      press.dragged = true;
    }
  };
  const cancel = (event: PointerEvent) => {
    if (press?.id === event.pointerId) press = null;
  };
  const up = (event: PointerEvent) => {
    if (press?.id !== event.pointerId || event.button !== 2) return;
    move(event);
    const { dragged } = press;
    press = null;
    const { left, right, top, bottom } = canvas.getBoundingClientRect();
    if (dragged || !enabled() || event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom
      || doc.elementFromPoint(event.clientX, event.clientY) !== canvas) return;
    open(event.clientX, event.clientY, false);
  };
  const contextMenu = (event: MouseEvent) => event.preventDefault();
  const keyDown = (event: KeyboardEvent) => {
    if (!enabled() || (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10'))) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = canvas.getBoundingClientRect();
    open(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, true);
  };
  // Observe the gesture alongside OrbitControls without intercepting its pointer events.
  canvas.addEventListener('pointerdown', down, true);
  doc.addEventListener('pointermove', move, true);
  doc.addEventListener('pointerup', up, true);
  doc.addEventListener('pointercancel', cancel, true);
  canvas.addEventListener('contextmenu', contextMenu);
  canvas.addEventListener('keydown', keyDown);
  return () => {
    canvas.removeEventListener('pointerdown', down, true);
    doc.removeEventListener('pointermove', move, true);
    doc.removeEventListener('pointerup', up, true);
    doc.removeEventListener('pointercancel', cancel, true);
    canvas.removeEventListener('contextmenu', contextMenu);
    canvas.removeEventListener('keydown', keyDown);
    if (priorTabIndex === null) canvas.removeAttribute('tabindex'); else canvas.setAttribute('tabindex', priorTabIndex);
    if (priorLabel === null) canvas.removeAttribute('aria-label'); else canvas.setAttribute('aria-label', priorLabel);
  };
}

/** Mount inside the current Canvas. Only the resulting request crosses into the DOM menu. */
export function SceneContextPointer({ enabled, keyboardTarget, onOpen }: {
  enabled: boolean;
  keyboardTarget: SceneContextTarget | null;
  onOpen: (request: SceneContextRequest) => void;
}) {
  const { camera, renderer, scene } = useThree();
  const state = useRef({ enabled, keyboardTarget, onOpen });
  state.current = { enabled, keyboardTarget, onOpen };
  useEffect(() => {
    const canvas = renderer.domElement;
    const raycaster = new Raycaster();
    const pointer = new Vector2();
    return bindSceneContextPointer(canvas, () => state.current.enabled, (x, y, keyboard) => {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      pointer.set((x - bounds.left) / bounds.width * 2 - 1, -(y - bounds.top) / bounds.height * 2 + 1);
      const target = keyboard ? state.current.keyboardTarget : pickSceneContextTarget(scene, camera, pointer, raycaster);
      state.current.onOpen({ x, y, target, restoreFocus: () => canvas.focus({ preventScroll: true }) });
    });
  }, [camera, renderer, scene]);
  return null;
}

export function SceneContextMenu({ request, label, actions, onClose }: {
  request: SceneContextRequest;
  label: string;
  actions: readonly SceneContextAction[];
  onClose: () => void;
}) {
  const escaped = useRef(false);
  return (
    <DropdownMenu open modal={false} onOpenChange={open => { if (!open) onClose(); }}>
      <DropdownMenuTrigger aria-hidden tabIndex={-1} className="pointer-events-none fixed size-px opacity-0" style={{ left: request.x, top: request.y }} />
      <DropdownMenuContent
        aria-label="3D Scene context menu"
        align="start"
        sideOffset={0}
        collisionPadding={8}
        className="z-[5000] min-w-44"
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (escaped.current) request.restoreFocus();
        }}
        onEscapeKeyDown={event => {
          event.stopPropagation();
          escaped.current = true;
        }}
        onKeyDown={event => event.stopPropagation()}
        onPointerDown={event => event.stopPropagation()}
        onWheel={event => event.stopPropagation()}
      >
        <DropdownMenuLabel className="max-w-56 truncate">{label}</DropdownMenuLabel>
        {actions.map(action => (
          <DropdownMenuItem key={action.label} disabled={action.disabled} onSelect={action.run}>
            <action.icon aria-hidden="true" />
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
