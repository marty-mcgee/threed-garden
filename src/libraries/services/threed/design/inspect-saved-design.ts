import { createHash } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import type { db } from '@/libraries/db/client'
import { project } from '@/libraries/schema/project'
import { stairLayout } from './document'
import { parseProjectArchitecture, ProjectArchitectureError } from './project-architecture'

export type InspectionKind = 'door' | 'window' | 'stairs'

export async function inspectSavedDesign(database: Pick<typeof db, 'select'>, actor: string, projectId: number, kind: InspectionKind) {
  if (!actor || !Number.isInteger(projectId) || projectId < 1 || projectId > 2147483647 ||
    !['door', 'window', 'stairs'].includes(kind)) return { status: 'unavailable' } as const
  const [row] = await database.select({
    architecture: sql<unknown>`${project.config} -> 'threeDArchitecture'`,
    updated: sql<string | null>`${project.updatedAt}::text`,
  }).from(project).where(and(eq(project.id, projectId), eq(project.userId, actor), eq(project.isActive, true)))
  if (!row) return { status: 'unavailable' } as const
  if (row.architecture == null) return { status: 'empty' } as const
  try {
    const { document } = parseProjectArchitecture(row.architecture)
    const levels = new Map(document.levels.map(level => [level.id, level.name]))
    const walls = new Map(document.walls.map(wall => [wall.id, wall]))
    const nodes = new Map(document.nodes.map(node => [node.id, node]))
    const fingerprint = (...parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')
    const items = kind === 'stairs' ? (document.stairs ?? []).map(flight => {
      const layout = stairLayout(flight)
      return {
        id: flight.id,
        fingerprint: fingerprint(flight, nodes.get(flight.anchor), document.levels.find(level => level.id === flight.levelId)),
        name: flight.name,
        level: levels.get(flight.levelId),
        custom: !!flight.outline,
        count: layout.count,
        dimensions: [
          { label: 'Flight width', metres: flight.width },
          { label: 'Rise per step', metres: Math.abs(layout.rise) },
          { label: 'Run per step', metres: flight.stepLength },
          { label: 'Total run', metres: layout.run },
        ],
      }
    }) : document.openings.filter(opening => opening.kind === kind).map(opening => {
      const wall = walls.get(opening.wallId)!
      return {
        id: opening.id,
        name: opening.name,
        fingerprint: fingerprint(opening, wall, nodes.get(wall.start), nodes.get(wall.end), document.levels.find(level => level.id === wall.levelId)),
        level: levels.get(wall.levelId),
        custom: !!opening.outline,
        count: null,
        dimensions: [
          { label: 'Opening width', metres: opening.width },
          { label: 'Opening height', metres: opening.height },
          ...(kind === 'window' ? [{ label: 'Sill above wall base', metres: opening.sill }] : []),
        ],
      }
    })
    return {
      status: 'ready' as const,
      updated: row.updated,
      items,
    }
  } catch (error) {
    if (error instanceof ProjectArchitectureError) return { status: 'invalid' } as const
    throw error
  }
}
