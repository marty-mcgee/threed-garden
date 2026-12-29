import type { project } from '@/libraries/schema/project';
import { PROJECT_CAPTURES } from '@/libraries/config/project-showcase';
import { parseProjectFeaturedImage, readProjectFeaturedImage } from '@/libraries/services/project/featured-image';
import { emptyOrganization, parseOrganization, type OrganizationRow } from '@/libraries/services/project/organization';
import { PROJECT_MODULE_TYPES, type ProjectTemplateModuleType } from '@/libraries/services/project/project-templates';
import { projectCalibrationStamp } from '@/libraries/services/project/editor-stamps';
import { projectWeatherLocation, type ProjectWeatherLocationSetting, type ProjectWeatherSnapshot } from '@/libraries/services/threed/project-weather-core';
import { DEFAULT_THREED_METERS_PER_SCENE_UNIT, calibrateThreeDGeographicOrigin } from '@/libraries/services/threed/markers/map-coordinate-core';
import type { ProjectModuleChanges, ProjectModuleRecord } from './ProjectModulesEditor';
import { parseMetaTags, readProjectMetaTags } from '@/libraries/config/meta-tags';
import { projectConfigurationStamp, type ProjectConfigurationChanges } from '@/libraries/services/project/configuration';
import {
  DEFAULT_SCENE_SUNLIGHT,
  defaultProjectSetup,
  readProjectSetup,
  readThreeDProjectViewStateFromConfig,
  resolveProjectSimulationVisibility,
} from '@/libraries/services/threed/markers/project-view-state-core';

export function settings(config: unknown) {
  const savedSetup = readProjectSetup(config);
  const setup = savedSetup ?? defaultProjectSetup();
  const view = readThreeDProjectViewStateFromConfig(config);
  const scene = view?.threeD ?? setup.threeD;
  return {
    metaTags: readProjectMetaTags(config),
    measurementUnits: projectConfigurationStamp(config).measurementUnits,
    viewMode: view?.viewMode ?? setup.viewMode,
    cameraMode: view?.cameraMode ?? setup.cameraMode,
    environment: scene.environment,
    autoRotate: scene.autoRotate,
    showGrid: scene?.showGrid ?? false,
    showGizmo: scene?.showGizmo ?? false,
    showSimulations: resolveProjectSimulationVisibility(view?.threeD, savedSetup?.threeD),
    designTransparency: scene?.designTransparency ?? false,
    interiorView: view?.threeD?.interiorView ?? 'off' as const,

    azimuth: String(scene.sunlight?.azimuth ?? DEFAULT_SCENE_SUNLIGHT.azimuth),
    elevation: String(scene.sunlight?.elevation ?? DEFAULT_SCENE_SUNLIGHT.elevation),
    groundEnabled: scene?.ground?.enabled ?? false,
    groundSize: String(scene?.ground?.size ?? 200),
    groundHeight: String(scene?.ground?.height ?? -.1),
    activeLayers: scene?.activeLayers ?? [],
  };
}
export type Settings = ReturnType<typeof settings>;
export function configurationChanges(before: Settings, after: Settings): ProjectConfigurationChanges {
  const result: ProjectConfigurationChanges = {};
  const scene: NonNullable<ProjectConfigurationChanges['threeD']> = {};
  if (JSON.stringify(before.metaTags) !== JSON.stringify(after.metaTags)) result.metaTags = after.metaTags;
  if (before.measurementUnits !== after.measurementUnits) result.measurementUnits = after.measurementUnits;
  if (before.viewMode !== after.viewMode) result.viewMode = after.viewMode;
  if (before.cameraMode !== after.cameraMode) result.cameraMode = after.cameraMode;
  for (const key of ['environment', 'autoRotate', 'showGrid', 'showGizmo', 'showSimulations', 'designTransparency', 'interiorView'] as const) if (before[key] !== after[key]) Object.assign(scene, { [key]: after[key] });
  if (before.azimuth !== after.azimuth || before.elevation !== after.elevation) scene.sunlight = {
    azimuth: Number(after.azimuth),
    elevation: Number(after.elevation),
  };
  if (before.groundEnabled !== after.groundEnabled || before.groundSize !== after.groundSize || before.groundHeight !== after.groundHeight) scene.ground = {
    enabled: after.groundEnabled,
    size: Number(after.groundSize),
    height: Number(after.groundHeight),
  };
  if (JSON.stringify([...before.activeLayers].sort()) !== JSON.stringify([...after.activeLayers].sort())) scene.activeLayers = after.activeLayers;
  if (Object.keys(scene).length) result.threeD = scene;
  return result;
}


