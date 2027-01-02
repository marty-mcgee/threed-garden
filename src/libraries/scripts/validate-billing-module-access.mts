import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import * as tables from '../schema/billing';
import * as policy from '../services/billing/module-access';
import type { AccessEvidence, StandardsOperation } from '../services/billing/module-access';

const { moduleAccess, allowsStandardsOperation: allows } = 'moduleAccess' in policy
  ? policy : (policy as unknown as { default: typeof policy }).default;
const period = {
  startsAt: 10,
  endsAt: 30,
};
const paid: AccessEvidence = {
  module: 'building-standards',
  plan: 'plus',
  base: period,
  addon: {
    startsAt: 15,
    endsAt: 25,
  },
  current: 'verified',
  historicalAccess: true,
};
const fresh = {
  ...paid,
  historicalAccess: false,
};
assert.equal(moduleAccess({
  ...fresh,
  plan: null,
  base: null,
  addon: null,
}, 20), 'none');
for (const plan of ['plus', 'pro', 'ultra'] as const) {
  assert.equal(moduleAccess({
    ...fresh,
    plan,
    addon: null,
  }, 20), 'none');
  assert.equal(moduleAccess({
    ...fresh,
    plan,
  }, 20), 'full');
}
assert.equal(moduleAccess(fresh, 14), 'none');
assert.equal(moduleAccess(fresh, 15), 'full');
assert.equal(moduleAccess({
  ...fresh,
  base: null,
}, 20), 'none');
assert.equal(moduleAccess({
  ...paid,
  base: paid.addon,
  addon: period,
}, 25), 'read');
for (const current of ['unavailable', 'conflicting'] as const) {
  assert.equal(moduleAccess({
    ...fresh,
    current,
  }, 20), 'none');
  assert.equal(moduleAccess({
    ...paid,
    current,
  }, 20), 'read');
}
assert.equal(allows(paid, 'saveProgress', true, 24), true);
assert.equal(allows(paid, 'saveProgress', true, 25), false);
assert.equal(allows(paid, 'viewHistory', false, 20), false);
assert.equal(allows(paid, 'constructor' as StandardsOperation, true, 20), false);
for (const operation of [
  'viewHistory',
  'viewSavedLinks',
  'viewSavedReport',
  'discuss',
  'refreshSources',
  'inspectDesign',
  'compareDesign',
  'saveProgress',
  'changeAssociations',
  'generateReport',
] as const) {
  assert.equal(allows(fresh, operation, true, 25), false);
  assert.equal(allows(paid, operation, true, 25), operation.startsWith('view'));
  assert.equal(allows(paid, operation, true, 20), true);
  assert.equal(allows(paid, operation, false, 20), false);
}

const { billing, billingModuleAccessPeriods } = 'billing' in tables
  ? tables : (tables as unknown as { default: typeof tables }).default;
const statements = await generateMigration(generateDrizzleJson({ billing }), generateDrizzleJson({
  billing,
  billingModuleAccessPeriods,
}));
const sql = (suffix: string) => readFileSync(
  'docs/developers/sql/billing-module-access-periods' + suffix + '.sql', 'utf8',
).replaceAll('\r', '');
const migration = sql('');
assert.equal(migration.split("SET LOCAL lock_timeout = '5s';")[1].trim(), statements.join('\n\n') + '\n\nCOMMIT;');
const db = new PGlite();
try {
  await db.exec('CREATE TABLE billing (id serial PRIMARY KEY); INSERT INTO billing VALUES (1), (2);');
  await db.exec(migration);
  const [counts, definitions] = await db.exec(sql('-verify'));
  assert.deepEqual(Object.values(counts.rows[0]).slice(1).map(Number), [10, 7, 3, 0]);
  assert.equal(definitions.rows.length, 10);
  const insert = (id = 1, live = false, end = 2, plan = 'plus', source = 'event1') =>
    db.query(`INSERT INTO billing_module_access_periods
      (billing_id, live_mode, stripe_account_id, source_reference, module_key, plan_key, starts_at, ends_at)
      VALUES ($1, $2, 'acct_fixture', $3, 'building-standards', $4, to_timestamp(1), to_timestamp($5))`,
    [id, live, source, plan, end]);
  await insert();
  await insert(1, true);
  await assert.rejects(insert(2), { code: '23505' });
  await assert.rejects(insert(3, false, 2, 'pro', 'event2'), { code: '23503' });
  await assert.rejects(insert(1, false, 1, 'plus', 'event3'), { code: '23514' });
  await assert.rejects(insert(1, false, 2, 'free', 'event4'), { code: '23514' });
  await assert.rejects(insert(1, false, 2, 'plus', ' '), { code: '23514' });
  await assert.rejects(db.exec('DELETE FROM billing WHERE id = 1'), { code: '23503' });
  assert.equal((await db.query('SELECT id FROM billing_module_access_periods')).rows.length, 2);
} finally {
  await db.close();
}
console.log('PASS: Billing policy, Drizzle parity, manual migration and verification in memory.');
