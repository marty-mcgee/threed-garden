import assert from 'node:assert/strict'
import { planningSources } from '../services/building-standards/planning-sources'
import { reviewSignals } from '../services/building-standards/govinfo-history'
import { previewFederalRegisterIssue } from '../services/building-standards/govinfo-preview'

function residentialNote(timing: string) {
  return planningSources('us-or-bcd', {
    building: 'House',
    timing,
  })[0].note
}

assert.match(residentialNote('2026-09'), /precedes/)
assert.match(residentialNote('2026-10'), /falls in/)
assert.match(residentialNote('2027-03'), /falls in/)
assert.match(residentialNote('2027-04'), /on or after/)
assert.match(residentialNote('2027-13'), /Ask which date/)
assert.equal(planningSources('us-or-bcd', {}).length, 2)
assert.match(planningSources('us-or-bcd', { building: 'Commercial building' })[0].note, /OSSC/)
assert.equal(planningSources('us-az-leg', {}).length, 2)
assert.match(planningSources('us-ca-cbsc', { timing: '2025-12' })[0].note, /precedes/)
assert.match(planningSources('us-hud', {})[1].url, /2025-03038/)
assert.deepEqual(planningSources('unknown', {}), [])

const id = 'FR-2026-12-01'
const time = new Date('2026-12-31T12:00:00Z')
const fixture = {
  packageId: id,
  collectionCode: 'FR',
  detailsLink: 'https://www.govinfo.gov/app/details/' + id,
  dateIssued: '2026-12-01',
  title: 'Synthetic issue for offline testing',
  governmentAuthor1: 'Fixture office',
  download: { pdfLink: 'excluded' },
  text: 'excluded',
  apiKey: 'excluded',
  address: 'excluded',
  projectId: 123,
  geometry: 'excluded',
}
const read = (summary: unknown) => previewFederalRegisterIssue(id, {
  status: 'ok',
  summary,
}, time)
assert.deepEqual(read(fixture), {
  status: 'preview',
  citation: {
    packageId: id,
    title: fixture.title,
    issuer: fixture.governmentAuthor1,
    issuedOn: fixture.dateIssued,
    retrievedAt: time.toISOString(),
    sourceUrl: fixture.detailsLink,
  },
})
for (const status of ['missing', 'timeout', 'rate-limited', 'unavailable'] as const) {
  assert.deepEqual(previewFederalRegisterIssue(id, { status }, time), {
    status: 'unavailable',
    reason: status,
  })
}
for (const value of [
  null,
  [],
  'not JSON',
  {},
  ...[
    { title: ' ' },
    { governmentAuthor1: undefined },
    { collectionCode: 'CFR' },
    { dateIssued: '2026-02-30' },
    { packageId: 'FR-2026-11-30' },
    { detailsLink: fixture.detailsLink + '?api_key=excluded' },
    { detailsLink: 'https://example.org/app/details/' + id },
  ].map(change => ({
    ...fixture,
    ...change,
  })),
]) assert.deepEqual(read(value), {
  status: 'unavailable',
  reason: 'invalid',
})
assert.equal(previewFederalRegisterIssue('FR-2026-02-30', { status: 'missing' }, time).status, 'unavailable')
console.log('PASS offline GovInfo issue preview, metadata allowlist and unavailable states')

