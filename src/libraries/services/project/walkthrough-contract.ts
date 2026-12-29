export const targets = [
  'Add',
  'Assets',
  'Tools',
  'Scene',
  'Estimates',
  'Patio / Driveway',
  'Save As',
  'Dashboard',
  'Design Mode',
  'Project Measurement Units',
  'Wall',
  'Select',
  'Dimensions',
  'Floor',
  'Door',
  'Window',
  '3D View',
  'Save Project',
] as const;

export type WalkthroughHint = [typeof targets[number], string];
export interface Definition {
  name: string;
  objective: string;
  hints: WalkthroughHint[];
}
export interface WalkthroughRow extends Definition {
  id: number;
  revision: number;
}

export function canManage(scope: string, superAdmin: boolean, ownsProject: boolean) {
  return scope === 'mine' || (scope === 'installation' && superAdmin) || (scope === 'project' && ownsProject);
}

export class InvalidWalkthrough extends Error {}

export function text(value: unknown, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new InvalidWalkthrough();
  return value.trim();
}

export function parseDefinition(input: unknown): Definition {

  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(key => !['name', 'objective', 'hints'].includes(key))) throw new InvalidWalkthrough();
  const value = input as Definition;
  if (!Array.isArray(value.hints) || !value.hints.length || value.hints.length > 12) throw new InvalidWalkthrough();
  return {
    name: text(value.name, 96),
    objective: text(value.objective, 240),
    hints: value.hints.map(pair => {
      if (!Array.isArray(pair) || pair.length !== 2 || !targets.includes(pair[0])) throw new InvalidWalkthrough();
      return [pair[0], text(pair[1], 400)];
    }),
  };
}
