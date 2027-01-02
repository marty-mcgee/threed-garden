'use server'

import { auth } from '@/libraries/auth'
import { canUseAdvisor } from '@/libraries/services/building-standards/instance-access'
import { db } from '@/libraries/db/client'
import { changeObjectLink, projectObjectLinks, type LinkRequest } from '@/libraries/services/building-standards/object-links'
import { inspectSavedDesign, type InspectionKind } from '@/libraries/services/threed/design/inspect-saved-design'

export async function inspect(projectId: number, kind: InspectionKind) {
  const actor = (await auth())?.user?.id
  if (!actor || !await canUseAdvisor(actor, 'inspectDesign')) return { status: 'unavailable' } as const
  const result = await inspectSavedDesign(db, actor, projectId, kind)
  if (result.status !== 'ready') return result
  return {
    ...result,
    links: await projectObjectLinks(db, actor, projectId, kind).catch(() => null),
  }
}

export async function updateObjectLink(input: LinkRequest) {
  const actor = (await auth())?.user?.id
  if (!actor || !await canUseAdvisor(actor, 'changeAssociations')) return null
  if (!await changeObjectLink(db, actor, input)) return null
  return projectObjectLinks(db, actor, input.projectId, input.kind)
}
