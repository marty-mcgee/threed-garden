import 'server-only'
import { standardsAccessEvidence } from '../billing/standards-access'
import { hasStandardsEntitlement, moduleAccess, type FullStandardsOperation } from '../billing/module-access'
import { activation, historyScope } from './access'

// Existing installations remain unchanged until explicitly enrolled.
export function researchEnforcement() {
  return process.env.THREED_RESEARCH_ENFORCEMENT !== undefined
}

export function standardsActivation() {
  if (process.env.THREED_RESEARCH_ENFORCEMENT !== 'enabled') return 'unknown'
  return activation(process.env.THREED_BUILDING_STANDARDS)
}

// The caller authenticates each request. Resource services still check ownership
// and revision inside their transactions. Never accept access facts from clients.
export async function canUseAdvisor(actor: string, operation: FullStandardsOperation) {
  if (!actor) return false
  if (!researchEnforcement()) return true
  if (standardsActivation() !== 'active') return false
  try {
    const facts = await standardsAccessEvidence(actor)
    return hasStandardsEntitlement(facts, operation, Date.now())
  } catch {
    return false
  }
}

export async function accountResearchStatus(actor: string) {
  if (!actor) return null
  const enforced = researchEnforcement()
  const state = enforced ? standardsActivation() : activation(process.env.THREED_BUILDING_STANDARDS)
  if (!enforced && state !== 'active') return null
  const facts = await standardsAccessEvidence(actor)
  if (!enforced && facts.current === 'unavailable' && !facts.historicalAccess) return null
  const now = Date.now()
  const paid = moduleAccess(facts, now)
  const scope = enforced && state !== 'unknown'
    ? historyScope(facts, process.env.THREED_RESEARCH_LAUNCH_UTC, now)
    : null
  return {
    enforced,
    state,
    paid,
    current: facts.current,
    scope,
    scheduled: facts.cancellationScheduled === true,
    end: paid === 'full' && facts.base && facts.addon
      ? new Date(Math.min(facts.base.endsAt, facts.addon.endsAt)).toISOString()
      : null,
  }
}
