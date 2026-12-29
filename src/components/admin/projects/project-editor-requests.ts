import { emptyOrganization, parseOrganization, validId, type OrganizationRow } from '@/libraries/services/project/organization';
import { PROJECT_MODULE_TYPES } from '@/libraries/services/project/project-templates';
import { resolveProjectWeatherLocation } from '@/libraries/services/threed/project-weather-core';
import type { EditorData, EditorProject, WeatherSettings } from './project-editor-draft';

async function read(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok) throw new Error(response.status === 401
    ? 'Sign in again to open this Project.'
    : 'Could not load this Project. Check your access and try again.');
  return response.json();
}

function readModules(value: EditorData['modules']) {
  if (!value || !PROJECT_MODULE_TYPES.every(type => Array.isArray(value[type]) &&
    value[type].every(row => validId(row?.id) && typeof row.name === 'string'))) {
    throw new Error('Could not confirm the Project Modules.');
  }
  return value;
}

function organizationRow(row: OrganizationRow, id: number) {
  if (row?.projectId !== id || !validId(row.revision)) throw new Error('Could not confirm Project organization.');
  return {
    revision: row.revision,
    details: parseOrganization(row.details),
  };
}

export async function loadOrganization(id: number, signal: AbortSignal) {
  const rows = await read('/api/project/organization?ids=' + id, signal);
  if (!Array.isArray(rows) || rows.length > 1) throw new Error('Could not load Project organization.');
  return rows.length ? organizationRow(rows[0], id) : {
    details: emptyOrganization,
    revision: 0,
  };
}

async function loadWeather(id: number, signal: AbortSignal): Promise<WeatherSettings> {
  const result = await read('/api/project/weather/settings?projectId=' + id, signal);
  if (!result?.success || result.data?.projectId !== id || !('setting' in result.data)) {
    throw new Error('Could not load Weather Settings.');
  }
  return result.data;
}

function ownedProject(value: EditorProject, owner: string, id?: number) {
  return validId(value?.id) && (id === undefined || value.id === id) && value.userId === owner &&
    typeof value.name === 'string' && 'config' in value;
}

export async function loadProject(id: number, owner: string, signal: AbortSignal): Promise<EditorData> {
  const result = await read('/api/project?id=' + id, signal);
  if (!result?.success || !ownedProject(result.data, owner, id)) throw new Error('Only the Project owner can edit this Project.');
  const project: EditorProject = result.data;
  const [modules, weather, organization] = await Promise.all([
    read('/api/project/modules?projectId=' + id, signal).then(result => readModules(result?.success && result.data)).catch(() => null),
    loadWeather(id, signal).catch(() => null),
    project.isActive === false ? null : loadOrganization(id, signal).catch(() => null),
  ]);
  signal.throwIfAborted();
  return {
    project,
    modules,
    weather,
    organization,
  };
}

export class ProjectSaveError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function saveProject(data: EditorData, body: Record<string, unknown>, signal: AbortSignal): Promise<EditorData & { markerCount?: number }> {
  const { id, userId } = data.project;
  const creating = id === null;
  const unconfirmed = creating
    ? 'Creation could not be confirmed. Check All Projects before trying again.'
    : 'Save could not be confirmed. Your edits are retained. Check the saved Project before retrying.';
  const response = await fetch(creating ? '/api/project' : '/api/project?id=' + id, {
    method: creating ? 'POST' : 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  }).catch(() => { throw new ProjectSaveError(unconfirmed, 0); });
  const result = await response.json().catch(() => null);
  signal.throwIfAborted();
  if (!response.ok || !result?.success) {
    const message = response.status === 401 ? 'Sign in again before saving. Your edits are retained.' : result?.error || unconfirmed;
    throw new ProjectSaveError(message, response.status);
  }
  const project: EditorProject = result.data;
  if (!ownedProject(project, userId, id ?? undefined) || project.id === null) throw new ProjectSaveError(unconfirmed, 0);
  const projectId = project.id;
  let organization = data.organization;
  let modules = data.modules;
  try {
    if (body.expectedModules) modules = readModules(result.modules);
    if (body.organization) {
      organization = organizationRow(result.organization, projectId);
      if (organization.revision !== (data.organization?.revision ?? 0) + 1) {
        throw new Error('Unexpected organization revision.');
      }
    }
  } catch {
    throw new ProjectSaveError(unconfirmed, 0);
  }
  if (project.isActive === false) organization = null;
  else if (!body.organization && data.project.isActive === false) {
    organization = await loadOrganization(projectId, signal).catch(() => null);
  }

  // Clearing an override can reveal a location from the owner's Weather logs.
  // A failed read after a confirmed write must never make the user repeat that write.
  let weather = data.weather;
  if (weather) {
    const resolved = resolveProjectWeatherLocation(project.originLatitude, project.originLongitude, project.metadata,
      weather.locationSource === 'module' ? weather.location ?? undefined : undefined);
    weather = resolved.locationSource === 'module' && weather.locationSource !== 'module'
      ? await loadWeather(projectId, signal).catch(() => null)
      : {
        ...weather,
        ...resolved,
      };
  }
  signal.throwIfAborted();
  return {
    project,
    modules,
    weather,
    organization,
    ...(body.coordinateCalibration && Number.isSafeInteger(result.markerCount) && result.markerCount >= 0
      ? { markerCount: result.markerCount }
      : {}),
  };
}
