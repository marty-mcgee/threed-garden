'use client';
import { useMemo } from 'react';
import { createCharacterFootColliders } from '@/libraries/services/threed/characters/character-foot-colliders';
import { recordKickFootPose } from '@/libraries/services/threed/physics/posed-foot-contact';
import { mappedKickFacing } from '@/libraries/services/threed/physics/character-kick-facing';
import { resolveActiveModelGeometry } from '@/libraries/services/threed/models/model-source-core';
import { readModelFallbackShape } from '@/libraries/services/threed/models/model-fallback-core';
import { ModelShapeVisual } from './ModelShapeVisual';
// src/components/threed/shared/EcctrlCharacter.tsx
// External Farmer animation integration



import { modelLoadCompletion } from '@/libraries/services/threed/models/model-load-completion';
import { useSceneResourceStatus, useSceneResourceIssueReporter } from './SceneResourceStatus';
import { useSceneHoverTitle } from '@/components/threed/shared/SceneHoverTitleContext';

import { reportCharacterAnimationAvailability, DETAILS_ANIMATION_ACTIONS } from '@/libraries/services/threed/animations/runtime-availability';
import { resolveCharacterPhysics } from '@/libraries/services/threed/characters/character-physics';
import { CHARACTER_CAPSULE_RADIUS as CAPSULE_RADIUS, CHARACTER_CAPSULE_HALF_HEIGHT as CAPSULE_HALF_HEIGHT } from '@/libraries/services/threed/characters/character-controller-dimensions';
import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
} from 'react';

import { useFrame } from '@react-three/fiber';
import { useBeforePhysicsStep, useFilterContactPair, useRapier, type RapierRigidBody } from '@react-three/rapier';

import * as THREE from 'three';
import { loadCharacterTextureManager, applyCharacterModelMaterialAssignments } from '@/libraries/services/threed/models/character-model-textures';

import { Html } from '@react-three/drei';

import {
  Ecctrl,
  EcctrlAnimationStateController,
} from 'ecctrl';

import type {
  EcctrlHandle,
  EcctrlAnimationState,
  EcctrlAnimationStateContext,
} from 'ecctrl';

import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BrowserFBXLoader as FBXLoader } from '@/libraries/services/threed/models/browser-fbx-loader';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

import { useCharacterNavigation, type NavigationGait } from './useCharacterNavigation';
import { NAVIGATION_STATUS } from '@/libraries/services/threed/orchestration/navigation-events';
import { THREED_SOCCER_KICK_REJECT_EVENT, THREED_CHARACTER_ACTION_CANCEL_EVENT, validSoccerKickRequest, type SoccerKickCancel, type SoccerKickRequest } from '@/libraries/services/threed/physics/soccer-kick-core';
import { THREED_ACTION_COLLISION_SAMPLE_EVENT } from '@/libraries/services/threed/physics/action-collision-core';
import { advanceContactAnimation, createActionCollisionSampler, type ThreeDActionCollisionSampler } from '@/libraries/services/threed/physics/action-collision-points';
import { useCharacterTeleport } from './useCharacterTeleport';
import { FadingRing } from './FadingRing';
import { PulseRing } from './PulseRing';

import type { AnimationMap } from '@/libraries/utils/animation';
import { prepareSceneClips } from '@/libraries/utils/sceneAnimationClips';

import { loadAssignedCharacterAnimations } from '@/libraries/utils/assignedCharacterAnimations';

import {
  planThreeDInteractionApproach,
  planThreeDTargetRelativeNavigation,
  THREED_INTERACTION_FACING_TOLERANCE,
} from '@/libraries/services/threed/orchestration/interaction-core';

// ========================================================
// TYPES
// ========================================================

interface CharacterData {
  id: number;
  characterId: string;
  name: string;
  type: string;
  status: string;

  modelId: number | null;
  sceneAnimationMapping?: import('@/libraries/utils/assignedCharacterAnimations').CharacterAnimationMapping;

  model?: import('@/libraries/services/threed/models/character-model-textures').ProjectModelResources & {
    id: number;
    modelName: string;
    modelType: string;
    filePath: string;

    scale: string;
    rotationY: string;

    animations: string[];

    /**
     * Existing model metadata.
     *
     * We only care about animationMap here, but keeping
     * an index signature allows other metadata fields.
     */
    metadata?: {
      animationMap?: Record<string, string>;
      [key: string]: unknown;
    };
  };

  defaultAnimation: string;
  animationSpeed: number;

  movementType: string;
  movementPattern?: string;

  movementRadius: number;
  movementSpeed: number;

  positionX: number;
  positionY: number;
  positionZ: number;

  rotation: number;
  scale: number;

  visible: boolean;

  interactable: boolean;
  interactionMessage: string;

  defaultEmote: string;

  soundEffect: string | null;
}

interface EcctrlCharacterProps {
  physicsSettings?: unknown;
  character: CharacterData;

  /**
   * Authoritative world position resolved by the ThreeD Runtime Marker layer.
   * Ecctrl must not independently derive its spawn position from Character data.
   */
  runtimePosition: [number, number, number];

  isControlled?: boolean;
  simulationControlled?: boolean;
  isSelected?: boolean;
  /** Layer authority without unmounting the Ecctrl instance. */
  layerEnabled?: boolean;

  onClick?: () => void;

  onControlChange?: (
    pos: {
      x: number;
      y: number;
      z: number;
      rotation?: number;
    }
  ) => void;

  /**
   * Shared ref.
   *
   * The character writes its world position here each frame
   * while controlled.
   *
   * The parent can read it for camera following without
   * triggering React re-renders.
   */
  cameraFollowRef?: React.MutableRefObject<
    THREE.Vector3 | null
  >;

  /**
   * Persistent live-position map.
   */
  livePositionsRef?: React.MutableRefObject<
    Map<
      string,
      {
        x: number;
        y: number;
        z: number;
      }
    >
  >;

  markerId?: string;

  /**
   * Optional world-space target used to make controlled WASD independent of
   * camera perspective while approaching an interaction target.
   */
  movementTargetPosition?: {
    x: number;
    y: number;
    z: number;
  };

  cameraRelativeTargetMovement?: boolean;
  navigationTargetMarkerId?: string;
  onSimulationNavigationReady?: () => void;
  canStartNavigationKick?: (ballMarkerId: string) => boolean;
  isActionTarget?: boolean;

  /** Reports that the complete visual runtime or its safe fallback is ready. */
  onRuntimeSettled?: () => void;
}

// ========================================================
// ECCTRL BODY / GROUND CONSTANTS
// ========================================================

/**
 * The Ecctrl capsule body's origin is its CENTER.
 *
 * When resting on the ground, the center sits:
 *
 * capsuleHalfHeight
 * + capsuleRadius
 * + floatHeight
 *
 * above the ground.
 */
// Keep a small suspension clearance so low balls contact the capsule near the feet.
const FLOAT_HEIGHT = 0.05;

const GROUND_OFFSET =
  CAPSULE_HALF_HEIGHT +
  CAPSULE_RADIUS +
  FLOAT_HEIGHT;

/**
 * Small extra initial lift so gravity can settle
 * the body naturally.
 */
const SPAWN_LIFT = 0.75;

// ========================================================
// ANIMATION CONSTANTS
// ========================================================

/**
 * Duration in seconds for animation crossfades.
 */
const CROSSFADE_DURATION = 0.25;

/**
 * Existing Ecctrl state clip candidates.
 *
 * We retain this definition for compatibility/documentation.
 *
 * Our external Farmer clips are normalized to:
 *
 * idle
 * walk
 * run
 *
 * so the central buildAnimationMap() resolver can resolve
 * them directly.
 */
const STATE_CLIPS:
  Record<EcctrlAnimationState, string[]> = {
    IDLE: [
      'idle',
      'idle_loop',
      'stand',
      'standing',
    ],

    WALK: [
      'walk',
      'walking',
      'walk_loop',
    ],

    RUN: [
      'run',
      'running',
      'sprint',
      'run_loop',
    ],

    JUMP_START: [
      'jump_start',
      'jumpstart',
      'jump',
      'jump_up',
    ],

    JUMP_IDLE: [
      'jump_idle',
      'jump',
      'float',
    ],

    JUMP_FALL: [
      'jump_fall',
      'fall',
      'falling',
    ],

    JUMP_LAND: [
      'jump_land',
      'land',
      'landing',
    ],
  };

// Avoid unused-variable errors in stricter TS configs while
// retaining the state-candidate documentation above.
void STATE_CLIPS;

// ========================================================
// ECCTRL ANIMATION STATE RESOLVER
// ========================================================