type ModuleType = ProjectTemplateModuleType;
type ProjectRow = typeof project.$inferSelect;
type PointKey = `point${'A' | 'B'}${'LocalX' | 'LocalZ' | 'Latitude' | 'Longitude'}`;
export type CalibrationDraft = Record<PointKey, string>;
export type EditorProject = Pick<ProjectRow, 'name' | 'description' | 'isPublic' | 'isActive' | 'slug' |
  'originLatitude' | 'originLongitude' | 'originAltitude' | 'headingDegrees' | 'metersPerSceneUnit' |
  `calibration${Capitalize<PointKey>}`> & {
  id: number | null;
  config: unknown;
  metadata?: unknown;
  createdAt?: string;
  userId: string;
};
export type WeatherSettings = Pick<ProjectWeatherSnapshot, 'location' | 'providerConfigured'> & {
  setting: ProjectWeatherLocationSetting | null;
  locationSource: NonNullable<ProjectWeatherSnapshot['locationSource']>;
};
export type EditorData = {
  project: EditorProject;
  weather: WeatherSettings | null;
  organization: Pick<OrganizationRow, 'revision' | 'details'> | null;
  modules: Record<ModuleType, ProjectModuleRecord[]> | null;
};

export function newProject(userId: string): EditorData {
  return {
    project: {
      userId,
      id: null,
      name: '',
      description: '',
      isPublic: false,
      isActive: true,
      slug: '',
      config: { measurementUnits: 'imperial' },
      metersPerSceneUnit: String(DEFAULT_THREED_METERS_PER_SCENE_UNIT),
      headingDegrees: '0',
      originAltitude: '0',
      originLatitude: null,
      originLongitude: null,
      calibrationPointALocalX: null,
      calibrationPointALocalZ: null,
      calibrationPointALatitude: null,
      calibrationPointALongitude: null,
      calibrationPointBLocalX: null,
      calibrationPointBLocalZ: null,
      calibrationPointBLatitude: null,
      calibrationPointBLongitude: null,
    },
    weather: null,
    organization: {
      revision: 0,
      details: emptyOrganization,
    },
    modules: null,
  };
}

export function assignedIds(data: EditorData, type: ModuleType) {
  return data.modules?.[type].filter(row => row.isActive !== false).map(row => row.id) ?? [];
}

export function projectDraft({ project, weather, organization }: EditorData) {
  const image = readProjectFeaturedImage(project.metadata);
  const details = organization?.details ?? emptyOrganization;
  const initialLocal = project.id === null ? '' : '0';
  return {
    details: {
      name: project.name,
      description: project.description ?? '',
      featured_image: image === undefined ? PROJECT_CAPTURES.find(item => item.id === project.id)?.featured_image ?? '' : image ?? '',
      isPublic: project.isPublic === true,
      isActive: project.isActive !== false,
    },
    configuration: settings(project.config),
    calibration: {
      pointALocalX: project.calibrationPointALocalX ?? initialLocal,
      pointALocalZ: project.calibrationPointALocalZ ?? initialLocal,
      pointALatitude: project.calibrationPointALatitude ?? project.originLatitude ?? '',
      pointALongitude: project.calibrationPointALongitude ?? project.originLongitude ?? '',
      pointBLocalX: project.calibrationPointBLocalX ?? '',
      pointBLocalZ: project.calibrationPointBLocalZ ?? '',
      pointBLatitude: project.calibrationPointBLatitude ?? '',
      pointBLongitude: project.calibrationPointBLongitude ?? '',
    },
    weather: {
      latitude: weather?.location ? String(weather.location.latitude) : '',
      longitude: weather?.location ? String(weather.location.longitude) : '',
    },
    organization: {
      ...details,
      tags: details.tags.join(', '),
    },
    moduleChanges: {} as Partial<Record<ModuleType, boolean>>,
    assignments: {
      moduleAdditions: [],
      moduleRemovals: [],
    } as ProjectModuleChanges,
  };
}

