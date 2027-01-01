'use server'

import { auth } from '@/libraries/auth'
import { db } from '@/libraries/db/client'
import { advisorSources } from '@/libraries/services/building-standards/library'
import { myResearch, saveResearch, SessionError } from '@/libraries/services/building-standards/sessions'
import type { Draft } from '@/libraries/services/building-standards/plans'

export async function loadResearch() {
  const actor = (await auth())?.user?.id
  if (!actor) return null
  return myResearch(db, actor).catch(() => null)
}

export async function loadSceneResearch(projectId: number) {
  const actor = (await auth())?.user?.id
  if (!actor || !Number.isInteger(projectId) || projectId < 1 || projectId > 2147483647) return null
  // Resume requires every owned link. A Project-only projection would drop the others on autosave.
  const library = await myResearch(db, actor)
  const project = library.projects.find(item => item.id === projectId)
  if (!project) return null
  return {
    project,
    sessions: library.sessions.filter(item => item.projects.includes(projectId)),
    sources: await advisorSources(db),
  }
}

export async function saveProgress(draft: Draft, current: { id: number, revision: number } | null) {
  const actor = (await auth())?.user?.id
  if (!actor) return { error: 'Sign in again to save.' }
  try {
    return await saveResearch(db, actor, draft, current)
  } catch (error) {
    return { error: error instanceof SessionError ? error.message : 'Could not save progress. Please retry.' }
  }
}
