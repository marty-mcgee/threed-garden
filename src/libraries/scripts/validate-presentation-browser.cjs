// Optional Edge check of actual pages/shared CSS with mocked API/auth boundaries.
// Uses a file fixture and debugging pipes: no HTTP/dev server or database access.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'threed-presentation-browser-'));
const browser = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const mock = `import React from 'react';
export default function Link({children,...props}){return <a {...props}>{children}</a>}
export const useParams=()=>({id:'123'});export const usePathname=()=>window.__path;
export const useRouter=()=>({push:href=>window.__destination=href});
export const useSearchParams=()=>new URLSearchParams(location.search);
export const useSession=()=>window.viewer ? {
  data:{user:{id:window.viewer}},
  status:'authenticated',
} : {
  data:null,
  status:'unauthenticated',
};
export const useTheme=()=>({resolvedTheme:document.documentElement.classList.contains('dark')?'dark':'light',setTheme:()=>{}});
export const useWorkspaceSettings=()=>({preferences:{modules:{threed:true,multimedia:true,traffic:true}}});
export const ProjectTemplateDialog=()=>null;
export const SignOutButton=()=>null;
export const ThreeDProjectLoadingPresentation=()=>null;`;
async function main() {
  assert(browser, 'Install Edge to run this optional native check.');
  const source = `import React from 'react';import{createRoot}from'react-dom/client';
import Discussion from './src/app/admin/projects/[id]/comments/page';import Home from './src/app/page';import Dashboard from './src/app/dashboard/page';import Layout from './src/app/dashboard/layout';
import Learn from './src/app/learn/page';import LearnLayout from './src/app/learn/layout';
window.fetch=async url=>{if(String(url).startsWith('/api/multimedia/albums?'))return {ok:true,json:async()=>[]};if(!String(url).startsWith('/api/map/projects?'))throw Error('Unexpected fixture request: '+url);return {ok:true,json:async()=>({success:true,projects:[{id:123,name:'A long Project name for narrow-screen verification',slug:'long-project-slug-for-layout-verification',description:'Existing Project content',isPublic:true,assetCount:106,sceneAssetCount:44,moduleCounts:{threed:1,multimedia:1,traffic:1}}],pagination:{offset:0,total:1,limit:24}})}};
function Fixture(){const[page,setPage]=React.useState('dashboard');window.__page=value=>{window.__path='/'+value;setPage(value)};window.__path='/'+page;return page==='home'?<Home/>:page==='learn'?<LearnLayout><Learn/></LearnLayout>:<Layout><Dashboard/></Layout>}
const guestFetch = window.fetch;
const savedProject = {
  ...newProject('owner').project,
  id: 123,
  name: 'Private reading room',
};
window.projectWrites = [];
window.fetch = async (url, init) => {
  if (url === '/api/project?id=123' && window.viewer === 'owner' && init.method === 'GET') {
    return Response.json({
      success: true,
      data: savedProject,
    });
  }
  if (url === '/api/project/modules?projectId=123' && window.viewer === 'owner' && init.method === 'GET') {
    return Response.json({
      success: true,
      data: {
        threed: [{
          id: 4,
          name: 'Reading room design',
          isActive: true,
        }],
        multimedia: [],
        traffic: [],
      },
    });
  }
  if (url === '/api/project/weather/settings?projectId=123' && init?.method === 'GET') {
    return Response.json({
      success: true,
      data: {
        projectId: 123,
        setting: null,
        locationSource: 'module',
        location: {
          latitude: 39.45,
          longitude: -123.8,
        },
        providerConfigured: false,
      },
    });
  }
  if (url === '/api/project/reviews?projectId=123' && window.viewer === 'owner') {
    return Response.json([{
      id: 'fixture-review',
      reviewer: 'Sample reviewer',
      date: '2026-12-20T12:00:00Z',
      expiresAt: '2030-01-01T12:00:00Z',
      decision: 'approved',
    }]);
  }
  if (url === '/api/project/comments?ids=123' && window.viewer) {
    return Response.json(window.read ? [] : [{ projectId: 123, unread: 1 }]);
  }
  if (url === '/api/project/comments?projectId=123' && window.viewer) {
    if (window.revoked) return Response.json(null, { status: 404 });
    return Response.json({
      versionId: window.discussionVersion ?? 48,
      more: false,
      items: [{
        id: 12,
        versionId: 48,
        author: 'Studio',
        owner: true,
        unread: !window.read,
        body: 'Private wall note',
        createdAt: '2026-12-20T12:00:00Z',
      }],
    });
  }
  if (url === '/api/project/comments' && window.viewer) {
    if (init.method === 'PATCH') {
      window.read = JSON.parse(init.body).ids[0] === 12;
      return Response.json({ success: true });
    }
    window.posted = JSON.parse(init.body);
    return Response.json({ id: 13 });
  }
  if (url === '/api/project/versions?projectId=123' && window.viewer === 'owner') {
    return Response.json({
      items: [{
        id: 48,
        createdAt: '2026-12-20T12:00:00Z',
        preview: 'M10 90L310 90',
      }],
      more: false,
    });
  }
  if (url === '/api/project/versions?projectId=123&id=48' && window.viewer === 'owner') {
    return Response.json({
      versionId: 48,
      levels: 1,
      walls: 4,
      roofs: 1,
      markers: 3,
      surfaces: 1,
      stairs: 0,
      expectedConfiguration: { savedAt: null, measurementUnits: 'metric' },
    });
  }
  if (url === '/api/project/duplicate' && init.method === 'POST' && window.viewer === 'owner') {
    (window.copies ??= []).push(init.body);
    if (window.copies.length === 1) throw Error('Lost reply');
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: { projectId: 456 },
      }),
    };
  }
  if (window.mixedPreview && (url.startsWith('/api/project/organization?ids=') || url.startsWith('/api/project/comments?ids='))) return Response.json([]);
  if (url === '/api/project/organization?ids=123' && window.viewer === 'owner') {
    if (!window.organizationChecked) {
      window.organizationChecked = true;
      return Response.json(null, { status: 503 });
    }
    return Response.json(window.remote ? [window.remote] : []);
  }
  if (url === '/api/project?id=123' && window.viewer === 'owner' && init.method === 'PATCH') {
    const patch = JSON.parse(init.body);
    window.projectWrites.push(patch);
    if (window.deferSave) await new Promise(resolve => { window.finishSave = resolve; });
    const { revision, ...details } = patch.organization;
    if (revision !== (window.remote?.revision ?? 0)) {
      return Response.json({
        success: false,
        error: 'Project organization changed. Reload and review your edits before saving.',
      }, { status: 409 });
    }
    window.remote = {
      projectId: 123,
      revision: revision + 1,
      details,
    };
    return Response.json({
      success: true,
      data: savedProject,
      organization: window.remote,
    });
  }
  if (!window.viewer || !String(url).startsWith('/api/map/projects?')) return guestFetch(url);
  const owner = window.viewer === 'owner';
  const response = await guestFetch(url);
  const data = await response.json();
  Object.assign(data.projects[0], {
    name: owner ? 'Private reading room' : 'Shared patio',
    isPublic: false,
    isOwned: owner,
    isShared: !owner,
    directCollaborators: 2,
    createdAt: '2026-12-20T10:00:00Z',
  });
  if (window.mixedPreview) {
    data.projects = ['Reading Room', 'Studio', 'Garden plan', 'Home Design', 'ThreeD Scene'].map((name, i) => ({
      ...data.projects[0],
      id: 123 + i,
      name,
      featured_image: i >= 3 ? window.mixedPreview : null,
    }));
    data.pagination.total = data.projects.length;
  }
  if (window.sameNames) {
    data.projects.push({
      ...data.projects[0],
      id: 124,
      isOwned: false,
      isShared: true,
      directCollaborators: 0,
    });
    data.pagination.total = 2;
  }
  return Response.json(data);
};
const root = createRoot(document.getElementById('root'));
window.changeViewer = viewer => {
  window.viewer = viewer;
  root.render(<Fixture/>);
};
import { ProjectEditorForm } from './src/components/admin/projects/ProjectEditor';
import { newProject } from './src/components/admin/projects/project-editor-draft';
import { loadProject } from './src/components/admin/projects/project-editor-requests';
window.showSetup = async () => {
  const initial = await loadProject(123, 'owner', new AbortController().signal);
  root.render(<div className="threed-admin-shell bg-background p-2"><main><ProjectEditorForm initial={initial} /></main></div>);
};
import { FeaturedImageCapture } from './src/components/threed/design/FeaturedImageCapture';
import { captureDesignView } from './src/components/threed/design/capture-featured-image';
function CaptureFixture() {
  const [file, setFile] = React.useState(null);
  const canvas = React.useRef(null);
  React.useLayoutEffect(() => {
    const context = canvas.current.getContext('2d');
    context.fillStyle='#ee0000';
    context.fillRect(0,0,400,240);
  }, []);
  return <>
    <button style={{height:40,background:'magenta'}} id="capture" onClick={async () => {
      try { setFile(await captureDesignView(new AbortController().signal)); }
      catch (error) { window.captureError=String(error); }
    }}>Capture</button>
    <div data-testid="project-scene-workspace" style={{position:'relative',width:480,height:600,background:'#fff'}}>
      <header style={{height:30,background:'#eed000'}}>Project toolbar</header>
      <div style={{display:'flex'}}>
        <aside style={{background:'#0000ee',width:80,height:570}}>Assets</aside>
        <div>
          <canvas ref={canvas} data-project-scene="" width="400" height="240" style={{display:'block'}}/>
          <svg width="400" height="330"><rect width="400" height="330" fill="#00ee00" /></svg>
        </div>
      </div>
      <div style={{position:'absolute',top:60,right:10,width:110,height:80,background:'#00eeee'}}>Project Tour</div>
    </div>
    {file && <FeaturedImageCapture file={file} projectId="123" onClose={saved => window.imageSaved=saved} />}
  </>;
}
window.showCapture=()=> {
  Object.defineProperty(window,'CropTarget',{configurable:true,value:undefined});
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:undefined});
  root.render(<CaptureFixture/>);
};
window.showDiscussion=()=>root.render(<Discussion/>);
window.showDashboard=()=>root.render(<Fixture/>);
window.changeViewer(null);`;
  const bundle = (await require('esbuild').build({stdin:{contents:source,resolveDir:root,loader:'tsx'},bundle:true,write:false,format:'iife',platform:'browser',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'offline-boundaries',setup(build){
    build.onResolve({filter:/^(next\/link|next\/navigation|next-auth\/react|@\/components\/(themes\/provider|settings\/WorkspaceSettingsProvider|auth\/SignOutButton|map\/panels\/ProjectTemplateDialog|map\/presentation\/ThreeDProjectLoadingPresentation))$/},args=>({path:args.path,namespace:'mock'}));
    build.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:mock,loader:'tsx',resolveDir:root}));
    build.onResolve({ filter: /^\.\/ProjectModulesEditor$/ }, args => ({
      path: args.path,
      namespace: 'modules',
    }));
    build.onLoad({ filter: /.*/, namespace: 'modules' }, () => ({ contents: 'export const ProjectModulesEditor = () => null;' }));
    build.onResolve({filter:/^@\/components\/home\/GardenHero$/},args=>({path:args.path,namespace:'garden'}));
    build.onLoad({filter:/.*/,namespace:'garden'},()=>({contents:'import React from "react";export default()=> <div style={{aspectRatio:"1.2"}}>Garden Canvas boundary</div>',loader:'tsx',resolveDir:root}));
    build.onResolve({filter:/^@\/components\/navigation\/NavDropdown$/},args=>({path:args.path,namespace:'menu'}));
    build.onLoad({filter:/.*/,namespace:'menu'},()=>({contents:'import React from "react";export default()=> <button aria-label="Navigation menu" className="size-8">Menu</button>',loader:'tsx',resolveDir:root}));
  }}],banner:{js:'var process = { env: {} };'},logLevel:'silent'})).outputFiles[0].text;
  const cssPath = path.join(root,'src/app/globals.css');
  const css = (await require('postcss')([require('@tailwindcss/postcss')({base:root})]).process(fs.readFileSync(cssPath,'utf8'),{from:cssPath})).css;
  const fixture = path.join(temp,'fixture.html');
  fs.writeFileSync(fixture, `<html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; frame-src 'self' about:; media-src blob:; font-src data:"><style>${css}</style></head><body><div id="root"></div><script>${bundle.replace(/<\/script/gi,'<\\/script')}</script></body></html>`);
  const edge = await chromium.launch({
    executablePath: browser,
    headless: true,
    args: ['--disable-background-networking'],
  });
  try {
    const page = await edge.newPage({ offline: true });
    const session = await page.context().newCDPSession(page);
    const call = (method, params = {}) => session.send(method, params);
    const evaluate=async expression=>{const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});assert(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));return result.result.value;};
    await call('Page.enable');
    await call('Page.addScriptToEvaluateOnNewDocument', { source: "window.addEventListener('error', event => window.fixtureError = event.message)" });
    await call('Page.navigate',{url:require('node:url').pathToFileURL(fixture).href});
    for(let i=0;i<100&&!await evaluate('!!window.__page');i++)await delay(100);
    assert(await evaluate('!!window.__page'),await evaluate('window.fixtureError') || 'Fixture mounted');
    for(const page of ['home','dashboard','learn'])for(const theme of ['dark','light'])for(const width of [1440,640,375,320]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
      await call('Emulation.setTouchEmulationEnabled',{enabled:width<=640});
      await evaluate(`document.documentElement.className=${JSON.stringify(theme)};window.__page(${JSON.stringify(page)})`);await delay(150);
      const metrics=await evaluate(`(()=>{const h=document.querySelector('h1'),header=document.querySelector('.threed-app-header');const overflow=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left< -1)}).slice(0,8).map(e=>({tag:e.tagName,text:e.textContent.slice(0,60)}));return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,offenders:overflow,title:h?.textContent,headerHeight:header?.getBoundingClientRect().height,buttons:[...document.querySelectorAll('button')].filter(b=>b.textContent==='Create Project').length,background:getComputedStyle(document.body).backgroundColor}})()`);
      assert.equal(await evaluate('window.fixtureError'), undefined);
      console.log(page,theme,width,JSON.stringify(metrics));assert(!metrics.overflow,'No page overflow: '+JSON.stringify(metrics));assert.equal(metrics.headerHeight,40);assert(metrics.title);
      const appearance=await evaluate(`(()=>{
        const h=document.querySelector('h1');
        const panel=h.closest('section,.threed-workspace-panel');
        const primary=panel.querySelector('[data-variant="success"],a[href="/learn/first-project"]');
        return {
          surface:getComputedStyle(panel).backgroundColor,
          heading:getComputedStyle(h).fontSize,
          primary:primary&&getComputedStyle(primary).backgroundColor,
        };
      })()`);
      console.log('Workspace appearance',page,theme,JSON.stringify(appearance));
      if(page==='learn')assert.equal(appearance.heading,width===1440?'80px':'44px','Responsive Learn heading');
      assert(appearance.primary,'Primary action is present in the heading panel');
      const key=async key=>{const event={key,code:key,windowsVirtualKeyCode:key==='Enter'?13:9};await call('Input.dispatchKeyEvent',{type:'keyDown',...event,...(key==='Enter'?{text:'\r'}:{})});await call('Input.dispatchKeyEvent',{type:'keyUp',...event});};
      if(page==='dashboard'){
        assert.equal(metrics.buttons,1);assert(await evaluate(`document.querySelector('a[href="/dashboard/scene?projectId=123"]').compareDocumentPosition(document.querySelector('#starting-paths-title')) & Node.DOCUMENT_POSITION_FOLLOWING`));
        await evaluate(`document.querySelector('button:has(svg)').blur();[...document.querySelectorAll('button')].find(b=>b.textContent==='Create Project').focus()`);await key('Tab');
        assert(await evaluate(`document.activeElement.textContent==='Learn ThreeD'&&document.activeElement.matches(':focus-visible')`),'Learn action follows Create in keyboard order');
      }
      if(page==='learn'){
        await evaluate(`document.querySelector('a[href="#how-to"]').click()`);await delay(600);assert(await evaluate(`document.querySelector('#how-to').getBoundingClientRect().top>=48 && document.querySelector('#how-to').getBoundingClientRect().top<innerHeight`),'Guide library clears sticky header');
        await evaluate(`(()=>{const summary=document.querySelector('summary');summary.parentElement.open=false;summary.focus()})()`);await key('Enter');await delay(60);
        assert(await evaluate(`document.querySelector('details').open`),'Troubleshooting opens with keyboard');
        await evaluate(`document.querySelector('details').open=false;document.activeElement.blur();scrollTo(0,0)`);
      }
      const capture=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(temp,`${page}-${theme}-${width}.png`),Buffer.from(capture.data,'base64'));
    }
    const editorTab = async title => {
      await evaluate(`[...document.querySelectorAll('[aria-label="Project editor"] [role=tab]')].find(tab => tab.textContent === ${JSON.stringify(title)}).focus()`);
      await delay(100);
      assert.equal(await evaluate(`document.querySelector('[aria-label="Project editor"] [aria-selected=true]')?.textContent`), title);
    };
    const openManagement = async () => {
      await evaluate('window.showSetup()');
      await delay(150);
      await editorTab('Management');
      assert(await evaluate("document.querySelector('details[data-project-organization]').open === false"), 'Organize starts collapsed');
    };
    const openOrganization = async () => {
      await evaluate("document.querySelector('[data-project-organization] > summary').click()");
      assert(await evaluate("document.querySelector('input[name=archived]').offsetWidth > 0"), 'Organization fields are visible');
    };
    const saveChanges = async () => {
      await delay(50);
      const selector = ".project-setup-actions button[data-variant=success]";
      assert(await evaluate(`document.querySelector('${selector}').matches(':enabled')`), 'Main Save Changes enabled');
      await evaluate(`document.querySelector('${selector}').click()`);
      await delay(150);
    };
    await evaluate("window.__page('dashboard')");
    for (const viewer of ['owner', 'editor', null]) {
      await evaluate('window.changeViewer(' + JSON.stringify(viewer) + ')');
      const group = viewer === 'owner' ? 'My Projects' : viewer ? 'Shared With Me' : 'Public Projects';
      const visible = '!!document.querySelector(\'section[aria-label="' + group + '"]\')';
      for (let i = 0; i < 50 && !await evaluate(visible); i++) await delay(50);
      assert(await evaluate(visible), group);
      if (viewer === 'owner') {
        assert(await evaluate("document.body.innerText.includes('Organization unavailable')"));
        assert(!await evaluate("document.body.innerText.includes('Resume ·')"));
        await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry organization').click()");
        for (let i = 0; i < 50 && !await evaluate("!document.body.innerText.includes('Organization unavailable')"); i++) await delay(50);
      }
      const text = await evaluate('document.body.innerText');
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, group);
      if (viewer === 'owner') {
        await evaluate("document.documentElement.className='dark'");
        assert.doesNotMatch(text, /Project copies|Client reviews|Project history|2 direct collaborators/);
        for (const width of [2160, 1440, 768, 375, 320]) {
          await call('Emulation.setDeviceMetricsOverride', {
            width,
            height: 900,
            deviceScaleFactor: 1,
            mobile: width <= 640,
          });
          await call('Emulation.setTouchEmulationEnabled', { enabled: width <= 640 });
          await delay(150);
          assert(await evaluate(`(() => {
            const section = document.querySelector('section[aria-label="My Projects"]');
            const open = section.querySelector('a[aria-label^="Open Project:"]').getBoundingClientRect();
            const sidebar = document.querySelector('aside[aria-label="Guides and app shortcuts"]').getBoundingClientRect();
            const search = document.querySelector('input[placeholder="Search Projects"]');
            return !section.querySelector('details') && document.documentElement.scrollWidth <= document.documentElement.clientWidth &&
              open.right <= innerWidth && (innerWidth < 1024 ? section.getBoundingClientRect().bottom <= sidebar.top :
                section.getBoundingClientRect().right <= sidebar.left && search.offsetWidth <= 250);
          })()`), 'Dashboard separates Projects and resources at ' + width);
          const shot = await call('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(temp, 'owner-' + width + '.png'), Buffer.from(shot.data, 'base64'));
        }
        await evaluate("document.querySelector('[aria-controls=project-filters]').click()");
        await delay(150);
        const expanded = await evaluate('document.body.innerText');
        assert.match(expanded, /Resume · Private reading room/);
        assert.doesNotMatch(expanded, /Project copies|Client reviews|Project history/);
        await openManagement();
        const management = await evaluate('document.body.innerText');
        assert.match(management, /Project actions/);
        assert.match(management, /Client reviews/);
        assert.doesNotMatch(management, /Project copies|Use as template|Duplicate saved Project/);
        await evaluate("[...document.querySelectorAll('summary')].find(el=>el.textContent==='Client reviews').click()");
        await delay(150);
        assert(await evaluate("document.body.innerText.includes('It excludes later Project edits and Project comments.')"));
        assert(await evaluate("document.body.innerText.includes('Sample reviewer')"));
        await evaluate("document.querySelector('[data-project-actions] > summary').click()");
        const actions = await evaluate("document.querySelector('[data-project-actions]').innerText");
        assert.match(actions, /Project copies/);
        assert.match(actions, /Use as template/);
        assert.match(actions, /Duplicate saved Project/);
        const openTemplate = "document.querySelector('button[aria-label^=\"Use as template:\"]').click()";
        const submitTemplate = "document.querySelector('#template-project-name').form.requestSubmit()";
        await evaluate(openTemplate);
        await delay(150);
        assert(await evaluate("document.querySelector('#template-project-name').value.includes('Private reading room')"));
        await evaluate("document.querySelector('#template-project-name').form.querySelector('button[type=button]').click()");
        await delay(150);
        assert(!await evaluate('window.copies'));
        await evaluate(openTemplate);
        await delay(150);
        await evaluate(submitTemplate);
        await delay(150);
        assert(await evaluate("document.body.innerText.includes('Retry creation')"));
        await evaluate(submitTemplate);
        await delay(150);
        const copies = await evaluate('window.copies');
        assert.equal(copies.length, 2);
        assert.equal(copies[0], copies[1]);
        const request = JSON.parse(copies[0]);
        assert.equal(request.sourceProjectId, 123);
        assert.deepEqual(Object.keys(request).sort(), ['name', 'requestKey', 'sourceProjectId']);
        assert.equal(await evaluate('window.__destination'), '/dashboard/scene?projectId=456');
        await openOrganization();
        await evaluate(`window.__destination = null;
          document.querySelector('input[name=archived]').click()`);
        await evaluate("[...document.querySelectorAll('summary')].find(el=>el.textContent==='Project history').click()");
        await delay(150);
        assert(await evaluate("!!document.querySelector('svg[aria-label=\"Saved Design outline\"]')"));
        await evaluate("[...document.querySelectorAll('button')].find(el=>el.textContent==='Inspect version 48').click()");
        await delay(150);
        assert(await evaluate("document.body.innerText.includes('3 markers')"));
        assert(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
        await evaluate("[...document.querySelectorAll('button')].find(el=>el.textContent==='Recover as new Project').click()");
        await delay(150);
        assert(await evaluate("document.body.innerText.includes('Recover version 48')"));
        assert(await evaluate("document.querySelector('[role=dialog]').textContent.includes('Project #123')"));
        assert.equal(await evaluate("document.querySelector('[role=dialog] time').dateTime"), '2026-12-20T12:00:00Z');
        await evaluate(submitTemplate);
        await delay(150);
        const recovery = JSON.parse(await evaluate('window.copies.at(-1)'));
        assert.equal(recovery.recovery.versionId, 48);
        assert.deepEqual(Object.keys(recovery.recovery).sort(), ['expectedConfiguration', 'versionId']);
        assert.equal(recovery.sourceProjectId, 123);
        assert(!Object.hasOwn(recovery, 'snapshot'));
        assert.equal(await evaluate("window.__destination"), null, 'Recovery must keep an open Project draft');
        assert(await evaluate("document.querySelector('input[name=archived]').checked"));
        assert(await evaluate(`document.querySelector('a[target="_blank"][href^="/dashboard/scene?projectId="]') !== null`));
        await evaluate("document.querySelector('input[name=favorite]').click()");
        await saveChanges();
        assert.deepEqual(await evaluate("Object.keys(window.projectWrites[0])"), ['organization']);
        assert(await evaluate("window.remote.details.archived && window.remote.details.favorite"));
        await evaluate('window.showDashboard()');
        await delay(200);
        assert(!await evaluate(visible), 'Archived Project is absent from active cards');
        assert(!await evaluate("document.body.innerText.includes('Resume ·')"));
        await evaluate("document.querySelector('[aria-controls=project-filters]').click()");
        await delay(100);
        const filterBy = async scope => {
          await evaluate(`var selection = document.querySelector('[aria-label="Project organization"]');
            selection.value='${scope}';selection.dispatchEvent(new Event('change',{bubbles:true}))`);
          await delay(150);
          assert(await evaluate(visible), scope);
          await openManagement();
          await openOrganization();
          assert(await evaluate("document.querySelector('input[name=favorite]').checked"));
        };
        await filterBy('Archived');
        await evaluate("document.querySelector('input[name=archived]').click()");
        await saveChanges();
        await evaluate('window.showDashboard()');
        await delay(200);
        await evaluate("document.querySelector('[aria-controls=project-filters]').click()");
        await delay(100);
        await filterBy('Favorites');
        await evaluate("window.deferSave=true;document.querySelector('input[name=favorite]').click()");
        await saveChanges();
        assert(await evaluate("document.querySelector('input[name=favorite]').matches(':disabled')"), 'Pending organization save disables edits');
        await evaluate("window.deferSave=false;window.finishSave()");
        await delay(150);
        assert(!await evaluate("document.querySelector('input[name=favorite]').checked"));
        await evaluate(`window.remote.revision++;
          window.remote.details.client='Saved elsewhere';
          document.querySelector('input[name=favorite]').click();
          document.querySelector('[data-project-organization] > summary').click()`);
        assert(await evaluate("!document.querySelector('[data-project-organization]').open"), 'Collapse Organize before testing a conflict');
        await saveChanges();
        assert(await evaluate("document.querySelector('details [role=alert]').textContent.includes('Saved elsewhere')"));
        assert(await evaluate("document.querySelector('details [role=alert]').closest('details').open"));
        assert(await evaluate("document.querySelector('input[name=favorite]').checked"), 'Stale draft retained');
        assert(await evaluate("document.querySelector('.project-setup-actions button[data-variant=success]').disabled"),
          'Resolve the conflict before retrying the main save');
        await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Keep editing my draft').click()");
        await delay(150);
        await saveChanges();
        assert(await evaluate("window.remote.revision===5 && window.remote.details.favorite"), 'Explicitly reconciled draft saved once');
        await evaluate(`window.remote.revision++;
          window.remote.details.client='Newer client';
          document.querySelector('input[name=favorite]').click()`);
        await saveChanges();
        await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Discard draft and use saved').click()");
        await delay(150);
        assert(await evaluate("document.querySelector('input[name=client]').value==='Newer client' && window.remote.revision===6"), 'Discarding a draft performs no write');
        assert.equal(await evaluate('window.projectWrites.length'), 6, 'No extra save or automatic retry');
        await evaluate('window.showDashboard()');
        await delay(200);
        await evaluate("document.querySelector('[aria-controls=project-filters]').click()");
        await delay(100);
        await evaluate(`const clients=document.querySelector('[aria-label="Client portfolio"]');
          clients.value='client:Newer client';clients.dispatchEvent(new Event('change',{bubbles:true}))`);
        await delay(150);
        assert(await evaluate("document.body.innerText.includes('Newer client · 1 shown')"));
        assert(!await evaluate("document.body.innerText.includes('Resume ·')"));
      } else {
        assert(!await evaluate("!!document.querySelector('[aria-label=\"Client portfolio\"]')"));
        assert.doesNotMatch(text, /Private reading room|Recent Projects|2 direct collaborators|Project copies|Use as template|Project history|Created |Client reviews|Organize/);
        assert.equal(text.includes('Shared patio'), Boolean(viewer));
        if (viewer === 'editor') {
          assert(await evaluate(`!!document.querySelector('a[href="/admin/projects/123/comments"]')`));
          await evaluate("window.showDiscussion()");
          await delay(200);
          assert(await evaluate("document.body.innerText.includes('Private wall note')"));
          assert(await evaluate("document.body.innerText.includes('Comments are excluded from client reviews.')"));
          const action = label => evaluate("[...document.querySelectorAll('button')].find(el=>el.textContent===" + JSON.stringify(label) + ").click()");
          await action('Mark displayed read');
          await delay(150);
          assert(await evaluate("window.read && !document.body.innerText.includes('1 unread')"));
          await evaluate(`const draft=document.querySelector('textarea[maxlength="2000"]');
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(draft,'Review slope');
            draft.dispatchEvent(new Event('input',{bubbles:true}));
            window.discussionVersion=49;
            window.dispatchEvent(new Event('focus'))`);
          await delay(150);
          assert(await evaluate("[...document.querySelectorAll('button')].find(el=>el.textContent==='Post comment').disabled"));
          await action('Use latest version for draft');
          await delay(100);
          await action('Post comment');
          await delay(150);
          assert(await evaluate("window.posted.versionId===49 && window.posted.body==='Review slope'"));
          assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
          await evaluate("window.revoked=true;window.dispatchEvent(new Event('focus'))");
          await delay(150);
          assert(await evaluate("document.body.innerText.includes('Discussion unavailable') && !document.body.innerText.includes('Private wall note')"));
        } else assert.doesNotMatch(text, /Project comments|Private wall note/);
      }
    }
    console.log('PASS Dashboard owner, editor and guest transitions at 320px.');
    await evaluate("window.sameNames=true;window.remote=null;window.changeViewer('owner')");
    const sharedCard = 'section[aria-label="Shared With Me"] a[href="/dashboard/scene?projectId=124"]';
    for (let i = 0; i < 50 && !await evaluate('!!document.querySelector(' + JSON.stringify(sharedCard) + ')'); i++) await delay(50);
    assert(await evaluate(`document.querySelector('${sharedCard}').getAttribute('aria-label').includes('#124, shared with you')`));
    assert(await evaluate(`document.querySelector('section[aria-label="My Projects"] a[href="/dashboard/scene?projectId=123"]').getAttribute('aria-label').includes('#123, owned by you')`));
    await evaluate("document.querySelector('[aria-controls=project-filters]').click()");
    await delay(150);
    assert(await evaluate(`document.querySelector('section[aria-label="Recent Projects"]').innerText.includes('Project #123')`));
    assert(!await evaluate(`document.querySelector('section[aria-label="Recent Projects"]').innerText.includes('Project #124')`));
    assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    console.log('PASS same-name owned and shared Projects have distinct destinations and owner-only recent activity.');
    const preview = fs.readFileSync(path.join(root, 'public/home/showcase/project-design.png')).toString('base64');
    await evaluate("window.changeViewer(null)");
    await delay(150);
    await evaluate("window.sameNames=false;window.mixedPreview='data:image/png;base64," + preview + "';window.changeViewer('owner')");
    for (const width of [1440, 375]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width === 375,
      });
      await delay(500);
      assert(await evaluate(`(() => {
        const rows = [...document.querySelectorAll('article > a:first-child')];
        return rows.length === 5 && rows.every(row => row.offsetWidth > (innerWidth >= 1440 ? 500 : 300)) &&
          !document.querySelector('a[href$="#edit-featured-image"]') && !document.body.innerText.includes('Add Featured Image') && rows.filter(row => row.querySelector('img')?.naturalWidth).length === 2 &&
          rows.every(row => row.offsetHeight === rows[0].offsetHeight && row.offsetWidth === rows[0].offsetWidth && row.firstElementChild.offsetHeight === rows[0].firstElementChild.offsetHeight) && rows[3].offsetHeight > 200 && document.documentElement.scrollWidth <= innerWidth;
      })()`), 'Mixed Project previews align at ' + width);
      const shot = await call('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(temp, 'mixed-' + width + '.png'), Buffer.from(shot.data, 'base64'));
    }
    await evaluate('window.showSetup()');
    await delay(250);
    for (const dark of [false, true]) {
      await evaluate("document.documentElement.classList.toggle('dark', " + dark + ")");
      await delay(200);
      const colors = await evaluate(`(() => {
        const bg = selector => getComputedStyle(document.querySelector(selector)).backgroundColor;
        return [bg('.threed-admin-shell'), bg('section[aria-labelledby="edit-featured-image-title"]'), bg('.project-setup-actions')];
      })()`);
      if (dark) assert.deepEqual(colors, ['rgb(13, 20, 32)', 'rgb(17, 26, 40)', 'rgb(17, 26, 40)']);
      else assert(colors.every(value => value === 'oklch(1 0 0)' || value === 'rgb(255, 255, 255)'));
    }
    for (const dark of [false, true]) for (const width of [320, 375, 1024, 1440]) {
      await evaluate("document.documentElement.classList.toggle('dark', " + dark + ")");
      await call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 640 });
      await call('Emulation.setTouchEmulationEnabled', { enabled: width < 640 });
      await delay(250);
      await editorTab('Setup');
      assert(await evaluate(`(() => {
        const tabs = [...document.querySelectorAll('[aria-label="Project editor"] [role=tab]')];
        if (tabs.length !== 4) return false;
        const [a, b, c, d] = tabs.map(tab => tab.getBoundingClientRect());
        if (a.top !== b.top || c.top !== d.top) return false;
        if (innerWidth < 640 ? c.top < a.bottom || c.left !== a.left || d.left !== b.left : c.top !== a.top) return false;
        const setup = document.getElementById(tabs[0].getAttribute('aria-controls'));
        if (!setup.querySelector('[data-project-units]')?.offsetWidth) return false;
        const switches = [...setup.querySelectorAll('[role=switch]')];
        if (switches.filter(el => el.id.startsWith('edit-module-')).length !== 3 ||
            switches.some(el => el.offsetWidth !== 36 || el.offsetHeight !== 20)) return false;
        const image = setup.querySelector('#edit-featured-image');
        const group = image?.closest('details');
        if (!group || group.open || !group.closest('section').innerText.includes('Add a Featured Image') ||
            !setup.querySelector('#edit-featured-image-hint')?.innerText.includes('Capture Featured Image')) return false;
        const toggle = group.querySelector('summary');
        if (toggle.textContent !== 'Edit Featured Image') return false;
        toggle.click();
        if (!image.offsetWidth || document.documentElement.scrollWidth > innerWidth) return false;
        toggle.click();
        return !group.open && document.documentElement.scrollWidth <= innerWidth;
      })()`), 'Setup switches, units and Featured Image disclosure at ' + width);
      const capture = await call('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(temp, (dark ? 'setup-' : 'setup-light-') + width + '.png'), Buffer.from(capture.data, 'base64'));
      await editorTab('Modules and Assets');
      assert(await evaluate(`!document.querySelector('[id^="edit-module-"]').offsetWidth && document.documentElement.scrollWidth <= innerWidth`),
        'Module switches stay in Setup at ' + width);
      await editorTab('Advanced');
      assert(await evaluate(`(() => {
        const active = document.querySelector('[aria-label="Project editor"] [aria-selected=true]');
        const advanced = document.getElementById(active.getAttribute('aria-controls'));
        const groups = [...advanced.querySelectorAll('.project-edit-advanced > div > details')];
        if (groups.length !== 5 || groups.some(group => group.open)) return false;
        for (const group of groups) {
          const toggle = group.querySelector('summary');
          toggle.click();
          if (!group.open || document.documentElement.scrollWidth > innerWidth) return false;
        }
        const meta = advanced.querySelector('.project-edit-meta');
        const points = advanced.querySelectorAll('.project-calibration-points');
        if (points.length !== 2) return false;
        if (!advanced.querySelector('#weather-settings input')?.offsetWidth || !advanced.querySelector('#project-configurations')?.open ||
            !meta?.offsetWidth || !points[0].offsetWidth || points[0].querySelectorAll('input').length !== 4 ||
            document.documentElement.scrollWidth > innerWidth) return false;
        const bar = document.querySelector('.project-setup-actions');
        const save = bar.querySelector('button[data-variant=success]');
        if (!save?.disabled || save.textContent !== 'Save Changes' || document.querySelectorAll('.project-setup-actions').length !== 1) return false;
        if (innerWidth >= 768 && bar.getBoundingClientRect().bottom > innerHeight + 1) return false;
        return getComputedStyle(meta.querySelector('h2')).fontSize === '14px'
          && getComputedStyle(meta.querySelector('fieldset button')).fontSize === '12px';
      })()`), 'Advanced disclosures, compact meta heading and actions at ' + width);
      await evaluate("document.querySelectorAll('.project-edit-advanced > div > details').forEach(el => el.open = false)");
    }
    await evaluate('window.showCapture()');
    await delay(100);
    await evaluate("document.querySelector('#capture').click()");
    for (let i = 0; i < 130 && !await evaluate("!!document.querySelector('img[src^=blob]')?.naturalWidth"); i++) await delay(100);
    assert.equal(await evaluate("window.captureError"), undefined);
    assert(await evaluate(`(() => {
      const image = document.querySelector('img[src^=blob]');
      if (image?.naturalWidth !== 1280 || image.naturalHeight !== 720) return false;
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image,352,0,576,720,0,0,480,600);
      return ctx.getImageData(400,15,1,1).data[1] > 160 && ctx.getImageData(410,120,1,1).data[2] > 200 && ctx.getImageData(40,300,1,1).data[2] > 200 && [82, 240, 477].every(x => ctx.getImageData(x,265,1,1).data[0] > 200 &&
        ctx.getImageData(x,275,1,1).data[1] > 200 && ctx.getImageData(x,597,1,1).data[1] > 200);
    })()`), '16:9 capture preserves the full portrait workspace including toolbar, overlay, sidebar, Scene and plan without sharing');
    await evaluate(`window.fetch = async (url,init) => {
      window.upload = [url,init.method,init.body.type];
      return new Response(null,{status:204});
    };
    [...document.querySelectorAll('button')].find(button=>button.textContent==='Save Featured Image').click()`);
    await delay(100);
    assert.deepEqual(await evaluate('window.upload'), ['/api/project/featured-image?id=123', 'POST', 'image/jpeg']);
    assert(await evaluate('window.imageSaved'));
    console.log('PASS local workspace rendering without tab sharing and confirmed Featured Image upload with mocked storage.');
    console.log('PASS native page layout in both themes at 1440/640/375/320px (coarse pointer at narrow widths); guide anchor clearance. Captures: '+temp);
  } finally { await edge.close(); }
}
const timeout=setTimeout(()=>{console.error('Native presentation check timed out');process.exit(1);},90000);
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>clearTimeout(timeout));
