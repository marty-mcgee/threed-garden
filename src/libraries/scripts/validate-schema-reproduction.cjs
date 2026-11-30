const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Fresh output directories force both runs to generate a complete baseline.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'threed-schema-baseline-'));
function generate(name) {
  const out = path.join(scratch, name);
  execFileSync(process.execPath, [
    'node_modules/drizzle-kit/bin.cjs',
    'generate',
    '--schema=./src/libraries/schema/index.ts',
    '--dialect=postgresql',
    '--out=' + out.split(path.sep).join('/'),
    '--name=baseline',
  ], { encoding: 'utf8' });
  const sql = fs.readdirSync(out).filter(file => file.endsWith('.sql'));
  assert.equal(sql.length, 1);
  return fs.readFileSync(path.join(out, sql[0]), 'utf8');
}

try {
  const baseline = generate('first');
  assert.match(baseline, /CREATE TABLE "threed_designs"/);
  assert.match(baseline, /CONSTRAINT "threed_designs_document_valid"/);
  assert.equal(generate('second'), baseline, 'Fresh generations must produce identical PostgreSQL DDL');
  console.log('PASS: two independent offline generations produced identical schema SQL.');
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
