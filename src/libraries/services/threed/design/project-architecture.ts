import type { ThreeDGroup } from './groups';
import type { ProjectEstimate } from './estimate-contract';
import { entityLevelId, levelDocument, newDesign, validateDesign, type DesignDocument, type DesignLevel } from './document';
import { designHistory, type DesignHistory } from './history';
import { defaultDesignWorkspace, parseDesignWorkspace, reconcileDesignLevels, type ProjectDesignWorkspaceState } from './workspace-state';

/** Editable architectural content in project.config; not a separate record or Scene. */
export interface ProjectArchitecture { version: 1; document: DesignDocument }
export class ProjectArchitectureError extends Error {}
function checkArchitectureSize(document: DesignDocument) {
  if (new TextEncoder().encode(JSON.stringify(document)).length > 1_048_576) throw new Error('Architectural content exceeds 1 MiB.');
}
export function parseProjectArchitecture(value: unknown): ProjectArchitecture {
  try {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected architectural content.');
    const item = value as Record<string, unknown>;
    if (item.version !== 1 || Object.keys(item).some(key => !['version', 'document'].includes(key))) throw new Error('Unsupported architecture fields.');
    const document = validateDesign(item.document);
    checkArchitectureSize(document);
    return { version: 1, document };
  } catch (error) { throw new ProjectArchitectureError(error instanceof Error ? error.message : 'Invalid architectural content.'); }
}
export function readProjectArchitecture(config: unknown): ProjectArchitecture | undefined {
  if (!config || typeof config !== 'object' || !('threeDArchitecture' in config)) return undefined;
  return parseProjectArchitecture((config as Record<string, unknown>).threeDArchitecture);
}
export interface ProjectArchitectureDraft {
  estimate?: ProjectEstimate;
  savedEstimate?: string;
  estimateConflict?: boolean;
  history: DesignHistory;
  saved: string;
  selected: string | null;
  workspace?: ProjectDesignWorkspaceState;
  savedWorkspace?: string;
  groups?: ThreeDGroup[];
  savedGroups?: string;
  modelPositions?: Record<string, { x: number; z: number }>;
}
export function projectArchitectureDraft(content?: ProjectArchitecture, preferences?: ProjectDesignWorkspaceState): ProjectArchitectureDraft {
  const document = content ? parseProjectArchitecture(content).document : newDesign();
  const history = designHistory(document);
  const workspace = preferences ? parseDesignWorkspace(preferences) : defaultDesignWorkspace();
  const draft = reconcileArchitectureSelection({
    history,
    saved: JSON.stringify(history.present),
    selected: workspace.selectedEntityId,
    workspace,
  });
  return { ...draft, savedWorkspace: JSON.stringify(draft.workspace) };
}
/** Hydrate clean placeholders/caches only; never erase an actual unsaved edit. */
export function hydrateArchitectureDraft(draft: ProjectArchitectureDraft | undefined, content?: ProjectArchitecture, preferences?: ProjectDesignWorkspaceState, estimate?: ProjectEstimate): ProjectArchitectureDraft {
  if (draft && architectureIsDirty(draft)) {
    const savedEstimate = JSON.stringify(estimate);
    if (savedEstimate === draft.savedEstimate) return draft;
    // A Project switch may fetch a newer estimate while the local Design is dirty.
    const edited = draft.estimate && JSON.stringify(draft.estimate) !== draft.savedEstimate;
    return {
      ...draft,
      estimate: edited ? draft.estimate : estimate,
      savedEstimate,
      estimateConflict: !!edited && JSON.stringify(draft.estimate) !== savedEstimate,
    };
  }
  return {
    ...projectArchitectureDraft(content, preferences),
    estimate,
    savedEstimate: JSON.stringify(estimate),
  };
}
export const architectureIsDirty = (draft: ProjectArchitectureDraft) => JSON.stringify(draft.history.present) !== draft.saved
  || JSON.stringify(draft.estimate) !== draft.savedEstimate
  || Boolean(Object.keys(draft.modelPositions ?? {}).length)
  || JSON.stringify(draft.groups ?? []) !== (draft.savedGroups ?? '[]')
  || (draft.workspace !== undefined && JSON.stringify(draft.workspace) !== draft.savedWorkspace);
