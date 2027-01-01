import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import * as exports from '../schema';
import { buildingStandardsGuards, relationshipGuard } from '../drizzle/building-standards-guards';

const schema = 'buildingStandards' in exports ? exports : (exports as unknown as { default: typeof exports }).default;
const full = Object.fromEntries(new Map(Object.entries(schema).map(entry => [entry[1], entry])).values());
const baseline = Object.fromEntries(Object.entries(full).filter(([key]) => !key.startsWith('building')));
const { buildingStandardRelationships, ...previous } = full;
assert.ok(buildingStandardRelationships);
const statements = await generateMigration(generateDrizzleJson(baseline), generateDrizzleJson(previous));
const delta = await generateMigration(generateDrizzleJson(previous), generateDrizzleJson(full));
const relationships = readFileSync('docs/releases/sql/building-standard-relationships-v0.56.1.sql', 'utf8');
assert.equal(statements.filter(s => s.startsWith('CREATE TABLE')).length, 6);
const migration = readFileSync('docs/releases/sql/building-standards-v0.56.0.sql', 'utf8').replaceAll('\r', '');
const normalize = (s: string) => s.trim().replace(/\s+/g, ' ');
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