function createAnimationResolver(gait?: { current: NavigationGait }):
  (
    ctx: EcctrlAnimationStateContext
  ) => EcctrlAnimationState {

  /**
   * Mirrors Ecctrl's canonical state flow:
   *
   * jump start
   * ↓
   * air
   * ↓
   * fall
   * ↓
   * land
   */
  return ({
    isOnGround,
    wasOnGround,
    isFalling,
    isMoving,
    runActive,
    jumpActive,
  }) => {
    if (
      jumpActive &&
      wasOnGround
    ) {
      return 'JUMP_START';
    }

    if (isOnGround) {
      // Ecctrl can still report the previous frame's input after braking.
      if (gait?.current === 'KICK_STANCE') return 'IDLE';
      if (!wasOnGround) {
        return 'JUMP_LAND';
      }

      // Automatic navigation already resolved this frame's locomotion.
      // Ecctrl can still report movement from its previous step.
      if (gait?.current) return gait.current;
      return isMoving ? (runActive ? 'RUN' : 'WALK') : 'IDLE';
    }

    if (isFalling) {
      return 'JUMP_FALL';
    }

    return 'JUMP_IDLE';
  };
}

// ========================================================
// CHARACTER MODEL HOOK
// ========================================================

function useCharacterModel(
  character: CharacterData,
  isActive: boolean,
) {
  const reportResourceIssue = useSceneResourceIssueReporter(character.model?.filePath ?? '', character.model?.id, character.model?.modelName);
  const [
    model,
    setModel,
  ] =
    useState<THREE.Group | null>(
      null
    );

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    error,
    setError,
  ] =
    useState<string | null>(
      null
    );

  const [
    animations,
    setAnimations,
  ] =
    useState<string[]>([]);

  /**
   * Mixer and actions remain refs because they do not
   * need to trigger React renders.
   */
  const mixerRef =
    useRef<THREE.AnimationMixer | null>(
      null
    );

  const actionsRef =
    useRef<
      Map<
        string,
        THREE.AnimationAction
      >
    >(
      new Map()
    );

  /**
   * Maps logical app actions:
   *
   * idle
   * walk
   * run
   *
   * to actual available clip names.
   */
  const animMapRef =
    useRef<AnimationMap | null>(
      null
    );

  useEffect(() => {
    if (
      !isActive ||
      !character.model?.filePath
    ) {
      if (!character.model?.filePath) {
        setModel(null);
        setAnimations([]);
        setError(null);
      }
      setLoading(false);
      return;
    }

    let cancelled = false;
    let releaseAvailability: (() => void) | undefined;
    let releaseMaterialAssignments: (() => void) | undefined;

    const loadModel =
      async () => {
        setLoading(true);
        setError(null);

        try {
          const modelPath =
            character.model!
              .filePath;

          const modelType =
            character.model!
              .modelType
              ?.toLowerCase() ||
            'glb';

          const textureResolution = modelType === 'fbx'
            ? await loadCharacterTextureManager(character.model!.id, character.model)
            : null;
          if (cancelled) return;
          const resourceManager = textureResolution?.manager ?? new THREE.LoadingManager();
          const waitForResources = modelLoadCompletion(resourceManager, reportResourceIssue);

          let loadedModel:
            THREE.Group;

          // ==================================================
          // LOAD THE SCENE-OWNED CHARACTER VISUAL
          // ==================================================

          // Animated Character objects are mutable runtime state. A visual
          // hierarchy must never outlive or be shared between Scene marker
          // owners, because its bones and mixer retain instance transforms.
          // Browser asset caching may reuse downloaded bytes, while this load
          // creates a new Three.js object hierarchy for this Ecctrl instance.
          if (
            modelType ===
            'fbx'
          ) {
            loadedModel =
              await new FBXLoader(resourceManager)
                .loadAsync(
                  modelPath
                ) as THREE.Group;
          } else if (
            modelType ===
            'obj'
          ) {
            loadedModel =
              await new OBJLoader(resourceManager)
                .loadAsync(
                  modelPath
                ) as unknown as THREE.Group;
          } else {
            /**
             * Preserve GLTF animations on the scene object.
             *
             * Your existing component later reads
             * loadedModel.animations, so copy the GLTF
             * animation array onto the scene.
             */
            const gltf =
              await new GLTFLoader(resourceManager)
                .loadAsync(
                  modelPath
                );

            loadedModel =
              gltf.scene;

            loadedModel.animations =
              gltf.animations;
          }

          await waitForResources();
          if (cancelled) {
            return;
          }

          releaseMaterialAssignments = await applyCharacterModelMaterialAssignments(loadedModel, textureResolution?.resources ?? character.model!, resourceManager);
          if (cancelled) { releaseMaterialAssignments(); return; }

          // ==================================================
          // MODEL TRANSFORMS
          // ==================================================

          loadedModel.scale.setScalar(
            parseFloat(
              character.model!
                .scale ||
                '1'
            ) *
            (
              character.scale ||
              1
            )
          );

          loadedModel.rotation.y =
            (
              parseFloat(
                character.model!
                  .rotationY ||
                  '0'
              )
            ) *
            Math.PI /
            180;

          /**
           * Enable shadows.
           */
          loadedModel.traverse(
            (
              child
            ) => {
              if (
                child instanceof
                THREE.Mesh
              ) {
                child.castShadow =
                  true;

                child.receiveShadow =
                  true;
              }
            }
          );

          // ==================================================
          // BUILD ANIMATION LIBRARY
          // ==================================================

          /**
           * Begin with clips embedded directly in the model.
           *
           * Clone them so we can safely manipulate them.
           */
          const embeddedClips =
            (
              (
                loadedModel
                  .animations ||
                []
              ) as THREE.AnimationClip[]
            ).map(
              (
                clip
              ) =>
                clip.clone()
            );

          // Resolve saved Character/Model mappings before loading legacy defaults.
          const externalLibrary = await loadAssignedCharacterAnimations(
            character.id, character.model!.id, character.model!.modelName,
            character.model!.filePath, loadedModel, character.sceneAnimationMapping,
          );

          if (cancelled) {
            return;
          }

          const prepared = await prepareSceneClips(
            loadedModel, embeddedClips, externalLibrary, character.model?.metadata?.animationMap, 'controlled',
          );
          if (cancelled) return;
          const clips = Array.from(prepared.clips.values());

          // ==================================================
          // CREATE MIXER + ACTION LOOKUP
          // ==================================================

          actionsRef
            .current
            .clear();

          mixerRef.current =
            null;

          setAnimations(
            clips.map(
              (
                clip
              ) =>
                clip.name
            )
          );

          if (
            clips.length >
            0
          ) {
            const mixer =
              new THREE
                .AnimationMixer(
                  loadedModel
                );

            for (
              const clip
              of clips
            ) {
              const action =
                mixer.clipAction(
                  clip
                );

              actionsRef
                .current
                .set(
                  clip.name.toLowerCase(),
                  action
                );
            }

            mixerRef.current =
              mixer;
          }

          // ==================================================
          // BUILD APP ANIMATION MAP
          // ==================================================

          animMapRef.current = prepared.map;
          if (!cancelled) releaseAvailability = reportCharacterAnimationAvailability(character.id, character.model!.filePath, [...new Set([...DETAILS_ANIMATION_ACTIONS, ...actionsRef.current.keys()])].filter(action => actionsRef.current.has(action.toLowerCase())));

          // ==================================================
          // DEBUG INFO
          // ==================================================

          if (
            externalLibrary
              .clips.length >
            0
          ) {
            console.debug(
              `[EcctrlCharacter] External animation library loaded for "${character.model!.modelName}"`,
              {
                externalClips:
                  externalLibrary
                    .clips
                    .map(
                      (
                        clip
                      ) =>
                        clip.name
                    ),

                allClips:
                  clips.map(
                    (
                      clip
                    ) =>
                      clip.name
                  ),
              }
            );
          }

          // Publish the complete Character unit only after its mixer, actions,
          // and semantic animation map are ready. This prevents a base-pose
          // model from entering the already-running Rapier Scene first.
          setModel(loadedModel);

        } catch (
          loadError
        ) {
          releaseMaterialAssignments?.();
          releaseMaterialAssignments = undefined;
          if (
            !cancelled
          ) {
            reportResourceIssue?.(character.model?.filePath ?? '', 'Could not load Character resources');
            console.error(
              '[EcctrlCharacter] Failed to load character:',
              loadError
            );

            setError(
              String(
                loadError
              )
            );
          }
        } finally {
          if (cancelled) releaseMaterialAssignments?.();
          if (
            !cancelled
          ) {
            setLoading(
              false
            );
          }
        }
      };

    loadModel();

    return () => {
      cancelled =
        true;
      releaseAvailability?.();
      releaseMaterialAssignments?.();

      mixerRef
        .current
        ?.stopAllAction();

      mixerRef.current =
        null;

      actionsRef
        .current
        .clear();

      animMapRef.current =
        null;
    };
  }, [
    character,
    isActive,
    reportResourceIssue,
  ]);

  return {
    model,
    loading,
    error,
    animations,

    mixerRef,
    actionsRef,
    animMapRef,
  };
}