/** Acknowledges captured source only, retaining edits completed during Project Save. */
export function acknowledgeArchitecture(draft: ProjectArchitectureDraft, captured: ProjectArchitecture, workspace?: ProjectDesignWorkspaceState): ProjectArchitectureDraft {
  return { ...draft, saved: JSON.stringify(parseProjectArchitecture(captured).document), ...(workspace ? { savedWorkspace: JSON.stringify(parseDesignWorkspace(workspace)) } : {}) };
}
/** Imported IDs are local portability references, never overwrite or access authority. */
export function importProjectArchitecture(current: DesignDocument, input: unknown, mode: 'merge' | 'replace', makeId: () => string): DesignDocument {
  const incoming = validateDesign(input), ids = new Map<string, string>();
  const used = new Set([current.levels, current.nodes, current.walls, current.floors, current.roofs, current.openings, current.roofOpenings, current.stairs ?? []].flatMap(items => items.map(item => item.id)));
  for (const item of [incoming.levels, incoming.nodes, incoming.walls, incoming.floors, incoming.roofs, incoming.openings, incoming.roofOpenings, incoming.stairs ?? []].flat()) {
    let next = makeId(); let attempts = 0;
    while (used.has(next)) { if (++attempts > 20) throw new Error('Unable to allocate imported entity IDs.'); next = makeId(); }
    used.add(next); ids.set(item.id, next);
  }
  const id = (old: string) => ids.get(old)!;
  const names = new Set(mode === 'merge' ? current.levels.map(level => level.name.toLowerCase()) : []);
  const levels = incoming.levels.map(level => {
    const base = level.name.slice(0, 48); let name = level.name, suffix = 2;
    while (names.has(name.toLowerCase())) name = `${base} (${suffix++})`;
    names.add(name.toLowerCase()); return { ...level, id: id(level.id), name };
  });
  const imported = { ...incoming, levels,
    ...(incoming.stairs && { stairs: incoming.stairs.map(stair => ({
      ...stair,
      id: id(stair.id),
      levelId: id(stair.levelId),
      anchor: id(stair.anchor),
    })) }),
    nodes: incoming.nodes.map(node => ({ ...node, id: id(node.id) })),
    walls: incoming.walls.map(wall => ({ ...wall, id: id(wall.id), levelId: id(wall.levelId), start: id(wall.start), end: id(wall.end) })),
    floors: incoming.floors.map(floor => ({ ...floor, id: id(floor.id), levelId: id(floor.levelId), vertices: floor.vertices.map(id) })),
    roofs: incoming.roofs.map(roof => ({ ...roof, id: id(roof.id), levelId: id(roof.levelId), vertices: roof.vertices.map(id) })),
    openings: incoming.openings.map(opening => ({ ...opening, id: id(opening.id), wallId: id(opening.wallId) })),
    roofOpenings: incoming.roofOpenings.map(opening => ({ ...opening, id: id(opening.id), roofId: id(opening.roofId) })),
  };
  if (mode === 'replace') return validateDesign(imported);
  return validateDesign({ ...current, version: Math.max(current.version, incoming.version),
    ...((current.stairs || imported.stairs) && { stairs: [...(current.stairs ?? []), ...(imported.stairs ?? [])] }),
    levels: [...current.levels, ...imported.levels], nodes: [...current.nodes, ...imported.nodes], walls: [...current.walls, ...imported.walls], floors: [...current.floors, ...imported.floors], roofs: [...current.roofs, ...imported.roofs], openings: [...current.openings, ...imported.openings], roofOpenings: [...current.roofOpenings, ...imported.roofOpenings] });
}

/** Copy a Level in place in plan. The destination elevation moves the whole copy in 3D. */
export function duplicateDesignLevel(
  doc: DesignDocument,
  sourceLevelId: string,
  destination: Pick<DesignLevel, 'name' | 'elevation'>,
  makeId: () => string,
): DesignDocument {
  if (!doc.levels.some(level => level.id === sourceLevelId)) throw new Error('Choose an existing Level to duplicate.');
  if (doc.levels.length >= 20) throw new Error('A Design can contain at most 20 Levels.');
  const name = destination.name.trim();
  if (doc.levels.some(level => level.name.toLowerCase() === name.toLowerCase())) throw new Error('A Level with that name already exists.');
  const source = {
    ...levelDocument(doc, sourceLevelId),
    levels: [{
      id: sourceLevelId,
      name,
      elevation: destination.elevation,
    }],
  };
  const merged = importProjectArchitecture(doc, source, 'merge', makeId);
  checkArchitectureSize(merged);
  return merged;
}

/** Keep the current Level and object selection consistent with the visible Design geometry. */
export function reconcileArchitectureSelection(draft: ProjectArchitectureDraft): ProjectArchitectureDraft {
  const doc = draft.history.present;
  const workspace = draft.workspace && reconcileDesignLevels(draft.workspace, doc.levels);
  if (draft.selected) {
    const levelId = entityLevelId(doc, draft.selected);
    const shown = workspace?.visibleLevelIds ?? (workspace?.showAllLevels === false ? [workspace.levelId] : undefined);
    if (!levelId || workspace?.lockedLevelIds?.includes(levelId) || (shown && !shown.includes(levelId))) return {
      ...draft,
      selected: null,
      workspace: {
        ...(workspace ?? defaultDesignWorkspace()),
        selectedEntityId: null,
      },
    };
  }
  return workspace === draft.workspace ? draft : { ...draft, workspace };
}
