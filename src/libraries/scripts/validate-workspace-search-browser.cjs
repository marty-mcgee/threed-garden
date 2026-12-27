const assert = require('node:assert/strict');
(async () => {
    const js = (await require('esbuild').build({ stdin: { loader: 'tsx', resolveDir: process.cwd(), contents: `
import{createRoot}from'react-dom/client';import {WorkspaceSearch} from './src/components/map/header/WorkspaceSearch';
const root=createRoot(document.querySelector('main'));
window.show=(id,busy=false)=>{
  window.viewer=id;
  root.render(<WorkspaceSearch key={id} projectId="1" disabled={busy} showChecklist={!!id}
    initialPurpose="FarmBot Installation" onProject={id?value=>window.selected=value:undefined}
    entries={()=>[{label:'View 3d',run:()=>window.view=true}]}/>);
};
window.show('a');
` }, plugins: [{ name: 'shell', setup(b) {
                    b.onResolve({ filter: /^next-auth\/react$/ }, a => ({ path: a.path, namespace: 'mock' }));
                    b.onLoad({ filter: /.*/, namespace: 'mock' }, a => ({ contents: "export const useSession=()=>window.viewer?{status:'authenticated',data:{user:{id:window.viewer}}}:{status:'unauthenticated',data:null};" }));
                } }], define: { 'process.env.NODE_ENV': '"production"' }, jsx: 'automatic', bundle: true, write: false })).outputFiles[0].text;
    const browser = await require('@playwright/test').chromium.launch({ channel: 'msedge', args: ['--disable-background-networking'] });
    try {
        const page = await browser.newPage();
        page.setDefaultTimeout(3500);
        page.on('pageerror', console.error);
        let requests = [];
        let revoked = false;
        let guideVisible = true;
        let retry = true;
        await page.route('**/*', route => {
            const url = route.request().url();
            requests.push(url);
            if (url.endsWith('/'))
                return route.fulfill({ contentType: 'text/html', body: '<button id="prior">prior</button><input id="edit"><main></main>' });
            if (url.endsWith('/api/map/projects?fields=names'))
                return route.fulfill({ json: {
                    projects: [{ id: 55, name: 'Studio' }],
                    next: revoked ? null : 55,
                } });
            if (url.endsWith('/api/map/projects?fields=names&before=55')) {
                if (retry) {
                    retry = false;
                    return route.fulfill({ status: 503, json: {} });
                }
                return route.fulfill({ json: {
                    projects: [{ id: 2, name: 'Private garden' }],
                    next: null,
                } });
            }
            if (url.includes('/api/learn/') && !guideVisible)
                return route.fulfill({ json: {
                    success: true,
                    data: [],
                    pagination: { offset: 0, total: 0, limit: 20 },
                } });
            if (url.includes('/api/learn/'))
                return route.fulfill({ json: { success: true, data: [{ title: 'Drawing', slug: 'drawing', summary: '', updatedAt: 'today' }], pagination: { offset: 0, total: 1, limit: 20 } } });
            return route.abort();
        });
        await page.goto('https://workspace.invalid/');
        await page.addScriptTag({ content: js });
        const key = k => page.keyboard.press(k);
        const dialog = page.getByRole('dialog');
        await page.locator('#edit').focus();
        await key('Control+k');
        assert.equal(await dialog.count(), 0);
        await page.locator('#prior').focus();
        await key('Control+k');
        await dialog.waitFor();
        await page.getByRole('searchbox').fill('Private');
        await page.getByText('Search more Projects').click();
        await page.getByText(/Projects unavailable/).click();
        await page.getByText(/Private garden/).waitFor();
        await key('ArrowDown');
        await key('Enter');
        await page.waitForFunction(() => window.selected === '2' && document.activeElement.id === 'prior');
        await page.getByLabel('Search workspace').click();
        await page.getByText('Search more Projects').click();
        await page.getByText(/Private garden/).waitFor();
        revoked = true;
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await page.getByText(/Private garden/).waitFor({ state: 'hidden' });
        await page.getByText(/Project · Studio/).waitFor();
        assert.equal(await page.getByText('Search more Projects').count(), 0);
        const checklist = page.getByRole('button', { name: 'First Project checklist' });
        await checklist.click();
        assert.equal(await page.getByRole('combobox').inputValue(), 'FarmBot Installation');
        await page.getByText(/estimates materials only/).waitFor();
        await page.getByRole('checkbox').first().check();
        await page.getByText('Return to Project').click();
        await dialog.waitFor({ state: 'hidden' });
        await key('Control+k');
        await checklist.click();
        await page.getByText('1 of 4 complete').waitFor();
        await page.getByText('Restart checklist').click();
        await page.getByText('0 of 4 complete').waitFor();
        await page.getByRole('combobox').selectOption('Garden Planning');
        await page.getByText(/two raised beds/).waitFor();
        await page.getByText('Back to search').click();
        await page.getByText('Search Learn Guides').click();
        await page.getByText(/Drawing/).waitFor();
        guideVisible = false;
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await page.getByText('No matches').waitFor();
        assert.equal(await page.getByText(/Drawing/).count(), 0);
        assert(!requests.some(url => url.includes('Private')));
        await key('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await key('Control+k');
        await dialog.waitFor();
        await page.evaluate(() => window.show(null));
        await dialog.waitFor({ state: 'hidden' });
        await key('Control+k');
        await dialog.waitFor();
        assert.equal(await page.getByText(/Private garden/).count(), 0);
        assert.equal(await checklist.count(), 0);
        await page.evaluate(() => window.show(null, true));
        await dialog.waitFor({ state: 'hidden' });
        await key('Control+k');
        assert.equal(await dialog.count(), 0);
        console.log('workspace search passed');
    }
    finally {
        await browser.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
