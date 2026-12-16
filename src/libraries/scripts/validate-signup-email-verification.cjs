// The real signup route, PostgreSQL transactions and form contract with in-memory providers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { generateDrizzleJson, generateMigration } = require('drizzle-kit/api');

function load(file, imports = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    require: name => Object.hasOwn(imports, name) ? imports[name] : require(name),
    Request, Response, URL, URLSearchParams, TextEncoder, Buffer, AbortSignal,
    ...globals,
  });
  return exports;
}

async function verify(database) {
  const schema = load('src/libraries/schema/auth/index.ts');
  const { User, UserAccounts, UserVerifications } = schema;
  const statements = await generateMigration(generateDrizzleJson({}), generateDrizzleJson({
    User, UserAccounts, UserVerifications,
  }));
  for (const statement of statements) await database.exec(statement);
  await database.exec(`
    ALTER TABLE user_accounts ADD CHECK (password <> 'hash:fail-account-write');
    INSERT INTO "user" (name, email, role, is_active, is_deleted)
      VALUES ('Existing', 'existing@example.test', 'user', true, false),
             ('Deleted', 'deleted@example.test', 'user', true, true);
  `);

  const env = {
    NODE_ENV: 'production',
    VERCEL: '1',
    TURNSTILE_SITE_KEY: 'widget',
    TURNSTILE_SECRET_KEY: 'secret',
    TURNSTILE_HOSTNAME: 'example.test',
    UPSTASH_REDIS_REST_URL: 'https://redis.example.test',
    UPSTASH_REDIS_REST_TOKEN: 'fixture-token',
    THREED_SIGNUP_REQUIRE_EMAIL_VERIFICATION: '1',
    RESEND_API_KEY: 'fixture-key',
    THREED_SIGNUP_FROM_EMAIL: 'ThreeD Garden <signup@example.test>',
  };
  const mail = [];
  const redis = new Map();
  let seconds = 0;
  let challengeCalls = 0;
  let hashCalls = 0;
  let mailUnavailable = false;
  let redisUnavailable = false;
  async function fetchStub(url, init) {
    assert.equal(init.redirect, 'error');
    if (url === env.UPSTASH_REDIS_REST_URL) {
      if (redisUnavailable) return new Response(null, { status: 503 });
      const [command, first, second, third, fourth, fifth] = JSON.parse(init.body);
      if (command === 'SET') {
        assert.deepEqual([second, third, fourth, fifth], ['1', 'EX', '300', 'NX']);
        if (redis.get(first)?.expires > seconds) return Response.json({ result: null });
        redis.set(first, { expires: seconds + 300 });
        return Response.json({ result: 'OK' });
      }
      assert.equal(command, 'EVAL');
      assert.equal(second, '1');
      assert.match(first, /INCR[\s\S]*EXPIRE[\s\S]*TTL/);
      const previous = redis.get(third);
      const entry = previous?.expires > seconds ? previous : { count: 0, expires: seconds + Number(fourth) };
      redis.set(third, entry);
      entry.count++;
      return Response.json({ result: entry.count > Number(fifth) ? entry.expires - seconds : 0 });
    }
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      challengeCalls++;
      assert.equal(init.body.get('secret'), env.TURNSTILE_SECRET_KEY);
      return Response.json({
        success: !init.body.get('response').startsWith('rejected-'),
        action: 'signup',
        hostname: env.TURNSTILE_HOSTNAME,
      });
    }
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(init.headers.Authorization, 'Bearer fixture-key');
    if (mailUnavailable) return new Response(null, { status: 503 });
    const outbound = JSON.parse(init.body);
    assert.equal(outbound.from, env.THREED_SIGNUP_FROM_EMAIL);
    const [, code] = outbound.text.match(/page: ([A-Za-z0-9_-]{12})/);
    mail.push({ email: outbound.to[0], code });
    return Response.json({ id: 'fixture-message' });
  }

  const policy = load('src/libraries/auth/registration-policy.ts');
  const validation = require('../utils/input-validation.ts');
  const contract = load('src/libraries/auth/signup-contract.ts', { '@/libraries/utils/input-validation': validation });
  const authImports = {
    'server-only': {},
    '@/libraries/db/client': { db: drizzle(database) },
    '@/libraries/schema/auth': schema,
    '@/libraries/config/user-roles': load('src/libraries/config/user-roles.ts', { '@/libraries/utils/input-validation': validation }),
    './registration-policy': policy,
    './signup-contract': contract,
    bcryptjs: { default: { async hash(value, cost) {
      hashCalls++;
      assert.equal(cost, 12);
      return 'hash:' + value;
    } } },
  };
  const register = load('src/libraries/auth/register.ts', {
    ...authImports,
    '@/libraries/auth/registration-policy': policy,
  });
  const verification = load('src/libraries/auth/signup-email-verification.ts', {
    ...authImports,
    './register': register,
  }, { process: { env }, fetch: fetchStub });

  // Two separate route instances share the simulated provider state.
  const routes = Array.from({ length: 2 }, () => load('src/app/api/auth/register/route.ts', {
    '@/libraries/utils/input-validation': validation,
    '@/libraries/auth/signup-contract': contract,
    '@/libraries/auth/register': register,
    '@/libraries/auth/registration-policy': policy,
    '@/libraries/auth/signup-email-verification': verification,
    '@/libraries/auth/signup-protection': load('src/libraries/auth/signup-protection.ts', authImports, { process: { env }, fetch: fetchStub }),
  }));
  const post = (body, ip, instance = 0) => routes[instance].POST(new Request('https://example.test/api/auth/register', {
    method: 'POST',
    headers: { origin: 'https://example.test', 'x-vercel-forwarded-for': ip },
    body: JSON.stringify(body),
  }));
  const requestCode = (email, challengeToken) => ({ step: 'request', email, challengeToken });
  const finish = (email, code, password = 'new-password') => ({ step: 'complete', email, name: 'Verified User', code, password });

  const accountCount = async () => (await database.query('SELECT count(*)::int AS count FROM user_accounts')).rows[0].count;
  delete env.RESEND_API_KEY;
  assert.equal((await post(requestCode('owner@example.test', 'no-mail-config'), '192.0.2.2')).status, 503);
  assert.equal(challengeCalls, 0);
  env.RESEND_API_KEY = 'fixture-key';
  assert.equal((await post({ name: 'Owner', email: 'owner@example.test', password: 'new-password', challengeToken: 'legacy' }, '192.0.2.2')).status, 400);
  for (const [email, challenge] of [
    ['existing@example.test', 'existing'],
    ['DELETED@example.test', 'deleted'],
  ]) {
    const response = await post(requestCode(email, challenge), '192.0.2.2');
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { accepted: true });
  }
  assert.equal(mail.length, 0);
  assert.deepEqual((await database.query('SELECT identifier FROM user_verifications')).rows, []);
  const requested = await post(requestCode('OWNER@example.test', 'initial'), '192.0.2.2');
  assert.equal(requested.status, 202);
  assert.deepEqual(await requested.json(), { accepted: true });
  assert.equal(await accountCount(), 0);
  assert.equal(mail[0].email, 'owner@example.test');
  const code = mail[0].code;
  const stored = (await database.query('SELECT token FROM user_verifications')).rows[0].token;
  assert.match(stored, /^[0-9a-f]{64}$/);
  assert.notEqual(stored, code);
  assert.equal((await post(finish('another@example.test', code), '192.0.2.2')).status, 400);
  assert.equal(hashCalls, 0);
  assert.equal((await post(finish('owner@example.test', code, 'fail-account-write'), '192.0.2.2')).status, 503);
  assert.equal(await accountCount(), 0);
  const outcomes = await Promise.all([
    post(finish('owner@example.test', code), '192.0.2.2'),
    post(finish('OWNER@example.test', code), '192.0.2.3', 1),
  ]);
  assert.deepEqual(outcomes.map(result => result.status).sort(), [201, 400]);
  const [user] = (await database.query('SELECT email_verified, role FROM "user" WHERE email = $1', ['owner@example.test'])).rows;
  assert(user.email_verified instanceof Date);
  assert.equal(user.role, 'user');
  assert.equal(await accountCount(), 1);
  assert.equal((await post(finish('owner@example.test', code), '192.0.2.3')).status, 400);

  assert.equal((await post(requestCode('expired@example.test', 'will-expire'), '192.0.2.4')).status, 202);
  const expiredCode = mail.at(-1).code;
  await database.query('UPDATE user_verifications SET expires = now() - interval \'1 second\'');
  assert.equal((await post(finish('expired@example.test', expiredCode), '192.0.2.4')).status, 400);
  mailUnavailable = true;
  assert.equal((await post(requestCode('failure@example.test', 'undelivered'), '192.0.2.4')).status, 503);
  mailUnavailable = false;
  assert.equal(await accountCount(), 1);

  // Bounded simulated traffic over three rate-limit windows. No real requests.
  const callsBeforeBursts = challengeCalls;
  const sentBeforeBursts = mail.length;
  for (let window = 0; window < 3; window++) {
    const responses = await Promise.all(Array.from({ length: 48 }, (_, index) =>
      post(requestCode('fixture@example.test', `rejected-${window}-${index}`), '198.51.100.7', index % 2)));
    assert.equal(responses.filter(response => response.status === 403).length, 20);
    assert.equal(responses.filter(response => response.status === 429).length, 28);
    assert(responses.filter(response => response.status === 429).every(response => response.headers.get('retry-after') === '600'));
    const otherClient = await post(requestCode(`visitor${window}@example.test`, `valid-${window}`), '198.51.100.8', 1);
    assert.equal(otherClient.status, 202);
    seconds += 600;
  }
  assert.equal(challengeCalls - callsBeforeBursts, 63);
  assert.equal(mail.length - sentBeforeBursts, 3);

  const sendsBeforeLimit = mail.length;
  for (let index = 0; index < 8; index++) {
    const address = index % 2 === 0 ? 'recipient@example.test' : 'RECIPIENT@example.test';
    const response = await post(requestCode(address, 'mail-cap-' + index), '203.0.113.' + (index + 1), index % 2);
    assert.equal(response.status, index < 5 ? 202 : 429);
  }
  assert.equal(mail.length - sendsBeforeLimit, 5);
  assert.equal(await accountCount(), 1);
  redisUnavailable = true;
  assert.equal((await post(requestCode('redis-outage@example.test', 'blocked'), '203.0.113.20')).status, 503);
  assert.equal(mail.length - sendsBeforeLimit, 5);
}

const database = new PGlite();
verify(database).then(() => {
  console.log('PASS signup email ownership: expiring hashed codes, uniform responses for active and soft-deleted accounts, atomic redemption and rollback, concurrent reuse, provider failures, and a bounded 144-request fixture across three limit windows.');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => database.close());

