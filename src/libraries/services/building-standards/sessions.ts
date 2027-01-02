import { and, desc, eq, inArray, lt, notInArray, sql } from 'drizzle-orm'
import type { db } from '@/libraries/db/client'
import {
  buildingAdvisorSessions as sessions,
  buildingAdvisorTags as tags,
  buildingAdvisorProjects as links,
  buildingAdvisorReferences as refs,
  buildingAdvisorProgress as progress,
  project,
} from '@/libraries/schema'
import { advisorSources } from './library'
import { planFor, reviewKey, states, steps, type Draft, type Library } from './plans'

export class SessionError extends Error {}

function check(value: unknown) {
  if (!value) throw new SessionError('Check the session title, tags, Projects and answers.')
}

const validId = (id: number) => Number.isInteger(id) && id > 0 && id <= 2147483647

export async function ownsResearchProject(database: typeof db, actor: string, projectId: number) {
  if (!actor || !validId(projectId)) return false
  const [owned] = await database.select({ id: project.id }).from(project)
    .where(and(eq(project.id, projectId), eq(project.userId, actor), eq(project.isActive, true))).limit(1)
  return Boolean(owned)
}

export async function hasLegacyResearch(database: typeof db, actor: string, cutoff: Date) {
  const [saved] = await database.select({ id: sessions.id }).from(sessions)
    .where(and(eq(sessions.userId, actor), lt(sessions.createdAt, cutoff))).limit(1)
  return Boolean(saved)
}

function validate(draft: Draft) {
  check(typeof draft?.title === 'string' && draft.title.trim() && draft.title.length <= 120)
  check(Array.isArray(draft.tags) && draft.tags.length <= 30 && draft.tags.every(tag =>
    typeof tag === 'string' && tag.trim() === tag && tag.length && tag.length <= 50 && !tag.includes(',')))
  check(new Set(draft.tags.map(tag => tag.toLowerCase())).size === draft.tags.length)
  check(Array.isArray(draft.projects) && draft.projects.every(validId) && new Set(draft.projects).size === draft.projects.length)
  check(Array.isArray(draft.reviewed) && draft.answers && typeof draft.answers === 'object' && !Array.isArray(draft.answers))
  for (const [key, answer] of Object.entries(draft.answers)) {
    const step = steps.find(item => item.key === key)
    check(step && typeof answer === 'string' && (!answer || (key === 'timing'
      ? /^\d{4}-(0[1-9]|1[0-2])$/.test(answer)
      : key === 'state' ? states.some(state => state.name === answer)
        : step.choices.some(choice => choice === answer))))
  }
}

export async function myResearch(database: typeof db, actor: string, projectId?: number, createdBefore?: Date): Promise<Library> {
  check(actor)
  if (projectId !== undefined) check(validId(projectId))
  return database.transaction(async tx => {
    const projects = await tx.select({
      id: project.id,
      name: project.name,
    }).from(project).where(and(eq(project.userId, actor), eq(project.isActive, true),
      projectId === undefined ? undefined : eq(project.id, projectId))).orderBy(project.name, project.id)
    const owned = await tx.select().from(sessions).where(and(eq(sessions.userId, actor),
      createdBefore ? lt(sessions.createdAt, createdBefore) : undefined,
      projectId === undefined ? undefined : inArray(sessions.id, tx.select({ id: links.sessionId })
        .from(links).innerJoin(project, eq(project.id, links.projectId))
        .where(and(eq(project.id, projectId), eq(project.userId, actor), eq(project.isActive, true))))))
      .orderBy(desc(sessions.updatedAt), desc(sessions.id))
    const ids = owned.map(row => row.id)
    const labels = await tx.select().from(tags).where(inArray(tags.sessionId, ids)).orderBy(tags.tag)
    const attached = await tx.select().from(links).where(and(inArray(links.sessionId, ids),
      inArray(links.projectId, projects.map(item => item.id))))
    const items = await tx.select().from(progress).where(inArray(progress.sessionId, ids))
    const references = await tx.select().from(refs).where(inArray(refs.sessionId, ids))
    return {
      projects,
      sessions: owned.map(row => {
        const records = items.filter(item => item.sessionId === row.id && item.promptVersion === 1)
        return {
          id: row.id,
          title: row.title,
          revision: row.revision,
          updated: row.updatedAt.toISOString(),
          resume: row.resumeKey,
          savedQuestions: records.filter(item => item.answer === null)
            .map(item => item.promptKey + '@' + (item.evidenceRevision ?? 1)),
          references: references.filter(item => item.sessionId === row.id).map(item => ({
            authorityId: item.authorityId,
            standardId: item.standardId,
            editionId: item.editionId,
            relationshipId: item.relationshipId,
          })),
          projects: attached.filter(item => item.sessionId === row.id).map(item => item.projectId),
          tags: labels.filter(item => item.sessionId === row.id).map(item => item.tag),
          answers: Object.fromEntries(records.filter(item => item.answer !== null)
            .map(item => [item.promptKey.slice('planning:'.length), item.answer])),
          reviewed: records.filter(item => item.reviewedAt).map(item => item.promptKey + '@' + (item.evidenceRevision ?? 1)),
        }
      }),
    }
  }, { isolationLevel: 'repeatable read' })
}

