import { parseMeasurementUnits, readProjectMeasurementUnits, type MeasurementUnits } from './measurement-units';
import { parseMetaTags, readProjectMetaTags, type AppMetaTags } from '@/libraries/config/meta-tags';
import { defaultProjectSetup, parseProjectSetup, readProjectSetup, parseThreeDProjectViewState, type ProjectViewMode, type ProjectCameraMode, type ProjectThreeDViewState } from '../threed/markers/project-view-state-core';

export class ProjectConfigurationError extends Error {}
export class ProjectConfigurationConflict extends Error {
  constructor(message = 'Project settings changed since this Scene loaded. Your edits are retained. Review the latest Project settings before saving again.') { super(message); }
}
export interface ProjectConfigurationStamp { savedAt: string | null; measurementUnits: MeasurementUnits }
export type ProjectSceneConfiguration = Pick<ProjectThreeDViewState, 'environment' | 'autoRotate' | 'showGrid' | 'showGizmo'>
  & Partial<Pick<ProjectThreeDViewState, 'showControls' | 'showSimulations' | 'interiorView' | 'designTransparency' | 'sunlight' | 'ground' | 'activeLayers'>>
  ;
export interface ProjectConfigurationChanges {
  metaTags?: AppMetaTags;
  measurementUnits?: MeasurementUnits;
  viewMode?: ProjectViewMode;
  cameraMode?: ProjectCameraMode;
  threeD?: Partial<ProjectSceneConfiguration>;
}
export interface ProjectConfigurationRequest { expected: ProjectConfigurationStamp; changes: ProjectConfigurationChanges }
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ProjectConfigurationError('Expected Project configuration fields.');
  return value as Record<string, unknown>;
}
function only(value: Record<string, unknown>, keys: string[]) {
  if (Object.keys(value).some(key => !keys.includes(key))) throw new ProjectConfigurationError('Unsupported Project configuration field.');
}
export function projectConfigurationStamp(config: unknown): ProjectConfigurationStamp {
  const source = config && typeof config === 'object' ? config as Record<string, unknown> : {};
  const view = source.threeDViewState as { savedAt?: unknown } | undefined;
  return { savedAt: typeof view?.savedAt === 'string' ? view.savedAt : typeof source.projectSetupUpdatedAt === 'string' ? source.projectSetupUpdatedAt : null, measurementUnits: readProjectMeasurementUnits(source) };
}
export function assertProjectConfigurationCurrent(config: unknown, expected: unknown) {
  const stamp = record(expected); only(stamp, ['savedAt', 'measurementUnits']);
  if (stamp.savedAt !== null && (typeof stamp.savedAt !== 'string' || !Number.isFinite(Date.parse(stamp.savedAt)))) throw new ProjectConfigurationError('Invalid saved Project settings timestamp.');
  const units = parseMeasurementUnits(stamp.measurementUnits), current = projectConfigurationStamp(config);
  if (stamp.savedAt !== current.savedAt || units !== current.measurementUnits) throw new ProjectConfigurationConflict();
}
/** Called under the owned Project row lock. Returns only changed JSONB top-level keys. */
export function projectConfigurationPatch(config: unknown, input: unknown, now = new Date()): Record<string, unknown> {
  const request = record(input); only(request, ['expected', 'changes']);
  assertProjectConfigurationCurrent(config, request.expected);
  const changes = record(request.changes); only(changes, ['measurementUnits', 'viewMode', 'cameraMode', 'threeD', 'metaTags']);
  if (!Object.keys(changes).length) throw new ProjectConfigurationError('Change a setting before saving.');
  const patch: Record<string, unknown> = {};
  if ('measurementUnits' in changes) patch.measurementUnits = parseMeasurementUnits(changes.measurementUnits);
  const source = config && typeof config === 'object' ? config as Record<string, unknown> : {};
  if ('metaTags' in changes) {
    let submitted: AppMetaTags;
    let previous: AppMetaTags;
    try {
      submitted = parseMetaTags(changes.metaTags);
      previous = readProjectMetaTags(source);
    } catch { throw new ProjectConfigurationError('Invalid Project meta tags. Review the configured fields.'); }
    if (submitted.revision !== previous.revision) throw new ProjectConfigurationConflict();
    patch.metaTags = {
      ...submitted,
      revision: crypto.randomUUID(),
    };
  }
  if ('viewMode' in changes || 'cameraMode' in changes || 'threeD' in changes) {
    if (!source.threeDViewState) {
      const previous = readProjectSetup(source) ?? defaultProjectSetup();
      try {
        patch.projectSetup = parseProjectSetup({
          viewMode: 'viewMode' in changes ? changes.viewMode : previous.viewMode,
          cameraMode: 'cameraMode' in changes ? changes.cameraMode : previous.cameraMode,
          threeD: {
            ...previous.threeD,
            ...('threeD' in changes ? record(changes.threeD) : {}),
          },
        });
      } catch { throw new ProjectConfigurationError('Invalid Project settings. Check the selected values and numeric ranges.'); }
      const prior = projectConfigurationStamp(source).savedAt;
      patch.projectSetupUpdatedAt = new Date(Math.max(now.getTime(), prior ? Date.parse(prior) + 1 : 0)).toISOString();
      return patch;
    }
    const saved = record(source.threeDViewState);
    try { parseThreeDProjectViewState(saved); } catch { throw new ProjectConfigurationError('Saved workspace is invalid. Open and review the Project Scene before saving its settings.'); }
    const next = { ...saved };
    if ('viewMode' in changes) next.viewMode = changes.viewMode;
    if ('cameraMode' in changes) next.cameraMode = changes.cameraMode;
    if ('threeD' in changes) {
      const scene = record(changes.threeD);
      only(scene, ['environment', 'autoRotate', 'showGrid', 'showGizmo', 'showControls', 'showSimulations', 'interiorView', 'designTransparency', 'sunlight', 'ground', 'activeLayers']);
      if (!saved.threeD) throw new ProjectConfigurationError('Save a 3D Scene view before editing environment settings.');
      for (const field of ['sunlight', 'ground'] as const) if (field in scene) only(record(scene[field]), field === 'sunlight' ? ['azimuth', 'elevation'] : ['enabled', 'size', 'height']);
      const fields = scene;
      const previous = record(saved.threeD);
      next.threeD = {
        ...previous,
        ...fields,
      };
    }
    // Advance even for two rapid saves in the same millisecond.
    next.savedAt = new Date(Math.max(now.getTime(), Date.parse(String(saved.savedAt)) + 1)).toISOString();
    try { parseThreeDProjectViewState(next); } catch { throw new ProjectConfigurationError('Invalid Scene settings. Check the selected values and numeric ranges.'); }
    patch.threeDViewState = next;
  }
  return patch;
}
