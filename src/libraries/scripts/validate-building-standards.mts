import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import * as exports from '../schema';
import { buildingStandardsGuards } from '../drizzle/building-standards-guards';

const schema = 'buildingStandards' in exports ? exports : (exports as unknown as { default: typeof exports }).default;
const full = Object.fromEntries(new Map(Object.entries(schema).map(entry => [entry[1], entry])).values());
const baseline = Object.fromEntries(Object.entries(full).filter(([key]) => !key.startsWith('building')));
const statements = await generateMigration(generateDrizzleJson(baseline), generateDrizzleJson(full));
assert.equal(statements.filter(s => s.startsWith('CREATE TABLE')).length, 6);
const migration = readFileSync('docs/releases/sql/building-standards-v0.56.0.sql', 'utf8').replaceAll('\r', '');
const normalize = (s: string) => s.trim().replace(/\s+/g, ' ');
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
  await reject('UPDATE building_jurisdictions SET parent_id=2 WHERE id=1');
  await reject('UPDATE building_standard_adoptions SET edition_id=2 WHERE id=1', '23503');
  await reject("UPDATE building_standard_adoptions SET mandatory_on='2026-06-01', ends_on='2026-05-01'");
  await reject("UPDATE building_standard_editions SET edition_label='A' WHERE id=2", '23505');
  await reject('DELETE FROM building_authorities WHERE id=1', '23503');
  for (const table of ['building_standard_editions', 'building_standard_provisions', 'building_standard_adoptions']) {
    const publish = `UPDATE ${table} SET review_status='published',reviewed_at=now(),verified_on=current_date`;
    await reject(publish);
    await db.exec(publish + ",reviewer_id='reviewer'");
    await reject(`UPDATE ${table} SET revision=revision+1`);
    await reject(`UPDATE ${table} SET review_status='draft'`);
    await reject(`DELETE FROM ${table}`);
  }
  await db.exec('DELETE FROM public."user"');
  await db.exec("UPDATE building_standard_adoptions SET review_status='withdrawn' WHERE id=1");
  assert.equal((await db.query('SELECT * FROM building_standard_adoptions WHERE reviewer_id IS NULL')).rows.length, 3);
  console.log('PASS Building Standards migration parity, atomic rollback, jurisdictions, citations, dates and historical revisions (PGlite).');
} finally {
  await db.close();
}
