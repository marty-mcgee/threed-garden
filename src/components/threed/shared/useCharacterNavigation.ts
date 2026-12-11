'use client';
import { useCallback, useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { useBeforePhysicsStep } from '@react-three/rapier';
import { useKickBallCollider } from './useKickBallCollider';
import type { EcctrlHandle } from 'ecctrl';
import { CHARACTER_CAPSULE_RADIUS } from '@/libraries/services/threed/characters/character-controller-dimensions';
import { Box3, Vector3 } from 'three';
import { navigationVisualBounds } from '@/libraries/services/threed/orchestration/navigation-visual-bounds';
import { createCharacterNavigation, stepCharacterNavigation, type CharacterNavigationState } from '@/libraries/services/threed/orchestration/navigation-core';
import { NAVIGATION_REQUEST, NAVIGATION_STATUS, type NavigationRequest } from '@/libraries/services/threed/orchestration/navigation-events';

// Free space between the actor capsule and the sphere's near edge, in Scene units.
const MIN_KICK_GAP = 0.03;
const MAX_KICK_GAP = 0.09;
// A waiting actor can absorb small ball motion at the outer edge of its stance.
const WAITING_KICK_RELEASE_GAP = MAX_KICK_GAP + 0.03;
// Allow two 60 Hz physics steps to brake and confirm the live striking gap.
const KICK_SETTLE_SECONDS = 1 / 30;

export type NavigationGait = 'RUN' | 'WALK' | 'IDLE' | null;

export function useCharacterNavigation({ controller, gait, markerId, targetMarkerId, controlled, enabled, taskLocked, clearance, canStartKick, onReady, runSpeed }: {
  controller: { current: EcctrlHandle | null };
  gait?: { current: NavigationGait };
  markerId?: string; targetMarkerId?: string; controlled: boolean; enabled: boolean;
  taskLocked: { current: boolean }; clearance: number;
  onReady?: () => void;
  canStartKick?: (targetMarkerId: string) => boolean;
  runSpeed?: number;
}) {
  const { scene } = useThree();
  const state = useRef<CharacterNavigationState | null>(null);
  const running = useRef(false);
  const kickSphere = useKickBallCollider();
  const kickingFoot = useRef<NavigationRequest['kickingFoot']>(undefined);
  const settledSeconds = useRef(0);
  const kickStanceHeld = useRef(false);
  const box = useRef(new Box3()), position = useRef(new Vector3()), destination = useRef(new Vector3());
  const scratch = useRef(new Box3());
  const publish = useCallback((value: CharacterNavigationState) => {
    // Ignore rejected requests for another route.
    if (gait && state.current?.requestId === value.requestId) {
      gait.current = value.phase === 'walking' ? (running.current ? 'RUN' : 'WALK') : null;
    }
    window.dispatchEvent(new CustomEvent(NAVIGATION_STATUS, { detail: { actorMarkerId: markerId, targetMarkerId: value.targetMarkerId, requestId: value.requestId, phase: value.phase, reason: value.reason } }));
  }, [markerId, gait]);
  const cancel = useCallback(() => {
    if (state.current?.phase === 'walking') {
      state.current = { ...state.current, phase: 'cancelled', reason: 'unavailable' };
      publish(state.current);
    }
  }, [publish]);
  useEffect(() => {
    function receive(event: Event) {
      const request = (event as CustomEvent<NavigationRequest>).detail;
      if (!request || request.actorMarkerId !== markerId) return;
      if (request.command === 'stop' || request.command === 'teleport') {
        if (!request.cancelRequestId || request.cancelRequestId === state.current?.requestId) cancel();
        return;
      }
      if (!['walk', 'run'].includes(request.command) || typeof request.requestId !== 'string' || !request.requestId.trim()) return;
      if (!controlled || !enabled || taskLocked.current || !targetMarkerId
        || request.targetMarkerId !== targetMarkerId || targetMarkerId === markerId) {
        publish({ requestId: request.requestId, targetMarkerId: targetMarkerId ?? '', phase: 'cancelled', reason: 'unavailable', startedAt: 0, progressAt: 0, bestDistance: 0 });
        return;
      }
      cancel();
      state.current = createCharacterNavigation(request.requestId, targetMarkerId, performance.now());
      running.current = request.command === 'run';
      kickingFoot.current = request.kickingFoot;
      settledSeconds.current = 0;
      kickStanceHeld.current = false;
      publish(state.current);
    }
    window.addEventListener(NAVIGATION_REQUEST, receive);
    // The launcher and the Canvas commit independently. A group can only
    // dispatch once these listeners are bound to the new actor and target.
    if (controlled && enabled && targetMarkerId) onReady?.();
    return () => { window.removeEventListener(NAVIGATION_REQUEST, receive); cancel(); };
  }, [markerId, targetMarkerId, controlled, enabled, taskLocked, cancel, publish, onReady]);

  // Ecctrl can take multiple physics steps per render. Limit the actor's closing
  // speed before each solver step so a late render cannot drive it through the ball.
  useBeforePhysicsStep(world => {
    const route = state.current;
    if (!controlled || !enabled || taskLocked.current || !kickingFoot.current
      || route?.phase !== 'walking' || route.targetMarkerId !== targetMarkerId) return;
    const body = controller.current?.body;
    const ball = kickSphere(route.targetMarkerId);
    if (!body || !ball) { settledSeconds.current = 0; return; }
    const actor = body.translation(), center = ball.translation();
    if (Math.abs(actor.y - center.y) > 1.5) { settledSeconds.current = 0; return; }
    const dx = center.x - actor.x, dz = center.z - actor.z;
    const distance = Math.hypot(dx, dz);
    const gap = distance - ball.radius() - CHARACTER_CAPSULE_RADIUS;
    const velocity = body.linvel();
    const inKickStance = gap >= MIN_KICK_GAP && gap <= MAX_KICK_GAP;
    const holdingForTurn = kickStanceHeld.current && gap > MAX_KICK_GAP && gap <= WAITING_KICK_RELEASE_GAP
      && canStartKick?.(route.targetMarkerId) === false;
    if (inKickStance || holdingForTurn) {
      if (velocity.x || velocity.z) body.setLinvel({ x: 0, y: velocity.y, z: 0 }, true);
      settledSeconds.current = inKickStance ? settledSeconds.current + world.timestep : 0;
      return;
    }
    settledSeconds.current = 0;
    if (distance === 0) return;
    const inward = (velocity.x * dx + velocity.z * dz) / distance;
    const limit = Math.max(0, gap - MIN_KICK_GAP) / Math.max(0.15, world.timestep);
    if (inward > limit) {
      const excess = (inward - limit) / distance;
      body.setLinvel({ x: velocity.x - excess * dx, y: velocity.y, z: velocity.z - excess * dz }, true);
    }
  });

  const stepNavigation = (currentPosition: { x: number; y: number; z: number }, manualInput: boolean) => {
    if (!state.current || state.current.phase !== 'walking') return null;
    const target = scene.getObjectByName(`threed-marker-${state.current.targetMarkerId}`);
    const actor = scene.getObjectByName(`threed-marker-${markerId}`);
    let available = !!actor && !!target && enabled && targetMarkerId === state.current.targetMarkerId;
    for (let parent = target; parent; parent = parent.parent ?? undefined) if (!parent.visible) available = false;
    for (let parent = actor; parent; parent = parent.parent ?? undefined) if (!parent.visible) available = false;
    position.current.set(currentPosition.x, currentPosition.y, currentPosition.z);
    let stoppingDistance = clearance;
    let inKickStance = false;
    let backAway = false;
    let waitingForBall = false;
    let intercept: { x: number; z: number } | undefined;
    if (kickingFoot.current && available) {
      const sphere = kickSphere(state.current.targetMarkerId);
      const body = controller.current?.body;
      if (sphere && body) {
        currentPosition = body.translation();
        const center = sphere.translation();
        destination.current.set(center.x, center.y, center.z);
        // Approach the live sphere at walking speed, leaving room for the capsule.
        // Offset the body toward the supporting leg so the striking foot faces the ball.
        const dx = center.x - currentPosition.x, dz = center.z - currentPosition.z;
        const length = Math.hypot(dx, dz);
        const side = kickingFoot.current === 'left-foot' ? 1 : kickingFoot.current === 'right-foot' ? -1 : 0;
        if (length > 0) {
          destination.current.x += side * CHARACTER_CAPSULE_RADIUS * 0.5 * dz / length;
          destination.current.z -= side * CHARACTER_CAPSULE_RADIUS * 0.5 * dx / length;
        }
        const surfaceDistance = sphere.radius() + CHARACTER_CAPSULE_RADIUS;
        const gap = length - surfaceDistance;
        backAway = gap < MIN_KICK_GAP;
        inKickStance = !backAway && gap <= MAX_KICK_GAP;
        // Retain the stance while another actor kicks. Release it for a rolling
        // ball, a ball that gets too close, or any out-of-range gap on our turn.
        const inWaitingRange = inKickStance || (kickStanceHeld.current && gap > MAX_KICK_GAP && gap <= WAITING_KICK_RELEASE_GAP);
        waitingForBall = inWaitingRange && canStartKick?.(state.current.targetMarkerId) === false;
        stoppingDistance = Math.hypot(surfaceDistance + MAX_KICK_GAP, side * CHARACTER_CAPSULE_RADIUS * 0.5);
        if (canStartKick && running.current && runSpeed && gap > 1) {
          const velocity = sphere.parent()?.linvel();
          const ballSpeed = velocity ? Math.hypot(velocity.x, velocity.z) : 0;
          if (velocity && ballSpeed > 0.15) {
            // Lead a rolling ball from a distance. Fade out the lead in the final
            // metre so braking and striking still use the live colliders.
            const leadSeconds = Math.min(0.4, 1.75 / ballSpeed, (gap - 1) / runSpeed);
            const x = dx + velocity.x * leadSeconds;
            const z = dz + velocity.z * leadSeconds;
            const distance = Math.hypot(x, z);
            if (distance > 0) intercept = { x: x / distance, z: z / distance };
          }
        }
      } else available = false;
    } else if (target && available) {
      // World-space visible bounds give conservative clearance without changing any collider.
      navigationVisualBounds(target, box.current, scratch.current);
      available = !box.current.isEmpty();
      box.current.clampPoint(position.current, destination.current);
    }
    kickStanceHeld.current = inKickStance || waitingForBall;
    const now = performance.now();
    const route = waitingForBall ? { ...state.current, progressAt: now } : state.current;
    const next = stepCharacterNavigation(route, {
      now, characterPosition: currentPosition, targetPosition: destination.current,
      controlled, available, manualInput, taskActive: taskLocked.current,
      stoppingDistance, maxVerticalGap: 1.5,
      readyToArrive: !kickingFoot.current || (inKickStance && !waitingForBall && settledSeconds.current >= KICK_SETTLE_SECONDS),
    });
    const phaseChanged = next.state.phase !== state.current.phase;
    state.current = next.state;
    if (phaseChanged) publish(next.state);
    if (gait && kickingFoot.current && next.state.phase === 'walking') {
      gait.current = kickStanceHeld.current ? 'IDLE' : running.current && !backAway ? 'RUN' : 'WALK';
    }
    if (next.state.phase === 'walking' && backAway) {
      const { x, z } = next.direction;
      return { x: -x, y: 0, z: x || z ? -z : 1, run: false };
    }
    if (kickStanceHeld.current) return null;
    // Brake through Ecctrl's ordinary walk speed for the final metre; never write a body transform.
    return next.state.phase === 'walking' && next.direction ? { ...next.direction, ...intercept,
      run: running.current && Math.hypot(destination.current.x - currentPosition.x, destination.current.z - currentPosition.z) > stoppingDistance + 1,
    } : null;
  };
  const approachBallHandle = () => {
    const route = state.current;
    return controlled && enabled && kickingFoot.current && route?.phase === 'walking'
      ? kickSphere(route.targetMarkerId)?.handle : undefined;
  };
  return { stepNavigation, kickSphere, approachBallHandle };
}