// Use the same server-only alias as Next for the isolated Node runner.
const { createRequire } = await import('node:module')
// Node 24 provides synchronous hooks. The repository's Node declarations predate them.
type Resolve = (specifier: string, context: unknown) => unknown
const { registerHooks } = createRequire(import.meta.url)('node:module') as {
  registerHooks(options: {
    resolve(specifier: string, context: unknown, next: Resolve): unknown
  }): { deregister(): void }
}
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === 'server-only' ? import.meta.resolve('next/dist/compiled/server-only/empty.js') : specifier, context)
  },
})
const {
  readFederalRegisterMetadata: lookup,
  searchFederalRegister: search,
} = await import('../services/building-standards/govinfo-server')
hooks.deregister()
const doc = {
  ...fixture,
  detailsLink: fixture.detailsLink + '/2026-12345',
  agencies: [{ name: 'Fixture agency' }],
  granuleId: '2026-12345',
  granuleClass: 'RULE',
}
let calls = 0
const mock = (body: unknown, status = 200): typeof fetch => async (url, init) => {
  calls++
  assert.equal(String(url), 'https://api.govinfo.gov/packages/FR-2026-12-01/granules/2026-12345/summary')
  assert.equal(new Headers(init?.headers).get('X-Api-Key'), 'fixture')
  assert.equal(init?.redirect, 'error')
  return Response.json(body, { status })
}
const preview = (body: unknown, status = 200) => lookup('2026-12-01', '2026-12345', 'fixture', mock(body, status))
await lookup('2026-12-01', '../invalid', 'fixture', mock(doc))
await lookup('2026-02-30', undefined, 'fixture', mock(doc))
await lookup('2026-12-01', undefined, '', mock(doc))
assert.equal(calls, 0)
const result = await preview(doc)
assert.equal(result.status, 'preview')
assert.equal(result.citation.issuer, 'Fixture agency')
assert.equal(result.citation.documentId, doc.granuleId)
assert.equal(result.citation.documentClass, 'RULE')
assert.equal(result.citation.rin, undefined)
for (const rin of ['2502-AJ58', '2502-AJ58 OR *', '2502-AJ58, 2502-AJ59', ['2502-AJ58'], null]) {
  const candidate = await preview({
    ...doc,
    rin,
  })
  assert.equal(candidate.status, 'preview')
  assert.equal(candidate.citation.rin, rin === '2502-AJ58' ? rin : undefined)
}
assert.deepEqual(reviewSignals('Postponing Effective Date'), ['Check dates'])
assert.deepEqual(reviewSignals('Amendments and Corrections'), ['Amendment', 'Correction'])
assert.deepEqual(reviewSignals('Withdrawal of proposed rule'), ['Check status'])
assert.deepEqual(reviewSignals('Manufactured Home Construction and Safety Standards'), [])
assert(!JSON.stringify(result).includes('excluded'))
for (const change of [
  { granuleId: '2026-00001' },
  { agencies: [] },
  { agencies: [...doc.agencies, ...doc.agencies] },
  { detailsLink: fixture.detailsLink },
  { granuleClass: '' },
  { summary: 'x'.repeat(524289) },
]) {
  assert.equal((await preview({
    ...doc,
    ...change,
  })).status, 'unavailable')
}
for (const [code, reason] of [[400, 'unavailable'], [404, 'missing'], [429, 'rate-limited']] as const) {
  assert.deepEqual(await preview(doc, code), {
    status: 'unavailable',
    reason,
  })
}
console.log('PASS offline GovInfo server transport and document identity checks')

const searchCalls: string[] = []
const searchMock: typeof fetch = async (url, init) => {
  assert.equal(url, 'https://api.govinfo.gov/search')
  assert.equal(init?.method, 'POST')
  assert.equal(init?.redirect, 'error')
  assert.equal(new Headers(init?.headers).get('X-Api-Key'), 'fixture')
  const query = JSON.parse(String(init?.body))
  assert.equal(query.query, 'collection:(FR) AND "test phrase"')
  assert.equal(query.pageSize, 10)
  searchCalls.push(query.offsetMark)
  const first = query.offsetMark === '*'
  return Response.json({
    results: first ? Array.from({ length: 10 }, (_, i) => ({
      ...doc,
      granuleId: '2026-' + (10000 + i),
    })) : [
      doc,
      { ...doc, collectionCode: 'CFR' },
      { ...doc, granuleId: '../invalid' },
    ],
    count: 13,
    offsetMark: 'example=',
  })
}
await search('x" OR collection:(CFR)', '*', 'fixture', searchMock)
await search('test phrase', '../', 'fixture', searchMock)
assert.equal(searchCalls.length, 0)
const page = await search('test phrase', '*', 'fixture', searchMock)
assert.equal(page.status, 'results')
assert.equal(page.next, 'example=')
assert.equal(page.entries.length, 10)
assert(!JSON.stringify(page).includes('excluded'))
const last = await search('test phrase', page.next, 'fixture', searchMock)
assert.equal(last.status, 'results')
assert.equal(last.omitted, 2)
assert.equal(last.entries.length, 1)
assert.equal(last.next, null)
assert.deepEqual(searchCalls, ['*', 'example='])
assert.deepEqual(await search('test phrase', '*', 'fixture', async () => new Response(null, { status: 429 })), {
  status: 'unavailable',
  reason: 'rate-limited',
})
console.log('PASS GovInfo phrase restrictions, paging, metadata filtering and rate limits')
