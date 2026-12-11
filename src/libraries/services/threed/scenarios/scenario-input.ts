import { isSoccerKickHandoff, type SoccerKickHandoff } from '../physics/soccer-kick-handoff';

export class ScenarioInputError extends Error {}

export type ScenarioSetup = {
  version: 1;
  kind: 'soccer' | 'farming' | 'outline';
  environmentMarkerId: string | null;
  sensorGroupId: string | null;
  simulationIds?: number[];
  parallelWithPrevious?: number[];
  kickHandoff?: SoccerKickHandoff;
};

export function parseScenarioSetup(value: unknown): ScenarioSetup | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ScenarioInputError('Invalid Scenario setup.');
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !['version', 'kind', 'environmentMarkerId', 'sensorGroupId', 'simulationIds', 'parallelWithPrevious', 'kickHandoff'].includes(key))
    || input.version !== 1 || (input.kind !== 'soccer' && input.kind !== 'farming' && input.kind !== 'outline')) throw new ScenarioInputError('Invalid Scenario setup.');
  if (Object.hasOwn(input, 'simulationIds') && (!Array.isArray(input.simulationIds)
    || input.simulationIds.length < 1 || input.simulationIds.length > 100
    || input.simulationIds.some(id => !Number.isSafeInteger(id) || id < 1))) {
    throw new ScenarioInputError('Choose between 1 and 100 Simulations for the Sequence.');
  }
  if (input.kickHandoff !== undefined && (!input.simulationIds || !isSoccerKickHandoff(input.kickHandoff))) {
    throw new ScenarioInputError('Choose a valid Target Handoff for the Simulation sequence.');
  }
  if (input.parallelWithPrevious !== undefined) {
    const boundaries = input.parallelWithPrevious;
    if (!Array.isArray(input.simulationIds) || !Array.isArray(boundaries)
      || boundaries.some((index, offset) => !Number.isSafeInteger(index) || index < 1
        || index >= (input.simulationIds as number[]).length || (offset > 0 && index <= boundaries[offset - 1]))) {
      throw new ScenarioInputError('Invalid simultaneous Simulation groups.');
    }
    for (const group of scenarioGroups(input.simulationIds, boundaries)) {
      if (group.length > 6 || new Set(group).size !== group.length) throw new ScenarioInputError('A simultaneous group can contain up to six different Simulations.');
    }
  }
  if (input.kind === 'outline' && (!input.simulationIds || input.environmentMarkerId !== null || input.sensorGroupId !== null)) {
    throw new ScenarioInputError('A Sequence outline requires Simulations and empty setup bindings.');
  }
  if (input.environmentMarkerId !== null && (typeof input.environmentMarkerId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(input.environmentMarkerId))) throw new ScenarioInputError('Invalid environment Model marker.');
  if (input.sensorGroupId !== null && (typeof input.sensorGroupId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(input.sensorGroupId))) throw new ScenarioInputError('Invalid Sensor Group.');
  if (input.kind === 'farming' && input.sensorGroupId !== null) throw new ScenarioInputError('Farming setup cannot select a Sensor Group.');
  return input as ScenarioSetup;
}

/** Each index marked parallel joins the group immediately above it. Older records have one member per group. */
export function scenarioGroups<T>(items: readonly T[], parallelWithPrevious: readonly number[] = []): T[][] {
  const groups: T[][] = [];
  const joined = new Set(parallelWithPrevious);
  items.forEach((item, index) => {
    if (index && joined.has(index)) groups.at(-1)!.push(item);
    else groups.push([item]);
  });
  return groups;
}

export function positiveId(value: unknown, label: string): number {
  const number = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(number) || number < 1) throw new ScenarioInputError(`${label} must be a positive integer.`);
  return number;
}

export function scenarioFields(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ScenarioInputError('Invalid Scenario.');
  const input = value as Record<string, unknown>;
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const slug = typeof input.slug === 'string' ? input.slug.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (!name || name.length > 120) throw new ScenarioInputError('Name must be 1–120 characters.');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100) throw new ScenarioInputError('Slug must be 1–100 lowercase letters, numbers or hyphen-separated words.');
  if (description.length > 2000) throw new ScenarioInputError('Description must be at most 2,000 characters.');
  if (typeof input.isActive !== 'boolean') throw new ScenarioInputError('Active must be true or false.');
  return { name, slug, description: description || null, isActive: input.isActive };
}

const sortKeys = ['name', 'slug', 'project', 'active', 'createdAt'] as const;
export type ScenarioSort = typeof sortKeys[number];
export function scenarioListQuery(params: URLSearchParams) {
  const limit = params.has('limit') ? positiveId(params.get('limit'), 'Limit') : 25;
  const offsetRaw = params.get('offset') ?? '0';
  if (!/^\d+$/.test(offsetRaw) || !Number.isSafeInteger(Number(offsetRaw)) || Number(offsetRaw) > 1_000_000) throw new ScenarioInputError('Invalid offset.');
  const search = params.get('search')?.trim() ?? '';
  const sort = params.get('sort') ?? 'name';
  const direction = params.get('direction') ?? 'asc';
  const active = params.get('isActive');
  if (active !== null && active !== 'true' && active !== 'false') throw new ScenarioInputError('Invalid active filter.');
  if (limit > 100 || search.length > 120 || !sortKeys.includes(sort as ScenarioSort) || !['asc', 'desc'].includes(direction)) throw new ScenarioInputError('Invalid list query.');
  return {
    limit, offset: Number(offsetRaw), search,
    sort: sort as ScenarioSort, direction: direction as 'asc' | 'desc',
    projectId: params.has('projectId') ? positiveId(params.get('projectId'), 'Project ID') : null,
    isActive: active === null ? null : active === 'true',
  };
}
