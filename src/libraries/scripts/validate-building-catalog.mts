import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import type { db } from '../db/client'
import { directory, type Resource, type Row } from '../services/building-standards/catalog'
import { accessLabel, compareAuthorities } from '../services/building-standards/setup'
import { saveFederalRule } from '../services/building-standards/govinfo-import'
import { runCatalog } from '../services/building-standards/service'
import { advisorSources, publishedReferences } from '../services/building-standards/library'
import { researchSteps } from '../services/building-standards/research'
import { hasLegacyResearch, myResearch, ownsResearchProject, saveResearch } from '../services/building-standards/sessions'
import { projectObjectLinks, changeObjectLink } from '../services/building-standards/object-links'
import { inspectSavedDesign } from '../services/threed/design/inspect-saved-design'
import { newDesign } from '../services/threed/design/document'
import * as instancePolicy from '../services/building-standards/access'
import type { AccessEvidence } from '../services/billing/module-access'

const pg = new PGlite()
const database = drizzle(pg) as unknown as typeof db
const run = (resource: Resource, action: string, row?: Row, values?: object) => runCatalog(database, 'editor', resource, {
  action,
  targets: row && [row],
  values,
})
async function rows(resource: Resource) {
  const result = await run(resource, 'list')
  return (result as { records: Row[] }).records
}
const first = async (resource: Resource) => (await rows(resource))[0]
try {
  await pg.exec(`CREATE TABLE "user" (id text PRIMARY KEY,role text,is_active boolean,is_deleted boolean,email_verified timestamp);
    INSERT INTO "user" VALUES ('editor','super_admin',true,false,now()), ('reader','admin',true,false,now())`)
  await pg.exec(readFileSync('docs/releases/sql/building-standards-v0.56.0.sql','utf8'))
  await pg.exec(readFileSync('docs/releases/sql/building-standard-relationships-v0.56.1.sql','utf8'))
  await assert.rejects(runCatalog(database, 'reader', 'authorities', { action: 'list' }), /Super Admin/)
  for (const action of ['create','update','bulk','import','delete']) {
    await assert.rejects(runCatalog(database,'reader','authorities',{
      action,
      values: { official_url: 'https://example.org/' },
    }), /Super Admin/)
  }
  const seed = readFileSync('docs/releases/sql/building-standards-authorities-v0.56.0.sql','utf8')
  await pg.exec("INSERT INTO building_authorities (authority_key,name,official_url) VALUES ('us-az-leg','Existing','https://example.org/')")
  await assert.rejects(pg.exec(seed), /Conflicting/)
  await pg.exec('ROLLBACK')
  assert.equal((await rows('authorities')).length, 1)
  await pg.exec('DELETE FROM building_authorities')
  await pg.exec(seed)
  await pg.exec(seed)
  const authorities = await rows('authorities')
  assert.equal(authorities.length, 16)
  const sources = await advisorSources(database)
  assert.equal(sources.length, 7)
  for (const source of sources) {
    assert.equal(source.id, authorities.find(row => row.authority_key === source.key)?.id)
    assert.deepEqual(source.editions, [])
  }
  const saved = authorities.map(row => ({
    name: String(row.name),
    authorityKey: String(row.authority_key),
    officialUrl: String(row.official_url),
  }))
  assert.ok(compareAuthorities([]).every(item => item.status === 'Missing'))
  const setup = compareAuthorities(saved)
  assert.ok(setup.every(item => item.status === 'Matches' && item.reference.startsWith('https://')))
  assert.equal(setup.filter(item => item.restricted).length, 3)
  assert.equal(setup.flatMap(item => [item.website, item.source]).filter(code => code === '200').length, 27)
  assert.equal(setup.find(item => item.key === 'us-astm')?.source, '200')
  assert.equal(setup.filter(item => item.browserVerifiedOn).length, 3)
  assert.equal(accessLabel('unverified'), 'Needs review')
  assert.equal(accessLabel('confirmed unavailable'), 'Unavailable')
  saved[0].officialUrl = 'https://example.org/'
  assert.equal(compareAuthorities(saved)[0].status, 'Conflict')
  for (const entry of directory) {
    const row = authorities.find(r => r.authority_key === entry.key)
    assert.equal(row?.name, entry.name)
    assert.equal(row?.official_url, entry.url)
    assert.equal(row?.area, entry.area)
  }
  for (const [area,total] of Object.entries({
    us: 16,
    'us/federal': 4,
    'us/national': 9,
    'us/states': 3,
    'us/states/or': 1,
  })) {
    const result = await runCatalog(database,'editor','authorities',{
      action: 'list',
      area,
    })
    assert.equal((result as { total: number }).total,total)
  }
  for (const resource of ['jurisdictions','standards','editions','provisions','adoptions'] as const) assert.equal((await rows(resource)).length, 0)
  await run('jurisdictions','create',undefined,{
    jurisdiction_key: 'test',
    name: 'Test',
    kind: 'country',
  })
  await run('standards','create',undefined,{
    standard_key: 'fixture',
    title: 'Fixture',
    kind: 'test',
    issuer_id: authorities[0].id,
  })
  await run('editions','create',undefined,{
    standard_id: (await first('standards')).id,
    edition_label: 'Fixture',
    source_url: 'https://example.org/',
    revision: 1,
    rights_status: 'link_only',
  })
  const edition = await first('editions')
  await assert.rejects(run('editions','publish',edition), /transition/)
  await run('editions','review',edition)
  await assert.rejects(run('editions','review',edition), /changed/)
  await run('editions','publish',await first('editions'))
  await assert.rejects(run('editions','delete',await first('editions')), /draft/)
  await run('editions', 'create', undefined, {
    standard_id: (await first('standards')).id,
    edition_label: 'Correction',
    source_url: 'https://example.org/correction',
    revision: 1,
    rights_status: 'link_only',
  })
  const correction = async () => (await rows('editions'))[1]
  const link = {
    relationship_type: 'corrects',
    source_edition_id: (await correction()).id,
    target_edition_id: edition.id,
    evidence_url: 'https://example.org/correction',
    evidence_locator: 'Section 2',
    revision: 1,
  }
  for (const action of ['list', 'create', 'review', 'publish']) {
    await assert.rejects(runCatalog(database, 'reader', 'relationships', { action }), /Super Admin/)
  }
  await assert.rejects(run('relationships', 'create', undefined, {
    ...link,
    source_edition_id: edition.id,
  }), /different Editions/)
  await assert.rejects(run('relationships', 'create', undefined, {
    ...link,
    relationship_type: 'matches',
  }), /relationship type/)
  await run('relationships', 'create', undefined, link)
  const relationship = () => first('relationships')
  const original = await relationship()
  await assert.rejects(run('relationships', 'review', original), /both Editions/)
  await run('relationships', 'bulk', original, { effective_on: '2026-01-01' })
  await assert.rejects(run('relationships', 'delete', original), /changed/)
  await run('editions', 'review', await correction())
  await run('editions', 'publish', await correction())
  const history = async () => {
    const references = await publishedReferences(database, authorities[0].id, String(authorities[0].authority_key))
    return references.find(row => row.id === edition.id)?.history
  }
  assert.deepEqual(await history(), [])
  await run('relationships', 'review', await relationship())
  assert.deepEqual(await history(), [])
  await assert.rejects(run('editions', 'withdraw', await first('editions')), /dependent/)
  await run('relationships', 'publish', await relationship())
  const changes = await history()
  assert.equal(changes?.length, 1)
  assert.equal(changes?.[0].sourceId, link.source_edition_id)
  assert.equal(changes?.[0].targetId, edition.id)
  assert.equal(changes?.[0].type, 'corrects')
  assert.equal(changes?.[0].effectiveOn, '2026-01-01')
  assert.equal(changes?.[0].locator, 'Section 2')
  assert.equal(changes?.[0].evidence, link.evidence_url)
  assert.ok(!('reviewerId' in changes![0]))
  const research = async () => researchSteps('Arizona', '2026-02', [{
    id: authorities[0].id,
    name: String(authorities[0].name),
    key: String(authorities[0].authority_key),
    url: String(authorities[0].official_url),
    editions: await publishedReferences(database, authorities[0].id, String(authorities[0].authority_key)),
  }], [])
  const checklist = await research()
  assert.equal(checklist.length, 3, 'Both Editions should produce just one correction question')
  assert.match(checklist[0].question, /unincorporated/)
  assert.equal(checklist[1].links[0].url, '/dashboard/building-standards?source=' + authorities[0].id)
  assert.match(checklist[2].question, /Correction corrects Fixture/)
  assert.match(checklist[2].hint, /2026-01-01.*2026-02/)
  assert.equal(checklist[2].links[0].url, link.evidence_url)
  assert.equal((await relationship()).review_status, 'published')
  await assert.rejects(run('editions', 'withdraw', await correction()), /dependent/)
  await run('relationships', 'withdraw', await relationship())
  assert.deepEqual(await history(), [])
  assert.equal((await research()).length, 2)
  await run('editions', 'withdraw', await correction())
  const source = 'https://example.org/'
  await run('provisions','create',undefined,{
    edition_id: edition.id,
    heading: 'Fixture',
    locator: '1',
    source_url: source,
    revision: 1,
  })
  const provision = await first('provisions')
  await assert.rejects(run('provisions','bulk',provision,{ source_url: 'javascript:void(0)' }))
  await run('provisions','bulk',provision,{ source_url: source })
  await run('adoptions','create',undefined,{
    adoption_key: 'fixture',
    jurisdiction_id: (await first('jurisdictions')).id,
    authority_id: (await first('authorities')).id,
    edition_id: edition.id,
    provision_id: provision.id,
    instrument_url: source,
    revision: 1,
  })
  await assert.rejects(run('adoptions','review',await first('adoptions')), /provision/)
  for (const resource of ['provisions','adoptions'] as const) {
    await run(resource,'review',await first(resource))
    await run(resource,'publish',await first(resource))
  }
  await assert.rejects(run('editions','withdraw',await first('editions')), /dependent/)
  for (const resource of ['adoptions','provisions','editions'] as const) await run(resource,'withdraw',await first(resource))
  const review = {
    documentId: '2024-20545',
    title: 'Synthetic rule for testing',
    issuedOn: '2024-09-16',
    issuer: 'DEPARTMENT OF HOUSING AND URBAN DEVELOPMENT',
    sourceUrl: 'https://www.govinfo.gov/app/details/FR-2024-09-16/2024-20545',
    confirmed: true,
  }
  let lookups = 0
  const lookup = async () => {
    lookups++
    return {
      status: 'preview' as const,
      citation: {
        ...review,
        packageId: 'FR-2024-09-16',
        documentClass: 'RULE',
        retrievedAt: '2026-12-31T00:00:00Z',
      },
    }
  }
  await assert.rejects(saveFederalRule(database, 'reader', review, lookup), /Super Admin/)
  await assert.rejects(saveFederalRule(database, 'editor', {
    ...review,
    confirmed: false,
  }, lookup), /Confirm/)
  assert.equal(lookups, 0)
  await assert.rejects(saveFederalRule(database, 'editor', {
    ...review,
    title: 'Edited in browser',
  }, lookup), /source changed/)
  await assert.rejects(saveFederalRule(database, 'editor', review, async () => {
    const data = await lookup()
    data.citation.documentClass = 'NOTICE'
    return data
  }), /ineligible/)
  const before = (await rows('standards')).length
  await pg.exec("ALTER TABLE building_standard_editions ADD CONSTRAINT fail_fixture CHECK (edition_label <> 'FR Doc. 2024-20545')")
  await assert.rejects(saveFederalRule(database, 'editor', review, lookup))
  assert.equal((await rows('standards')).length, before)
  await pg.exec('ALTER TABLE building_standard_editions DROP CONSTRAINT fail_fixture')
  const imported = await saveFederalRule(database, 'editor', review, lookup)
  await assert.rejects(saveFederalRule(database, 'editor', review, lookup), /already exists/)
  const standard = (await rows('standards')).find(r => r.id === imported.standardId)
  const draft = (await rows('editions')).find(r => r.id === imported.editionId)
  assert.equal(standard?.issuer_id, authorities.find(r => r.authority_key === 'us-hud')?.id)
  assert.equal(draft?.standard_id, imported.standardId)
  assert.equal(draft?.review_status, 'draft')
  assert.equal(draft?.rights_status, 'link_only')
  assert.equal(draft?.published_on, review.issuedOn)
  assert.equal(draft?.source_url, review.sourceUrl)
  assert.equal((await rows('standards')).length, before + 1)
  assert.equal((await rows('adoptions')).length, 1)
  assert.equal((await rows('provisions')).length, 1)
  const hudId = authorities.find(row => row.authority_key === 'us-hud')!.id
  const oregonId = authorities.find(row => row.authority_key === 'us-or-bcd')!.id
  const hud = () => publishedReferences(database, hudId, 'us-hud')
  assert.equal((await hud()).length, 0)
  const current = async () => (await rows('editions')).find(row => row.id === imported.editionId)!
  await run('editions', 'review', await current())
  assert.equal((await hud()).length, 0)
  await run('editions', 'publish', await current())
  const published = await hud()
  assert.equal(published.length, 1)
  assert.equal(published[0].url, review.sourceUrl)
  assert.equal('reviewer_id' in published[0], false)
  assert.equal(published[0].id, imported.editionId)
  assert.equal(published[0].standardId, imported.standardId)
  await pg.exec(`CREATE TABLE project (id integer PRIMARY KEY, user_id text, name text, is_active boolean DEFAULT true);
    INSERT INTO project (id,user_id,name) VALUES (21,'editor','First'),(22,'editor','Second'),(23,'reader','Private');`)
  await pg.exec(readFileSync('docs/releases/sql/building-advisor-sessions-v0.56.2.sql', 'utf8'))
  const draftSession = {
    title: 'Housing research',
    tags: ['Energy'],
    projects: [21, 22],
    answers: {
      building: 'Manufactured home',
      state: 'Oregon',
    },
    resume: 'authority:' + hudId,
    reviewed: ['authority:' + hudId + '@1'],
  }
  const created = await saveResearch(database, 'editor', draftSession, null)
  const pastCutoff = new Date(0)
  assert.equal((await myResearch(database, 'editor', undefined, pastCutoff)).sessions.length, 0)
  const laterCutoff = new Date('2100-01-01T00:00:00.000Z')
  assert.equal((await myResearch(database, 'editor', undefined, laterCutoff)).sessions[0].id, created.id)
  assert.equal((await myResearch(database, 'reader', undefined, laterCutoff)).sessions.length, 0)
  await pg.exec(readFileSync('docs/releases/sql/building-advisor-object-links-v0.56.2.sql', 'utf8'))
  await pg.exec('ALTER TABLE project ADD COLUMN config jsonb, ADD COLUMN updated_at timestamp')
  const design = {
    ...newDesign(),
    version: 13,
    nodes: [{ id: 'a', x: 0, z: 0 }],
    stairs: [{
      id: 'flight',
      levelId: 'ground',
      anchor: 'a',
      direction: 0,
      startY: 0,
      endY: 1,
      stepHeight: 0.2,
      stepLength: 0.3,
      width: 1,
    }],
  }
  const putDesign = () => pg.query('UPDATE project SET config=$1 WHERE id=22', [JSON.stringify({
    threeDArchitecture: {
      version: 1,
      document: design,
    },
  })])
  await putDesign()
  const inspection = await inspectSavedDesign(database, 'editor', 22, 'stairs')
  assert.equal(inspection.status, 'ready')
  const request = {
    sessionId: created.id,
    revision: 1,
    projectId: 22,
    objectId: 'flight',
    kind: 'stairs' as const,
    promptKey: 'jurisdiction:Oregon',
    fingerprint: inspection.items[0].fingerprint,
  }
  const readLinks = () => projectObjectLinks(database, 'editor', 22, 'stairs')
  assert.equal(await changeObjectLink(database, 'reader', request), false)
  design.stairs[0].width = 2
  await putDesign()
  assert.equal(await changeObjectLink(database, 'editor', request), false)
  design.stairs[0].width = 1
  await putDesign()
  assert.equal(await changeObjectLink(database, 'editor', request), true)
  assert.equal(await changeObjectLink(database, 'editor', request), false)
  const [savedLink] = await readLinks()
  assert.equal(savedLink.promptKey, request.promptKey)
  assert.deepEqual(await projectObjectLinks(database, 'editor', 21, 'stairs'), [])
  assert.deepEqual(await projectObjectLinks(database, 'reader', 22, 'stairs'), [])
  const scoped = await myResearch(database, 'editor', 22)
  assert.deepEqual(scoped.projects.map(item => item.id), [22])
  assert.equal(scoped.sessions.length, 1)
  assert.deepEqual(scoped.sessions[0].projects, [22])
  assert.ok(scoped.sessions[0].references.some(ref => ref.editionId === imported.editionId))
  assert.ok(scoped.sessions[0].references.some(ref => ref.authorityId === hudId))
  assert.deepEqual(await myResearch(database, 'reader', 22), {
    projects: [],
    sessions: [],
  })
  await assert.rejects(myResearch(database, 'editor', 0), /Check/)
  assert.equal((await myResearch(database, 'editor', 23)).sessions.length, 0)
  assert.equal((await pg.query('SELECT id FROM building_advisor_references WHERE edition_id=$1', [imported.editionId])).rows.length, 1)
  await pg.exec('ALTER TABLE building_standard_relationships RENAME TO fixture_unavailable')
  await assert.rejects(saveResearch(database, 'editor', draftSession, created), /verification unavailable/)
  await pg.exec('ALTER TABLE fixture_unavailable RENAME TO building_standard_relationships')
  assert.equal((await myResearch(database, 'reader')).sessions.length, 0)
  await assert.rejects(saveResearch(database, 'reader', draftSession, created), /unavailable/)
  await assert.rejects(saveResearch(database, 'editor', {
    ...draftSession,
    projects: [23],
  }, created), /unavailable/)
  const [resumed] = (await myResearch(database, 'editor')).sessions
  assert.ok(resumed.savedQuestions.includes('jurisdiction:Oregon@1'))
  assert.deepEqual(resumed.projects.sort(), [21, 22])
  assert.deepEqual(resumed.tags, ['Energy'])
  assert.deepEqual(resumed.reviewed, draftSession.reviewed)
  assert.equal(resumed.answers.state, 'Oregon')
  assert.equal(resumed.resume, draftSession.resume)
  const updated = await saveResearch(database, 'editor', {
    ...draftSession,
    resume: 'summary',
    tags: ['Updated'],
  }, created)
  assert.equal(updated.revision, 2)
  assert.deepEqual(await readLinks(), [savedLink])
  const remove = {
    ...request,
    removeId: savedLink.id,
  }
  assert.equal(await changeObjectLink(database, 'editor', remove), false)
  assert.equal(await changeObjectLink(database, 'editor', {
    ...remove,
    revision: updated.revision,
  }), true)
  assert.deepEqual(await readLinks(), [])
  assert.equal(await changeObjectLink(database, 'editor', {
    ...request,
    revision: updated.revision,
  }), true)
  await assert.rejects(saveResearch(database, 'editor', draftSession, created), /changed/)
  // Exercise the staged policy against actual session persistence, without a live provider.
  const { authorizeResearch, historyScope } = 'authorizeResearch' in instancePolicy
    ? instancePolicy : (instancePolicy as unknown as { default: typeof instancePolicy }).default
  const snapshotResearch = async () => {
    const result = new Map()
    for (const table of [
      'project',
      'building_advisor_sessions',
      'building_advisor_projects',
      'building_advisor_tags',
      'building_advisor_references',
      'building_advisor_progress',
      'building_advisor_object_links',
    ]) {
      const { rows } = await pg.query(`SELECT to_jsonb(t)::text AS data FROM ${table} t ORDER BY data`)
      assert.ok(rows.length, table)
      result.set(table, rows)
    }
    return result
  }
  const retained = await snapshotResearch()
  assert.equal(await ownsResearchProject(database, 'editor', 22), true)
  assert.equal(await ownsResearchProject(database, 'reader', 22), false)
  assert.equal(await hasLegacyResearch(database, 'editor', new Date(0)), false)
  const afterCreation = new Date(Date.now() + 1000)
  assert.equal(await hasLegacyResearch(database, 'editor', afterCreation), true)
  assert.equal(await hasLegacyResearch(database, 'reader', afterCreation), false)
  const originalLibrary = await myResearch(database, 'editor')
  const originalSession = originalLibrary.sessions.find(item => item.id === updated.id)
  assert.ok(originalSession)
  assert.deepEqual(originalSession.tags, ['Updated'])
  assert.deepEqual([...originalSession.projects].sort(), [21, 22])
  const coverage = {
    startsAt: 1,
    endsAt: 25,
  }
  let evidence: AccessEvidence = {
    module: 'building-standards',
    current: 'verified',
    plan: 'plus',
    historicalAccess: true,
    base: coverage,
    addon: coverage,
  }
  let activation: instancePolicy.Activation = 'active'
  let clock = 24
  const principal = (actor: string) => ({
    actor: async () => actor,
    installation: () => activation,
    now: () => clock,
    evidence: async () => evidence,
    authorized: async () => (await myResearch(database, actor, 22)).sessions.some(s => s.id === updated.id),
    ownsPrelaunchSession: async () => false,
  })
  const historyRequest = {
    operation: 'viewHistory',
    surface: 'account',
    sessionId: updated.id,
  } as const
  const pendingSave = async (actor = 'editor') => {
    const owner = await authorizeResearch(principal(actor), {
      operation: 'saveProgress',
      surface: 'scene',
      sessionId: updated.id,
    })
    return owner && saveResearch(database, owner, {
      ...draftSession,
      title: 'Resumed after reactivation',
      tags: ['Updated'],
      resume: 'summary',
    }, updated)
  }
  for (let cycle = 0; cycle < 2; cycle++) {
    activation = 'disabled'
    assert.equal(await pendingSave(), null)
    assert.equal(await authorizeResearch(principal('editor'), historyRequest), 'editor')
    assert.equal(await authorizeResearch(principal('editor'), {
      ...historyRequest,
      surface: 'scene',
    }), null)
    activation = 'unknown'
    assert.equal(await pendingSave(), null)
    activation = 'active'
    clock = evidence.addon!.endsAt
    assert.equal(await pendingSave(), null)
    assert.equal(await authorizeResearch(principal('editor'), historyRequest), 'editor')
    const scope = historyScope(evidence, undefined, clock)
    assert.ok(scope)
    assert.deepEqual(await myResearch(database, 'editor', undefined, scope.createdBefore), originalLibrary)
    assert.equal((await myResearch(database, 'reader', undefined, scope.createdBefore)).sessions.length, 0)
    evidence = {
      ...evidence,
      addon: null,
    }
    assert.equal(await pendingSave(), null)
    assert.equal(await authorizeResearch(principal('editor'), historyRequest), 'editor')
    const renewed = {
      startsAt: clock + 1,
      endsAt: clock + 25,
    }
    evidence = {
      ...evidence,
      base: renewed,
      addon: renewed,
    }
    assert.equal(await pendingSave(), null)
    clock = renewed.startsAt
    assert.equal(await pendingSave('reader'), null)
    assert.deepEqual(await snapshotResearch(), retained)
  }
  const retried = await pendingSave()
  assert.ok(retried)
  assert.equal(retried.revision, 3)
  await assert.rejects(pendingSave(), /changed/)
  const reopened = (await myResearch(database, 'editor')).sessions.find(item => item.id === updated.id)
  assert.ok(reopened)
  assert.equal(reopened.title, 'Resumed after reactivation')
  assert.equal(reopened.revision, 3)
  for (const key of ['answers', 'tags', 'reviewed', 'savedQuestions', 'resume'] as const) {
    assert.deepEqual(reopened[key], originalSession[key])
  }
  const committed = await snapshotResearch()
  for (const table of [
    'project',
    'building_advisor_projects',
    'building_advisor_object_links',
  ]) assert.deepEqual(committed.get(table), retained.get(table))
  await pg.exec("UPDATE project SET user_id='reader' WHERE id=22")
  assert.equal(await authorizeResearch(principal('editor'), historyRequest), null)
  assert.equal(await authorizeResearch(principal('reader'), historyRequest), null)
  assert.deepEqual(await readLinks(), [])
  assert.deepEqual(await projectObjectLinks(database, 'reader', 22, 'stairs'), [])
  const [afterTransfer] = (await myResearch(database, 'editor')).sessions
  assert.equal((await myResearch(database, 'editor', 22)).sessions.length, 0)
  assert.equal((await myResearch(database, 'reader', 22)).sessions.length, 0)
  await pg.exec('UPDATE project SET is_active=false WHERE id=21')
  assert.deepEqual((await myResearch(database, 'editor', 21)).projects, [])
  assert.deepEqual((await myResearch(database, 'editor', 21)).sessions, [])
  assert.deepEqual(afterTransfer.projects, [21])
  assert.deepEqual(afterTransfer.tags, ['Updated'])
  // A single legacy session must never unlock newer work for the same owner.
  const boundary = new Date('2025-01-01T00:00:00.000Z')
  const insertSession = `INSERT INTO building_advisor_sessions (user_id, title, resume_key, created_at)
    VALUES ('editor', $1, 'summary', $2)`
  await pg.query(insertSession, ['At launch', boundary])
  assert.equal(await hasLegacyResearch(database, 'editor', boundary), false)
  await pg.query(insertSession, ['Before launch', new Date(boundary.getTime() - 1)])
  const legacy = await myResearch(database, 'editor', undefined, boundary)
  assert.deepEqual(legacy.sessions.map(row => row.title), ['Before launch'])
  assert.equal((await myResearch(database, 'editor')).sessions.length, 3)
  assert.equal((await myResearch(database, 'reader')).sessions.length, 0)
  assert.deepEqual(await publishedReferences(database, oregonId, 'us-or-bcd'), [])
  assert.deepEqual(await publishedReferences(database, oregonId, 'us-hud'), [])
  assert.deepEqual(await publishedReferences(database, hudId, 'us-or-bcd'), [])
  assert.deepEqual(await publishedReferences(database, 2147483647, 'us-hud'), [])
  await run('editions', 'withdraw', await current())
  assert.deepEqual(await hud(), [])
  console.log('Building Standards catalog and GovInfo draft import checks passed')
} finally {
  await pg.close()
}
