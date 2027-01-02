import { allowsStandardsOperation, moduleAccess } from '../billing/module-access'
import type { AccessEvidence, StandardsOperation } from '../billing/module-access'

export type Activation = 'active' | 'disabled' | 'unknown'

export function activation(value: string | undefined): Activation {
  return value === 'active' || value === 'disabled' ? value : 'unknown'
}

export function launchBoundary(value: string | undefined) {
  if (!value || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value ? date : null
}

export function historyScope(facts: AccessEvidence, cutoff: string | undefined, now: number) {
  if (facts.module !== 'building-standards') return null
  if (moduleAccess(facts, now) !== 'none') return { createdBefore: undefined }
  const createdBefore = launchBoundary(cutoff)
  return createdBefore && createdBefore.getTime() <= now ? { createdBefore } : null
}

type Request = {
  surface: 'account' | 'advisor' | 'project' | 'scene'
  operation: StandardsOperation
  sessionId?: number
}

// Construct these dependencies on the server. Bind resource checks to the
// exact Project, object and session used by the caller's operation.
type Sources = {
  actor: () => Promise<string | undefined>
  installation: () => Activation
  evidence: (actor: string) => Promise<AccessEvidence>
  authorized: (actor: string, request: Readonly<Request>) => Promise<boolean>
  ownsPrelaunchSession: (actor: string, sessionId: number) => Promise<boolean>
  now: () => number
}

const history = new Set<StandardsOperation>([
  'viewHistory',
  'viewSavedLinks',
  'viewSavedReport',
])

/** Evaluate each saved row separately. Never reuse a decision for a retry. */
export async function authorizeResearch(sources: Sources, request: Readonly<Request>) {
  const { surface, operation, sessionId } = request
  const reading = history.has(operation)
  if (reading || sessionId !== undefined) {
    if (!Number.isSafeInteger(sessionId) || !sessionId || sessionId < 1) return null
  }
  if (surface === 'account' && !reading) return null
  try {
    const actor = await sources.actor()
    if (!actor || await sources.authorized(actor, request) !== true) return null
    const facts = await sources.evidence(actor)
    if (facts.module !== 'building-standards') return null
    const legacy = reading && sessionId !== undefined && !facts.historicalAccess
      && await sources.ownsPrelaunchSession(actor, sessionId) === true
    const state = sources.installation()
    if (state !== 'active' && !(state === 'disabled' && surface === 'account')) return null
    if (legacy || allowsStandardsOperation(facts, operation, true, sources.now())) return actor
  } catch {
    // Missing evidence must never authorize a mutation.
  }
  return null
}
