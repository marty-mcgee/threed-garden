// Local Edge fixture. No App server, account or database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { chromium } = require('playwright');

async function run() {
  const script = ts.transpileModule(fs.readFileSync('src/components/map/hooks/projectNavigation.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    for (const width of [
      375,
      1440,
    ]) {
      const page = await browser.newPage({ viewport: {
        width,
        height: 812,
      } });
      page.setDefaultTimeout(4000);
      await page.route('**/*', route => route.request().isNavigationRequest()
        ? route.fulfill({
          contentType: 'text/html',
          body: '<button>Back</button><a href="/dashboard">Dashboard</a><a href="#panel">Panel</a>',
        })
        : route.abort());
      await page.goto('https://fixture.invalid/dashboard/scene?projectId=15');
      await page.addScriptTag({ content: 'const exports = {};\n' + script });
      await page.evaluate(() => {
        history.pushState({ marker: 18 }, '', '?projectId=18');
        window.edits = true;
        window.project = '18';
        window.prompts = 0;
        window.switches = 0;
        window.dispose = exports.guardProjectNavigation(
          () => window.edits,
          () => {
            if (!window.edits) return true;
            window.prompts++;
            return window.accept === true;
          },
          id => {
            window.switches++;
            window.project = id;
          },
        );
        document.querySelector('button').onclick = () => history.back();
        document.addEventListener('click', event => {
          if (event.target.closest('a')) event.preventDefault();
        });
      });
      const state = () => page.evaluate(() => [
        location.search,
        window.project,
        window.switches,
        window.prompts,
      ]);
      await page.getByText('Panel').click();
      await page.getByText('Dashboard').click();
      assert.deepEqual(await state(), ['?projectId=18', '18', 0, 1]);
      await page.getByText('Back').click();
      await page.waitForFunction(() => window.prompts === 2);
      assert.deepEqual(await state(), ['?projectId=18', '18', 0, 2]);
      assert.equal(await page.evaluate(() => history.state.marker), 18);
      await page.evaluate(() => { window.accept = true; });
      await page.getByText('Back').click();
      await page.waitForFunction(() => window.project === '15');
      assert.deepEqual(await state(), ['?projectId=15', '15', 1, 3]);
      await page.evaluate(() => {
        window.edits = false;
        history.forward();
      });
      await page.waitForFunction(() => window.project === '18');
      assert.deepEqual(await state(), ['?projectId=18', '18', 2, 3]);
      await page.evaluate(() => {
        window.dispose();
        window.edits = true;
      });
      await page.getByText('Dashboard').click();
      assert.equal(await page.evaluate(() => window.prompts), 3);
      await page.close();
    }
    console.log('PASS: Scene exit guard, canceled Back, Project history, clean Forward and listener cleanup in Edge.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