// ========================================================
// KEYBOARD INPUT HOOK
// ========================================================

function useWASD(
  active: boolean
) {
  const keys =
    useRef({
      w: false,
      s: false,
      a: false,
      d: false,

      shift: false,

      space: false,
      spaceFired: false,
    });

  useEffect(() => {
    if (!active) {
      keys.current = {
        w: false,
        s: false,
        a: false,
        d: false,

        shift: false,

        space: false,
        spaceFired: false,
      };

      return;
    }

    const down =
      (
        e: KeyboardEvent
      ) => {
        if (
          e.target instanceof
            HTMLInputElement ||
          e.target instanceof
            HTMLTextAreaElement
        ) {
          return;
        }

        switch (
          e.key.toLowerCase()
        ) {
          case 'w':
          case 'arrowup':
            keys.current.w =
              true;
            e.preventDefault();
            break;

          case 's':
          case 'arrowdown':
            keys.current.s =
              true;
            e.preventDefault();
            break;

          case 'a':
          case 'arrowleft':
            keys.current.a =
              true;
            e.preventDefault();
            break;

          case 'd':
          case 'arrowright':
            keys.current.d =
              true;
            e.preventDefault();
            break;

          case 'shift':
            keys.current.shift =
              true;
            e.preventDefault();
            break;

          case ' ':
            if (
              !keys.current
                .space
            ) {
              keys.current.space =
                true;

              keys.current
                .spaceFired =
                false;
            }

            e.preventDefault();
            break;
        }
      };

    const up =
      (
        e: KeyboardEvent
      ) => {
        switch (
          e.key.toLowerCase()
        ) {
          case 'w':
          case 'arrowup':
            keys.current.w =
              false;
            e.preventDefault();
            break;

          case 's':
          case 'arrowdown':
            keys.current.s =
              false;
            e.preventDefault();
            break;

          case 'a':
          case 'arrowleft':
            keys.current.a =
              false;
            e.preventDefault();
            break;

          case 'd':
          case 'arrowright':
            keys.current.d =
              false;
            e.preventDefault();
            break;

          case 'shift':
            keys.current.shift =
              false;
            e.preventDefault();
            break;

          case ' ':
            keys.current.space =
              false;

            keys.current
              .spaceFired =
              false;

            e.preventDefault();
            break;
        }
      };

    window.addEventListener(
      'keydown',
      down
    );

    window.addEventListener(
      'keyup',
      up
    );

    return () => {
      window.removeEventListener(
        'keydown',
        down
      );

      window.removeEventListener(
        'keyup',
        up
      );
    };
  }, [
    active,
  ]);

  return keys;
}

// ========================================================
// COMPONENT
// ========================================================

