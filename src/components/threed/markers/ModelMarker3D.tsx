// src/components/threed/markers/ModelMarker3D.tsx — v0.16.1-alpha "ThreeD Models"
'use client';

import { acquireModelSourceSlot } from '@/libraries/services/threed/models/model-source-load-queue';
import { assertModelTexturesReady, modelLoadCompletion } from '@/libraries/services/threed/models/model-load-completion';
import { useSceneResourceStatus, useSceneResourceIssueReporter } from '@/components/threed/shared/SceneResourceStatus';
import { indexEnvironmentRegions, type EnvironmentRegionIndex } from '@/libraries/services/threed/models/environment-region-index';
import { buildEnvironmentSurfaceCollider, type EnvironmentSurfaceCollider } from '@/libraries/services/threed/models/environment-surface-collider';
import { measureModelLocalBounds } from '@/libraries/services/threed/models/model-local-bounds';
import { queueModelPlanCapture, type ModelPlanCapture } from '@/libraries/services/threed/models/model-plan-capture';
import { reportModelLoadFailure } from '@/libraries/services/threed/models/model-load-failures';
import { modelFallbackCollisionBounds, readModelFallbackShape, type ModelFallbackShape } from '@/libraries/services/threed/models/model-fallback-core';
import { withSavedFbxTextures } from '@/libraries/services/threed/models/model-saved-texture-fallback';
import { createContext, useContext, useRef, useState, useEffect, useEffectEvent, useMemo, type ReactNode } from 'react';
import { resolveActiveModelGeometry } from '@/libraries/services/threed/models/model-source-core';
import { edibleStageModel } from './edible-stage';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { BrowserFBXLoader as FBXLoader } from '@/libraries/services/threed/models/browser-fbx-loader';
import { loadStoredObjModel } from '@/libraries/services/threed/models/model-obj-loader';
import {
  calculateThreeDModelGroundedY,
  calculateThreeDModelFitMultiplier,
  type ThreeDVisualBounds,
} from '@/libraries/services/threed/markers/model-visual-fit-core';
import {
  assessThreeDEnvironmentGeometry,
  createThreeDEnvironmentMeshInventory,
  type ThreeDEnvironmentGeometryAuditAssessment,
  type ThreeDEnvironmentMeshInventory,
} from '@/libraries/services/threed/models/environment-collision-core';
import { readThreeDModelRuntimeAdapterKey } from '@/libraries/services/threed/models/model-runtime-adapter-core';
import {
  planThreeDEnvironmentCollisionPreview,
  type ThreeDEnvironmentCollisionPreviewPlan,
  type ThreeDEnvironmentCollisionBoxCandidate,
} from '@/libraries/services/threed/models/environment-collision-preview-core';
import { resolveThreeDModelRuntimeAdapter } from '@/components/threed/models/runtime-adapters/registry';
import {
  resolveThreeDModelAttachmentUrl,
  type ThreeDModelRuntimeAttachment,
} from '@/libraries/services/threed/models/model-attachment-runtime-core';
import {
  observeThreeDModelMaterialInventory,
  resolveThreeDModelMaterialTarget,
  type ThreeDModelMaterialInventory,
  type ThreeDModelMaterialPreviewOverride,
} from '@/libraries/services/threed/models/model-material-inventory-core';
import { mergeThreeDModelMaterialAssignments } from '@/libraries/services/threed/models/model-material-override-core';
import { applyThreeDModelMaterialAssignments, bindThreeDModelMaterialTexture } from '@/libraries/services/threed/models/model-material-texture';
import { readModelLightBoost } from '@/libraries/services/threed/models/model-lighting-core';
import { applyModelLightBoost } from '@/libraries/services/threed/models/model-lighting-material';
import { modelMaterials, ownTransientModelResources } from '@/libraries/services/threed/models/model-transient-resources';

// ============================================
// TYPES
// ============================================
export interface ModelData {
  id: number;
  /** Reusable Model authority when `id` belongs to a Project marker instance. */
  modelId?: number;
  modelName: string;
  modelType: string;
  filePath: string;
  scale?: string | number | null;
  rotationY?: string | number | null;
  offsetX?: string | number | null;
  offsetY?: string | number | null;
  offsetZ?: string | number | null;
  animations?: unknown;
  defaultAnimation?: string | null;
  animationSpeed?: number; // from character wrapper
  metadata?: unknown;
  /** Current reusable Model setting, refreshed independently of Project snapshots. */
  modelLightBoost?: number;
  /** Current reusable Model preference, refreshed independently of old Project JSON. */
  fallbackShape?: unknown;
  files?: ThreeDModelRuntimeAttachment[];
  renderingAssetsResolved?: boolean;
  textureFallbacks?: Array<{ fileName: string; filePath: string; isActive: boolean }>;
  materialAssignments?: Array<{
    targetKey: string;
    channel: string;
    textureId: number;
    textureName: string;
    textureFileName: string;
    textureUrl: string;
  }>;
}

