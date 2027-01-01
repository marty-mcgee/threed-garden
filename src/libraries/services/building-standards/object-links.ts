import { and, eq } from 'drizzle-orm'
import type { db } from '@/libraries/db/client'
import {
  buildingAdvisorObjectLinks as links,
  buildingAdvisorProgress as progress,
  buildingAdvisorSessions as sessions,
  project,
} from '@/libraries/schema'
import { inspectSavedDesign, type InspectionKind } from '../threed/design/inspect-saved-design'

export type LinkRequest = {
  projectId: number
  sessionId: number
  revision: number
  kind: InspectionKind
  objectId: string
  fingerprint: string
  promptKey: string
  removeId?: number
}

export async function projectObjectLinks(database: typeof db, actor: string, projectId: number, kind: InspectionKind) {
  if (!actor || !Number.isInteger(projectId) || projectId <= 0 || !['window', 'door', 'stairs'].includes(kind)) return []
  return database.select({
    id: links.id,
    sessionId: links.sessionId,
    objectId: links.objectId,
    fingerprint: links.fingerprint,
    promptKey: links.promptKey,
    promptVersion: links.promptVersion,
    evidenceRevision: links.evidenceRevision,
  }).from(links)
    .innerJoin(sessions, eq(sessions.id, links.sessionId))
    .innerJoin(project, eq(project.id, links.projectId))
    .where(and(eq(sessions.userId, actor), eq(project.userId, actor), eq(project.isActive, true),
      eq(links.projectId, projectId), eq(links.objectKind, kind)))
}

export async function changeObjectLink(database: typeof db, actor: string, input: LinkRequest) {
  if (!actor || !input || ![input.projectId, input.sessionId, input.revision].every(id =>
    Number.isInteger(id) && id > 0 && id <= 2147483647) ||
    typeof input.promptKey !== 'string' || !/^(authority|relationship|jurisdiction):.+$/.test(input.promptKey) ||
    typeof input.objectId !== 'string' || !['window', 'door', 'stairs'].includes(input.kind)) return false
  return database.transaction(async tx => {
    const [session] = await tx.select({ id: sessions.id }).from(sessions).where(and(
      eq(sessions.id, input.sessionId), eq(sessions.userId, actor), eq(sessions.revision, input.revision),
    )).for('update')
    if (!session) return false
    const [owned] = await tx.select({ id: project.id }).from(project).where(and(eq(project.id, input.projectId),
      eq(project.userId, actor), eq(project.isActive, true))).for('share')
    if (!owned) return false
    if (input.removeId !== undefined) {
      if (!Number.isInteger(input.removeId)) return false
      const deleted = await tx.delete(links).where(and(eq(links.id, input.removeId), eq(links.sessionId, session.id),
        eq(links.projectId, owned.id), eq(links.promptKey, input.promptKey), eq(links.objectKind, input.kind),
        eq(links.objectId, input.objectId))).returning({ id: links.id })
      return deleted.length === 1
    }
    const [prompt] = await tx.select().from(progress).where(and(eq(progress.sessionId, session.id),
      eq(progress.promptKey, input.promptKey), eq(progress.promptVersion, 1)))
    if (!prompt) return false
    const design = await inspectSavedDesign(tx, actor, owned.id, input.kind)
    if (design.status !== 'ready') return false
    const item = design.items.find(entry => entry.id === input.objectId)
    if (!item || item.fingerprint !== input.fingerprint) return false
    const added = await tx.insert(links).values({
      sessionId: session.id,
      projectId: owned.id,
      promptKey: prompt.promptKey,
      promptVersion: prompt.promptVersion,
      evidenceRevision: prompt.evidenceRevision,
      objectKind: input.kind,
      objectId: item.id,
      fingerprint: item.fingerprint,
    }).onConflictDoNothing().returning({ id: links.id })
    return added.length === 1
  })
}
