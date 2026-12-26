// Actual estimate editor with local geometry, no server, credentials or Project writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');

const fixture = [
  "import { createRoot } from 'react-dom/client';",
  "import { useState } from 'react';",
  "import { EstimateDialog } from './src/components/threed/design/EstimateDialog';",
  "import { newDesign } from './src/libraries/services/threed/design/document';",
  'const design = newDesign();',
  "design.nodes = [{id:'a',x:0,z:0},{id:'b',x:4,z:0},{id:'c',x:4,z:3},{id:'d',x:0,z:3}];",
  "design.floors = [{id:'floor',name:'Kitchen',levelId:'ground',vertices:['a','b','c','d'],thickness:.2,elevation:0}];",
  "design.walls = [{id:'wall',levelId:'ground',start:'a',end:'b',height:3,thickness:.2,elevation:0}];",
  'function Host() {',
  'const [estimate, setEstimate] = useState();',
  'const [units, setUnits] = useState("metric");',
  'window.switchUnits = () => setUnits("imperial");',
  'return <EstimateDialog projectId={42} design={design} name="Workshop" units={units} estimate={estimate}',
  'onChange={setEstimate} onInspect={(id,view)=>{window.inspected=id;window.view=view}} onClose={()=>{}} />;',
  '}',
  'createRoot(document.querySelector("main")).render(<Host />);',
].join('\n');

