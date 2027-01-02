'use server'

import { auth } from '@/libraries/auth'
import { accountResearchStatus, canUseAdvisor, researchEnforcement } from '@/libraries/services/building-standards/instance-access'
import type { ModuleAccess } from '@/libraries/services/billing/module-access'
import { db } from '@/libraries/db/client'
import { advisorSources } from '@/libraries/services/building-standards/library'
import { hasLegacyResearch, myResearch, ownsResearchProject, saveResearch, SessionError } from '@/libraries/services/building-standards/sessions'
import type { Draft } from '@/libraries/services/building-standards/plans'

// Presentation only. Every destination and mutation rechecks its own authorization.
export async function researchNavigation(projectId?: number): Promise<ModuleAccess> {
  const actor = (await auth())?.user?.id
  if (!actor) return 'none'
  try {
    if (projectId !== undefined && !await ownsResearchProject(db, actor, projectId)) return 'none'
    if (!researchEnforcement()) return 'full'
    const status = await accountResearchStatus(actor)
    if (status?.state !== 'active') return 'none'
    if (status.paid !== 'none') return status.paid
    const cutoff = status.scope?.createdBefore
    return cutoff && await hasLegacyResearch(db, actor, cutoff) ? 'read' : 'none'
  } catch {
    return 'none'
  }
}

export async function loadResearch() {
  const actor = (await auth())?.user?.id
  if (!actor || !await canUseAdvisor(actor, 'discuss')) return null
  return myResearch(db, actor).catch(() => null)
}

export async function loadSceneResearch(projectId: number) {
  const actor = (await auth())?.user?.id
  if (!actor || !Number.isInteger(projectId) || projectId < 1 || projectId > 2147483647) return null
  if (!await canUseAdvisor(actor, 'discuss')) return null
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
    if (!await canUseAdvisor(actor, 'saveProgress')) {
      return { error: 'Research editing is unavailable. Your changes are unsaved. Keep this window open to retry.' }
    }
    return await saveResearch(db, actor, draft, current)
  } catch (error) {
    return { error: error instanceof SessionError ? error.message : 'Could not save progress. Please retry.' }
  }
}
