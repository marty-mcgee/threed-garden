// components/admin/threed/models/ThreeDModelsCRUD.tsx — v0.16.4-beta
// Full CRUD for the ThreeD `threed_models` library with relational file management
// (model files, textures, and supportive media) backed by Vercel Blob storage.
'use client';
import { DuplicateSavedObject } from '@/components/admin/threed/DuplicateSavedObject';
import { EntityAlbumsSection } from '../multimedia/EntityAlbumsSection';
import { ModuleIcon } from '@/components/settings/ModuleAppearanceProvider';
import { useModelListState } from './use-model-list-state';
import { buildCategoryTree, flattenCategoryTree } from './category-tree-core';
import type { ModelListSortField } from '@/libraries/services/threed/models/model-list-query';
import { ModelTopViewImage } from './ModelTopViewImage';
import { ModelStlImport } from './ModelStlImport';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ModelAnimationAssignments } from '@/components/admin/threed/animations/CharacterAnimationAssignments';
import { Suspense, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ThreeDModelFilesCRUD } from './ThreeDModelFilesCRUD';
import { modelEditorTab, useModelEditorTabs } from './use-model-editor-tabs';
import {
  Check,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  Plus,
  SquarePen,
  Trash2,
  Loader2,
  Box,
  EllipsisVertical,
  ExternalLink,
  Search,
  Files,
  Clapperboard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { AdminWorkspaceHeader } from '@/components/admin/layout/AdminWorkspaceHeader';
import { CatalogBulkEditButton } from '@/components/admin/threed/CatalogBulkEditButton';
import type { ThreeDModelCategoryOption } from './ThreeDModelCategoriesManager';
import {
  buildThreeDModelAdminPayload,
  createEmptyThreeDModelAdminForm,
  ThreeDModelFormValidationError,
  type ThreeDModelAdminFormData,
} from './model-admin-form-core';
import {
  MODEL_STATUS_OPTIONS,
  MODEL_TYPE_OPTIONS,
  ThreeDModelEditorFields,
  ThreeDModelPreviewImageFields,
  type ThreeDModelUploadAnalysis,
} from './ThreeDModelEditorFields';
import { ModelPreviewBatchExport } from './ModelPreviewBatchExport';
import { ModelPreviewImageExport } from './ModelPreviewImageExport';
import { ModelFieldHelp } from './ModelFieldHelp';
import { uploadThreeDPrimaryFile } from '@/libraries/services/threed/models/model-primary-upload-client';
import { threeDModelUploadPolicy } from '@/libraries/services/threed/models/model-upload-policy-core';
import { ThreeDModelAssetPreview, MODEL_WORKSPACE_PERSPECTIVE } from './ThreeDModelAssetPreview';
import { ThreeDModelsBulkImport } from './ThreeDModelsBulkImport';
import { BulkModelCategoriesDialog } from './BulkModelCategoriesDialog';
import { modelForPreview } from './model-preview-requirements';
import type { ModelData } from '@/components/threed/markers/ModelMarker3D';

// ============================================
// TYPES
// ============================================
interface ModelFile {
  id: number;
  fileName: string;
  relativePath: string;
  fileType: string;
  textureType: string | null;
  filePath: string;
  fileSize: number | null;
  isBinaryBuffer: boolean;
  loadOrder: number;
  createdAt: string;
}

interface Model {
  materialAssignments?: ModelData["materialAssignments"];
  id: number;
  modelName: string;
  modelType: string;
  filePath: string;
  fileSize: number | null;
  thumbnailUrl: string | null;
  imageTopViewUrl?: string | null;
  usedByPlants: boolean | null;
  usedByCharacters: boolean | null;
  scale: string;
  rotationY: string;
  offsetX: string;
  offsetY: string;
  offsetZ: string;
  hasLOD: boolean;
  lodLevels: any;
  animations: string[];
  defaultAnimation: string | null;
  hasExternalFiles: boolean;
  textureCount: number;
  mainModelFileId: number | null;
  isActive: boolean;
  status: string;
  isDefault: boolean;
  isPublic: boolean;
  isLibraryItem: boolean;
  uploadedBy: string | null;
  metadata: any;
  createdAt: string;
  updatedAt: string;
  files?: ModelFile[];
  categories?: ThreeDModelCategoryOption[];
}

interface PendingPrimaryModelFile {
  fileName: string;
  filePath: string;
  fileSize: number;
  modelType: string;
}

// ============================================
// HELPERS
// ============================================
const getOptionLabel = (options: { value: string; label: string }[], value: string) =>
  options.find((o) => o.value === value)?.label ?? value;

const getStatusColor = (status: string) => {
  switch (status) {
    case 'active': return 'text-green-700 dark:text-green-400';
    case 'pending': return 'text-yellow-700 dark:text-yellow-400';
    case 'maintenance': return 'text-red-700 dark:text-red-400';
    case 'dormant': return 'text-gray-600 dark:text-gray-400';
    case 'retired': return 'text-gray-600 dark:text-gray-400';
    default: return 'text-gray-600 dark:text-gray-400';
  }
};

const formatFileSize = (bytes: number | null): string =>
  bytes === null
    ? '—'
    : bytes < 1024
      ? `${bytes} B`
      : bytes < 1024 * 1024
        ? `${(bytes / 1024).toFixed(1)} KB`
        : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

type ModelSortField = ModelListSortField;
const modelOptions = (model: Model) => [
  model.isDefault && 'Default', model.isPublic && 'Public', model.isLibraryItem && 'Library',
  model.usedByPlants && 'Plants', model.usedByCharacters && 'Characters',
].filter((label): label is string => Boolean(label));
// ============================================
// COMPONENT
// ============================================
type ThreeDModelsCRUDProps = { onModuleUpdate?: () => void; scrollRecords?: boolean; syncListUrl?: boolean; linkedModelId?: number | null; view?: "list" | "create" | "edit" };

export function ThreeDModelsCRUD(props: ThreeDModelsCRUDProps) {
  return <Suspense fallback={<p role="status">Loading Models…</p>}><ThreeDModelsCRUDContent {...props} /></Suspense>;
}

function ThreeDModelsCRUDContent({ onModuleUpdate, scrollRecords = false, syncListUrl = false, linkedModelId = null, view = "list" }: ThreeDModelsCRUDProps) {
  const router = useRouter();
  const { showToast, ToastComponent } = useToast();
  const [models, setModels] = useState<Model[]>([]);
  const { state: listState, update: updateList, reset: resetList } = useModelListState(syncListUrl && view === 'list');
  const { page, pageSize, search: searchQuery, category, modelType, status, isActive, missingTextures, missingThumbnail, missingTopView } = listState;
  const sort = { field: listState.sort, direction: listState.direction };
  const setPage = (value: number | ((current: number) => number)) => updateList({page: typeof value === 'function' ? value(page) : value});
  const [total, setTotal] = useState(0);
  const listRequest = useRef(0);
  const listAbort = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [assignmentState, setAssignmentState] = useState({ dirty: false, busy: false });
  const [editingModel, setEditingModel] = useState<Model | null>(null);
  const [linkedModelError, setLinkedModelError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const deleteLock = useRef(false);
  const [deleteReport, setDeleteReport] = useState('');
  const [deleteFailures, setDeleteFailures] = useState<string[]>([]);
  const [categories, setCategories] = useState<ThreeDModelCategoryOption[]>([]);
  const [bulkCategoryTargets, setBulkCategoryTargets] = useState<{ id: number; modelName: string }[] | null>(null);

  // v0.16.4-alpha/beta: Vercel Blob upload state
  const [uploadingPrimary, setUploadingPrimary] = useState(false);
  const primaryUploadAbort = useRef<AbortController | null>(null);
  const [primaryUploadNotice, setPrimaryUploadNotice] = useState('');
  const [primaryCanCancel, setPrimaryCanCancel] = useState(false);
  useEffect(() => () => primaryUploadAbort.current?.abort(), []);
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const [uploadAnalysis, setUploadAnalysis] = useState<ThreeDModelUploadAnalysis | null>(null);
  const [pendingPrimaryFile, setPendingPrimaryFile] = useState<PendingPrimaryModelFile | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState<ThreeDModelAdminFormData>(createEmptyThreeDModelAdminForm);
  const [savedForm, setSavedForm] = useState('');
  const [filesBusy, setFilesBusy] = useState(false);
  const [filesStatusContainer, setFilesStatusContainer] = useState<HTMLDivElement | null>(null);
  const [filesHeaderContainer, setFilesHeaderContainer] = useState<HTMLSpanElement | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [stlImportOpen, setStlImportOpen] = useState(false);
  const [detailsReady, setDetailsReady] = useState(true);
  const [refreshingDetails, setRefreshingDetails] = useState(false);
  const [detailsRefreshError, setDetailsRefreshError] = useState('');
  const refreshLock = useRef(false);
  const dirty = view === 'edit' && Boolean(editingModel) && (JSON.stringify(formData) !== savedForm || Boolean(pendingPrimaryFile));
  const operationBusy = isSubmitting || uploadingPrimary || uploadingThumbnail || filesBusy || assignmentState.busy || exportOpen || stlImportOpen || refreshingDetails;
  const tabs = useModelEditorTabs({
    enabled: view === 'edit', dirty, animationsDirty: assignmentState.dirty, busy: operationBusy,
    save: handleUpdate,
    discard: async () => {
      if (!editingModel) return false;
      if (pendingPrimaryFile && !(await discardPendingPrimaryUpload(pendingPrimaryFile))) return false;
      loadModelForm(editingModel);
      return true;
    },
    refresh: refreshDetails,
  });
  useEffect(() => {
    if (view === 'edit' && tabs.tab !== 'details') setDetailsReady(false);
    if (tabs.tab !== 'animations') setAssignmentState(current => current.dirty ? { dirty: false, busy: false } : current);
  }, [view, tabs.tab]);
  const importerPreviewModel = useMemo<ModelData | null>(() => {
    if (!formData.modelType) return null;
    let metadata: unknown;
    try { metadata = JSON.parse(formData.metadata); } catch { metadata = {}; }
    return modelForPreview({
      id: editingModel?.id ?? 0,
      modelName: formData.modelName.trim() || pendingPrimaryFile?.fileName || 'New Model',
      modelType: formData.modelType,
      filePath: formData.filePath,
      metadata,
      scale: formData.scale,
      rotationY: formData.rotationY,
      offsetX: formData.offsetX,
      offsetY: formData.offsetY,
      offsetZ: formData.offsetZ,
      defaultAnimation: formData.defaultAnimation || null,
      files: editingModel?.files ?? [],
      materialAssignments: editingModel?.materialAssignments,
    });
  }, [
    formData.defaultAnimation,
    formData.filePath,
    formData.modelName,
    formData.modelType,
    formData.metadata,
    formData.offsetX,
    formData.offsetY,
    formData.offsetZ,
    formData.rotationY,
    formData.scale,
    pendingPrimaryFile?.fileName,
    editingModel,
  ]);

  useEffect(() => {
    fetchCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (view !== "list") return;
    setSelectedIds(new Set());
    void fetchModels();
    return () => { ++listRequest.current; listAbort.current?.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, page, pageSize, searchQuery, sort.field, sort.direction, category, modelType, status, isActive, missingTextures, missingThumbnail, missingTopView]);

  async function fetchCategories() {
    try {
      const response = await fetch('/api/threed/model-categories');
      const data = await response.json();
      setCategories(response.ok && data.success && Array.isArray(data.data) ? data.data : []);
    } catch (error) {
      console.error('Error fetching Model categories:', error);
      setCategories([]);
    }
  }

  async function fetchModels(_showLoading = true) {
    setListError('');
    const requestId = ++listRequest.current;
    listAbort.current?.abort();
    const controller = new AbortController();
    listAbort.current = controller;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(pageSize), offset: String(page * pageSize),
        search: searchQuery, sort: sort.field, direction: sort.direction });
      for (const [key,value] of Object.entries({category,modelType,status,isActive}))if(value)params.set(key,value);
      for (const [key,value] of Object.entries({missingTextures,missingThumbnail,missingTopView}))if(value)params.set(key,'true');
      const response = await fetch(`/api/threed/models?${params}`, { cache: 'no-store', signal: controller.signal });
      const data = await response.json();
      if (requestId !== listRequest.current) return;
      if (!response.ok || !data.success) throw new Error(data.error || 'Failed to fetch models');
      const count = Number(data.pagination?.total ?? 0);
      setTotal(count);
      const lastPage = Math.max(0, Math.ceil(count / pageSize) - 1);
      if (page > lastPage) { updateList({page:lastPage}, true); return; }
      setModels(Array.isArray(data.data) ? data.data : []);
    } catch (error) {
      if (requestId !== listRequest.current || controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : 'Failed to fetch models';
      setListError(message);
      showToast(message, 'error');
      setModels([]);
      setTotal(0);
    } finally {
      if (requestId === listRequest.current) setLoading(false);
    }
  }

  useEffect(() => {
    setSelectedIds((current) => new Set([...current].filter((id) => models.some((model) => model.id === id))));
  }, [models]);

  const categoryChoices = useMemo(() => flattenCategoryTree(buildCategoryTree(categories.filter(item => item.isActive), '', {field:'order', direction:'asc'}), new Set<number>(), item => item.id), [categories]);
  const filteredModels = models;
  const selectedModels = models.filter((model) => selectedIds.has(model.id));
  const allVisibleSelected = filteredModels.length > 0 && filteredModels.every((model) => selectedIds.has(model.id));
  const someVisibleSelected = filteredModels.some((model) => selectedIds.has(model.id));

  function sortHeading(field: ModelSortField, label: string) {
    const active = sort.field === field;
    const Icon = active ? sort.direction === 'asc' ? ArrowUp : ArrowDown : ArrowUpDown;
    return <TableHead className="text-xs py-1" aria-sort={active ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
      <button type="button" className="flex items-center gap-1 py-1 whitespace-nowrap" disabled={deleting || loading} onClick={() => { setSelectedIds(new Set()); updateList({ page: 0, sort: field, direction: sort.field === field && sort.direction === 'asc' ? 'desc' : 'asc' }); }}>
        {label}<Icon aria-hidden="true" className="h-3 w-3" />
      </button>
    </TableHead>;
  }

  async function discardPendingPrimaryUpload(file: PendingPrimaryModelFile): Promise<boolean> {
    try {
      const response = await fetch('/api/threed/models/upload', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: file.filePath }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        showToast(data.error || 'Failed to discard the previous Model upload', 'error');
        return false;
      }
      setPendingPrimaryFile((current) => current?.filePath === file.filePath ? null : current);
      return true;
    } catch (error) {
      console.error('Failed to discard staged primary Model upload', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToast('Failed to discard the previous Model upload', 'error');
      return false;
    }
  }

  // Upload the primary model file (GLB/GLTF/FBX/OBJ/USDZ) to Vercel Blob.
  async function handlePrimaryFileUpload(file: File): Promise<boolean> {
    if (!file || primaryUploadAbort.current || uploadingPrimary || isSubmitting) return false;
    try { threeDModelUploadPolicy(file.name, file.size); }
    catch (error) { setPrimaryUploadNotice(error instanceof Error ? error.message : 'Check the selected Model file.'); return false; }
    const controller = new AbortController(); primaryUploadAbort.current = controller;
    setUploadingPrimary(true);
    setPrimaryCanCancel(true);
    setPrimaryUploadNotice(`Uploading ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MiB)…`);
    try {
      const uploaded = await uploadThreeDPrimaryFile(file, { signal: controller.signal,
        onProgress: (percentage, phase) => setPrimaryUploadNotice(phase === 'verifying' ? 'Verifying uploaded Model…' : `Uploading ${file.name}: ${Math.round(percentage)}%`) });
      setPrimaryCanCancel(false);
      // A failed/cancelled candidate never discards the reviewed draft or its upload.
      if (pendingPrimaryFile && !(await discardPendingPrimaryUpload(pendingPrimaryFile))) {
        const candidateDiscarded = await discardPendingPrimaryUpload({ fileName: uploaded.fileName, filePath: uploaded.url, fileSize: uploaded.fileSize, modelType: uploaded.modelType });
        setPrimaryUploadNotice(candidateDiscarded ? 'Your previous staged Model is retained. Retry after its cleanup issue is resolved.'
          : 'Your previous staged Model is retained. New candidate cleanup is also unconfirmed; review staged uploads before retrying.');
        return false;
      }
        setFormData((prev) => ({
          ...prev,
          modelName: prev.modelName.trim() ? prev.modelName : uploaded.suggestedModelName,
          filePath: uploaded.url,
          fileSize: String(uploaded.fileSize || ''),
          modelType: MODEL_TYPE_OPTIONS.some((o) => o.value === uploaded.modelType)
            ? uploaded.modelType
            : 'custom',
        }));
        setUploadAnalysis(uploaded.analysis ?? null);
        setPendingPrimaryFile({
          fileName: uploaded.fileName,
          filePath: uploaded.url,
          fileSize: uploaded.fileSize,
          modelType: uploaded.modelType,
        });
        setPrimaryUploadNotice('Model uploaded and verified. Save Changes to register this Model.');
        showToast(
          uploaded.analysis?.status === 'analyzed'
            ? 'Model uploaded and analyzed'
            : 'Model file uploaded',
          'success',
        );
        return true;
    } catch (error) {
      setPrimaryUploadNotice(error instanceof Error ? error.message : 'Model upload failed. Your previous draft is retained.');
      return false;
    } finally {
      primaryUploadAbort.current = null;
      setPrimaryCanCancel(false);
      setUploadingPrimary(false);
    }
  }

  async function handleThumbnailUpload(file: File) {
    if (!file) return;
    setUploadingThumbnail(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('purpose', 'thumbnail');
      const response = await fetch('/api/threed/models/upload', { method: 'POST', body: fd });
      const data = await response.json();
      if (data.success) {
        setFormData((current) => ({ ...current, thumbnailUrl: data.data.url }));
        showToast('Library preview image uploaded', 'success');
      } else {
        showToast(data.error || 'Failed to upload preview image', 'error');
      }
    } catch (error) {
      console.error('Error uploading Model preview image:', error);
      showToast('Failed to upload preview image', 'error');
    } finally {
      setUploadingThumbnail(false);
    }
  }

  async function handleCreate() {
    if (isSubmitting || uploadingPrimary || uploadingThumbnail || stlImportOpen) return;
    setFormError(null);
    setIsSubmitting(true);
    try {
      const payload = {
        ...buildThreeDModelAdminPayload(formData),
        primaryFile: pendingPrimaryFile,
      };

      const response = await fetch('/api/threed/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (data.success) {
        showToast('Model created successfully', 'success');
        setPendingPrimaryFile(null);
        router.push(Number.isSafeInteger(data.data?.id) ? '/admin/threed/models/' + data.data.id : '/admin/threed/models');
      } else {
        showToast(data.error || 'Failed to create model', 'error');
      }
    } catch (error) {
      if (!(error instanceof ThreeDModelFormValidationError)) console.error('Error creating model:', error);
      showToast(
        error instanceof ThreeDModelFormValidationError ? error.message : 'Failed to create model',
        'error',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUpdate(): Promise<boolean> {
    if (!editingModel || tabs.tab !== 'details' || isSubmitting || uploadingPrimary || uploadingThumbnail || !detailsReady || refreshingDetails || filesBusy || exportOpen) return false;
    setFormError(null);
    setIsSubmitting(true);
    try {
      const payload = {
        ...buildThreeDModelAdminPayload(formData, 'edit'),
        primaryFile: pendingPrimaryFile,
      };

      const response = await fetch(`/api/threed/models?id=${editingModel.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (response.ok && data.success && data.data?.id === editingModel.id) {
        showToast('Model updated successfully', 'success');
        setPendingPrimaryFile(null);
        setUploadAnalysis(null);
        loadModelForm({ ...editingModel, ...data.data, categories: [...categories, ...(editingModel.categories ?? [])].filter((category, index, all) => formData.categoryIds.includes(category.id) && all.findIndex(item => item.id === category.id) === index), files: data.data.files ?? editingModel.files, materialAssignments: data.data.materialAssignments ?? editingModel.materialAssignments });
        return true;
      } else {
        setFormError(data.error || 'Failed to update model');
      }
    } catch (error) {
      if (error instanceof ThreeDModelFormValidationError) {
        setFormError(error.message);
        return false;
      }
      setFormError('Failed to update model. Your changes are still here; please try again.');
      console.error('Error updating model:', error);
      showToast(
        error instanceof ThreeDModelFormValidationError ? error.message : 'Failed to update model',
        'error',
      );
    } finally {
      setIsSubmitting(false);
    }
    return false;
  }

  async function handleDeleteModels(targets: Model[]) {
    if (deleteLock.current || !targets.length) return;
    const names = targets.map((model) => `• ${model.modelName} (#${model.id})`).join('\n');
    if (!confirm(`Delete ${targets.length} Model${targets.length === 1 ? '' : 's'}?\n\n${names}\n\nTheir attached files will also be removed using the existing Model deletion rules. This action cannot be undone.`)) return;
    deleteLock.current = true;
    setDeleting(true);
    setDeleteFailures([]);
    const deleted = new Set<number>();
    const failures: string[] = [];
    try {
      for (const [index, model] of targets.entries()) {
        setDeleteReport(`Deleting ${index + 1} of ${targets.length}: ${model.modelName}`);
        try {
          const response = await fetch(`/api/threed/models?id=${model.id}`, { method: 'DELETE', signal: AbortSignal.timeout(120_000) });
          const data = await response.json();
          if (!response.ok || data.success !== true) {
            failures.push(`${model.modelName} (#${model.id}): ${typeof data.error === 'string' ? data.error : 'Deletion was not confirmed.'}`);
            continue;
          }
          deleted.add(model.id);
          setModels((current) => current.filter((entry) => entry.id !== model.id));
          setSelectedIds((current) => { const next = new Set(current); next.delete(model.id); return next; });
        } catch {
          failures.push(`${model.modelName} (#${model.id}): Deletion was not confirmed. Refresh the page to check its saved state before trying again.`);
        }
      }
      setDeleteReport(`${deleted.size} of ${targets.length} Models deleted.${failures.length ? ` ${failures.length} deletions not confirmed; review the results below.` : ''}`);
      setDeleteFailures(failures);
    } finally {
      deleteLock.current = false;
      setDeleting(false);
    }
    if (deleted.size) { await fetchModels(); onModuleUpdate?.(); }
  }

  function loadModelForm(model: Model) {
    setFormError(null);
    setUploadAnalysis(null);
    setPendingPrimaryFile(null);
    setEditingModel(model);
    const nextForm: ThreeDModelAdminFormData = {
      modelName: model.modelName,
      modelType: model.modelType,
      filePath: model.filePath,
      fileSize: model.fileSize ? String(model.fileSize) : '',
      thumbnailUrl: model.thumbnailUrl || '',
      imageTopViewUrl: model.imageTopViewUrl || '',
      usedByPlants: model.usedByPlants ?? false,
      usedByCharacters: model.usedByCharacters ?? false,
      scale: model.scale || '1.0',
      rotationY: model.rotationY || '0.0',
      offsetX: model.offsetX || '0.0',
      offsetY: model.offsetY || '0.0',
      offsetZ: model.offsetZ || '0.0',
      hasLOD: model.hasLOD ?? false,
      lodLevels: JSON.stringify(model.lodLevels || {}),
      animations: JSON.stringify(model.animations || []),
      defaultAnimation: model.defaultAnimation || '',
      mainModelFileId: model.mainModelFileId ? String(model.mainModelFileId) : '',
      isActive: model.isActive ?? true,
      status: model.status || 'active',
      isDefault: model.isDefault ?? false,
      isPublic: model.isPublic ?? false,
      isLibraryItem: model.isLibraryItem ?? false,
      uploadedBy: model.uploadedBy || '',
      metadata: JSON.stringify(model.metadata || {}),
      categoryIds: (model.categories ?? []).map((category) => category.id),
    };
    setFormData(nextForm);
    setSavedForm(JSON.stringify(nextForm));
  }

  async function refreshDetails(): Promise<boolean> {
    if (!linkedModelId || refreshLock.current) return false;
    refreshLock.current = true;
    setDetailsReady(false);
    setRefreshingDetails(true);
    setDetailsRefreshError('');
    try {
      const response = await fetch('/api/threed/models?id=' + linkedModelId, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
      const result = await response.json();
      if (!response.ok || result.success !== true || result.data?.id !== linkedModelId || typeof result.data.userId !== 'string') throw new Error();
      loadModelForm(result.data as Model);
      setDetailsReady(true);
      return true;
    } catch {
      setDetailsRefreshError('Could not reload the saved Model. Details editing and Save Changes are disabled. Retry before making changes.');
      return false;
    } finally { refreshLock.current = false; setRefreshingDetails(false); }
  }

  async function leaveForm(destination = "/admin/threed/models") {
    if (operationBusy || tabs.transitioning) return;
    if (tabs.tab === 'animations' && assignmentState.dirty && !confirm("Discard unsaved Model animation mappings and return to Models?")) return;
    if (dirty && !confirm("Leave Edit Model and discard unsaved Details changes? Saved Files changes remain saved.")) return;
    if (pendingPrimaryFile && !(await discardPendingPrimaryUpload(pendingPrimaryFile))) return;
    router.push(destination);
  }

  useEffect(() => {
    setLinkedModelError(null);
    if (view !== "edit" || !linkedModelId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/threed/models?id=${linkedModelId}`, { cache: 'no-store', signal: controller.signal });
        const data = await response.json();
        if (controller.signal.aborted) return;
        // The exact-ID API can also return a public library projection. Only its owner record has userId.
        if (!response.ok || data.success !== true || data.data?.id !== linkedModelId || typeof data.data.userId !== 'string') {
          throw new Error('This Model is unavailable in your Admin workspace.');
        }
        loadModelForm(data.data as Model);
      } catch {
        if (!controller.signal.aborted) setLinkedModelError(`Model #${linkedModelId} could not be opened in your Admin workspace.`);
      }
    })();
    return () => controller.abort();
    // Opening a linked Model is tied to URL identity, not list refreshes or form edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, linkedModelId]);

  const reportFilesBusy = useCallback((value: boolean) => setFilesBusy(value), []);

  if (view !== "list") {
    const busy = operationBusy || tabs.transitioning;
    const leavingAnimations = tabs.tab === 'animations';
    return (
      <div className="model-editor-surface flex h-full min-h-0 min-w-0 flex-col gap-2">
        {ToastComponent}
        <Tabs value={view === 'edit' ? tabs.tab : 'details'} onValueChange={value => tabs.requestTab(modelEditorTab(value))} activationMode="manual" className="min-h-0 min-w-0 flex-1">
        <AdminWorkspaceHeader iconColor="blue" showModuleAlbums={false} className="shrink-0" icon={Box} title={view === "create" ? "Add Model" : "Edit Model"}
          description={view === "create" ? "Create a reusable ThreeD Model" : "Model #" + linkedModelId + " · Reusable Model workspace"}>
          {view === "edit" && editingModel && <DuplicateSavedObject kind="model" sourceId={editingModel.id} disabled={busy || refreshingDetails} />}
          {editingModel && <span className="min-w-0 truncate text-xs text-muted-foreground" title={editingModel.modelName}>{editingModel.modelName} <Badge variant="outline">Model #{editingModel.id}</Badge></span>}
          <Badge variant="outline" className="text-[10px]">{tabs.tab === 'details' ? formData.modelType || 'Choose a type' : editingModel?.modelType}</Badge>
          {view === 'edit' && <TabsList className="shrink-0" aria-label="Model workspace">
            <TabsTrigger value="details" disabled={busy || !editingModel}>Details</TabsTrigger>
            <TabsTrigger value="files" disabled={busy || !editingModel}>Files</TabsTrigger>
            <TabsTrigger value="animations" disabled={busy || !editingModel}>Animations</TabsTrigger>
          </TabsList>}
          {view === 'edit' && <span ref={setFilesHeaderContainer} className={tabs.tab === 'files' ? "inline-flex items-center gap-2 text-[10px] text-muted-foreground" : "hidden"} />}
          {view === 'edit' && <Button type="button" variant="outline" size="sm" className="ml-auto h-7 gap-1.5 text-xs" aria-label="Back to Models" disabled={busy} onClick={() => void leaveForm()}>
            <ArrowLeft aria-hidden="true" className="size-3.5" />Models
          </Button>}
        </AdminWorkspaceHeader>
        {primaryUploadNotice && <div role="status" className="flex items-center gap-2 rounded border p-2 text-xs">
          <span>{primaryUploadNotice}</span>{uploadingPrimary && primaryCanCancel && <Button type="button" variant="outline" size="sm" onClick={() => primaryUploadAbort.current?.abort()}>Cancel upload</Button>}
        </div>}

          {tabs.notice && <p role="status" className="text-sm text-muted-foreground">{tabs.notice}</p>}
          {linkedModelError && <p role="alert" className="text-destructive">{linkedModelError}</p>}
          {view === 'edit' && !editingModel && !linkedModelError && <p role="status">Loading Model…</p>}
          <TabsContent value="details" forceMount hidden={view === 'edit' && tabs.tab !== 'details'} className="min-h-0 min-w-0 flex flex-1 flex-col gap-2 data-[state=inactive]:hidden">
            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain py-1 pr-1">
              {(view === "create" || editingModel) && (
                  <div className="grid min-h-0 min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(400px,0.85fr)]">
                    <section aria-label="Model draft preview" tabIndex={0} className="model-details-preview min-w-0 self-start">
                      <ThreeDModelAssetPreview
                        active={(view !== 'edit' || tabs.tab === 'details') && !exportOpen && !stlImportOpen}
                        model={importerPreviewModel}
                        attachedDependencyCount={0}
                        dependencyCount={0}
                        preserveCameraOnEdit
                        centerAtOrigin
                        perspective={MODEL_WORKSPACE_PERSPECTIVE}
                        title="Preview Canvas"
                        headerHelp={<ModelFieldHelp label="Model Canvas Preview">{formData.modelType && formData.modelType !== 'procedural' && !formData.filePath.trim()
                          ? 'Recovery geometry only: choose a Model file to preview its geometry. Choose the recovery shape under Geometry.'
                          : 'Previewing unsaved shape, transform, and file lighting changes. Save to apply them to the reusable Model.'}</ModelFieldHelp>}
                        showViewControls={false}
                        canvasClassName="h-[clamp(20rem,54dvh,40rem)]"
                      />
                      <fieldset aria-label="Library preview image" disabled={busy || !detailsReady} className="mt-3 grid min-w-0 grid-cols-1 items-start gap-3 rounded-lg border admin-editor-panel p-3 sm:grid-cols-2 [&>section]:m-0 [&>section]:min-w-0 [&>section]:rounded-md [&>section]:border-0 [&>section]:p-2">
                        <ThreeDModelPreviewImageFields mode={view === 'create' ? 'create' : 'edit'} form={formData} setForm={setFormData}
                          isSubmitting={isSubmitting} uploadingPrimary={uploadingPrimary} uploadingThumbnail={uploadingThumbnail} onThumbnail={handleThumbnailUpload}
                          previewImageAction={importerPreviewModel && <ModelPreviewImageExport key={editingModel?.id ?? 'draft'} model={importerPreviewModel} useDraftModel onOpenChange={setExportOpen} dependencyCount={0} attachedDependencyCount={0} disabled={busy} onUseImageUrl={url => setFormData(current => ({ ...current, thumbnailUrl: url }))} />} />
                        <ModelTopViewImage exportAction={editingModel && importerPreviewModel && <ModelPreviewImageExport key={editingModel.id + '-top-view'} imageTarget="top-view" model={importerPreviewModel} useDraftModel onOpenChange={setExportOpen} dependencyCount={0} attachedDependencyCount={0} disabled={busy || !detailsReady} onUseImageUrl={url => setFormData(current => ({ ...current, imageTopViewUrl: url }))} />} modelId={editingModel?.id} value={formData.imageTopViewUrl ?? ''} disabled={busy || !detailsReady} onBusyChange={setUploadingThumbnail} onChange={imageTopViewUrl => setFormData(current => ({ ...current, imageTopViewUrl }))} />
                      </fieldset>
                    </section>
                    <fieldset aria-label="Model details" tabIndex={0} disabled={busy || !detailsReady} className="model-details-fields min-w-0 self-start [&>div]:space-y-3 [&_section]:rounded-lg [&_section]:border [&_section]:p-3">
                      {view === 'create' && formData.modelType === 'obj' && (
                        <p className="mb-4 rounded-md border p-3 text-sm">Attach MTL files and referenced images in Model Files after creation. Use Bulk Import Models to prepare a complete OBJ bundle before uploading.</p>
                      )}
                      <ThreeDModelEditorFields
                        showPreviewImage={false}
                        mode={view === 'create' ? 'create' : 'edit'}
                        modelId={editingModel?.id}
                        form={formData}
                        setForm={setFormData}
                        categories={categories}
                        files={editingModel?.files}
                        isSubmitting={isSubmitting}
                        uploadingPrimary={uploadingPrimary}
                        uploadingThumbnail={uploadingThumbnail}
                        uploadAnalysis={uploadAnalysis}
                        stlImportAction={<ModelStlImport
                          disabled={busy || !detailsReady}
                          onBusyChange={setStlImportOpen}
                          onUseFile={handlePrimaryFileUpload}
                          uploadNotice={primaryUploadNotice}
                          canCancelUpload={primaryCanCancel}
                          onCancelUpload={() => primaryUploadAbort.current?.abort()}
                        />}
                        onPrimaryFile={handlePrimaryFileUpload}
                        onThumbnail={handleThumbnailUpload}
                      />
                    </fieldset>
                  </div>
                )}
              {view === 'edit' && editingModel && <EntityAlbumsSection moduleType="model" entityId={editingModel.id} entityName={editingModel.modelName} disabled={isSubmitting || uploadingPrimary || uploadingThumbnail || filesBusy || exportOpen || refreshingDetails} />}
            </div>
            <div className="model-save-actions shrink-0 space-y-2 rounded-lg border p-2">
              {refreshingDetails && <p role="status" className="text-sm text-muted-foreground">Reloading saved Model…</p>}
              {detailsRefreshError && <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{detailsRefreshError}</p><Button variant="outline" disabled={busy} onClick={() => void refreshDetails()}>Retry Model refresh</Button></div>}
              {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
              <div className="admin-editor-actions">
                <Button variant="success" onClick={view === "create" ? handleCreate : handleUpdate}
                  disabled={busy || !detailsReady || (view === "edit" && !editingModel) || (view === "create" && !formData.filePath.trim() && formData.modelType !== "procedural")}>
                  {refreshingDetails ? "Reloading…" : busy ? "Saving…" : view === "create" ? "Create Model" : "Save Changes"}
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => void leaveForm()}>Cancel</Button>
              </div>
            </div>
          </TabsContent>
          {view === 'edit' && editingModel && <TabsContent value="files" forceMount hidden={tabs.tab !== 'files'} className="min-h-0 flex flex-1 flex-col gap-2 data-[state=inactive]:hidden">
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1 pr-1">
            <ThreeDModelFilesCRUD key={editingModel.id} initialModelId={editingModel.id} headerContainer={filesHeaderContainer} statusContainer={filesStatusContainer} embedded active={tabs.tab === 'files'} onBusyChange={reportFilesBusy} />
            </div>
            <div ref={setFilesStatusContainer} className="shrink-0" />
          </TabsContent>}
          {view === 'edit' && editingModel && tabs.tab === 'animations' && (
            <TabsContent value="animations" inert={tabs.transitioning} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
              <ModelAnimationAssignments key={editingModel.id} modelId={editingModel.id} onStateChange={setAssignmentState} />
            </TabsContent>
          )}
        </Tabs>
        <Dialog open={tabs.pending !== null} onOpenChange={open => { if (!open && !busy) void tabs.resolve('stay'); }}>
          <DialogContent showCloseButton={!busy}>
            <DialogHeader>
              <DialogTitle>{leavingAnimations ? 'Unsaved Model animation mappings' : 'Unsaved Model changes'}</DialogTitle>
              <DialogDescription>{leavingAnimations
                ? 'Stay to use Save to Model for each edited Action, or discard the unsaved mappings and switch tabs.'
                : `Save or discard your Details changes before opening ${tabs.pending === 'animations' ? 'Animations' : 'Files'}. Saved uploads remain saved.`}</DialogDescription>
            </DialogHeader>
            {!leavingAnimations && formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={() => void tabs.resolve('stay')}>Stay</Button>
              <Button variant="outline" disabled={busy} onClick={() => void tabs.resolve('discard')}>Discard Changes</Button>
              {!leavingAnimations && <Button variant="success" disabled={busy || !detailsReady} onClick={() => void tabs.resolve('save')}>{busy ? 'Saving…' : 'Save Changes'}</Button>}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className={scrollRecords ? "flex h-full min-h-0 flex-col gap-2" : "space-y-2"}>
      {ToastComponent}

      <fieldset disabled={deleting} className="min-w-0 shrink-0">
      <AdminWorkspaceHeader iconColor="blue" showModuleAlbums={!scrollRecords}
        icon={Box}
        title="Models"
        description="Import and manage reusable ThreeD Models"
      >
        <Badge variant="secondary" className="text-xs">{total}</Badge>
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search Models"
            placeholder="Search by name or type..."
            value={searchQuery}
            onChange={(event) => { updateList({ page: 0, search: event.target.value }, true); setSelectedIds(new Set()); }}
            className="h-7 pl-7 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ModelPreviewBatchExport onComplete={() => { void fetchModels(false); }} />
          {!onModuleUpdate && <ThreeDModelsBulkImport categories={categories} onComplete={async () => {
            // Keep the bulk queue mounted while refreshing saved Model summaries.
            await fetchModels(false);
          }} />}
          <Button variant="success" asChild size="sm" className="h-7 px-2 text-xs">
            <Link href="/admin/threed/models/new"><Plus className="mr-1 h-3 w-3" /> Add Model</Link>
          </Button>
        </div>
      </AdminWorkspaceHeader>
      </fieldset>

      <fieldset disabled={deleting} className="flex shrink-0 flex-wrap items-center gap-2 rounded-lg border p-2 text-xs" aria-label="Model filters">
        <label className="flex items-center gap-1">Category <select aria-label="Filter Models by Category" className="h-7 max-w-64 rounded border bg-background px-2" value={category} onChange={e => updateList({page:0,category:e.target.value})}>
          <option value="">All Categories</option>
          {category && !categoryChoices.some(item => item.category.slug === category) && <option value={category}>{category}</option>}
          {categoryChoices.map(({category: item, depth}) => <option key={item.id} value={item.slug}>{'-- '.repeat(depth)}{item.name}</option>)}
        </select></label>
        <label className="flex items-center gap-1">Type <select aria-label="Filter Models by Type" className="h-7 rounded border bg-background px-2" value={modelType} onChange={e => updateList({page:0,modelType:e.target.value})}><option value="">All Types</option>{MODEL_TYPE_OPTIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label className="flex items-center gap-1">Status <select aria-label="Filter Models by Status" className="h-7 rounded border bg-background px-2" value={status} onChange={e => updateList({page:0,status:e.target.value})}><option value="">All Statuses</option>{MODEL_STATUS_OPTIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label className="flex items-center gap-1">Active <select aria-label="Filter Models by Active flag" className="h-7 rounded border bg-background px-2" value={isActive} onChange={e => updateList({page:0,isActive:e.target.value})}><option value="">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label>
        {([['missingTextures','Missing Texture assignments'],['missingThumbnail','Missing thumbnail'],['missingTopView','Missing Top View image']] as const).map(([key,label]) => <label key={key} className="flex items-center gap-1 rounded border px-2 py-1"><input type="checkbox" checked={listState[key]} onChange={e => updateList({page:0,[key]:e.target.checked})} />{label}</label>)}
        <ModelFieldHelp label="Model filters">Filters combine. Category matches assigned active Categories. Missing Texture assignments matches the Overview tally; embedded textures and material colors may still render correctly. The Models page URL retains search, filters, sort and pagination for sharing and Back/Forward.</ModelFieldHelp>
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={resetList}>Clear filters</Button>
      </fieldset>

      {listError && <div role="alert" className="text-sm text-destructive">{listError} <Button type="button" variant="outline" size="sm" onClick={() => void fetchModels()}>Retry Models</Button></div>}
      {deleteReport && <p role="status" className="text-sm">{deleteReport}</p>}
      {deleteFailures.length > 0 && <ul className="list-inside list-disc text-sm text-destructive" aria-label="Model deletion results">{deleteFailures.map((failure) => <li key={failure}>{failure}</li>)}</ul>}

      <nav aria-label="Models pagination" className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span role="status">{loading ? 'Loading Models…' : total ? `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, total)} of ${total} Models` : '0 Models'}</span>
          <span aria-hidden="true" className="text-muted-foreground">|</span>
          <div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Bulk Model actions">
            <span>{selectedModels.length} selected</span>
            {scrollRecords && <CatalogBulkEditButton
              resource="models"
              rows={selectedModels}
              disabled={loading || deleting || !!listError || !!bulkCategoryTargets}
              onSaved={() => {
                setSelectedIds(new Set());
                void fetchModels();
                onModuleUpdate?.();
              }}
            />}
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={loading || deleting || !selectedModels.length} onClick={() => setBulkCategoryTargets(selectedModels.map(model => ({ id: model.id, modelName: model.modelName })))}>Update Categories ({selectedModels.length})</Button>
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={loading || deleting || !selectedModels.length} onClick={() => void handleDeleteModels(selectedModels)}>
              {deleting ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Trash2 className="mr-1 h-3.5 w-3.5" />}Delete selected ({selectedModels.length})
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={loading || deleting || !selectedModels.length} onClick={() => setSelectedIds(new Set())}>Clear selection</Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label>Per page <select aria-label="Models per page" className="rounded border bg-background p-1" value={pageSize} disabled={deleting || loading}
            onChange={(event) => { updateList({ page: 0, pageSize: Number(event.target.value) }); setSelectedIds(new Set()); }}>
            {[25, 50, 100, 200].map((size) => <option key={size} value={size}>{size}</option>)}
          </select></label>
          <Button variant="outline" size="sm" className="text-xs" disabled={loading || deleting || page === 0} onClick={() => setPage(0)}>First</Button>
          <Button variant="outline" size="sm" className="text-xs" disabled={loading || deleting || page === 0} onClick={() => setPage((current) => current - 1)}>Previous</Button>
          <span>Page {page + 1} of {Math.max(1, Math.ceil(total / pageSize))}</span>
          <Button variant="outline" size="sm" className="text-xs" disabled={loading || deleting || (page + 1) * pageSize >= total} onClick={() => setPage((current) => current + 1)}>Next</Button>
          <Button variant="outline" size="sm" className="text-xs" disabled={loading || deleting || (page + 1) * pageSize >= total} onClick={() => setPage(Math.max(0, Math.ceil(total / pageSize) - 1))}>Last</Button>
        </div>
      </nav>
      {/* Models table */}
      {loading ? <p className="py-4 text-sm text-muted-foreground">Loading Models…</p> : filteredModels.length === 0 ? (
        <div className="text-center py-4 text-muted-foreground text-sm border rounded-lg">
          <Box className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p>No Models found</p>
          <Button variant="success" size="sm" className="mt-2 h-7 px-2 text-xs" onClick={() => router.push("/admin/threed/models/new")}>
            <Plus className="w-3 h-3 mr-1" /> Create your first model
          </Button>
        </div>
      ) : (
        <div role="region" aria-label="Model records" tabIndex={scrollRecords ? 0 : undefined}
          className={scrollRecords ? "min-h-0 flex-1 overflow-auto overscroll-contain rounded-lg border [&>[data-slot=table-container]]:overflow-visible" : "border rounded-lg overflow-hidden"}>
          <Table className="min-w-[1000px]">
            <TableHeader className={scrollRecords ? "sticky top-0 z-10 bg-background" : undefined}>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-8 px-2 py-1">
                  <label className="flex items-center justify-center"><input type="checkbox" aria-label="Select all visible Models" disabled={deleting || loading} checked={allVisibleSelected}
                    ref={(element) => { if (element) element.indeterminate = someVisibleSelected && !allVisibleSelected; }}
                    onChange={(event) => { const checked = event.target.checked; setSelectedIds((current) => { const next = new Set(current); for (const model of filteredModels) { if (checked) next.add(model.id); else next.delete(model.id); } return next; }); }} /></label>
                </TableHead>
                {sortHeading('name', 'Name')}
                {sortHeading('type', 'Type')}
                {sortHeading('size', 'Size')}
                {sortHeading('category', 'Category')}
                {sortHeading('options', 'Options')}
                <TableHead className="text-center text-xs py-1">Thumbnail</TableHead>
                {sortHeading('status', 'Status')}
                {sortHeading('active', 'Active')}
                <TableHead className="text-right text-xs py-1">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredModels.map((model) => {
                const hasThumbnail = Boolean(model.thumbnailUrl?.trim());
                const mainFileUrl = model.filePath?.trim() ?? '';
                const canOpenMainFile = /^https?:\/\//i.test(mainFileUrl);
                return (
                  <TableRow key={model.id} className="hover:bg-muted/50">
                    <TableCell className="w-8 px-2 py-1 text-center"><input type="checkbox" aria-label={`Bulk Edit ${model.modelName} (#${model.id})`} checked={selectedIds.has(model.id)} disabled={deleting || loading}
                      onChange={(event) => { const checked = event.target.checked; setSelectedIds((current) => { const next = new Set(current); if (checked) next.add(model.id); else next.delete(model.id); return next; }); }} /></TableCell>
                    <TableCell className="py-1 text-sm font-medium">
                      <div className="flex items-center gap-2"><ModuleIcon moduleKey="models" className="w-3.5 h-3.5 shrink-0" />{model.modelName}<Link href={`/admin/threed/models/${model.id}`} className="text-xs font-normal text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" aria-label={`Open Model #${model.id} details`}>#{model.id}</Link></div>
                    </TableCell>
                    <TableCell className="py-1">
                      <Badge variant="outline" className="text-[10px]">{getOptionLabel(MODEL_TYPE_OPTIONS, model.modelType)}</Badge>
                    </TableCell>
                    <TableCell className="py-1 text-sm text-muted-foreground">{formatFileSize(model.fileSize)}</TableCell>
                    <TableCell className="py-1"><div className="flex flex-wrap gap-1">{model.categories?.length ? model.categories.map((category) => <Badge key={category.id} variant="secondary" className="text-[10px]">{category.name}</Badge>) : '—'}</div></TableCell>
                    <TableCell className="py-1"><div className="flex flex-wrap gap-1">{modelOptions(model).length ? modelOptions(model).map((label) => <Badge key={label} variant={label === 'Default' ? 'secondary' : 'outline'} className="text-[10px]">{label}</Badge>) : '—'}</div></TableCell>
                    <TableCell className="text-center py-1">
                      <span className="inline-flex items-center" title={hasThumbnail ? 'Thumbnail assigned' : 'No thumbnail assigned'}>
                        {hasThumbnail ? <Check aria-hidden="true" className="h-4 w-4 text-green-700 dark:text-green-400" /> : <X aria-hidden="true" className="h-4 w-4 text-gray-600 dark:text-gray-400" />}
                        <span className="sr-only">{hasThumbnail ? 'Yes' : 'No'}</span>
                      </span>
                    </TableCell>
                    <TableCell className="py-1">
                      <span className={`text-xs ${getStatusColor(model.status)}`}>{getOptionLabel(MODEL_STATUS_OPTIONS, model.status)}</span>
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <span className="inline-flex items-center" title={model.isActive ? 'Active' : 'Inactive'}>
                        {model.isActive ? <Check aria-hidden="true" className="h-4 w-4 text-green-700 dark:text-green-400" /> : <X aria-hidden="true" className="h-4 w-4 text-gray-600 dark:text-gray-400" />}
                        <span className="sr-only">{model.isActive ? 'Active' : 'Inactive'}</span>
                      </span>
                    </TableCell>
                    <TableCell className="py-1">
                      <div className="flex items-center justify-end gap-1">
                        <DuplicateSavedObject compact kind="model" sourceId={model.id} disabled={loading || deleting} onCopied={() => void fetchModels(false)} />
                        <Button type="button" variant="ghost" size="icon"
                          className="h-8 w-8 text-muted-foreground hover:bg-amber-500/10 hover:text-amber-700 focus-visible:bg-amber-500/10 focus-visible:text-amber-700 dark:hover:text-amber-400 dark:focus-visible:text-amber-400"
                          disabled={deleting || loading} onClick={() => router.push("/admin/threed/models/" + model.id)}
                          title={`Edit ${model.modelName}`} aria-label={`Edit ${model.modelName}`}>
                          <SquarePen aria-hidden="true" className="h-4 w-4" />
                        </Button>
                        <Button asChild variant="ghost" size="icon"
                          className="h-8 w-8 text-muted-foreground hover:bg-blue-500/10 hover:text-blue-700 focus-visible:bg-blue-500/10 focus-visible:text-blue-700 dark:hover:text-blue-400 dark:focus-visible:text-blue-400">
                          <Link href={`/admin/threed/models/${model.id}?tab=files`} title={`Model Files for ${model.modelName}`} aria-label={`Model Files for ${model.modelName}`}>
                            <Files aria-hidden="true" className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button asChild variant="ghost" size="icon"
                          className="h-8 w-8 text-muted-foreground hover:bg-violet-500/10 hover:text-violet-700 focus-visible:bg-violet-500/10 focus-visible:text-violet-700 dark:hover:text-violet-400 dark:focus-visible:text-violet-400">
                          <Link href={`/admin/threed/models/${model.id}?tab=animations`} title={`Animation defaults for ${model.modelName}`} aria-label={`Animation defaults for ${model.modelName}`}
                            aria-disabled={deleting || loading} onClick={event => { if (deleting || loading) event.preventDefault(); }}>
                            <Clapperboard aria-hidden="true" className="h-4 w-4" />
                          </Link>
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground"
                              title={`More actions for ${model.modelName}`} aria-label={`More actions for ${model.modelName}`}>
                              <EllipsisVertical aria-hidden="true" className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canOpenMainFile ? (
                              <DropdownMenuItem asChild>
                                <a href={mainFileUrl} target="_blank" rel="noopener noreferrer">
                                  <ExternalLink aria-hidden="true" className="mr-2 h-4 w-4" /> Open Original Model File
                                  <span className="sr-only"> (new tab)</span>
                                </a>
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem disabled>
                                <ExternalLink aria-hidden="true" className="mr-2 h-4 w-4" /> Open Original Model File (unavailable)
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-red-600 focus:bg-red-500/10 focus:text-red-700 dark:text-red-400 dark:focus:text-red-400" disabled={deleting || loading} onClick={() => void handleDeleteModels([model])}>
                              <Trash2 aria-hidden="true" className="mr-2 h-4 w-4" /> Delete Model
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}


      {bulkCategoryTargets && <BulkModelCategoriesDialog targets={bulkCategoryTargets} categories={categories} onClose={() => setBulkCategoryTargets(null)} onComplete={async result => {
        showToast(`${result.updated} of ${bulkCategoryTargets.length} Models updated.${result.failures.length ? ` ${result.failures.join(' · ')}` : ''}`, result.failures.length ? 'error' : 'success');
        setBulkCategoryTargets(null);
        setSelectedIds(new Set());
        await fetchModels();
        onModuleUpdate?.();
      }} />}


    </div>
  );
}