export function EcctrlCharacter({
  physicsSettings,
  character: savedCharacter,

  runtimePosition,

  isControlled =
    false,

  isSelected =
    false,

  layerEnabled =
    true,

  onClick,

  onControlChange,

  cameraFollowRef,

  livePositionsRef,

  markerId,

  movementTargetPosition,
  cameraRelativeTargetMovement = false,
  navigationTargetMarkerId,
  canStartNavigationKick,
  onSimulationNavigationReady,
  simulationControlled = false,

  isActionTarget = false,

  onRuntimeSettled,
}: EcctrlCharacterProps) {
  const usesShape = savedCharacter.model?.metadata?.activeSource === 'shape';
  const character = useMemo(() => usesShape && savedCharacter.model ? { ...savedCharacter, model: resolveActiveModelGeometry(savedCharacter.model) } : savedCharacter, [savedCharacter, usesShape]);
  const shapeScale = Math.max(0.01, (Number(savedCharacter.model?.scale) || 1) * (Number(savedCharacter.scale) || 1));

  const physics = resolveCharacterPhysics(physicsSettings);
  const FLOAT_HEIGHT = physics.clearance;
  const GROUND_OFFSET = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS + FLOAT_HEIGHT;
  const ecctrlRef =
    useRef<EcctrlHandle>(
      null
    );

  const previousLayerEnabledRef =
    // Rapier bodies start enabled, even when the controller starts paused.
    useRef(true);
  const previousPhysicsBodyRef = useRef<EcctrlHandle['body'] | null>(null);
  const runtimePositionKey = `${runtimePosition[0]}:${runtimePosition[1]}:${runtimePosition[2]}`;
  const appliedRuntimePositionKeyRef = useRef(runtimePositionKey);
  const pendingRuntimePositionRef = useRef<{
    x: number;
    y: number;
    z: number;
  } | null>(null);

  useEffect(() => {
    if (appliedRuntimePositionKeyRef.current === runtimePositionKey) return;
    appliedRuntimePositionKeyRef.current = runtimePositionKey;
    pendingRuntimePositionRef.current = {
      x: runtimePosition[0],
      y: runtimePosition[1] + GROUND_OFFSET + 0.05,
      z: runtimePosition[2],
    };
  }, [runtimePositionKey, runtimePosition]);

  useBeforePhysicsStep(() => {
    const pending = pendingRuntimePositionRef.current;
    const body = ecctrlRef.current?.body;
    if (!pending || !body) return;
    pendingRuntimePositionRef.current = null;
    body.setTranslation(pending, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  });

  useEffect(() => () => {
    // Ecctrl exposes Rapier values through this handle. Clear it before a
    // removed body can be read by a later R3F frame.
    ecctrlRef.current = null;
  }, []);

  const targetForwardDirectionRef =
    useRef(new THREE.Vector3(0, 0, 1));
  const restingForwardDirectionRef = useRef(new THREE.Vector3(0, 0, 1));
  useEffect(() => {
    const yaw = (Number(character.rotation) || 0) * Math.PI / 180;
    restingForwardDirectionRef.current.set(Math.sin(yaw), 0, Math.cos(yaw));
  }, [character.rotation]);

  /**
   * Spawn above the resting body position and let gravity
   * settle the capsule.
   */
  const startY =
    runtimePosition[1] +
    GROUND_OFFSET +
    SPAWN_LIFT;

  const {
    model,
    loading,
    error,

    mixerRef,
    actionsRef,
    animMapRef,
  } =
    useCharacterModel(
      character,

      character.status ===
        'active' &&
        character.visible
    );


  useEffect(() => {
    if (character.status === 'active' && character.visible && character.model?.filePath && error == null) return;
    return reportCharacterAnimationAvailability(character.id, character.model?.filePath ?? '', []);
  }, [character.id, character.model?.filePath, character.status, character.visible, error]);

  const modelLoadEnabled = character.status === 'active' && Boolean(character.visible);

  // Readiness belongs to the specific model object, never a previous load.
  const [posedModel, setPosedModel] = useState<THREE.Group | null>(null);
  const characterVisualReady = usesShape || (!loading && model !== null && posedModel === model);
  // Loading a rig is not a safe fallback. Wait for its own first pose before
  // allowing gravity, controller input or live-position publication.
  const characterRuntimeReady = modelLoadEnabled && (
    characterVisualReady || !character.model?.filePath || error != null
  );
  const physicsEnabled = layerEnabled && characterRuntimeReady;
  const actionCollisionRef = useRef<ThreeDActionCollisionSampler | null>(null);
  const { rapier, world, rigidBodyStates } = useRapier();
  const footPhysics = useRef<{ body: RapierRigidBody; feet: ReturnType<typeof createCharacterFootColliders> } | null>(null);
  const managedBallHandle = useRef<number | undefined>(undefined);
  const [supportedRig, setSupportedRig] = useState<THREE.Object3D | null>(null);
  useLayoutEffect(() => () => {
    footPhysics.current?.feet.dispose();
    footPhysics.current = null;
    managedBallHandle.current = undefined;
  }, [model, world]);
  useFilterContactPair((a, b) => {
    // Keep the contact manifolds. Only the active scripted ball receives its impulse from the kick action.
    // All other ground, obstacle, and free-play ball contacts get the normal Rapier response.
    return footPhysics.current?.feet.contactSolverFlags(a, b, managedBallHandle.current) ?? null;
  });
  useEffect(() => {
    // A released/hidden/replaced runtime cannot resume a previous contact action.
    actionCollisionRef.current = null;
    return () => { actionCollisionRef.current = null; };
  }, [model, isControlled, layerEnabled, characterVisualReady, usesShape]);
  useSceneResourceStatus(Boolean(modelLoadEnabled && character.model?.filePath && !characterVisualReady && !error), error);


  const runtimeSettlementReportedRef = useRef(false);
  const runtimeSettlementKey = `${character.id}:${character.model?.filePath ?? 'fallback'}:${modelLoadEnabled}`;

  useEffect(() => {
    runtimeSettlementReportedRef.current = false;
  }, [runtimeSettlementKey]);

  useEffect(() => {
    const hasSafeFallback = !modelLoadEnabled || !character.model?.filePath || error != null;
    if ((!characterVisualReady && !hasSafeFallback) || runtimeSettlementReportedRef.current) return;
    runtimeSettlementReportedRef.current = true;
    onRuntimeSettled?.();
  }, [modelLoadEnabled, character.model?.filePath, error, characterVisualReady, onRuntimeSettled]);

  const syncCharacterPhysics = useCallback(() => {
    const ecctrl = ecctrlRef.current;
    if (!ecctrl?.body || !ecctrl.collider) return;
    if (previousLayerEnabledRef.current === physicsEnabled && previousPhysicsBodyRef.current === ecctrl.body) return;
    previousLayerEnabledRef.current = physicsEnabled;
    previousPhysicsBodyRef.current = ecctrl.body;

    if (physicsEnabled) {
      ecctrl.collider.setEnabled(true);
      ecctrl.body.setEnabled(true);
    } else {
      ecctrl.setMovement({ joystick: { x: 0, y: 0 }, run: false, jump: false });
      ecctrl.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      ecctrl.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      ecctrl.collider.setEnabled(false);
      ecctrl.body.setEnabled(false);
    }
  }, [error, physicsEnabled, loading, model]);
  useEffect(syncCharacterPhysics, [syncCharacterPhysics]);
  useBeforePhysicsStep(syncCharacterPhysics);

  const sharedHoverTitle = useSceneHoverTitle();
  const [
    hovered,
    setHovered,
  ] =
    useState(false);

  const [
    currentEmote,
    setCurrentEmote,
  ] =
    useState<
      string | null
    >(null);

  /**
   * Keep the setter available for future interaction logic.
   */
  void setCurrentEmote;

  const currentActionRef =
    useRef<
      THREE.AnimationAction | null
    >(null);
  const preparedKickRef = useRef<THREE.AnimationAction | null>(null);

  const lastClipNameRef =
    useRef<
      string | null
    >(null);

  /**
   * Semantic task animations temporarily own the mixer.
   *
   * Ecctrl still owns the physics body, but normal locomotion
   * animation changes are ignored until the task completes.
   */
  const taskLockedRef =
    useRef(false);

  const navigationGait = useRef<NavigationGait>(null);
  const { stepNavigation, kickSphere, approachBallHandle, readyKickClip } = useCharacterNavigation({ controller: ecctrlRef, gait: navigationGait, markerId, targetMarkerId: navigationTargetMarkerId, canStartKick: canStartNavigationKick, onReady: onSimulationNavigationReady, runSpeed: physics.runSpeed, controlled: isControlled || simulationControlled, enabled: layerEnabled && characterVisualReady, taskLocked: taskLockedRef, clearance: CAPSULE_RADIUS + 0.5 });
  const [isAutoWalking, setIsAutoWalking] = useState(false);
  useEffect(() => {
    const onStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ actorMarkerId?: string; phase?: string }>).detail;
      if (detail?.actorMarkerId === markerId) setIsAutoWalking(detail.phase === 'walking');
    };
    window.addEventListener(NAVIGATION_STATUS, onStatus);
    return () => window.removeEventListener(NAVIGATION_STATUS, onStatus);
  }, [markerId]);

  useCharacterTeleport({ markerId, targetMarkerId: navigationTargetMarkerId, controlled: isControlled, enabled: layerEnabled && characterVisualReady, taskLocked: taskLockedRef, controller: ecctrlRef, radius: CAPSULE_RADIUS, halfHeight: CAPSULE_HALF_HEIGHT, floatHeight: FLOAT_HEIGHT });

  const activeTaskRef =
    useRef<string | null>(null);

  const lastLocomotionStateRef =
    useRef<EcctrlAnimationState>('IDLE');

  const finishedListenerRef =
    useRef<((event: any) => void) | null>(null);

  const taskCleanupTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const taskFacingYawRef =
    useRef<number | null>(null);

  const taskFacingQuaternionRef =
    useRef(new THREE.Quaternion());

  const taskOrientationTransitionRef =
    useRef<{
      from: THREE.Quaternion;
      to: THREE.Quaternion;
      elapsed: number;
      duration: number;
    } | null>(null);

  /**
   * Limit React position updates while keeping interaction-range UI
   * responsive during controlled movement.
   */
  const lastControlPositionReportAtRef =
    useRef(0);

  const reportControlledPosition =
    useCallback(
      (position: { x: number; y: number; z: number }) => {
        if (
          !onControlChange
          || !Number.isFinite(position.x)
          || !Number.isFinite(position.y)
          || !Number.isFinite(position.z)
        ) {
          return;
        }

        const now = Date.now();

        if (
          now - lastControlPositionReportAtRef.current < 100
        ) {
          return;
        }

        lastControlPositionReportAtRef.current = now;
        const quaternion = ecctrlRef.current?.currQuat;
        const yaw = quaternion
          ? Math.atan2(2 * (quaternion.w * quaternion.y + quaternion.x * quaternion.z),
            1 - 2 * (quaternion.y * quaternion.y + quaternion.x * quaternion.x)) * 180 / Math.PI
          : undefined;
        onControlChange({
          x: position.x,
          y: position.y,
          z: position.z,
          ...(Number.isFinite(yaw) ? { rotation: yaw } : {}),
        });
      },
      [onControlChange]
    );

  const keys =
    useWASD(
      isControlled
    );

  // ======================================================
  // PLAY ANIMATION
  // ======================================================

  const playAnimation =
    useCallback(
      (
        state:
          EcctrlAnimationState,
        force = false
      ) => {
        if (
          taskLockedRef.current &&
          !force
        ) {
          return;
        }

        const mixer =
          mixerRef.current;

        const actions =
          actionsRef.current;

        if (
          !mixer ||
          actions.size ===
            0
        ) {
          return;
        }

        if (animMapRef.current?.blockedActions?.has(state.toLowerCase())) return;

        let action:
          THREE.AnimationAction
          | undefined;

        /**
         * Resolve the logical Ecctrl state through the App's
         * existing animation map.
         *
         * Example:
         *
         * IDLE → idle
         * WALK → walk
         * RUN  → run
         */
        const mappedClipName =
          animMapRef
            .current
            ?.resolve(
              state.toLowerCase()
            ) ??
          null;

        if (
          mappedClipName
        ) {
          action =
            actions.get(
              mappedClipName.toLowerCase()
            );
        } else if (
          state ===
            'IDLE' &&
          actions.size >
            0
        ) {
          /**
           * Existing fallback:
           * use the first available action.
           */
          action =
            actions
              .values()
              .next()
              .value;
        }

        if (!action) {
          return;
        }
        preparedKickRef.current = null;

        const clipName =
          action
            .getClip()
            .name;

        /**
         * Clip names survive model replacement; action identity does not.
         * Only skip an action that is actually running on this mixer.
         */
        if (!force && currentActionRef.current === action && action.isRunning()) {
          return;
        }

        action
          .reset()
          .setEffectiveTimeScale(
            character
              .animationSpeed ||
              1
          )
          .play();

        /**
         * Crossfade from the previous animation.
         */
        if (
          currentActionRef.current
          && currentActionRef.current !== action
          && currentActionRef.current.getMixer() === mixer
        ) {
          currentActionRef
            .current
            .crossFadeTo(
              action,
              CROSSFADE_DURATION,
              false
            );
        }

        currentActionRef.current =
          action;

        lastClipNameRef.current =
          clipName;
      },
      [
        character.animationSpeed,
        mixerRef,
        actionsRef,
        animMapRef,
      ]
    );

  const prepareKickPose = useCallback((clipName: string) => {
    const mixer = mixerRef.current;
    const pose = actionsRef.current.get(clipName.toLowerCase());
    if (!mixer || !pose || pose.getMixer() !== mixer
      || (preparedKickRef.current === pose && currentActionRef.current === pose)) return;

    // Hold the opening pose without starting the semantic action or its contact sampler.
    pose.reset().setLoop(THREE.LoopOnce, 1).setEffectiveTimeScale(0).play();
    const previous = currentActionRef.current;
    if (previous && previous !== pose && previous.getMixer() === mixer) {
      previous.crossFadeTo(pose, CROSSFADE_DURATION, false);
    }
    preparedKickRef.current = pose;
    currentActionRef.current = pose;
    lastClipNameRef.current = pose.getClip().name;
  }, [actionsRef, mixerRef]);

  // ======================================================
  // ECCTRL ANIMATION CHANGE
  // ======================================================

  const handleAnimChange =
    useCallback(
      (
        state:
          EcctrlAnimationState
      ) => {
        // Let the last stride blend directly into the kick. A queued kick's
        // opening pose is managed by the same mixer until the slot becomes free.
        if (state === 'IDLE' && navigationGait.current === 'KICK_STANCE') return;
        /**
         * Always remember Ecctrl's most recent locomotion state.
         * While a semantic task is active we intentionally do not
         * let that state replace the task animation.
         */
        lastLocomotionStateRef.current =
          state;

        if (taskLockedRef.current) {
          return;
        }

        playAnimation(
          state
        );
      },
      [
        playAnimation,
      ]
    );

  /**
   * Start and evaluate idle before exposing a newly loaded visual.
   * Keep initialization in the existing action path; it dispatches no world action.
   */
  useLayoutEffect(() => {
    if (!model || loading) return;
    playAnimation('IDLE');
    const mixer = mixerRef.current;
    const action = currentActionRef.current;
    if (!animMapRef.current?.blockedActions?.has('idle') && actionsRef.current.size > 0 && (!mixer || action?.getMixer() !== mixer || !action.isRunning())) return;
    // play() schedules an action; update(0) actually applies its starting pose.
    mixer?.update(0);
    model.updateMatrixWorld(true);
    setPosedModel(model);
  }, [model, loading, playAnimation, mixerRef, actionsRef]);

  // ======================================================
  // SEMANTIC TASK ACTIONS
  // ======================================================

  const playTaskAction =
    useCallback(
      (taskName: string, target?: unknown) => {
        if (usesShape) return false;
        const mixer =
          mixerRef.current;

        const actions =
          actionsRef.current;

        if (
          !mixer ||
          actions.size === 0 ||
          taskLockedRef.current
        ) {
          return false;
        }

        /**
         * External Farmer clips are normalized, so semantic task
         * names such as "watering" and "pickFruit" can be
         * matched directly and case-insensitively.
         */
        const taskAction =
          actions.get(
            taskName.toLowerCase()
          );

        if (!taskAction) {
          console.warn(
            `[EcctrlCharacter] Task animation "${taskName}" is not available for ${character.name}.`
          );

          return false;
        }

        const collisionRequest = target && typeof target === 'object' && 'collisionRequest' in target
          ? target.collisionRequest : undefined;
        let collisionSampler: ThreeDActionCollisionSampler | null = null;
        if (collisionRequest !== undefined) {
          if (!validSoccerKickRequest(collisionRequest) || collisionRequest.timing !== 'contact'
            || collisionRequest.characterId !== character.id || collisionRequest.characterMarkerId !== markerId
            || usesShape || !markerId || (!isControlled && !simulationControlled) || !layerEnabled || !characterVisualReady || !model) return false;
          collisionSampler = createActionCollisionSampler({
            model, clip: taskAction, pointIds: collisionRequest.pointIds!,
            context: { requestId: collisionRequest.requestId, projectId: collisionRequest.projectId,
              actorMarkerId: markerId, targetMarkerId: collisionRequest.ballMarkerId, action: taskName },
          });
          if (!collisionSampler) {
            window.dispatchEvent(new CustomEvent(THREED_SOCCER_KICK_REJECT_EVENT,
              { detail: { requestId: collisionRequest.requestId, reason: 'collision-unavailable' } }));
            return false;
          }
        }

        const kickRequest = validSoccerKickRequest(collisionRequest) ? collisionRequest : null;
        const kickFade = kickRequest?.fromKickApproach ? 0.12 : CROSSFADE_DURATION;
        const resumeLocomotion = () => {
          if (kickRequest?.finishInIdle) lastLocomotionStateRef.current = 'IDLE';
          playAnimation(lastLocomotionStateRef.current, true);
        };

        taskFacingYawRef.current = null;
        taskOrientationTransitionRef.current = null;

        let farmBotOriginalQuaternion: THREE.Quaternion | null = null;
        let farmBotTurnDelta = 0;

        if (
          target &&
          typeof target === 'object' &&
          'position' in target &&
          target.position != null
        ) {
          if (
            !('position' in target) ||
            !target.position ||
            typeof target.position !== 'object' ||
            !('x' in target.position) ||
            !('y' in target.position) ||
            !('z' in target.position) ||
            !ecctrlRef.current
          ) {
            return false;
          }

          try {
            const sphere = collisionSampler && validSoccerKickRequest(collisionRequest) && collisionRequest.fromKickApproach
              ? kickSphere(collisionRequest.ballMarkerId) : undefined;
            const contactCenter = sphere?.translation();
            const approach = planThreeDInteractionApproach({
              characterPosition: {
                x: ecctrlRef.current.currPos.x,
                y: ecctrlRef.current.currPos.y,
                z: ecctrlRef.current.currPos.z,
              },
              targetPosition: contactCenter ?? {
                x: Number(target.position.x),
                y: Number(target.position.y),
                z: Number(target.position.z),
              },
            });

            // Soccer range was checked by the Scene against this live ball position.
            if (!approach.arrived && !('soccerKickRequest' in target && target.soccerKickRequest === true)) {
              return false;
            }

            const currentQuaternion = ecctrlRef.current.currQuat.clone();
            const originalForward = new THREE.Vector3(0, 0, 1)
              .applyQuaternion(currentQuaternion);
            const originalYaw = Math.atan2(
              originalForward.x,
              originalForward.z
            );
            const controller = ecctrlRef.current;
            const bodyObject = controller.body && rigidBodyStates.get(controller.body.handle)?.object;
            const boots = footPhysics.current?.feet.colliders;
            const strikeYaw = bodyObject && model && boots && sphere && contactCenter && collisionSampler
              ? mappedKickFacing({ model, bodyObject, boots, clip: taskAction.getClip(), pointIds: collisionSampler.pointIds,
                actor: controller.body.translation(), ball: contactCenter, radius: sphere.radius(),
                groundY: controller.isOnGround ? controller.standPoint.y : undefined,
                blendSeconds: kickFade * (character.animationSpeed || 1) }) : undefined;
            let facingYaw = strikeYaw ?? approach.facingYaw;
            const foot = strikeYaw === undefined && contactCenter && collisionSampler?.strikingFootPosition();
            if (foot && approach.distanceToTarget > 0) {
              // Bone-only rigs retain their measured stance when no fitted swing is available.
              const origin = ecctrlRef.current.currPos;
              const lateral = (foot.x - origin.x) * Math.cos(originalYaw)
                - (foot.z - origin.z) * Math.sin(originalYaw);
              facingYaw -= Math.asin(THREE.MathUtils.clamp(lateral / approach.distanceToTarget, -0.7, 0.7));
            }
            farmBotTurnDelta = Math.atan2(
              Math.sin(facingYaw - originalYaw),
              Math.cos(facingYaw - originalYaw)
            );

            if (
              contactCenter || Math.abs(farmBotTurnDelta) > THREED_INTERACTION_FACING_TOLERANCE
            ) {
              if (!contactCenter) farmBotOriginalQuaternion = currentQuaternion;
              taskFacingYawRef.current = facingYaw;
              taskFacingQuaternionRef.current.setFromAxisAngle(
                new THREE.Vector3(0, 1, 0),
                facingYaw
              );
            }
          } catch {
            return false;
          }
        }

        if (taskCleanupTimerRef.current) {
          clearTimeout(
            taskCleanupTimerRef.current
          );

          taskCleanupTimerRef.current =
            null;
        }

        if (finishedListenerRef.current) {
          mixer.removeEventListener(
            'finished',
            finishedListenerRef.current as any
          );

          finishedListenerRef.current =
            null;
        }

        const originalQuaternion = farmBotOriginalQuaternion;
        const turnAmount = Math.abs(farmBotTurnDelta);
        const outboundTurnAction = actions.get(
          farmBotTurnDelta >= 0 ? 'turnright' : 'turnleft'
        );

        if (
          originalQuaternion &&
          outboundTurnAction
        ) {
          const targetQuaternion = taskFacingQuaternionRef.current.clone();
          const turnDuration = THREE.MathUtils.clamp(
            0.3 + turnAmount * 0.3,
            0.35,
            1.1
          );

          const crossFadeTo = (
            action: THREE.AnimationAction,
            effectiveTimeScale: number,
            playInReverse = false
          ) => {
            action.enabled = true;
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
            action.reset();
            action.setEffectiveTimeScale(effectiveTimeScale);
            if (playInReverse) {
              action.time = action.getClip().duration;
            }
            action.play();
            if (currentActionRef.current && currentActionRef.current !== action) {
              currentActionRef.current.crossFadeTo(
                action,
                Math.min(CROSSFADE_DURATION, turnDuration / 2),
                false
              );
            }
            currentActionRef.current = action;
            lastClipNameRef.current = action.getClip().name;
          };

          const listenFor = (
            action: THREE.AnimationAction,
            onFinished: () => void
          ) => {
            const listener = (event: any) => {
              if (event.action !== action) return;
              mixer.removeEventListener('finished', listener as any);
              if (finishedListenerRef.current === listener) {
                finishedListenerRef.current = null;
              }
              onFinished();
            };
            finishedListenerRef.current = listener;
            mixer.addEventListener('finished', listener as any);
          };

          const finishSequence = () => {
            actionCollisionRef.current = null;
            activeTaskRef.current = null;
            taskFacingYawRef.current = null;
            taskOrientationTransitionRef.current = null;
            taskLockedRef.current = false;
            lastClipNameRef.current = null;
            resumeLocomotion();
            window.dispatchEvent(
              new CustomEvent('garden-character-action-complete', {
                detail: {
                  characterId: character.id,
                  characterName: character.name,
                  action: taskName,
                  target: target ?? null,
                },
              })
            );
            taskCleanupTimerRef.current = setTimeout(() => {
              outboundTurnAction.stop();
              outboundTurnAction.enabled = false;
              taskAction.stop();
              taskAction.enabled = false;
              taskCleanupTimerRef.current = null;
            }, CROSSFADE_DURATION * 1000 + 40);
          };

          const startReturnTurn = () => {
            actionCollisionRef.current = null;
            taskFacingQuaternionRef.current.copy(originalQuaternion);
            taskOrientationTransitionRef.current = {
              from: targetQuaternion.clone(),
              to: originalQuaternion.clone(),
              elapsed: 0,
              duration: turnDuration,
            };
            crossFadeTo(
              outboundTurnAction,
              -(outboundTurnAction.getClip().duration / turnDuration),
              true
            );
            listenFor(outboundTurnAction, finishSequence);
          };

          const startTask = () => {
            taskOrientationTransitionRef.current = null;
            taskFacingQuaternionRef.current.copy(targetQuaternion);
            crossFadeTo(taskAction, character.animationSpeed || 1);
            actionCollisionRef.current = collisionSampler;
            listenFor(taskAction, startReturnTurn);
          };

          taskLockedRef.current = true;
          activeTaskRef.current = taskName;
          taskFacingQuaternionRef.current.copy(originalQuaternion);
          taskOrientationTransitionRef.current = {
            from: originalQuaternion.clone(),
            to: targetQuaternion.clone(),
            elapsed: 0,
            duration: turnDuration,
          };
          crossFadeTo(
            outboundTurnAction,
            outboundTurnAction.getClip().duration / turnDuration
          );
          listenFor(outboundTurnAction, startTask);

          console.info(
            `[EcctrlCharacter] Turning toward FarmBot before task action "${taskName}" for ${character.name}.`
          );

          return true;
        }

        taskLockedRef.current =
          true;

        activeTaskRef.current =
          taskName;

        taskAction.enabled =
          true;

        taskAction.setLoop(
          THREE.LoopOnce,
          1
        );

        taskAction.clampWhenFinished =
          true;

        const fromPreparedPose = kickRequest?.fromKickApproach && preparedKickRef.current === taskAction
          && currentActionRef.current === taskAction;
        preparedKickRef.current = null;
        // Keep the running blend weights if this kick was held at its first frame.
        if (!fromPreparedPose) taskAction.reset();
        taskAction.setEffectiveTimeScale(character.animationSpeed || 1).play();

        if (
          currentActionRef.current &&
          currentActionRef.current !==
            taskAction
        ) {
          currentActionRef.current
            .crossFadeTo(
              taskAction,
              kickFade,
              false
            );
        }

        currentActionRef.current =
          taskAction;
        actionCollisionRef.current = collisionSampler;

        lastClipNameRef.current =
          taskAction.getClip().name;

        const handleFinished =
          (event: any) => {
            if (
              event.action !==
              taskAction
            ) {
              return;
            }

            mixer.removeEventListener(
              'finished',
              handleFinished as any
            );
            actionCollisionRef.current = null;

            if (
              finishedListenerRef.current ===
              handleFinished
            ) {
              finishedListenerRef.current =
                null;
            }

            activeTaskRef.current =
              null;

            taskFacingYawRef.current =
              null;

            /**
             * Unlock first, then start the current Ecctrl locomotion
             * animation underneath the task's final held pose. This
             * is the same ordering that prevents a one-frame FBX
             * bind/T-pose flash in GardenCharacter.
             */
            taskLockedRef.current =
              false;

            lastClipNameRef.current =
              null;

            resumeLocomotion();

            // Report the completed semantic action back to the page-level world-action layer.
            window.dispatchEvent(
              new CustomEvent('garden-character-action-complete', {
                detail: {
                  characterId: character.id,
                  characterName: character.name,
                  action: taskName,
                  target: target ?? null,
                },
              })
            );

            /**
             * Do not stop the completed task until the locomotion
             * crossfade has had time to take over completely.
             */
            taskCleanupTimerRef.current =
              setTimeout(
                () => {
                  taskAction.stop();
                  taskAction.enabled =
                    false;

                  taskCleanupTimerRef.current =
                    null;
                },
                CROSSFADE_DURATION *
                  1000 +
                  40
              );
          };

        finishedListenerRef.current =
          handleFinished;

        mixer.addEventListener(
          'finished',
          handleFinished as any
        );

        console.info(
          `[EcctrlCharacter] Playing task action "${taskName}" for ${character.name}.`
        );

        return true;
      },
      [
        actionsRef,
        character.id,
        character.animationSpeed,
        character.name,
        kickSphere,
        rigidBodyStates,
        mixerRef,
        playAnimation,
        markerId,
        model,
        isControlled,
        simulationControlled,
        layerEnabled,
        characterVisualReady,
        usesShape,
      ]
    );

  // ======================================================
  // DETAILS CARD ACTION EVENT
  // ======================================================

  const taskRequestRef = useRef<SoccerKickRequest | null>(null);
  useEffect(() => {
    const handleCharacterAction =
      (event: Event) => {
        const customEvent =
          event as CustomEvent<{
            characterId?: number;
            markerId?: string;
            action?: string;
            target?: unknown;
          }>;

        if (
          Number(
            customEvent.detail
              ?.characterId
          ) !== character.id
        ) {
          return;
        }

        if (customEvent.detail?.markerId && customEvent.detail.markerId !== markerId) return;

        const action =
          customEvent.detail
            ?.action;

        if (!action) {
          return;
        }

        const started = playTaskAction(action, customEvent.detail?.target);
        const target = customEvent.detail?.target;
        if (started) {
          const request = target && typeof target === 'object' && 'collisionRequest' in target ? target.collisionRequest : null;
          taskRequestRef.current = validSoccerKickRequest(request) ? request : null;
        }
        if (!started && target && typeof target === 'object'
          && 'soccerKickRequest' in target && target.soccerKickRequest === true
          && 'actionRequestId' in target && typeof target.actionRequestId === 'string') {
          window.dispatchEvent(new CustomEvent(THREED_SOCCER_KICK_REJECT_EVENT,
            { detail: { requestId: target.actionRequestId } }));
        }
      };

    const cancelCharacterAction = (event: Event) => {
      const request = (event as CustomEvent<SoccerKickCancel>).detail, current = taskRequestRef.current;
      if (!current || !request || request.requestId !== current.requestId || request.projectId !== current.projectId
        || request.characterMarkerId !== markerId || request.characterMarkerId !== current.characterMarkerId
        || request.ballMarkerId !== current.ballMarkerId) return;
      taskRequestRef.current = null;
      actionCollisionRef.current = null;
      if (finishedListenerRef.current) mixerRef.current?.removeEventListener('finished', finishedListenerRef.current as any);
      finishedListenerRef.current = null;
      if (taskCleanupTimerRef.current) clearTimeout(taskCleanupTimerRef.current);
      taskCleanupTimerRef.current = null;
      // Cancellation belongs to this action owner; no completion or world Action is fabricated.
      currentActionRef.current?.stop();
      activeTaskRef.current = null;
      taskFacingYawRef.current = null;
      taskOrientationTransitionRef.current = null;
      taskLockedRef.current = false;
      lastClipNameRef.current = null;
      if (current.finishInIdle) lastLocomotionStateRef.current = 'IDLE';
      playAnimation(lastLocomotionStateRef.current, true);
    };
    window.addEventListener(THREED_CHARACTER_ACTION_CANCEL_EVENT, cancelCharacterAction);

    window.addEventListener(
      'garden-character-action',
      handleCharacterAction
    );

    return () => {
      taskRequestRef.current = null;
      window.removeEventListener(THREED_CHARACTER_ACTION_CANCEL_EVENT, cancelCharacterAction);
      actionCollisionRef.current = null;
      window.removeEventListener(
        'garden-character-action',
        handleCharacterAction
      );

      const mixer =
        mixerRef.current;

      if (
        mixer &&
        finishedListenerRef.current
      ) {
        mixer.removeEventListener(
          'finished',
          finishedListenerRef.current as any
        );
      }

      finishedListenerRef.current =
        null;

      if (taskCleanupTimerRef.current) {
        clearTimeout(
          taskCleanupTimerRef.current
        );

        taskCleanupTimerRef.current =
          null;
      }

      taskLockedRef.current =
        false;

      activeTaskRef.current =
        null;

      taskFacingYawRef.current =
        null;

      taskOrientationTransitionRef.current =
        null;
    };
  }, [
    character.id,
    mixerRef,
    playTaskAction,
    playAnimation,
    markerId,
  ]);

  // ======================================================
  // CONTROLLED MOVEMENT
  // ======================================================

  useFrame((_, delta) => {
    const ec = ecctrlRef.current;
    // Do not call Rapier's isValid() from every R3F frame. Depending on frame
    // ordering, that query can overlap the active physics step and trigger the
    // same WASM borrow error it is intended to prevent. The unmount cleanup
    // above clears stale handles; this callback only needs the null boundary.
    if (!ec?.body || !physicsEnabled) {
      return;
    }

    const position = ec.currPos;
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y) || !Number.isFinite(position.z)) return;

    // The next Scenario group needs the physics position before it takes control.
    // Keep idle Characters in the Scene registry without reporting a placement edit.
    if (livePositionsRef && markerId) {
      const previous = livePositionsRef.current.get(markerId);
      if (!previous || previous.x !== position.x || previous.y !== position.y || previous.z !== position.z) {
        livePositionsRef.current.set(markerId, { x: position.x, y: position.y, z: position.z });
      }
    }

    // Ecctrl retains its previous input heading while idle. Keep released
    // Characters at their live facing, and honor explicit saved-facing edits.
    if (isControlled || simulationControlled) {
      restingForwardDirectionRef.current.set(0, 0, 1).applyQuaternion(ec.currQuat);
      restingForwardDirectionRef.current.y = 0;
      restingForwardDirectionRef.current.normalize();
    }
    ec.setLockForward(!isControlled && !simulationControlled && !taskLockedRef.current);
    if (!isControlled && !simulationControlled && !taskLockedRef.current) ec.setForwardDir(restingForwardDirectionRef.current);

    const navigationKeys = keys.current;
    const manualInput = navigationKeys.w || navigationKeys.a || navigationKeys.s || navigationKeys.d || navigationKeys.space || navigationKeys.shift;
    const wasNavigating = navigationGait.current !== null;
    const navigationDirection = stepNavigation(ec.currPos, manualInput);
    if (!taskLockedRef.current) {
      const gait = navigationGait.current;
      if (gait === 'KICK_STANCE' && ec.isOnGround && readyKickClip.current) {
        prepareKickPose(readyKickClip.current);
      } else if (preparedKickRef.current && (gait === 'WALK' || gait === 'RUN') && ec.isOnGround) {
        handleAnimChange(gait);
      } else if ((wasNavigating || preparedKickRef.current) && !gait && !manualInput) {
        lastLocomotionStateRef.current = 'IDLE';
        playAnimation('IDLE');
      }
    }
    if (navigationDirection) {
      ec.setForwardDir(targetForwardDirectionRef.current.set(navigationDirection.x, 0, navigationDirection.z));
    }
    if (!navigationDirection && isControlled && movementTargetPosition && !cameraRelativeTargetMovement) {
      const position = ec.currPos;
      const navigation = planThreeDTargetRelativeNavigation({
        characterPosition: position,
        targetPosition: movementTargetPosition,
      });
      if (navigation.hasDirection) {
        ec.setForwardDir(targetForwardDirectionRef.current.set(
          navigation.forwardDirection.x,
          navigation.forwardDirection.y,
          navigation.forwardDirection.z,
        ));
      }
    }

    /**
     * Keep the physics body stationary while a semantic task
     * animation is playing. The camera/live-position bookkeeping
     * below still runs normally.
     */
    if (taskLockedRef.current) {
      ec.setMovement({
        joystick: {
          x: 0,
          y: 0,
        },
        run: false,
        jump: false,
      });

      if (taskFacingYawRef.current !== null) {
        const transition = taskOrientationTransitionRef.current;
        const facing = taskFacingQuaternionRef.current;

        if (transition) {
          transition.elapsed = Math.min(
            transition.elapsed + delta,
            transition.duration
          );
          const progress = transition.duration > 0
            ? transition.elapsed / transition.duration
            : 1;
          const easedProgress = progress * progress * (3 - 2 * progress);
          facing.slerpQuaternions(
            transition.from,
            transition.to,
            easedProgress
          );
          if (progress >= 1) {
            taskOrientationTransitionRef.current = null;
          }
        }

        ec.body.setRotation(
          {
            x: facing.x,
            y: facing.y,
            z: facing.z,
            w: facing.w,
          },
          true
        );
        ec.body.setAngvel(
          { x: 0, y: 0, z: 0 },
          true
        );
      }

      if (isControlled && cameraFollowRef) {
        cameraFollowRef.current =
          new THREE.Vector3(
            position.x,
            position.y,
            position.z
          );
      }

      reportControlledPosition(position);

      return;
    }

    if (!isControlled && !simulationControlled) {
      return;
    }

    const k =
      keys.current;

    const joystickX =
      (
        k.d
          ? 1
          : 0
      ) +
      (
        k.a
          ? -1
          : 0
      );

    const joystickY =
      (
        k.w
          ? 1
          : 0
      ) +
      (
        k.s
          ? -1
          : 0
      );

    const jump =
      k.space &&
      !k.spaceFired;

    if (jump) {
      k.spaceFired =
        true;
    }

    ec.setMovement({
      joystick: {
        x: navigationDirection ? 0 : joystickX,
        y: navigationDirection ? 1 : joystickY,
      },

      run:
        navigationDirection ? navigationDirection.run === true : k.shift,

      jump: navigationDirection ? false : jump,
    });

    /**
     * Camera follow.
     */
    if (
      isControlled && cameraFollowRef
    ) {
      cameraFollowRef.current =
        new THREE.Vector3(
          position.x,
          position.y,
          position.z
        );
    }

    reportControlledPosition(position);
  });

  // Evaluate the rig on the physics clock, including when several solver steps fit in one render.
  useBeforePhysicsStep(() => {
    if (usesShape || !physicsEnabled || !model || !characterVisualReady) return;
    const ec = ecctrlRef.current;
    if (!ec?.body || !ec.collider) return;
    if (footPhysics.current?.body !== ec.body) {
      const bodyObject = rigidBodyStates.get(ec.body.handle)?.object;
      if (!bodyObject) return;
      footPhysics.current?.feet.dispose();
      const feet = createCharacterFootColliders(model, bodyObject, ec.body, world, rapier, ec.collider);
      footPhysics.current = { body: ec.body, feet };
      setSupportedRig(feet.supportsBody ? model : null);
    }
    const { feet } = footPhysics.current;
    const sampler = actionCollisionRef.current, mixer = mixerRef.current;
    const request = (isControlled || simulationControlled) && sampler && taskLockedRef.current ? taskRequestRef.current : null;
    managedBallHandle.current = request ? kickSphere(request.ballMarkerId)?.handle : approachBallHandle();
    if (mixer && sampler && (isControlled || simulationControlled) && taskLockedRef.current) {
      advanceContactAnimation(mixer, sampler, world.timestep, sample => {
        recordKickFootPose(sample, feet.pose(sample.pointId));
        window.dispatchEvent(new CustomEvent(THREED_ACTION_COLLISION_SAMPLE_EVENT, { detail: sample }));
      }, feet);
    } else {
      feet.restorePose();
      mixer?.update(world.timestep);
      feet.constrainPose();
    }
    feet.update(ec.isOnGround);
  });

  // ======================================================
  // CONTROL STATE POSITION SYNC
  // ======================================================

  useEffect(() => {
    if (
      isControlled &&
      physicsEnabled &&
      onControlChange &&
      ecctrlRef.current
    ) {
      const position = ecctrlRef.current.body?.translation();
      if (!position || ![position.x, position.y, position.z].every(Number.isFinite)) return;

      onControlChange({
        x: position.x,
        y: position.y,
        z: position.z,
      });
    }
  }, [
    isControlled,
    physicsEnabled,
    onControlChange,
  ]);

  // ======================================================
  // CLICK
  // ======================================================

  const handleClick =
    useCallback(
      (
        event: any
      ) => {
        if (!layerEnabled) {
          return;
        }

        event.stopPropagation();

        if (
          isControlled &&
          physicsEnabled &&
          onControlChange &&
          ecctrlRef.current
        ) {
          const position = ecctrlRef.current.body?.translation();
          if (position && [position.x, position.y, position.z].every(Number.isFinite)) onControlChange({
            x: position.x,
            y: position.y,
            z: position.z,
          });
        }

        if (
          onClick
        ) {
          onClick();
        }
      },
      [
        onClick,
        isControlled,
        onControlChange,
        layerEnabled,
        physicsEnabled,
      ]
    );

  const handleEnter =
    useCallback(
      () => {
        if (layerEnabled) {
          setHovered(true);
        }
      },
      [layerEnabled]
    );

  const handleLeave =
    useCallback(
      () =>
        setHovered(
          false
        ),
      []
    );

  // ======================================================
  // OVERLAYS
  // ======================================================

  const overlays = layerEnabled ? (
    <>
      {currentEmote && (
        <Html
          position={[
            0,
            2.0,
            0,
          ]}
          center
          transform
          occlude
          distanceFactor={
            1
          }
          zIndexRange={[
            10,
            20,
          ]}
        >
          <div
            style={{
              fontSize:
                22,

              pointerEvents:
                'none',

              userSelect:
                'none',
            }}
            className="
              bg-white
              dark:bg-gray-800
              rounded-full
              px-3
              py-2
              shadow-lg
            "
          >
            {
              currentEmote ===
              'happy'
                ? '😊'

                : currentEmote ===
                  'sad'
                ? '😢'

                : currentEmote ===
                  'surprised'
                ? '😲'

                : currentEmote ===
                  'angry'
                ? '😠'

                : currentEmote ===
                  'wave'
                ? '👋'

                : currentEmote ===
                  'dance'
                ? '💃'

                : currentEmote ===
                  'sleep'
                ? '😴'

                : ''
            }
          </div>
        </Html>
      )}

      {hovered &&
        !sharedHoverTitle &&
        !isControlled && (
          <Html
            position={[
              0,
              1.2,
              0,
            ]}
            center
            style={{ pointerEvents: 'none' }}
            zIndexRange={[10, 0]}
          >
            <div
              className="threed-hover-title"
            >
              {
                character.name
              }
            </div>
          </Html>
        )}

      {(isControlled ||
        isSelected) && (
        <FadingRing
          position={[
            0,
            -GROUND_OFFSET + 0.025,
            0,
          ]}
          innerRadius={
            0.7
          }
          outerRadius={
            1.15
          }
          key={isControlled ? 'controlled' : 'selected'}
          fadeDelay={isControlled ? 2 : 4}
          duration={0.3}
          alwaysVisible
        />
      )}
    </>
  ) : null;

  // ======================================================
  // POSITION
  // ======================================================

  const position:
    [
      number,
      number,
      number,
    ] = [
      runtimePosition[0],

      startY,

      runtimePosition[2],
    ];

  // ======================================================
  // FALLBACK CHARACTER
  // ======================================================

  if (!usesShape && (
    !character.model
      ?.filePath ||
    error ||
    (
      !model &&
      !loading
    )
  )) {
    const colorMap:
      Record<
        string,
        string
      > = {
        animal:
          '#D2691E',

        bird:
          '#87CEEB',

        insect:
          '#32CD32',

        mythical:
          '#9370DB',

        human:
          '#FFB6C1',

        robot:
          '#A9A9A9',

        decoration:
          '#FFD700',
      };

    return (
      <Ecctrl
      mass={physics.mass}
      jumpVel={physics.jumpSpeed}
        ref={
          ecctrlRef
        }
        rotation={[0, (Number(character.rotation) || 0) * Math.PI / 180, 0]}
        position={
          position
        }
        floatHeight={
          0.3
        }
        maxWalkVel={
          2
        }
        decDeltaTime={
          0.5
        }
        slideGripFactor={
          1
        }
        useCustomForward={
          !isControlled || (movementTargetPosition != null && !cameraRelativeTargetMovement) || isAutoWalking
        }
        enable={physicsEnabled}
      >
        <mesh
          visible={layerEnabled}
          castShadow
          receiveShadow
          position={[
            0,
            0.45,
            0,
          ]}
          onClick={
            handleClick
          }
          onPointerEnter={
            handleEnter
          }
          onPointerLeave={
            handleLeave
          }
        >
          <cylinderGeometry
            args={[
              0.3,
              0.42,
              0.9,
              10,
            ]}
          />

          <meshStandardMaterial
            color={
              colorMap[
                character
                  .type
              ] ||
              '#FF69B4'
            }
          />
        </mesh>

        {overlays}
        {layerEnabled && isActionTarget && (
          <PulseRing
            position={[0, -GROUND_OFFSET + 0.025, 0]}
            color="#10b981"
            size={0.85}
          />
        )}
      </Ecctrl>
    );
  }

  // ======================================================
  // REAL CHARACTER
  // ======================================================

  return (
    <Ecctrl
      mass={physics.mass}
      jumpVel={physics.jumpSpeed}
      springK={model && supportedRig === model ? 0 : undefined}
      dampingC={model && supportedRig === model ? 0 : undefined}
      applyCounterMass={!(model && supportedRig === model)}
      ref={
        ecctrlRef
      }
      rotation={[0, (Number(character.rotation) || 0) * Math.PI / 180, 0]}
      position={
        position
      }
      floatHeight={
        FLOAT_HEIGHT
      }
      maxWalkVel={
        physics.walkSpeed
      }
      maxRunVel={
        physics.runSpeed
      }
      decDeltaTime={
        0.5
      }
      slideGripFactor={
        1
      }
      useCustomForward={
        !isControlled || (movementTargetPosition != null && !cameraRelativeTargetMovement) || isAutoWalking
      }
      enable={physicsEnabled}
      capsuleHalfHeight={
        CAPSULE_HALF_HEIGHT
      }
      capsuleRadius={
        CAPSULE_RADIUS
      }
    >
      {/* --------------------------------------------------
          ECCTRL ANIMATION STATE CONTROLLER
      -------------------------------------------------- */}

      <EcctrlAnimationStateController
        ecctrl={
          ecctrlRef
        }
        enabled={!usesShape && physicsEnabled}
        resolver={
          createAnimationResolver(navigationGait)
        }
        onChange={
          handleAnimChange
        }
      />

      {/* --------------------------------------------------
          CLICK / HOVER HIT AREA
      -------------------------------------------------- */}

      <mesh
        onClick={
          handleClick
        }
        onPointerEnter={
          handleEnter
        }
        onPointerLeave={
          handleLeave
        }
      >
        <boxGeometry
          args={[
            CAPSULE_RADIUS *
              4,

            CAPSULE_HALF_HEIGHT *
              2.5,

            CAPSULE_RADIUS *
              4,
          ]}
        />

        <meshBasicMaterial
          visible={
            false
          }
        />
      </mesh>

      {/* --------------------------------------------------
          CHARACTER VISUAL
      -------------------------------------------------- */}

      {!usesShape && layerEnabled && (!character.model?.filePath || error != null) && (
        <mesh position={[0, -GROUND_OFFSET + (CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS), 0]} castShadow>
          <cylinderGeometry args={[CAPSULE_RADIUS, CAPSULE_RADIUS, 2 * (CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS), 16]} />
          <meshStandardMaterial color={({animal:'#D2691E',bird:'#87CEEB',insect:'#32CD32',mythical:'#9370DB',human:'#FFB6C1',robot:'#A9A9A9',decoration:'#FFD700'} as Record<string,string>)[character.type] ?? '#FF69B4'} roughness={0.8} />
        </mesh>
      )}

      {usesShape && <group visible={layerEnabled} position={[0, -GROUND_OFFSET, 0]}><ModelShapeVisual shape={readModelFallbackShape(savedCharacter.model?.metadata)} scale={shapeScale} rotationY={Number(savedCharacter.model?.rotationY) || 0} /></group>}
      {!usesShape && model && (
        <group
          visible={layerEnabled && characterVisualReady}
          position={[
            0,
            -GROUND_OFFSET,
            0,
          ]}
        >
          <primitive object={model} />
        </group>
      )}

      {layerEnabled && isActionTarget && (
        <PulseRing
          position={[0, -GROUND_OFFSET + 0.025, 0]}
          color="#10b981"
          size={0.85}
        />
      )}

      {overlays}
    </Ecctrl>
  );
}
