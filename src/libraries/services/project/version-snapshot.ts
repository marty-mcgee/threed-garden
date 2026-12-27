import type { ProjectDuplicateDraft } from './duplicate-project-graph';
import { stairEnvelope, type PlanPoint } from '../threed/design/document';

export type ProjectVersionSnapshot = ProjectDuplicateDraft & {
  version: 1;
  metersPerSceneUnit: number;
  groups: NonNullable<ProjectDuplicateDraft['groups']>;
  terrain: Exclude<ProjectDuplicateDraft['terrain'], undefined>;
};

// Store only a bounded SVG path. No markup, Project text, asset URLs or camera captures.
export function versionPreview({ architecture, viewState }: Pick<ProjectVersionSnapshot, 'architecture' | 'viewState'>): string | null {
  try {
    const { design, threeD } = viewState;
    if (!design || (threeD && !threeD.activeLayers.includes('designs'))) return null;
    const doc = architecture.document;
    const shown = new Set(design.visibleLevelIds ?? (design.showAllLevels ? doc.levels.map(level => level.id) : [design.levelId]));
    const nodes = new Map(doc.nodes.map(node => [node.id, node]));
    const point = (id: string) => nodes.get(id)!;
    const paths: PlanPoint[][] = [];
    for (const wall of doc.walls) {
      if (shown.has(wall.levelId)) paths.push([point(wall.start), point(wall.end)]);
    }
    for (const surface of [...doc.floors, ...(design.showRoofs ? doc.roofs : [])]) {
      if (shown.has(surface.levelId)) paths.push(surface.vertices.map(point));
    }
    for (const stair of doc.stairs ?? []) {
      if (shown.has(stair.levelId)) paths.push(stairEnvelope(doc, stair));
    }
    if (!paths.length) return null;
    const points = paths.flat();
    if (points.length > 8000) return null;
    const xs = points.map(item => item.x);
    const zs = points.map(item => item.z);
    const left = Math.min(...xs);
    const top = Math.min(...zs);
    const width = Math.max(...xs) - left;
    const height = Math.max(...zs) - top;
    const scale = Math.min(300 / width, 160 / height);
    if (!Number.isFinite(scale)) return null;
    const path = paths.map(line => 'M' + line.map(({ x, z }) =>
      Math.round(160 + (x - left - width / 2) * scale) + ' ' +
      Math.round(90 + (z - top - height / 2) * scale)
    ).join('L') + (line.length > 2 ? 'Z' : '')).join('');
    return path.length <= 65536 ? path : null;
  } catch {
    return null;
  }
}