export type ProjectDraft = ReturnType<typeof projectDraft>;
export type EditorTab = 'setup' | 'modules' | 'options' | 'advanced';

const differs = (left: unknown, right: unknown) => JSON.stringify(left) !== JSON.stringify(right);

export function dirtyTabs(saved: ProjectDraft, draft: ProjectDraft) {
  const { measurementUnits, ...advanced } = configurationChanges(saved.configuration, draft.configuration);
  return {
    setup: differs(saved.details, draft.details) || measurementUnits !== undefined || Object.keys(draft.moduleChanges).length > 0,
    modules: differs(saved.assignments, draft.assignments),
    options: differs(saved.organization, draft.organization),
    advanced: differs(saved.calibration, draft.calibration) || differs(saved.weather, draft.weather) || Object.keys(advanced).length > 0,
  };
}

// Acknowledgement applies only to fields in the submitted snapshot.
export function retainNewerEdits(current: ProjectDraft, submitted: ProjectDraft, baseline: ProjectDraft) {
  const saved = { ...baseline };
  const revision = saved.configuration.metaTags.revision;
  for (const group of Object.keys(saved) as (keyof ProjectDraft)[]) {
    if (group === 'assignments' || group === 'moduleChanges') continue;
    for (const [key, value] of Object.entries(current[group])) {
      if (differs(value, Reflect.get(submitted[group], key))) {
        Object.assign(saved, { [group]: { ...saved[group], [key]: value } });
      }
    }
  }
  saved.configuration = {
    ...saved.configuration,
    metaTags: {
      ...saved.configuration.metaTags,
      revision,
    },
  };
  return saved;
}

export function calibrationInput(draft: CalibrationDraft) {
  const point = (prefix: 'pointA' | 'pointB') => ({
    localX: draft[`${prefix}LocalX`],
    localZ: draft[`${prefix}LocalZ`],
    latitude: draft[`${prefix}Latitude`],
    longitude: draft[`${prefix}Longitude`],
  });
  return {
    pointA: point('pointA'),
    pointB: point('pointB'),
  };
}

export function previewCalibration(draft: CalibrationDraft, altitude: string) {
  const point = ({ localX, localZ, latitude, longitude }: ReturnType<typeof calibrationInput>['pointA']) => ({
    local: {
      x: Number(localX),
      z: Number(localZ),
    },
    geographic: {
      latitude: Number(latitude),
      longitude: Number(longitude),
    },
  });
  if (Object.values(draft).some(value => !value.trim() || !Number.isFinite(Number(value)))) {
    throw new Error('Enter both local and GPS coordinates for Point A and Point B.');
  }
  const input = calibrationInput(draft);
  return calibrateThreeDGeographicOrigin({
    pointA: point(input.pointA),
    pointB: point(input.pointB),
    originAltitude: Number(altitude),
  });
}

export class EditorValidationError extends Error {
  constructor(message: string, public tab: EditorTab, public selector: string) {
    super(message);
  }
}

