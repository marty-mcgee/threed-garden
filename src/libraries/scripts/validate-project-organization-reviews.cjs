const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const sharp = require('sharp');
require('tsx/cjs');

async function verify(pg) {
  await pg.exec(`
    CREATE TABLE "user" (id text PRIMARY KEY, email text, email_verified timestamp DEFAULT now(),
      is_active boolean DEFAULT true, is_deleted boolean DEFAULT false);
    CREATE TABLE project (id integer PRIMARY KEY, user_id text, is_active boolean DEFAULT true, config jsonb);
    INSERT INTO "user" (id,email) VALUES ('owner','owner@example.test'),('reviewer','client@example.test'),
      ('other','other@example.test');
    INSERT INTO project (id,user_id) VALUES (1,'owner'),(2,'other');
  `);
  await pg.exec(fs.readFileSync('docs/releases/sql/project-organization-reviews.sql', 'utf8'));
  let actor = 'owner';
  const session = new (require('node:async_hooks').AsyncLocalStorage)();
  const mocks = {
    '@/libraries/auth': { auth: async () => {
      const id = session.getStore() ?? actor;
      return id && { user: { id } };
    } },
    '@/libraries/db/client': { db: drizzle(pg) },
  };
  function route(name) {
    const api = {};
    const js = ts.transpileModule(fs.readFileSync('src/app/api/project/' + name + '/route.ts', 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText;
    new Function('exports', 'require', js)(api, key => mocks[key] || require(key));
    return async (method, input, status = 200) => {
      const get = method === 'GET';
      const result = await api[method](new Request('https://fixture.invalid/api/project/' + name + (get ? '?' + input : ''), {
        method,
        headers: { 'content-type': 'application/json' },
        body: get ? undefined : JSON.stringify(input),
      }));
      assert.equal(result.status, status, name + ' ' + method + ' as ' + actor + ' returned ' + result.status);
      assert.match(result.headers.get('cache-control'), /no-store/);
      return result.json();
    };
  }
  const org = route('organization');
  const reviews = route('reviews');
  const { emptyOrganization, matchesOrganization } = require('../services/project/organization.ts');
  const details = {
    ...emptyOrganization,
    favorite: true,
    collection: 'Homes',
    status: 'Planning',
    client: 'Private client',
    tags: ['deck'],
  };
  const input = {
    projectId: 1,
    revision: 0,
    details,
  };
  assert.equal((await org('PUT', input)).revision, 1);
  await org('PUT', input, 409);
  await org('PUT', { ...input, projectId: 2 }, 404);
  await org('PUT', { ...input, details: { ...details, public: true } }, 400);
  assert.deepEqual((await org('GET', 'ids=1,2'))[0].details, details);
  assert(matchesOrganization(details, 'Favorites', 'client'));
  assert(matchesOrganization(details, 'Collection:Homes', 'deck'));
  assert(!matchesOrganization(details, 'Status:Complete', ''));
  const archived = await org('PUT', {
    ...input,
    revision: 1,
    details: { ...details, archived: true },
  });
  assert(matchesOrganization(archived.details, 'Archived', ''));
  assert(!matchesOrganization(archived.details, 'Active', ''));
  await org('PUT', { ...input, revision: 2 });
  actor = 'other';
  assert.deepEqual(await org('GET', 'ids=1'), []);
  await org('PUT', input, 404);
  actor = null;
  await org('GET', 'ids=1', 401);
  await reviews('GET', 'projectId=1', 401);
  actor = 'owner';
  const { emptyEstimate } = require('../services/threed/design/estimate-contract.ts');
  const estimate = emptyEstimate();
  const selected = {
    date: '2026-12-25T10:00:00.000Z',
    name: 'Private revision',
    quantities: [64],
    costs: estimate.costs,
    rules: [{
      ...require('../../../public/templates/materials-catalog.json').products[0],
      id: 'rule1',
      assembly: 'Private assembly',
      level: '',
      sources: [],
      waste: '0',
      layers: '1',
    }],
  };
  const baseline = {
    ...selected,
    date: '2026-12-24T10:00:00.000Z',
    quantities: [32],
  };
  estimate.revisions = [baseline, selected];
  await pg.query('UPDATE project SET config=$1 WHERE id=1', [JSON.stringify({ threeDEstimate: estimate })]);
  const image = await sharp({
    create: {
      width: 8,
      height: 8,
      channels: 3,
      background: 'red',
    },
  }).withMetadata().jpeg().toBuffer();
  const share = {
    projectId: 1,
    email: 'client@example.test',
    days: 7,
    materials: true,
    totals: false,
    brand: '',
    images: [{
      src: 'data:image/jpeg;base64,' + image.toString('base64'),
      caption: 'Front',
    }],
    selected,
    baseline,
  };
  if (process.argv.includes('--browser')) {
    const { id } = await reviews('POST', { ...share, totals: true }, 201);
    actor = 'reviewer';
    await checkReader(id, reviews, session);
    actor = 'owner';
    assert((await reviews('GET', 'projectId=1'))[0].revokedAt);
  }
  await reviews('POST', { ...share, projectId: 2 }, 404);
  await reviews('POST', { ...share, days: 31 }, 400);
  await reviews('POST', { ...share, email: 'owner@example.test' }, 422);
  await reviews('POST', { ...share, selected: { ...selected, quantities: [1] } }, 409);
  const { id } = await reviews('POST', share, 201);
  const second = await reviews('POST', { ...share, totals: true }, 201);
  assert.equal((await reviews('GET', 'projectId=1')).filter(item => !item.revokedAt).length, 2);
  const revoked = await reviews('POST', share, 201);
  const expired = await reviews('POST', share, 201);
  await reviews('PATCH', {
    id: revoked.id,
    action: 'revoke',
  });
  await pg.query("UPDATE project_review SET created_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE id=$1", [expired.id]);
  const approve = {
    action: 'approved',
    id,
    feedback: '',
  };
  await reviews('PATCH', approve, 404);
  actor = 'other';
  await reviews('GET', 'id=' + id, 404);
  await reviews('PATCH', approve, 404);
  actor = 'reviewer';
  assert.deepEqual(await reviews('GET', 'projectId=1'), []);
  for (const link of [revoked, expired]) {
    await reviews('GET', 'id=' + link.id, 404);
    await reviews('GET', 'id=' + link.id + '&access=1', 404);
    await reviews('PATCH', { ...approve, id: link.id }, 404);
    await reviews('PATCH', {
      id: link.id,
      action: 'changes',
      feedback: 'Try cedar',
    }, 404);
  }
  const status = await reviews('GET', 'id=' + id + '&access=1');
  assert.equal(status.id, id);
  assert.equal(status.decision, null);
  assert(!Object.hasOwn(status, 'proposal'));
  await pg.exec("UPDATE \"user\" SET is_active=false WHERE id='reviewer'");
  await reviews('PATCH', approve, 404);
  await reviews('GET', 'id=' + id + '&access=1', 404);
  await pg.exec("UPDATE \"user\" SET is_active=true WHERE id='reviewer'");
  const snapshot = await reviews('GET', 'id=' + id);
  assert.equal(snapshot.proposal.after.total, null);
  assert.equal(snapshot.proposal.after.cents, null);
  assert.doesNotMatch(JSON.stringify(snapshot), /Private|supplier|EXAMPLE|example.test|quantity|price|12\.50|sku|projectId|ownerId/i);
  assert.equal((await sharp(Buffer.from(snapshot.proposal.images[0].src.slice(23), 'base64')).metadata()).exif, undefined);
  assert.equal((await reviews('GET', 'id=' + second.id)).proposal.after.total, '$25.00');
  await reviews('PATCH', { ...approve, action: 'changes' }, 400);
  await reviews('PATCH', approve);
  await reviews('PATCH', approve, 404);
  await reviews('PATCH', { ...approve, id: second.id, action: 'changes', feedback: 'Try cedar' });
  await reviews('PATCH', { ...approve, id: second.id }, 404);
  await reviews('PATCH', { id, action: 'revoke' }, 404);
  await pg.exec("UPDATE project SET config='{}' WHERE id=1");
  const final = await reviews('GET', 'id=' + id);
  assert.equal(final.decision, 'approved');
  assert.deepEqual(final.proposal, snapshot.proposal);
  await pg.exec("UPDATE project SET user_id='other' WHERE id=1");
  await reviews('GET', 'id=' + id, 404);
  await pg.exec("UPDATE project SET user_id='owner' WHERE id=1");
  actor = 'owner';
  await reviews('PATCH', { id, action: 'revoke' });
  actor = 'reviewer';
  await reviews('GET', 'id=' + id, 404);
  await pg.exec("UPDATE project_review SET created_at=now()-interval '2 days',expires_at=now()-interval '1 day'");
  await reviews('GET', 'id=' + second.id, 404);
  console.log('PASS: local SQL, owner organization conflicts and restore, saved proposal privacy, reviewer isolation, decisions, expiry and revocation.');
}

async function checkReader(id, reviews, session) {
  const { chromium } = require('@playwright/test');
  const code = await require('esbuild').build({
    stdin: {
      loader: 'tsx',
      resolveDir: process.cwd(),
      contents: `
        import {createRoot} from 'react-dom/client';
        import Review from './src/app/review/[id]/page';
        import {ReviewHistory} from './src/components/threed/design/ClientReviews';
        const root = createRoot(document.querySelector('#root'));
        window.showAs = actor => {
          window.viewer = actor;
          root.render(actor === 'owner' ? <ReviewHistory projectId={1}/> : <Review/>);
        };
        window.showAs(location.pathname === '/owner' ? 'owner' : 'reviewer');
      `,
    },
    plugins: [{
      name: 'review-account',
      setup(builder) {
        builder.onResolve({ filter: /^(next-auth\/react|next\/navigation)$/ }, args => ({
          path: args.path,
          namespace: 'fixture',
        }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: `export const useParams=()=>({id:'${id}'});
            export const useSession=()=>window.viewer
              ? {data:{user:{id:window.viewer}},status:'authenticated'}
              : {data:null,status:'unauthenticated'};`,
        }));
      },
    }],
    define: { 'process.env.NODE_ENV': '"production"' },
    jsx: 'automatic',
    bundle: true,
    write: false,
  });
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
    const grant = await reviews('GET', 'id=' + id);
    // Expire before the independent 15-second network timeout.
    await page.clock.install({ time: new Date(Date.parse(grant.expiresAt) - 10000) });
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => console.error(error.message));
    page.on('dialog', dialog => dialog.accept());
    let viewer = 'reviewer';
    let offline = false;
    let revoked = false;
    const intercept = who => async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== 'https://fixture.invalid') return route.abort();
      if (url.pathname === '/' || url.pathname === '/owner') return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><div id="root"></div>',
      });
      if (url.pathname !== '/api/project/reviews') return route.abort();
      const input = request.method() === 'GET' ? url.search.slice(1) : request.postDataJSON();
      if (offline && who() === 'owner' && request.method() === 'GET') return route.fulfill({ status: 503 });
      const status = who() === 'other' || (revoked && who() === 'reviewer') ? 404 : 200;
      const json = await session.run(who(), () => reviews(request.method(), input, status));
      return route.fulfill({ status, json });
    };
    await page.route('**/*', intercept(() => viewer));
    await page.goto('https://fixture.invalid/');
    const from = require('node:path').resolve('src/app/globals.css');
    const { css } = await require('postcss')([require('@tailwindcss/postcss')()]).process(fs.readFileSync(from, 'utf8'), { from });
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: code.outputFiles[0].text });
    await page.getByRole('textbox').fill('Unsaved reviewer feedback');
    viewer = null;
    await page.evaluate(() => window.showAs(null));
    await page.getByText('Private design review').waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(), /25\.00|Unsaved reviewer feedback/);
    viewer = 'other';
    await page.evaluate(() => window.showAs('other'));
    await page.getByText(/Review unavailable/).waitFor();
    assert.equal(await page.getByRole('textbox').count(), 0);
    viewer = 'reviewer';
    await page.evaluate(() => window.showAs('reviewer'));
    assert.equal(await page.getByRole('textbox').inputValue(), '');
    await page.getByText('$25.00 USD', { exact: true }).waitFor();
    const recheck = page.waitForResponse(response => response.url().endsWith('&access=1'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert(!Object.hasOwn(await (await recheck).json(), 'proposal'));
    await page.getByText('$25.00 USD', { exact: true }).waitFor();
    assert(await page.getByRole('button', { name: 'Request changes' }).isDisabled());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Approve revision' }).click();
    await page.getByRole('heading', { name: 'Final estimate' }).waitFor();
    assert.equal(await page.getByRole('button').count(), 0);
    assert.doesNotMatch(await page.locator('body').innerText(), /Private|supplier|EXAMPLE|example.test|sku|Project copies/i);
    let release;
    const stalled = new Promise(resolve => { release = resolve; });
    await page.route(url => url.searchParams.get('access') === '1', async route => {
      await stalled;
      await route.abort();
    });
    try {
      const request = page.waitForRequest(value => value.url().endsWith('&access=1'));
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await request;
      await page.clock.fastForward(11000);
      await page.getByText('Review access has expired.').waitFor();
      assert.equal(await page.getByText('$25.00 USD', { exact: true }).count(), 0);
    } finally {
      release();
    }
    await page.unrouteAll({ behavior: 'wait' });
    await page.clock.setSystemTime(new Date());
    await page.route('**/*', intercept(() => 'reviewer'));
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.getByRole('heading', { name: 'Final estimate' }).waitFor();
    const manager = await browser.newPage();
    manager.setDefaultTimeout(5000);
    await manager.route('**/*', intercept(() => 'owner'));
    await manager.goto('https://fixture.invalid/owner');
    await manager.addScriptTag({ content: code.outputFiles[0].text });
    await manager.getByText(/Approved/).waitFor();
    manager.once('dialog', dialog => dialog.accept());
    offline = true;
    await manager.getByRole('button', { name: 'Revoke access' }).click();
    await manager.getByText(/Review history unavailable/).waitFor();
    assert.equal(await manager.getByText('Copy review link').count(), 0);
    offline = false;
    await manager.getByText('Refresh reviews').click();
    await manager.getByText('Access revoked').waitFor();
    revoked = true;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByText(/Review unavailable/).waitFor();
    assert.equal(await page.getByText('$25.00 USD').count(), 0);
    console.log('PASS: phone-width reviewer approval, lightweight recheck and expiry during a stalled refresh.');
  } finally {
    await browser.close();
  }
}

const pg = new PGlite();
verify(pg).catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => pg.close());
