import assert from 'node:assert/strict'
import * as access from '../services/building-standards/access'
import type { AccessEvidence } from '../services/billing/module-access'

const { activation, authorizeResearch, historyScope } = 'activation' in access
  ? access : (access as unknown as { default: typeof access }).default
const period = {
  startsAt: 1,
  endsAt: 25,
}
const paid: AccessEvidence = {
  module: 'building-standards',
  plan: 'plus',
  current: 'verified',
  base: period,
  addon: period,
  historicalAccess: true,
}
const unpaid: AccessEvidence = {
  ...paid,
  historicalAccess: false,
  current: 'unavailable',
}
const cutoff = '2026-12-01T00:00:00.000Z'
const launch = Date.parse(cutoff)
for (const invalid of [
  undefined,
  '2026-02-31T00:00:00.000Z',
  '2026-12-01',
  '2026-12-01T00:00:00.001Z',
]) assert.equal(historyScope(unpaid, invalid, launch), null)
assert.deepEqual(historyScope(unpaid, cutoff, launch), { createdBefore: new Date(launch) })
assert.deepEqual(historyScope(paid, undefined, launch), { createdBefore: undefined })
let now = 24
let state: string | undefined = 'active'
let actor: string | undefined = 'owner'
let facts = paid
const sources = {
  actor: async () => actor,
  installation: () => activation(state),
  evidence: async () => facts,
  authorized: async (id: string) => id === 'owner',
  ownsPrelaunchSession: async (id: string, session: number) => id === 'owner' && session === 7,
  now: () => now,
}
const read = {
  surface: 'account',
  operation: 'viewHistory',
  sessionId: 7,
} as const
const save = {
  surface: 'scene',
  operation: 'saveProgress',
  sessionId: 7,
} as const
const retry = () => authorizeResearch(sources, save)
assert.equal(await retry(), 'owner')
now = 25
assert.equal(await retry(), null)
assert.equal(await authorizeResearch(sources, read), 'owner')
now = 24
for (let cycle = 0; cycle < 2; cycle++) {
  state = 'disabled'
  assert.equal(await retry(), null)
  assert.equal(await authorizeResearch(sources, read), 'owner')
  for (const surface of [
    'advisor',
    'project',
    'scene',
  ] as const) {
    assert.equal(await authorizeResearch(sources, {
      ...read,
      surface,
    }), null)
  }
  state = 'active'
  assert.equal(await retry(), 'owner')
}
for (state of [
  undefined,
  'true',
  'ACTIVE',
]) {
  assert.equal(await retry(), null)
  assert.equal(await authorizeResearch(sources, read), null)
}
state = 'active'
facts = {
  ...paid,
  current: 'unavailable',
  historicalAccess: false,
  base: null,
  addon: null,
}
for (state of [
  'active',
  'disabled',
]) {
  assert.equal(await authorizeResearch(sources, read), 'owner')
  assert.equal(await authorizeResearch(sources, {
    ...read,
    sessionId: 8,
  }), null)
  assert.equal(await retry(), null)
}
state = 'active'
facts = paid
for (actor of [
  'other',
  undefined,
]) {
  assert.equal(await retry(), null)
  assert.equal(await authorizeResearch(sources, read), null)
}
actor = 'owner'
assert.equal(await authorizeResearch({
  ...sources,
  evidence: async () => { throw new Error('offline') },
}, save), null)
console.log('PASS: isolated activation, ownership, expiry, reactivation and session-specific history')
