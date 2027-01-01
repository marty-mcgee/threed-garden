import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import * as exports from '../schema';
import { advisorGuards, buildingStandardsGuards, relationshipGuard } from '../drizzle/building-standards-guards';

const schema = 'buildingStandards' in exports ? exports : (exports as unknown as { default: typeof exports }).default;
const full = Object.fromEntries(new Map(Object.entries(schema).map(entry => [entry[1], entry])).values());
const baseline = Object.fromEntries(Object.entries(full).filter(([key]) => !key.startsWith('building')));
const catalog = Object.fromEntries(Object.entries(full).filter(([key]) => !key.startsWith('buildingAdvisor')));
const { buildingStandardRelationships, ...previous } = catalog;
assert.ok(buildingStandardRelationships);
const statements = await generateMigration(generateDrizzleJson(baseline), generateDrizzleJson(previous));
const delta = await generateMigration(generateDrizzleJson(previous), generateDrizzleJson(catalog));
const { buildingAdvisorObjectLinks, ...sessions } = full;
assert.ok(buildingAdvisorObjectLinks);
const advisorDelta = await generateMigration(generateDrizzleJson(catalog), generateDrizzleJson(sessions));
const objectDelta = await generateMigration(generateDrizzleJson(sessions), generateDrizzleJson(full));
const objects = readFileSync('docs/releases/sql/building-advisor-object-links-v0.56.2.sql', 'utf8');
const advisor = readFileSync('docs/releases/sql/building-advisor-sessions-v0.56.2.sql', 'utf8');
const relationships = readFileSync('docs/releases/sql/building-standard-relationships-v0.56.1.sql', 'utf8');
assert.equal(statements.filter(s => s.startsWith('CREATE TABLE')).length, 6);
const migration = readFileSync('docs/releases/sql/building-standards-v0.56.0.sql', 'utf8').replaceAll('\r', '');
const normalize = (s: string) => s.trim().replace(/\s+/g, ' ');
assert.equal(normalize(objects.slice(objects.indexOf('CREATE TABLE'), objects.lastIndexOf('COMMIT;'))),
  normalize(objectDelta.join('\n')));
assert.equal(advisorDelta.filter(s => s.startsWith('CREATE TABLE')).length, 5);
assert.equal(normalize(advisor.slice(advisor.indexOf('CREATE TABLE'), advisor.lastIndexOf('COMMIT;'))),
  normalize([...advisorDelta, ...advisorGuards].join('\n')));
assert.equal(normalize(relationships.slice(relationships.indexOf('CREATE TABLE'), relationships.lastIndexOf('COMMIT;'))),
  normalize([...delta, relationshipGuard].join('\n')));
assert.equal(normalize(migration.slice(migration.indexOf('CREATE TABLE'), migration.lastIndexOf('COMMIT;'))),
  normalize([...statements, ...buildingStandardsGuards].join('\n')));

