const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const sharp = require('sharp');
require('tsx/cjs');

async function verify(pg) {
  await pg.exec(`
    CREATE TABLE "user" (id text PRIMARY KEY, email text, display_name text, email_verified timestamp DEFAULT now(),
      is_active boolean DEFAULT true, is_deleted boolean DEFAULT false);
    CREATE TABLE project (id integer PRIMARY KEY, user_id text, is_active boolean DEFAULT true, config jsonb);
    CREATE TABLE project_user_permissions (user_id text, project_id integer, role text);
    INSERT INTO "user" (id,email) VALUES ('owner','owner@example.test'),('reviewer','client@example.test'),
      ('other','other@example.test');
    INSERT INTO project (id,user_id) VALUES (1,'owner'),(2,'other');
  `);
  await pg.exec(fs.readFileSync('docs/releases/sql/project-organization-reviews.sql', 'utf8'));
  await pg.exec(fs.readFileSync('docs/releases/sql/project-versions.sql', 'utf8'));
  await pg.exec(fs.readFileSync('docs/releases/sql/project-comments.sql', 'utf8'));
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
  const versions = route('versions');
  const { recordProjectVersion } = require('../services/project/version-history.ts');
  const { versionPreview } = require('../services/project/version-snapshot.ts');
  const { newDesign, validateDesign } = require('../services/threed/design/document.ts');
  const { defaultDesignWorkspace } = require('../services/threed/design/workspace-state.ts');
  const db = mocks['@/libraries/db/client'].db;
  const document = validateDesign({
    ...newDesign(),
    nodes: [
      { id: 'a', x: 0, z: 0 },
      { id: 'b', x: 5, z: 0 },
    ],
    walls: [{
      id: 'ab',
      levelId: 'ground',
      start: 'a',
      end: 'b',
      height: 3,
      thickness: 0.2,
      elevation: 0,
    }],
  });
  const saved = {
    metersPerSceneUnit: 1,
    architecture: { version: 1, document },
    rows: [],
    groups: [],
    terrain: null,
    viewState: {
      version: 1,
      savedAt: new Date().toISOString(),
      viewMode: 'design',
      panelHeight: 50,
      cameraMode: 'orbit',
      design: defaultDesignWorkspace(),
    },
  };
  const preview = versionPreview(saved);
  assert.equal(preview, 'M10 90L310 90');
  const hidden = structuredClone(saved);
  hidden.viewState.design.visibleLevelIds = [];
  assert.equal(versionPreview(hidden), null);
  const layerOff = structuredClone(saved);
  layerOff.viewState.threeD = { activeLayers: ['models'] };
  assert.equal(versionPreview(layerOff), null);
  assert.equal(versionPreview({}), null);
  await assert.rejects(db.transaction(async tx => {
    await recordProjectVersion(tx, 'owner', 1, saved);
    throw Error('Rollback fixture');
  }), /Rollback fixture/);
  assert.deepEqual((await versions('GET', 'projectId=1')).items, []);
  await db.transaction(async tx => {
    for (let i = 0; i < 7; i++) await recordProjectVersion(tx, 'owner', 1, i ? saved : hidden);
  });
  const newest = await versions('GET', 'projectId=1');
  assert.equal(newest.items.length, 6);
  assert(newest.more);
  assert.equal(newest.items[0].preview, preview);
  assert(!Object.hasOwn(newest.items[0], 'snapshot'));
  const inspect = 'projectId=1&id=' + newest.items[0].id;
  const info = await versions('GET', inspect);
  assert.equal(info.walls, 1);
  assert.equal(info.markers, 0);
  assert.deepEqual(await versions('GET', inspect + '&export=design'), document);
  await pg.exec("UPDATE \"user\" SET is_active=false WHERE id='owner'");
  await versions('GET', inspect, 404);
  await pg.exec("UPDATE \"user\" SET is_active=true WHERE id='owner'");
  const older = await versions('GET', 'projectId=1&before=' + newest.items.at(-1).id);
  assert.equal(older.items.length, 1);
  assert.equal(older.items[0].preview, null);
  await versions('GET', 'projectId=1&before=-1', 400);
  actor = null;
  await versions('GET', 'projectId=1', 401);
  actor = 'other';
  await versions('GET', inspect, 404);
  await versions('GET', inspect + '&export=design', 404);
  assert.equal((await versions('GET', 'projectId=1')).items.length, 0);
  await pg.exec("UPDATE project SET user_id='other' WHERE id=1");
  assert.equal((await versions('GET', 'projectId=1')).items.length, 0);
  actor = 'owner';
  assert.equal((await versions('GET', 'projectId=1')).items.length, 0);
  await pg.exec("UPDATE project SET user_id='owner' WHERE id=1");
  console.log('PASS: version rollback, private preview visibility, ownership changes and history paging.');
  const comments = route('comments');
  const note = {
    projectId: 1,
    versionId: newest.items[0].id,
    requestKey: crypto.randomUUID(),
    body: 'Check the west wall',
  };
  actor = null;
  await comments('GET', 'projectId=1', 401);
  actor = 'reviewer';
  await comments('GET', 'projectId=1', 404);
  await comments('POST', note, 404);
  actor = 'owner';
  await comments('POST', { ...note, authorId: 'other' }, 400);
  await comments('POST', { ...note, body: ' ' }, 400);
  await comments('POST', { ...note, versionId: older.items[0].id }, 409);
  const created = await comments('POST', note, 201);
  assert.deepEqual(await comments('POST', note), created);
  await comments('POST', { ...note, body: 'Changed' }, 409);
  assert.deepEqual(await comments('GET', 'ids=1'), []);
  await pg.exec(`
    UPDATE "user" SET display_name='Garden Studio' WHERE id='owner';
    INSERT INTO project_user_permissions VALUES ('other',1,'contributor');
  `);
  actor = 'other';
  const discussion = await comments('GET', 'projectId=1');
  assert.equal(discussion.items[0].author, 'Garden Studio');
  assert.equal(discussion.items[0].versionId, note.versionId);
  assert(discussion.items[0].unread && discussion.items[0].owner);
  assert.doesNotMatch(JSON.stringify(discussion), /example.test|authorId|ownerId|requestKey|snapshot/);
  assert.deepEqual(await comments('GET', 'ids=1,2'), [{ projectId: 1, unread: 1 }]);
  const read = {
    projectId: 1,
    ids: [created.id],
  };
  await comments('PATCH', { ...read, projectId: 2 }, 404);
  await comments('PATCH', read);
  await comments('PATCH', read);
  assert.deepEqual(await comments('GET', 'ids=1'), []);
  await pg.exec(`
    INSERT INTO project_comment (project_id,owner_id,author_id,version_id,request_key,body)
    SELECT 1,'owner','owner',NULL,gen_random_uuid(),'Earlier note ' || n FROM generate_series(1,21) AS n;
  `);
  const firstPage = await comments('GET', 'projectId=1');
  assert(firstPage.more && firstPage.items.length === 20);
  const lastPage = await comments('GET', 'projectId=1&before=' + firstPage.items.at(-1).id);
  assert(!lastPage.more && lastPage.items.length === 2);
  await comments('PATCH', {
    projectId: 1,
    ids: firstPage.items.map(item => item.id),
  });
  assert.deepEqual(await comments('GET', 'ids=1'), [{ projectId: 1, unread: 1 }]);
  await comments('POST', { ...note, requestKey: crypto.randomUUID(), body: 'Ready' }, 201);
  actor = 'owner';
  assert.deepEqual(await comments('GET', 'ids=1'), [{ projectId: 1, unread: 1 }]);
  await pg.exec(`
    INSERT INTO project_user_permissions VALUES ('other',NULL,'editor');
    UPDATE project_user_permissions SET role='blocked' WHERE project_id=1;
  `);
  actor = 'other';
  await comments('GET', 'projectId=1', 404);
  await comments('PATCH', read, 404);
  await comments('POST', note, 404);
  assert.deepEqual(await comments('GET', 'ids=1'), []);
  actor = 'owner';
  console.log('PASS: comment attribution, access overrides, read receipts, version conflicts and replay.');
  const reviews = route('reviews');
  const { clientPortfolios, emptyOrganization, matchesOrganization } = require('../services/project/organization.ts');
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
  assert.deepEqual(clientPortfolios([
    details,
    archived.details,
    emptyOrganization,
    { ...details, client: 'Private client II' },
  ]), [
    ['', 1],
    ['Private client', 2],
    ['Private client II', 1],
  ]);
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
    const { id } = await reviews('POST', {
      ...share,
      brand: 'Garden Studio',
      images: [
        ...share.images,
        { ...share.images[0], caption: 'Courtyard' },
        { ...share.images[0], caption: 'Rear terrace' },
      ],
      totals: true,
    }, 201);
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
  await comments('GET', 'projectId=1', 404);
  await comments('POST', note, 404);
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
  assert(!JSON.stringify(snapshot).includes(note.body), 'A saved proposal must exclude Project discussion');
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
    await page.getByRole('textbox').fill('Confidential feedback');
    await page.getByRole('button', { name: 'Approve revision' }).click();
    await page.getByRole('heading', { name: 'Final estimate' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Approve revision' }).count(), 0);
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
    await page.evaluate(() => {
      window.print = () => { window.printed = true; };
    });
    await page.getByRole('button', { name: 'Print or save PDF' }).click();
    await page.waitForFunction(() => window.printed);
    await page.emulateMedia({ media: 'print' });
    const printed = await page.locator('main').innerText();
    const pdf = await page.pdf({ format: 'Letter' });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const outputs = [printed];
    const file = require('node:path').join(require('node:os').tmpdir(), crypto.randomUUID() + '.pdf');
    fs.writeFileSync(file, pdf, { flag: 'wx' });
    try {
      const extracted = require('node:child_process').spawnSync('pdftotext', [file, '-'], { encoding: 'utf8' });
      if (extracted.error?.code !== 'ENOENT') {
        assert.equal(extracted.status, 0, extracted.stderr);
        assert(extracted.stdout.trim().includes('\f'), 'Expected multiple printed pages');
        outputs.push(extracted.stdout);
      }
    } finally {
      fs.unlinkSync(file);
    }
    for (const content of outputs) {
      for (const label of ['Garden Studio', 'Final estimate', '$25.00 USD', 'Front', 'Courtyard', 'Rear terrace', 'Approved']) {
        assert(content.replace(/\s+/g, ' ').includes(label), label);
      }
      assert.doesNotMatch(content, /Confidential|Review access|supplier|Print or save|sku/i);
    }
    await page.emulateMedia({ media: 'screen' });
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
    await page.evaluate(() => { window.printed = false; });
    await page.getByRole('button', { name: 'Print or save PDF' }).click();
    await page.getByText(/Review unavailable/).waitFor();
    assert.equal(await page.evaluate(() => window.printed), false);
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