async function run() {
  const js = buildSync({
    stdin: {
      contents: fixture,
      loader: 'tsx',
      resolveDir: process.cwd(),
    },
    jsx: 'automatic',
    write: false,
    bundle: true,
  }).outputFiles[0].text;
  const from = path.resolve('src/app/globals.css');
  const { css } = await postcss([tailwind()]).process(fs.readFileSync(from, 'utf8'), { from });
  const browser = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    args: [
      '--disable-gpu',
      '--disable-background-networking',
    ],
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.abort());
    // Fulfill only this in-memory secure document so crypto.randomUUID is available.
    await page.route('https://fixture.invalid/', route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><main></main>',
    }));
    await page.goto('https://fixture.invalid/');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: js });
    const button = name => page.getByRole('button', {
      name,
      exact: true,
    });
    const field = label => page.getByLabel(label, { exact: true });
    await button('Generate Estimate').click();
    await button('Add selected (6)').waitFor();
    assert(!await page.getByRole('checkbox', { name: /Include Concrete/ }).isChecked());
    await button('Cancel').click();
    await page.getByText('Materials · 0').waitFor();
    await button('Add material').click();
    await page.getByRole('combobox', { name: 'Measurement' }).selectOption('Floor area');
    await field('Material').fill('Oak flooring');
    await field('Purchase unit').fill('box');
    await page.getByLabel(/^Coverage \(/).fill('2');
    await field('Waste (%)').fill('10');
    await field('Round up to whole units').check();
    await field('Unit price ($)').fill('12.50');
    await field('Labor ($)').fill('100');
    await page.getByText('12 m² measured · 7 box to order').waitFor();
    await page.getByText(/^Cost Dashboard/).click();
    await page.getByText('$15.63 / m²', { exact: true }).waitFor();
    const budget = page.getByLabel(/^Budget/);
    await budget.fill('200');
    await page.getByText('$12.50 remaining').waitFor();
    await budget.fill('150');
    await page.getByText('$37.50 over').waitFor();
    await page.locator('summary').filter({ hasText: /Floor area · 1 object/ }).click();
    await button('Plan').click();
    assert.deepEqual(await page.evaluate(() => [window.inspected, window.view]), ['floor', 'design']);
    await button('Scene').click();
    assert.deepEqual(await page.evaluate(() => [window.inspected, window.view]), ['floor', '3d']);
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.getByText(/^Cost Dashboard/).evaluate(node => node.scrollIntoView());
      if (process.env.THREED_REVIEW_DIR) await page.screenshot({ path: path.join(process.env.THREED_REVIEW_DIR, 'dashboard-' + width + '.png') });
    }
    await page.evaluate(() => window.switchUnits());
    await page.getByText('$1.45 / ft²', { exact: true }).waitFor();
    await page.getByText('$187.50', { exact: true }).first().waitFor();
    await page.getByText(/All matching objects/).click();
    await page.getByRole('checkbox', { name: /Kitchen/ }).check();
    await button('Inspect').click();
    assert.equal(await page.evaluate(() => window.inspected), 'floor');
    for (const width of [360, 1280]) {
      await page.setViewportSize({
        width,
        height: 800,
      });
      const overflow = await page.getByRole('dialog').evaluate(element => Array.from(element.querySelectorAll('div,fieldset')).filter(node =>
        node.clientWidth && node.scrollWidth > node.clientWidth + 2).map(node => node.className));
      assert.deepEqual(overflow, []);
      if (process.env.THREED_REVIEW_DIR) await page.screenshot({ path: path.join(process.env.THREED_REVIEW_DIR, 'estimate-' + width + '.png') });
    }
    await page.getByText(/^Cost Dashboard/).click();
    await field('Revision name').fill('Initial scope');
    await button('Capture revision').click();
    await page.getByText(/Read-only revision/).waitFor();
    const revision = page.getByRole('combobox', { name: 'Estimate' });
    await revision.selectOption('');
    await page.getByRole('button', { name: /Oak flooring/ }).first().click();
    await field('Unit price ($)').fill('15');
    await field('Waste (%)').fill('25');
    await field('Revision name').fill('Second order');
    await button('Capture revision').click();
    await revision.selectOption('');
    await button('Add assembly').click();
    await page.getByText('Materials · 4').waitFor();
    await page.getByText(/Supplier catalog ·/).click();
    const catalog = JSON.parse(fs.readFileSync('public/templates/materials-catalog.json', 'utf8'));
    catalog.products.push({
      ...catalog.products[0],
      region: 'West',
      price: '14.00',
    });
    await field('Import supplier catalog').setInputFiles({
      name: 'catalog.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(catalog)),
    });
    await field('Filter products').fill('EXAMPLE-001');
    await page.getByRole('button', { name: /Sample wall board.*Example region/ }).click();
    await page.getByText('Materials · 5').waitFor();
    await button('Use West · $14.00').click();
    assert.equal(await field('Unit price ($)').inputValue(), '14.00');
    assert.equal(await field('Region').inputValue(), 'West');
    await button('Generate Estimate').click();
    await page.getByText('No new measured objects to assign.').waitFor();
    await button('Cancel').click();
    await revision.selectOption({ index: 1 });
    await page.getByText('$187.50', { exact: true }).first().waitFor();
    const downloaded = page.waitForEvent('download');
    await button('Export CSV').click();
    const csv = fs.readFileSync(await (await downloaded).path(), 'utf8');
    assert.match(csv, /Oak flooring/);
    assert.doesNotMatch(csv, /Underlayment/);
    await page.evaluate(() => {
      const append = document.body.appendChild.bind(document.body);
      document.body.appendChild = node => {
        const result = append(node);
        if (node.tagName === 'IFRAME') node.contentWindow.print = () => {
          window.printed = node.contentDocument.body.textContent;
          window.reportHtml = node.contentDocument.documentElement.outerHTML;
          node.contentWindow.dispatchEvent(new Event('afterprint'));
        };
        return result;
      };
    });
    await button('Print').click();
    assert.match(await page.evaluate(() => window.printed), /Oak flooring.*187\.50/);
    await revision.selectOption({ index: 2 });
    await page.getByText(/^PDF report/).click();
    await page.getByLabel(/^Compare from/).selectOption({ index: 1 });
    await page.getByText(/Total · \$187.50 → \$220.00 · Change \$32.50/).waitFor();
    await field('Company or designer').fill('Workshop Studio');
    await field('Assumptions and exclusions').fill('No <delivery> included');
    await page.getByLabel(/^Project images/).setInputFiles({
      name: 'workshop.png',
      mimeType: 'image/png',
      buffer: await page.screenshot(),
    });
    await button('Print / Save as PDF').click();
    await page.waitForFunction(() => window.printed.includes('Revision comparison'));
    const pdfView = await browser.newPage();
    await pdfView.route('**/*', route => route.abort());
    await pdfView.setContent(await page.evaluate(() => window.reportHtml));
    assert.match(await pdfView.locator('body').innerText(), /Workshop Studio[\s\S]*No <delivery> included[\s\S]*7 box · \$12.50 per box[\s\S]*8 box · \$15 per box/);
    assert(await pdfView.locator('img').evaluate(image => image.naturalWidth > 0));
    const pdf = await pdfView.pdf({ format: 'Letter' });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    if (process.env.THREED_REVIEW_DIR) fs.writeFileSync(path.join(process.env.THREED_REVIEW_DIR, 'estimate-review.pdf'), pdf);
    await pdfView.close();
    await revision.selectOption('');
    await page.getByText(/^Garden & Landscape/).click();
    await page.getByLabel(/^Landscape work/).selectOption('Raised beds');
    assert(await button('Add landscape items').isDisabled());
    await page.getByRole('checkbox', { name: /Kitchen · floor/ }).first().check();
    await button('Add landscape items').click();
    await page.getByRole('button', { name: /Bed edging.*Landscape perimeter.*45\.931759/ }).waitFor();
    await page.getByRole('button', { name: /Bed fill.*Landscape volume/ }).waitFor();
    await page.reload();
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: js });
    await page.setViewportSize({ width: 360, height: 760 });
    await button('Generate Estimate').click();
    await page.getByRole('checkbox', { name: /Include Paint/ }).uncheck();
    await button('Add selected (5)').click();
    await page.getByText('Materials · 5').waitFor();
    await page.getByText('Incomplete · priced subtotal').waitFor();
    await button('Generate Estimate').click();
    await page.getByText('No new measured objects to assign.').waitFor();
    await button('Cancel').click();
    let saved;
    let rejectWrite = true;
    await page.route('**/api/threed/material-library*', async route => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({
        json: {
          entries: saved ? [saved] : [],
          next: null,
        },
      });
      if (rejectWrite) {
        rejectWrite = false;
        return route.fulfill({
          status: 503,
          json: { error: 'Library unavailable' },
        });
      }
      const input = req.postDataJSON();
      saved = {
        ...input.entry,
        id: 3,
        revision: (input.revision ?? 0) + 1,
        isPublic: input.isPublic ?? false,
        sharedProjectId: input.sharedProjectId ?? null,
      };
      return route.fulfill({ json: saved });
    });
    await button('Material Library').click();
    await page.getByRole('combobox', { name: 'Start from' }).selectOption('assembly:Slab foundation');
    await button('New entry').click();
    await field('Library name').fill('Workshop slab');
    await field('Unit price ($)').first().fill('110');
    await field('Unit price ($)').last().fill('2');
    await button('Save to Library').click();
    await page.getByText('Library unavailable').waitFor();
    assert.equal(await field('Library name').inputValue(), 'Workshop slab');
    await button('Save to Library').click();
    await page.getByText('Private · Revision 1').waitFor();
    assert(!JSON.stringify(saved).includes('sources'));
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      assert(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      if (process.env.THREED_REVIEW_DIR) await page.screenshot({ path: path.join(process.env.THREED_REVIEW_DIR, 'library-' + width + '.png') });
    }
    await button('Choose objects').click();
    assert(await button('Add to estimate').isDisabled());
    await page.getByRole('checkbox', { name: /Kitchen/ }).check();
    await button('Add to estimate').click();
    await page.getByText('Materials · 7').waitFor();
    await page.getByText('$264.00', { exact: true }).waitFor();
    await button('Material Library').click();
    await button('Edit').click();
    await page.getByRole('combobox', { name: 'Visibility' }).selectOption('42');
    await field('Unit price ($)').first().fill('220');
    await button('Save to Library').click();
    await page.getByText('Shared with Project #42 · Revision 2').waitFor();
    await button('Back to estimate').click();
    assert.equal(await field('Unit price ($)').inputValue(), '110');
    console.log('PASS: Material Library template, failed-save retention, private creation, scope, object selection and stable Project prices.');
    assert.deepEqual(errors, []);
    console.log('PASS: offline estimate editor, unit stability, responsive layout, inspection, assembly, catalog, revision, CSV and mocked print.');
  } finally {
    await browser.close();
  }
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