export interface ModelCollisionBounds {
  center: [number, number, number];
  halfExtents: [number, number, number];
}

export interface ModelGeometryAudit extends ThreeDEnvironmentGeometryAuditAssessment {
  regionIndex?: EnvironmentRegionIndex;
  regionPreparation?: { phase: 'preparing' | 'ready' | 'rejected'; reason?: string; batches?: number };
  surfaceCollider?: EnvironmentSurfaceCollider | null;
  surfaceDiagnostic?: import('@/libraries/services/threed/models/environment-surface-collider').EnvironmentSurfaceDiagnostic;
  meshCount: number;
  triangleCount: number;
  skinnedMeshCount: number;
  invalidMeshCount: number;
  meshInventory: ThreeDEnvironmentMeshInventory;
}

export const SceneGrassRoughness = createContext<number | undefined>(undefined);

interface ModelMarker3DProps {
  model: ModelData;
  plantingStage?: string;
  position: [number, number, number];
  name?: string;
  scale?: number;
  animationSpeed?: number;
  fallback?: ReactNode;
  fitBounds?: ThreeDVisualBounds;
  /** False when the caller applies the composed base + instance scale outside the loaded object. */
  applyStoredScale?: boolean;
  /** Fresh temporary preview resources; bypass shared caching and release on cleanup. */
  transientResources?: boolean;
  /** Reports loaded, grounded geometry bounds for the marker-owned Rapier collider. */
  onCollisionBoundsChange?: (bounds: ModelCollisionBounds | null) => void;
  /** Opt-in transient top-down presentation; never uploads or changes Model data. */
  onPlanImageChange?: (image: ModelPlanCapture | null) => void;
  /** Reports bounded post-transform geometry diagnostics without creating physics. */
  onGeometryAuditChange?: (audit: ModelGeometryAudit | null) => void;
  /** Builds a bounded static surface candidate for a caller-owned fixed collider. */
  enableSurfaceCollider?: boolean;
  /** Reports loaded mesh/material slots for opt-in Admin inspection only. */
  onMaterialInventoryChange?: (inventory: ThreeDModelMaterialInventory | null) => void;
  /** Applies one temporary Admin-preview Base Color map without mutating persisted Model data. */
  materialPreviewOverride?: ThreeDModelMaterialPreviewOverride | null;
  /** Highlights one temporary Admin-preview mesh/material selection. */
  materialPreviewSelectionId?: string | null;
  /** Reports bounded marker-local collision boxes for Physics Debug only. */
  onEnvironmentCollisionPreviewChange?: (plan: ThreeDEnvironmentCollisionPreviewPlan | null) => void;
  /** Reports that this Model load has either succeeded or failed. */
  onRuntimeSettled?: () => void;
  /** Reports a bounded load failure to opt-in preview surfaces. */
  onRuntimeError?: (message: string | null) => void;
}

// ============================================
// MODEL CACHE
// ============================================
const modelCache = new Map<string, THREE.Group>();
const modelAttachmentRequestCache = new Map<number, Promise<ThreeDModelRuntimeAttachment[]>>();

// Reuse one decoder pool. Decoder files are copied from the installed Three.js
// version and served by this App so model loading does not depend on a CDN.
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/assets/draco/');
dracoLoader.setWorkerLimit(2);

async function loadModelAttachments(model: ModelData): Promise<ThreeDModelRuntimeAttachment[]> {
  if (model.renderingAssetsResolved) return withSavedFbxTextures(model.modelType, model.files ?? [], model.textureFallbacks ?? []);
  const markerSnapshotAttachments = Array.isArray(model.files) ? model.files : [];
  const reusableModelId = Number.isSafeInteger(model.modelId) && Number(model.modelId) > 0
    ? Number(model.modelId)
    : model.id;
  if (!Number.isSafeInteger(reusableModelId) || reusableModelId <= 0) return markerSnapshotAttachments;
  const cached = modelAttachmentRequestCache.get(reusableModelId);
  if (cached) return cached;

  const request = fetch(`/api/threed/models?id=${reusableModelId}`, { cache: 'no-store' })
    .then(async (response) => {
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success || !Array.isArray(result.data?.files)) return [];
      return withSavedFbxTextures(
        result.data.modelType ?? '', result.data.files,
        Array.isArray(result.data.textureFallbacks) ? result.data.textureFallbacks : [],
      );
    })
    .catch(() => [])
    .then((attachments) => attachments.filter((attachment) => (
      attachment
      && typeof attachment.fileName === 'string'
      && typeof attachment.relativePath === 'string'
      && typeof attachment.filePath === 'string' && attachment.filePath.trim().length > 0
      && typeof attachment.fileType === 'string'
    )))
    .finally(() => modelAttachmentRequestCache.delete(reusableModelId));
  modelAttachmentRequestCache.set(reusableModelId, request);
  return request;
}