export function projectRequest(data: EditorData, saved: ProjectDraft, draft: ProjectDraft) {
  const { project } = data;
  const creating = project.id === null;
  const { details, calibration, weather, organization, assignments, moduleChanges } = draft;
  if (!details.name.trim()) throw new EditorValidationError('Project name is required.', 'setup', '[id$="-name"]');
  if (details.featured_image !== saved.details.featured_image) {
    try { parseProjectFeaturedImage(details.featured_image); }
    catch { throw new EditorValidationError('Enter an App image path or HTTPS URL.', 'setup', '[id$="-featured-image"]'); }
  }

  const changes = configurationChanges(saved.configuration, draft.configuration);
  if (changes.metaTags) {
    const { tags } = changes.metaTags;
    for (const tag of tags) {
      try {
        parseMetaTags({
          ...changes.metaTags,
          tags: [tag],
        });
      } catch (reason) {
        throw new EditorValidationError(
          reason instanceof Error ? reason.message : 'Check the Project meta tag.',
          'advanced',
          `[aria-label="Project Content for ${tag.name}"]`,
        );
      }
    }
  }
  if (creating) changes.threeD = {
    ...changes.threeD,
    showSimulations: draft.configuration.showSimulations,
  };
  const body: Record<string, unknown> = {};
  if (Object.keys(changes).length) body.configuration = {
    expected: projectConfigurationStamp(project.config),
    changes,
  };

  if (creating) {
    Object.assign(body, details);
    body.modules = PROJECT_MODULE_TYPES.filter(type => moduleChanges[type] ?? type === 'threed');
  } else {
    const expected: Record<string, unknown> = {};
    for (const key of Object.keys(details) as (keyof typeof details)[]) {
      if (saved.details[key] === details[key]) continue;
      expected[key] = key === 'featured_image' ? readProjectFeaturedImage(project.metadata) ?? null : saved.details[key];
      body[key] = details[key];
    }
    if (Object.keys(expected).length) body.expectedDetails = expected;
    const touched = PROJECT_MODULE_TYPES.filter(type => moduleChanges[type] !== undefined ||
      assignments.moduleAdditions.some(item => item.type === type) || assignments.moduleRemovals.some(item => item.type === type));
    if (touched.length) {
      if (!data.modules) throw new EditorValidationError('Reload the Project to review Module assignments.', 'modules', 'legend');
      body.expectedModules = Object.fromEntries(touched.map(type => [type, assignedIds(data, type)]));
      if (Object.keys(moduleChanges).length) body.moduleChanges = moduleChanges;
      if (assignments.moduleAdditions.length) body.moduleAdditions = assignments.moduleAdditions;
      if (assignments.moduleRemovals.length) body.moduleRemovals = assignments.moduleRemovals;
    }
  }

  if (differs(calibration, saved.calibration)) {
    try { previewCalibration(calibration, project.originAltitude); }
    catch (error) {
      const field = Object.entries(calibration).find(([, value]) => !value.trim())?.[0] ?? 'pointALocalX';
      throw new EditorValidationError(error instanceof Error ? error.message : 'Check both calibration points.', 'advanced', '#calibration-' + field);
    }
    body.coordinateCalibration = calibrationInput(calibration);
    if (!creating) body.expectedCalibration = projectCalibrationStamp(project);
  }
  if (differs(weather, saved.weather)) {
    const coordinates = projectWeatherLocation(weather.latitude, weather.longitude);
    if (!coordinates && (weather.latitude.trim() || weather.longitude.trim())) {
      throw new EditorValidationError('Enter both Weather coordinates within their valid ranges.', 'advanced', '#weather-settings input');
    }
    const location = coordinates ? {
      version: 1,
      ...coordinates,
    } : null;
    if (creating) body.weatherLocation = location;
    else if (data.weather) body.weatherSettings = {
      expected: data.weather.setting,
      location,
    };
    else throw new EditorValidationError('Reload Weather before saving its location.', 'advanced', '#weather-settings');
  }
  if (differs(organization, saved.organization)) {
    if (!details.isActive || !data.organization) {
      throw new EditorValidationError('Keep the Project active to save organization changes.', 'setup', '[id$="-active"]');
    }
    try {
      body.organization = {
        revision: data.organization.revision,
        ...parseOrganization({
          ...organization,
          tags: organization.tags.split(',').map(tag => tag.trim()).filter(Boolean),
        }),
      };
    } catch {
      throw new EditorValidationError('Use up to 12 tags of 32 characters each.', 'options', '[name="tags"]');
    }
  }
  return body;
}