export async function saveResearch(database: typeof db, actor: string, draft: Draft, current: { id: number, revision: number } | null) {
  check(actor)
  validate(draft)
  check(current === null || (validId(current.id) && validId(current.revision)))
  const sources = await advisorSources(database)
  const { tasks } = planFor(draft.answers, sources)
  const relevant = sources.filter(source => source.id && tasks.some(task => task.authorityId === source.id))
  if (tasks.some(task => task.key.startsWith('directory:')) ||
      relevant.some(source => !source.editions || source.editions.some(edition => !edition.history))) {
    throw new SessionError('Source verification unavailable. Your previous save is unchanged. Retry when the catalog is available.')
  }
  const keys = new Set(tasks.map(reviewKey))
  if (draft.reviewed.some(key => !keys.has(key)) || !(['summary', 'questions', ...steps.map(step => 'planning:' + step.key),
    ...tasks.map(task => task.key)].includes(draft.resume))) {
    throw new SessionError('Research has changed. Reopen the session to check the current sources.')
  }
  return database.transaction(async tx => {
    const fields = {
      title: draft.title.trim(),
      resumeKey: draft.resume,
    }
    const [row] = current ? await tx.update(sessions).set({
      ...fields,
      revision: current.revision + 1,
    }).where(and(eq(sessions.userId, actor), eq(sessions.id, current.id), eq(sessions.revision, current.revision))).returning()
      : await tx.insert(sessions).values({
        ...fields,
        userId: actor,
      }).returning()
    if (!row) throw new SessionError('Session changed or unavailable. Reopen My Research or save a separate copy.')
    const sessionId = row.id
    if (draft.projects.length) {
      const owned = await tx.select({ id: project.id }).from(project).where(and(eq(project.userId, actor),
        eq(project.isActive, true), inArray(project.id, draft.projects))).for('share')
      if (owned.length !== draft.projects.length) throw new SessionError('Remove unavailable Projects and retry.')
    }
    // Retain unchanged parent rows. Deleting them cascades to object links.
    await tx.delete(links).where(and(eq(links.sessionId, sessionId), notInArray(links.projectId, draft.projects)))
    await tx.delete(tags).where(eq(tags.sessionId, sessionId))
    if (draft.projects.length) await tx.insert(links).values(draft.projects.map(projectId => ({
      sessionId,
      projectId,
    }))).onConflictDoNothing()
    if (draft.tags.length) await tx.insert(tags).values(draft.tags.map(tag => ({
      sessionId,
      tag,
    })))
    const previous = await tx.select().from(progress).where(eq(progress.sessionId, sessionId))
    const targets = [
      ...tasks.filter(task => task.authorityId || task.relationshipId).map(task => ({
        sessionId,
        authorityId: task.authorityId,
        relationshipId: task.relationshipId,
      })),
      ...relevant.flatMap(source => (source.editions ?? []).flatMap(edition => [
        {
          sessionId,
          standardId: edition.standardId,
        },
        {
          sessionId,
          editionId: edition.id,
        },
      ])),
    ]
    if (targets.length) await tx.insert(refs).values(targets).onConflictDoNothing()
    const bookmarks = await tx.select().from(refs).where(eq(refs.sessionId, sessionId))
    const active = new Set<number>()
    const prompts = [
      ...steps.map(step => ({
        sessionId,
        promptKey: 'planning:' + step.key,
        answer: draft.answers[step.key] ?? '',
      })),
      ...tasks.map(task => {
        const ref = bookmarks.find(item => task.authorityId ? item.authorityId === task.authorityId
          : task.relationshipId && item.relationshipId === task.relationshipId)
        if (ref) active.add(ref.id)
        const prior = previous.find(item => item.promptKey === task.key && item.promptVersion === 1
          && item.evidenceRevision === (task.revision ?? null))
        return {
          sessionId,
          promptKey: task.key,
          referenceId: ref?.id,
          evidenceRevision: task.revision,
          reviewedAt: draft.reviewed.includes(reviewKey(task)) ? prior?.reviewedAt ?? new Date() : null,
        }
      }),
    ]
    await tx.delete(progress).where(and(eq(progress.sessionId, sessionId),
      notInArray(progress.promptKey, prompts.map(prompt => prompt.promptKey))))
    await tx.insert(progress).values(prompts).onConflictDoUpdate({
      target: [progress.sessionId, progress.promptKey],
      set: {
        answer: sql`excluded.answer`,
        referenceId: sql`excluded.reference_id`,
        evidenceRevision: sql`excluded.evidence_revision`,
        promptVersion: sql`excluded.prompt_version`,
        reviewedAt: sql`excluded.reviewed_at`,
      },
    })
    const obsolete = bookmarks.filter(item => !active.has(item.id) &&
      !relevant.some(source => source.editions?.some(edition =>
        edition.id === item.editionId || edition.standardId === item.standardId)))
    if (obsolete.length) await tx.delete(refs).where(and(eq(refs.sessionId, sessionId), inArray(refs.id, obsolete.map(item => item.id))))
    return {
      id: sessionId,
      revision: row.revision,
    }
  })
}