// ============================================
// MODEL LOADER HOOK
// ============================================
function useModelLoad(
  model: ModelData,
  fitBounds?: ThreeDVisualBounds,
  applyStoredScale = true,
  transientResources = false,
) {
  const reportResourceIssue = useSceneResourceIssueReporter(model.filePath, model.modelId ?? model.id, model.modelName);
  const [loadedModel, setLoadedModel] = useState<THREE.Group | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Saving a Project reconstructs its marker records. Track the values the
  // loader consumes so an equivalent record keeps the mounted mesh and textures.
  const loadKey = useMemo(() => JSON.stringify([
    model.id,
    model.modelId,
    model.filePath,
    model.modelType,
    Boolean(model.renderingAssetsResolved),
    model.files?.map(file => [file.id, file.fileName, file.relativePath, file.filePath, file.fileType]) ?? [],
    model.textureFallbacks?.map(file => [file.fileName, file.filePath, file.isActive]) ?? [],
    mergeThreeDModelMaterialAssignments(model.metadata, model.materialAssignments),
    model.modelLightBoost ?? readModelLightBoost(model.metadata),
    applyStoredScale ? Number(model.scale ?? 1) : 1,
    ...[model.rotationY, model.offsetX, model.offsetY, model.offsetZ].map(value => parseFloat(String(value || '0'))),
  ]), [model, applyStoredScale]);
  const getLoadModel = useEffectEvent(() => model);
  const fitWidth = fitBounds?.width;
  const fitHeight = fitBounds?.height;
  const fitDepth = fitBounds?.depth;

  useEffect(() => {
    const model = getLoadModel();
    if (!model.filePath) {
      setLoadedModel(null);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    const sourceLoad = new AbortController();
    const fieldMaterials: THREE.Material[] = [];
    let releaseMaterialAssignments: (() => void) | undefined;
    let transientOwner: ReturnType<typeof ownTransientModelResources> | undefined;
    let loadingResources = true;
    const releaseResources = () => {
      releaseMaterialAssignments?.();
      releaseMaterialAssignments = undefined;
      for (const material of fieldMaterials.splice(0)) material.dispose();
      transientOwner?.dispose();
    };

    const loadModel = async () => {
      setLoading(true);
      setError(null);
      if (transientResources) setLoadedModel(null);

      try {
        const modelType = model.modelType?.toLowerCase() || 'glb';
        const attachments = await loadModelAttachments(model);
        if (cancelled) return;
        const attachmentSignature = attachments
          .map((attachment) => `${attachment.relativePath}:${attachment.filePath}`)
          .sort()
          .join('|');
        const cacheKey = `${model.filePath}-${modelType}-${attachmentSignature}${modelType === 'obj' && model.id === 0 ? '-staged-geometry' : ''}`;
        let hadResourceIssue = false;
        const onResourceIssue = reportResourceIssue ? (url: string, message: string) => {
          if (message) hadResourceIssue = true;
          reportResourceIssue(url, message);
        } : undefined;
        const manager = new THREE.LoadingManager();
        const waitForResources = modelLoadCompletion(manager, onResourceIssue);
        manager.setURLModifier((url) => resolveThreeDModelAttachmentUrl(url, attachments));

        let m: THREE.Group;

        const cached = !transientResources && modelCache.get(cacheKey);
        if (cached) {
          m = cached.clone();
        } else {
          const releaseSlot = await acquireModelSourceSlot(sourceLoad.signal);
          try {
            if (cancelled) return;
            // An earlier placement may have populated the cache while this load waited.
            const queuedCacheHit = !transientResources && modelCache.get(cacheKey);
            if (queuedCacheHit) {
              m = queuedCacheHit.clone();
            } else {
              if (modelType === 'fbx') {
                const loader = new FBXLoader(manager);
                m = await loader.loadAsync(model.filePath) as THREE.Group;
              } else if (modelType === 'obj') {
                m = await loadStoredObjModel(model.filePath, attachments, model.id === 0, onResourceIssue);
              } else {
                const loader = new GLTFLoader(manager);
                loader.setDRACOLoader(dracoLoader);
                const gltf = await loader.loadAsync(model.filePath);
                m = gltf.scene;
                m.animations = gltf.animations;
              }
              if (transientResources) transientOwner = ownTransientModelResources(m);
              const resourcesReady = await waitForResources(30000, true);
              if (cancelled) {
                if (!transientResources) ownTransientModelResources(m).dispose();
                return;
              }
              if (!transientResources && resourcesReady && !hadResourceIssue) modelCache.set(cacheKey, m.clone());
            }
          } finally {
            releaseSlot();
          }
        }

        releaseMaterialAssignments = await applyThreeDModelMaterialAssignments(m, modelType,
          mergeThreeDModelMaterialAssignments(model.metadata, model.materialAssignments), async reference => {
            const url = resolveThreeDModelAttachmentUrl(reference, attachments);
            if (!/^(?:https:|data:|blob:)/i.test(url)) return null;
            return new THREE.TextureLoader(manager).loadAsync(url).catch(error => {
              if (!reportResourceIssue) throw error;
              reportResourceIssue(url, 'Could not load assigned texture');
              return null;
            });
          });
        if (cancelled) { releaseResources(); return; }

        const materialsBeforeLighting = transientResources ? modelMaterials(m) : undefined;
        applyModelLightBoost(m, model.modelLightBoost ?? readModelLightBoost(model.metadata));
        if (materialsBeforeLighting) transientOwner?.retainNewMaterials(materialsBeforeLighting);

        // The Soccer Field can bind one turf image to both base color and emission.
        // Inspect the resolved texture bindings and keep the correction instance-local.
        m.traverse(mesh => {
          if (!(mesh instanceof THREE.Mesh) || mesh.name !== 'SoccerField_Footballfield_0') return;
          const source = mesh.material;
          if (!(source instanceof THREE.MeshStandardMaterial) || source.name !== 'Footballfield'
            || !source.map || source.map.source !== source.emissiveMap?.source) return;
          // Grass has a weak specular response even when its blades are smooth.
          const turf = new THREE.MeshPhysicalMaterial();
          THREE.MeshStandardMaterial.prototype.copy.call(turf, source);
          turf.defines = { STANDARD: '', PHYSICAL: '' };
          turf.specularIntensity = 0.08;
          // Keep the pitch visible from both sides, but omit its sun-facing
          // surface from the shadow map to prevent self-shadow bands.
          turf.shadowSide = THREE.BackSide;
          turf.emissiveIntensity = 0;
          turf.metalness = 0;
          turf.userData.sceneGrass = true;
          fieldMaterials.push(turf);
          mesh.material = turf;
        });

        // Apply model config transforms
        const storedModelScale = Number(model.scale ?? 1);
        const modelScale = applyStoredScale
          && Number.isFinite(storedModelScale)
          && storedModelScale > 0
          ? storedModelScale
          : 1;
        const modelRotY = parseFloat(String(model.rotationY || '0'));
        const offsetX = parseFloat(String(model.offsetX || '0'));
        const offsetY = parseFloat(String(model.offsetY || '0'));
        const offsetZ = parseFloat(String(model.offsetZ || '0'));

        m.scale.setScalar(modelScale);
        m.rotation.y = (modelRotY * Math.PI) / 180;

        if (fitWidth != null && fitHeight != null && fitDepth != null) {
          m.position.set(0, 0, 0);
          m.updateMatrixWorld(true);
          const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
          const fitMultiplier = calculateThreeDModelFitMultiplier(
            { width: size.x, height: size.y, depth: size.z },
            { width: fitWidth, height: fitHeight, depth: fitDepth },
          );
          m.scale.multiplyScalar(fitMultiplier);
          m.updateMatrixWorld(true);
          const fittedBox = new THREE.Box3().setFromObject(m);
          const fittedCenter = fittedBox.getCenter(new THREE.Vector3());
          m.position.set(
            offsetX - fittedCenter.x,
            calculateThreeDModelGroundedY(fittedBox.min.y, offsetY),
            offsetZ - fittedCenter.z,
          );
        } else {
          m.position.set(0, 0, 0);
          m.updateMatrixWorld(true);
          const modelBox = new THREE.Box3().setFromObject(m);
          m.position.set(
            offsetX,
            calculateThreeDModelGroundedY(modelBox.min.y, offsetY),
            offsetZ,
          );
        }

        // Enable shadows
        m.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        await waitForResources(30000, true);
        if (!reportResourceIssue) assertModelTexturesReady(m);
        if (!cancelled) {
          setLoadedModel(m);
        }
      } catch (err) {
        releaseResources();
        if (!cancelled) {
          reportResourceIssue?.(model.filePath, 'Could not load Model');
          console.error(`ModelMarker3D: failed to load "${model.modelName}":`, err);
          setError(String(err));
        }
      } finally {
        loadingResources = false;
        if (cancelled) releaseResources();
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadModel();
    return () => {
      cancelled = true;
      sourceLoad.abort();
      // A pending assignment load still owns writes to the fresh result. Let
      // its finally path release resources once it settles after cancellation.
      if (!transientResources || !loadingResources) releaseResources();
    };
  }, [applyStoredScale, fitDepth, fitHeight, fitWidth, loadKey, reportResourceIssue, transientResources]);

  return { loadedModel, loading, error, loadKey };
}

// ============================================
// FALLBACK SHAPE
// ============================================
function ModelFallback({ position, shape, scale = 1, solid = false }: {
  position: [number, number, number]; shape: ModelFallbackShape; scale?: number; solid?: boolean;
}) {
  return (
    <group position={position} scale={[scale, scale, scale]}>
      <mesh castShadow={solid || shape !== 'sphere'} receiveShadow position={[0, 0.5, 0]}>
        {shape === 'sphere' ? <sphereGeometry args={[0.5, 20, 12]} />
          : shape === 'cylinder' ? <cylinderGeometry args={[0.35, 0.35, 1, 20]} />
          : shape === 'rectangle' ? <boxGeometry args={[1.4, 1, 0.6]} />
          : shape === 'pyramid' ? <coneGeometry args={[0.65, 1, 4]} />
          : shape === 'torus' ? <torusGeometry args={[0.35, 0.15, 12, 24]} />
          : <boxGeometry args={[1, 1, 1]} />}
        <meshStandardMaterial color={shape === 'sphere' ? '#94a3b8' : '#6b7280'} roughness={0.5} metalness={0.3}
          transparent={shape === 'sphere' && !solid} opacity={shape === 'sphere' && !solid ? 0.45 : 1} depthWrite={solid || shape !== 'sphere'} />
      </mesh>

    </group>
  );
}

// ============================================
// COMPONENT
// ============================================
export function ModelMarker3D({ model: savedModel, plantingStage, position, name, scale = 1, animationSpeed = 1, fallback, fitBounds, applyStoredScale = true, transientResources = false, onCollisionBoundsChange, onPlanImageChange, onGeometryAuditChange, enableSurfaceCollider = false, onMaterialInventoryChange, materialPreviewOverride, materialPreviewSelectionId, onEnvironmentCollisionPreviewChange, onRuntimeSettled, onRuntimeError }: ModelMarker3DProps) {
  const model = useMemo(() => resolveActiveModelGeometry(savedModel), [savedModel]);
  const [labelHovered, setLabelHovered] = useState(false);
  const [labelPosition, setLabelPosition] = useState<[number, number, number]>([0, 1.5, 0]);
  const { loadedModel: sourceModel, loading, error, loadKey } = useModelLoad(model, fitBounds, applyStoredScale, transientResources);
  const staged = useMemo(() => sourceModel && plantingStage
    ? edibleStageModel(sourceModel, plantingStage)
    : undefined, [sourceModel, plantingStage]);
  useEffect(() => () => staged?.geometry.dispose(), [staged]);
  const loadedModel = staged?.model ?? sourceModel;
  const grassRoughness = useContext(SceneGrassRoughness);
  useEffect(() => {
    if (!loadedModel || grassRoughness === undefined) return;
    const field = loadedModel.getObjectByName('SoccerField_Footballfield_0');
    if (field instanceof THREE.Mesh && field.material.userData?.sceneGrass) {
      field.material.roughness = grassRoughness;
    }
  }, [loadedModel, grassRoughness]);
  const hasModelFile = Boolean(model.filePath?.trim());
  const fallbackShape = readModelFallbackShape(model.fallbackShape === undefined ? model.metadata : { fallbackShape: model.fallbackShape });
  useSceneResourceStatus(loading, error);
  const reusableModelId = model.modelId ?? model.id;
  useEffect(() => {
    if (!error || !model.filePath || reusableModelId <= 0) return;
    return reportModelLoadFailure(reusableModelId, model.filePath);
  }, [error, model.filePath, reusableModelId]);
  const requestedRuntimeAdapterKey = readThreeDModelRuntimeAdapterKey(model.metadata);
  const RuntimeAdapter = resolveThreeDModelRuntimeAdapter(requestedRuntimeAdapterKey);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const visualGroupRef = useRef<THREE.Group | null>(null);
  const fallbackGroupRef = useRef<THREE.Group | null>(null);
  // Marker records are rebuilt on Project Save. Only changes to the rendered
  // asset or its local bounds require another GPU readback.
  const planAssetKey = useMemo(() => onPlanImageChange && JSON.stringify([
    loadKey, model.defaultAnimation, model.animations,
    fallbackShape, scale, fitBounds?.width, fitBounds?.height, fitBounds?.depth, position[0], position[1], position[2],
  ]), [onPlanImageChange, loadKey, model.defaultAnimation, model.animations, fallbackShape, scale, fitBounds?.width, fitBounds?.height, fitBounds?.depth, position[0], position[1], position[2]]);
  const planCaptureRef = useRef({
    completedKey: undefined as string | undefined,
    frames: 0,
    queued: false,
    cancel: null as (() => void) | null,
  });
  useEffect(() => {
    const capture = planCaptureRef.current;
    capture.frames = 0;
    capture.queued = Boolean(planAssetKey && capture.completedKey === planAssetKey);
    return () => {
      capture.cancel?.();
      capture.cancel = null;
    };
  }, [loadedModel, loading, error, scale, position[0], position[1], position[2], fallbackShape, onPlanImageChange, planAssetKey]);
  useFrame(({ renderer }) => {
    const capture = planCaptureRef.current;
    if (!onPlanImageChange || capture.queued || loading || error) return;
    const root = loadedModel ? visualGroupRef.current : !hasModelFile && !fallback ? fallbackGroupRef.current : null;
    if (!root?.parent || ++capture.frames < 2) return;
    capture.queued = true;
    capture.cancel = queueModelPlanCapture(renderer, root, root.parent, image => {
      capture.completedKey = image ? planAssetKey : undefined;
      onPlanImageChange(image);
    });
  });
  const collisionMeasurementRef = useRef({
    model: null as THREE.Group | null,
    scale: 0,
    frames: 0,
    reported: false,
  });

  useEffect(() => {
    if (!loading && (loadedModel || error || !model.filePath)) onRuntimeSettled?.();
  }, [error, loadedModel, loading, model.filePath, onRuntimeSettled]);

  useEffect(() => {
    onRuntimeError?.(error ? 'The configured Model preview could not be loaded.' : null);
    return () => onRuntimeError?.(null);
  }, [error, onRuntimeError]);

  useEffect(() => {
    if (!onMaterialInventoryChange) return;
    if (!loadedModel) {
      onMaterialInventoryChange(null);
      return;
    }
    const stopObserving = observeThreeDModelMaterialInventory(loadedModel, onMaterialInventoryChange);
    return () => {
      stopObserving();
      onMaterialInventoryChange(null);
    };
  }, [loadedModel, onMaterialInventoryChange]);

  useEffect(() => {
    if (!loadedModel || !materialPreviewSelectionId) return;
    const target = resolveThreeDModelMaterialTarget(loadedModel, materialPreviewSelectionId);
    if (!target) return;
    const { mesh } = target;
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({ color: '#22d3ee', depthTest: false, transparent: true, opacity: 0.9 }),
    );
    outline.name = 'ThreeDMaterialPreviewSelection';
    outline.renderOrder = 10;
    mesh.add(outline);
    return () => {
      mesh.remove(outline);
      outline.geometry.dispose();
      (outline.material as THREE.Material).dispose();
    };
  }, [loadedModel, materialPreviewSelectionId]);

  useEffect(() => {
    if (!loadedModel || !materialPreviewOverride) return;
    const targetAssignment = resolveThreeDModelMaterialTarget(loadedModel, materialPreviewOverride.targetKey);
    if (!targetAssignment) return;
    const { mesh, slotIndex } = targetAssignment;

    const originalMaterial = mesh.material;
    const materials = Array.isArray(originalMaterial) ? [...originalMaterial] : [originalMaterial];
    const target = materials[slotIndex];
    if (!(target instanceof THREE.Material)) return;
    const previewMaterial = target.clone();
    materials[slotIndex] = previewMaterial;
    mesh.material = Array.isArray(originalMaterial) ? materials : previewMaterial;

    let cancelled = false;
    let previewTexture: THREE.Texture | null = null;
    void new THREE.TextureLoader().loadAsync(materialPreviewOverride.textureUrl).then((texture) => {
      if (cancelled) {
        texture.dispose();
        return;
      }
      try {
        previewTexture = bindThreeDModelMaterialTexture(previewMaterial, texture, materialPreviewOverride.channel ?? 'baseColor', model.modelType);
      } finally { texture.dispose(); }
    }).catch((loadError) => {
      console.error('ModelMarker3D: failed to load temporary material preview texture', loadError);
    });

    return () => {
      cancelled = true;
      mesh.material = originalMaterial;
      previewTexture?.dispose();
      previewMaterial.dispose();
    };
  }, [loadedModel, materialPreviewOverride, model.modelType]);

  const regionJobRef = useRef<{ generator: ReturnType<typeof indexEnvironmentRegions>; audit: ModelGeometryAudit; batches: number; lastReport: number } | null>(null);
  useEffect(() => {
    regionJobRef.current = null;
    collisionMeasurementRef.current = {
      model: loadedModel,
      scale,
      frames: 0,
      reported: false,
    };
    onCollisionBoundsChange?.(hasModelFile || fallback ? null : modelFallbackCollisionBounds(fallbackShape, scale));
    onGeometryAuditChange?.(null);
    onEnvironmentCollisionPreviewChange?.(null);
    return () => {
      regionJobRef.current = null;
      onCollisionBoundsChange?.(null);
      onGeometryAuditChange?.(null);
      onEnvironmentCollisionPreviewChange?.(null);
    };
  }, [enableSurfaceCollider, fallback, fallbackShape, hasModelFile, loadedModel, onCollisionBoundsChange, onEnvironmentCollisionPreviewChange, onGeometryAuditChange, scale]);

  useFrame(() => {
    const job = regionJobRef.current;
    if (job) {
      try {
        const started = performance.now();
        do {
          const result = job.generator.next();
          job.batches++;
          if (result.done) {
            regionJobRef.current = null;
            onGeometryAuditChange?.({ ...job.audit, regionIndex: result.value,
              regionPreparation: { phase: 'ready', batches: job.batches } });
            break;
          }
        } while (performance.now() - started < 4);
        if (regionJobRef.current && performance.now() - job.lastReport > 1000) {
          job.lastReport = performance.now();
          onGeometryAuditChange?.({ ...job.audit, regionPreparation: { phase: 'preparing', batches: job.batches } });
        }
      } catch (error) {
        regionJobRef.current = null;
        const reason = error instanceof Error ? error.message : 'Invalid geometry';
        onGeometryAuditChange?.({ ...job.audit, regionPreparation: { phase: 'rejected', reason, batches: job.batches } });
        console.warn('[ThreeD Environment Regions] Index rejected', reason);
      }
    }
    const measurement = collisionMeasurementRef.current;
    if (
      !loadedModel
      || measurement.model !== loadedModel
      || measurement.scale !== scale
      || measurement.reported
      || !Number.isFinite(scale)
      || scale <= 0
    ) return;

    // Wait until R3F has attached and rendered the external scene graph. Skinned
    // geometry can report its import/bind-pose bounds during the load effect.
    measurement.frames += 1;
    if (measurement.frames < 2) return;

    const visualGroup = visualGroupRef.current;
    if (!visualGroup?.parent) return;

    loadedModel.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh) child.skeleton.update();
    });
    visualGroup.updateWorldMatrix(true, true);
    const box = measureModelLocalBounds(loadedModel, visualGroup.parent);
    const inverseBodyWorld = visualGroup.parent.matrixWorld.clone().invert();
    const center = box.getCenter(new THREE.Vector3());
    const halfExtents = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const values = [
      center.x,
      center.y,
      center.z,
      halfExtents.x,
      halfExtents.y,
      halfExtents.z,
    ];
    if (box.isEmpty() || !values.every(Number.isFinite)) return;

    const labelAnchor = new THREE.Vector3(center.x, box.max.y + 0.15, center.z)
      .applyMatrix4(visualGroup.matrix.clone().invert());
    setLabelPosition([labelAnchor.x, labelAnchor.y, labelAnchor.z]);

    measurement.reported = true;
    let meshCount = 0;
    let triangleCount = 0;
    let skinnedMeshCount = 0;
    let invalidMeshCount = 0;
    const meshInventoryCandidates: Array<{
      path: string;
      type: string;
      triangleCount: number;
    }> = [];
    const collisionPreviewCandidates: ThreeDEnvironmentCollisionBoxCandidate[] = [];
    loadedModel.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      meshCount += 1;
      if (child instanceof THREE.SkinnedMesh) skinnedMeshCount += 1;
      const geometry = child.geometry;
      const positionAttribute = geometry?.getAttribute('position');
      const elementCount = geometry?.index?.count ?? positionAttribute?.count ?? 0;
      if (!positionAttribute || elementCount < 3 || elementCount % 3 !== 0) {
        invalidMeshCount += 1;
        return;
      }
      const meshTriangleCount = elementCount / 3;
      triangleCount += meshTriangleCount;
      const pathSegments: string[] = [];
      let current: THREE.Object3D | null = child;
      while (current && current !== loadedModel) {
        pathSegments.unshift(current.name || current.type);
        current = current.parent;
      }
      meshInventoryCandidates.push({
        path: pathSegments.join('/'),
        type: child.type,
        triangleCount: meshTriangleCount,
      });
      if (onEnvironmentCollisionPreviewChange) {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (geometry.boundingBox && !geometry.boundingBox.isEmpty()) {
          const meshToBody = inverseBodyWorld.clone().multiply(child.matrixWorld);
          const meshBox = geometry.boundingBox.clone().applyMatrix4(meshToBody);
          const meshCenter = meshBox.getCenter(new THREE.Vector3());
          const meshHalfExtents = meshBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
          collisionPreviewCandidates.push({
            sourcePath: pathSegments.join('/'),
            center: [meshCenter.x, meshCenter.y, meshCenter.z],
            halfExtents: [meshHalfExtents.x, meshHalfExtents.y, meshHalfExtents.z],
          });
        }
      }
    });
    const auditInput = {
      meshCount,
      triangleCount,
      skinnedMeshCount,
      invalidMeshCount,
      hasFiniteBounds: values.every(Number.isFinite),
    };
    let surfaceDiagnostic: ModelGeometryAudit['surfaceDiagnostic'];
    const surfaceCollider = enableSurfaceCollider
      ? buildEnvironmentSurfaceCollider(loadedModel, visualGroup.parent, diagnostic => { surfaceDiagnostic = diagnostic; })
      : null;
    const audit: ModelGeometryAudit = {
      surfaceCollider,
      surfaceDiagnostic,
      ...auditInput,
      ...assessThreeDEnvironmentGeometry(auditInput),
      meshInventory: createThreeDEnvironmentMeshInventory(meshInventoryCandidates),
    };
    onGeometryAuditChange?.(audit);
    if (onEnvironmentCollisionPreviewChange && !surfaceCollider && ['triangle-budget', 'vertex-budget'].includes(surfaceDiagnostic?.reason ?? '')) {
      regionJobRef.current = { generator: indexEnvironmentRegions(loadedModel, visualGroup.parent), audit, batches: 0, lastReport: performance.now() };
      onGeometryAuditChange?.({ ...audit, regionPreparation: { phase: 'preparing', batches: 0 } });
    }
    if (onEnvironmentCollisionPreviewChange) {
      onEnvironmentCollisionPreviewChange(
        planThreeDEnvironmentCollisionPreview(collisionPreviewCandidates),
      );
    }
    onCollisionBoundsChange?.({
      center: [center.x, center.y, center.z],
      halfExtents: [
        Math.max(halfExtents.x, 0.025),
        Math.max(halfExtents.y, 0.025),
        Math.max(halfExtents.z, 0.025),
      ],
    });
  });

  // Auto-play default animation
  useEffect(() => {
    if (!loadedModel) return;
    const clips = (loadedModel as any).animations || [];
    if (clips.length > 0) {
      const mixer = new THREE.AnimationMixer(loadedModel);
      mixerRef.current = mixer;
      const clipName = model.defaultAnimation || clips[0].name;
      const clip = clips.find((c: any) => c.name === clipName) || clips[0];
      if (clip) {
        const action = mixer.clipAction(clip);
        action.timeScale = animationSpeed;
        action.play();
      }
    }
    return () => {
      if (mixerRef.current) mixerRef.current.stopAllAction();
    };
  }, [loadedModel, model.defaultAnimation, animationSpeed]);

  useEffect(() => {
    if (!loadedModel || !requestedRuntimeAdapterKey) return;
    console.debug('[ThreeD Model Runtime Adapter]', {
      modelId: model.id,
      modelName: model.modelName,
      requestedKey: requestedRuntimeAdapterKey,
      resolved: RuntimeAdapter !== null,
    });
  }, [RuntimeAdapter, loadedModel, model.id, model.modelName, requestedRuntimeAdapterKey]);

  // Fallback if no model loaded
  if (!loadedModel || error) {
    // Caller-owned procedural fallbacks retain their existing behavior and scale.
    if (fallback) return <group scale={[scale, scale, scale]}>{fallback}</group>;
    // Imported units are irrelevant to this one-unit placeholder: tiny FBX scales
    // must not hide the only visible representation of the Project asset.
    const shape = <ModelFallback position={position} shape={fallbackShape}
      scale={hasModelFile ? 1 : scale} solid={!hasModelFile} />;
    return onPlanImageChange ? <group ref={fallbackGroupRef}>{shape}</group> : shape;
  }

  return (
    <group ref={visualGroupRef} position={position} scale={[scale, scale, scale]} onPointerOver={() => setLabelHovered(true)} onPointerOut={() => setLabelHovered(false)}>
      {RuntimeAdapter
        ? <RuntimeAdapter object={loadedModel} model={model} />
        : <primitive object={loadedModel} />}
      {name && labelHovered && (
        <Html position={labelPosition} center style={{ pointerEvents: 'none' }} zIndexRange={[10, 0]}>
          <div className="threed-hover-title">
            {name}
          </div>
        </Html>
      )}
    </group>
  );
}