const db = new PGlite();
const reject = (query: string, code = '23514') => assert.rejects(db.exec(query), { code });
try {
  await db.exec(`
    CREATE TABLE public."user" (id text PRIMARY KEY);
    INSERT INTO public."user" VALUES ('reviewer');
    CREATE TABLE building_standards (existing integer);
  `);
  await reject(migration, '42P07');
  await db.exec('ROLLBACK');
  const rollback = await db.query<{ table_name: string | null }>("SELECT to_regclass('building_authorities') AS table_name");
  assert.equal(rollback.rows[0].table_name, null);
  await db.exec('DROP TABLE building_standards');
  await db.exec(migration);
  await db.exec(`
    INSERT INTO building_jurisdictions (jurisdiction_key,name,kind) VALUES ('US','US','country');
    INSERT INTO building_jurisdictions (jurisdiction_key,name,kind,parent_id)
      VALUES ('US-CA','California','state',1),('US-OR','Oregon','state',1),('US-AZ','Arizona','state',1);
    INSERT INTO building_authorities (authority_key,name,official_url) VALUES ('demo','Example','https://example.invalid');
    INSERT INTO building_standards (standard_key,title,kind,issuer_id) VALUES ('fixture','Fixture','code',1);
    INSERT INTO building_standard_editions (standard_id,edition_label,source_url)
      VALUES (1,'A','https://example.invalid/a'),(1,'B','https://example.invalid/b');
    INSERT INTO building_standard_provisions (edition_id,locator,heading,source_url)
      VALUES (1,'1.1','Scope','https://example.invalid/a/1');
    INSERT INTO building_standard_adoptions (adoption_key,jurisdiction_id,authority_id,edition_id,provision_id,instrument_url)
      VALUES ('first',2,1,1,1,'https://example.invalid/first'),('second',3,1,1,NULL,'https://example.invalid/second'),
        ('third',4,1,2,NULL,'https://example.invalid/third');
  `);
  await db.exec(relationships);
  await reject(relationships, '42P07');
  await db.exec('ROLLBACK');
  assert.equal((await db.query('SELECT * FROM building_standard_relationships')).rows.length, 0);
  const link = `INSERT INTO building_standard_relationships
    (source_edition_id,target_edition_id,relationship_type,evidence_url,evidence_locator)
    VALUES (2,1,'postpones','https://example.invalid/b','Dates')`;
  await db.exec(link);
  await db.exec(`
    CREATE TABLE public.project (id integer PRIMARY KEY, user_id text);
    INSERT INTO public."user" VALUES ('other');
    INSERT INTO project VALUES (1,'reviewer'),(2,'reviewer'),(3,'other'),(4,NULL);
  `);
  await db.exec(advisor);
  await db.exec(objects);
  await reject(objects, '42P07');
  await db.exec('ROLLBACK');
  await reject(advisor, '42P07');
  await db.exec('ROLLBACK');
  await db.exec(`
    INSERT INTO building_advisor_sessions (user_id,title,resume_key)
      VALUES ('reviewer','Site comparison','planning:state'),('other','Private','summary');
    INSERT INTO building_advisor_projects VALUES (1,1),(1,2);
    INSERT INTO building_advisor_tags VALUES (1,'Energy'),(2,'Energy');
    INSERT INTO building_advisor_references (session_id,relationship_id) VALUES (1,1);
    INSERT INTO building_advisor_progress (session_id,prompt_key,reference_id,evidence_revision,reviewed_at)
      VALUES (1,'relationship:1',1,1,now());
    INSERT INTO building_advisor_progress (session_id,prompt_key,answer) VALUES (1,'planning:state','Oregon');
  `);
  await reject('INSERT INTO building_advisor_projects VALUES (1,3)');
  const attach = `INSERT INTO building_advisor_object_links
    (session_id, project_id, prompt_key, prompt_version, object_kind, object_id, fingerprint)
    VALUES (1,1,'relationship:1',1,'door','entry',repeat('a',64))`;
  await db.exec(attach);
  await reject(attach, '23505');
  await reject(attach.replace('(1,1,', '(1,3,'), '23503');
  await reject(attach.replace('relationship:1', 'relationship:99'), '23503');
  await reject(attach.replace('relationship:1', 'planning:state'));
  await reject(attach.replace("'door'", "'wall'"));
  await reject('INSERT INTO building_advisor_projects VALUES (1,4)');
  await reject('INSERT INTO building_advisor_projects VALUES (1,2)', '23505');
  await reject("INSERT INTO building_advisor_tags VALUES (1,'energy')", '23505');
  await reject('INSERT INTO building_advisor_references (session_id,authority_id,edition_id) VALUES (1,1,1)');
  await reject('INSERT INTO building_advisor_references (session_id) VALUES (1)');
  await reject("INSERT INTO building_advisor_progress (session_id,prompt_key,reference_id) VALUES (2,'foreign',1)", '23503');
  await reject("UPDATE building_advisor_sessions SET user_id='other',revision=2 WHERE id=1");
  await reject("UPDATE building_advisor_sessions SET title='stale' WHERE id=1");
  const save = "UPDATE building_advisor_sessions SET revision=revision+1 WHERE id=1 AND user_id='reviewer' AND revision=1 RETURNING revision";
  assert.equal((await db.query(save)).rows.length, 1);
  assert.equal((await db.query(save)).rows.length, 0);
  await db.exec('DELETE FROM project WHERE id=1');
  assert.equal((await db.query('SELECT * FROM building_advisor_object_links')).rows.length, 0);
  assert.equal((await db.query('SELECT * FROM building_advisor_projects WHERE session_id=1')).rows.length, 1);
  assert.equal((await db.query('SELECT * FROM building_advisor_progress WHERE session_id=1')).rows.length, 2);
  await db.exec('DELETE FROM building_advisor_sessions WHERE id=1');
  for (const table of ['projects', 'progress', 'tags', 'references']) {
    assert.equal((await db.query('SELECT * FROM building_advisor_' + table + ' WHERE session_id=1')).rows.length, 0);
  }
  assert.equal((await db.query('SELECT * FROM project WHERE id=2')).rows.length, 1);
  assert.equal((await db.query('SELECT * FROM building_standard_relationships')).rows.length, 1);
  console.log('PASS Advisor migration parity, owner checks, reference scope, stale saves and link cleanup.');
  await reject(link, '23505');
  const update = 'UPDATE building_standard_relationships SET ';
  await reject(update + 'source_edition_id=1');
  await reject(update + 'target_edition_id=999', '23503');
  await reject(update + "relationship_type='similar'");
  await reject(update + "evidence_locator=' '");
  await reject(update + "evidence_url='javascript:invalid'");
  await reject(update + "review_status='reviewed'");
  await reject('UPDATE building_jurisdictions SET parent_id=2 WHERE id=1');
  await reject('UPDATE building_standard_adoptions SET edition_id=2 WHERE id=1', '23503');
  await reject("UPDATE building_standard_adoptions SET mandatory_on='2026-06-01', ends_on='2026-05-01'");
  await reject("UPDATE building_standard_editions SET edition_label='A' WHERE id=2", '23505');
  await reject('DELETE FROM building_authorities WHERE id=1', '23503');
  for (const table of [
    'building_standard_editions',
    'building_standard_provisions',
    'building_standard_adoptions',
    'building_standard_relationships',
  ]) {
    const publish = `UPDATE ${table} SET review_status='published',reviewed_at=now(),verified_on=current_date`;
    await reject(publish);
    await db.exec(publish + ",reviewer_id='reviewer'");
    await reject(`UPDATE ${table} SET revision=revision+1`);
    await reject(`UPDATE ${table} SET review_status='draft'`);
    await reject(`DELETE FROM ${table}`);
  }
  await db.exec('DELETE FROM public."user"');
  assert.equal((await db.query('SELECT * FROM building_standard_relationships WHERE reviewer_id IS NULL')).rows.length, 1);
  await db.exec("UPDATE building_standard_adoptions SET review_status='withdrawn' WHERE id=1");
  assert.equal((await db.query('SELECT * FROM building_standard_adoptions WHERE reviewer_id IS NULL')).rows.length, 3);
  console.log('PASS Building Standards migration parity, atomic rollback, jurisdictions, citations, dates and historical revisions (PGlite).');
} finally {
  await db.close();
}
