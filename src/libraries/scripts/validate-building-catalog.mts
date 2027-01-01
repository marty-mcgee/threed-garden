import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import type { db } from '../db/client'
import { directory, type Resource, type Row } from '../services/building-standards/catalog'
import { compareAuthorities } from '../services/building-standards/setup'
import { saveFederalRule } from '../services/building-standards/govinfo-import'
import { runCatalog } from '../services/building-standards/service'
import { advisorSources, publishedReferences } from '../services/building-standards/library'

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
  assert.equal(setup.filter(item => item.website.startsWith('403')).length, 3)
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
  await run('relationships', 'review', await relationship())
  await assert.rejects(run('editions', 'withdraw', await first('editions')), /dependent/)
  await run('relationships', 'publish', await relationship())
  assert.equal((await relationship()).review_status, 'published')
  await assert.rejects(run('editions', 'withdraw', await correction()), /dependent/)
  await run('relationships', 'withdraw', await relationship())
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
