// Optional Edge check of actual pages/shared CSS with mocked API/auth boundaries.
// Uses a file fixture and debugging pipes: no HTTP/dev server or database access.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'threed-presentation-browser-'));
const browser = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const mock = `import React from 'react';
export default function Link({children,...props}){return <a {...props}>{children}</a>}
export const usePathname=()=>window.__path;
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
import Home from './src/app/page';import Dashboard from './src/app/dashboard/page';import Layout from './src/app/dashboard/layout';
import Learn from './src/app/learn/page';import LearnLayout from './src/app/learn/layout';
window.fetch=async url=>{if(String(url).startsWith('/api/multimedia/albums?'))return {ok:true,json:async()=>[]};if(!String(url).startsWith('/api/map/projects?'))throw Error('Unexpected fixture request: '+url);return {ok:true,json:async()=>({success:true,projects:[{id:123,name:'A long Project name for narrow-screen verification',slug:'long-project-slug-for-layout-verification',description:'Existing Project content',isPublic:true,assetCount:106,sceneAssetCount:44,moduleCounts:{threed:1,multimedia:1,traffic:1}}],pagination:{offset:0,total:1,limit:24}})}};
function Fixture(){const[page,setPage]=React.useState('dashboard');window.__page=value=>{window.__path='/'+value;setPage(value)};window.__path='/'+page;return page==='home'?<Home/>:page==='learn'?<LearnLayout><Learn/></LearnLayout>:<Layout><Dashboard/></Layout>}
const guestFetch = window.fetch;
window.fetch = async (url, init) => {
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
  if (url === '/api/project/organization?ids=123' && window.viewer === 'owner') {
    if (!window.organizationChecked) {
      window.organizationChecked = true;
      return Response.json(null, { status: 503 });
    }
    return Response.json(window.remote ? [window.remote] : []);
  }
  if (url === '/api/project/organization' && window.viewer === 'owner' && init.method === 'PUT') {
    const row = JSON.parse(init.body);
    if (window.deferSave) await new Promise(resolve => { window.finishSave = resolve });
    if (window.remote && window.remote.revision !== row.revision) return Response.json(null, { status: 409 });
    row.revision++;
    window.remote = row;
    return Response.json(row);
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
window.changeViewer(null);`;
  const bundle = (await require('esbuild').build({stdin:{contents:source,resolveDir:root,loader:'tsx'},bundle:true,write:false,format:'iife',platform:'browser',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'offline-boundaries',setup(build){
    build.onResolve({filter:/^(next\/link|next\/navigation|next-auth\/react|@\/components\/(themes\/provider|settings\/WorkspaceSettingsProvider|auth\/SignOutButton|map\/panels\/ProjectTemplateDialog|map\/presentation\/ThreeDProjectLoadingPresentation))$/},args=>({path:args.path,namespace:'mock'}));
    build.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:mock,loader:'tsx',resolveDir:root}));
    build.onResolve({filter:/^@\/components\/home\/GardenHero$/},args=>({path:args.path,namespace:'garden'}));
    build.onLoad({filter:/.*/,namespace:'garden'},()=>({contents:'import React from "react";export default()=> <div style={{aspectRatio:"1.2"}}>Garden Canvas boundary</div>',loader:'tsx',resolveDir:root}));
    build.onResolve({filter:/^@\/components\/navigation\/NavDropdown$/},args=>({path:args.path,namespace:'menu'}));
    build.onLoad({filter:/.*/,namespace:'menu'},()=>({contents:'import React from "react";export default()=> <button aria-label="Navigation menu" className="size-8">Menu</button>',loader:'tsx',resolveDir:root}));
  }}],banner:{js:'var process = { env: {} };'},logLevel:'silent'})).outputFiles[0].text;
  const cssPath = path.join(root,'src/app/globals.css');
  const css = (await require('postcss')([require('@tailwindcss/postcss')({base:root})]).process(fs.readFileSync(cssPath,'utf8'),{from:cssPath})).css;
  const fixture = path.join(temp,'fixture.html');
  fs.writeFileSync(fixture, `<html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>${css}</style></head><body><div id="root"></div><script>${bundle.replace(/<\/script/gi,'<\\/script')}</script></body></html>`);
  const child = spawn(browser,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',`--user-data-dir=${path.join(temp,'profile')}`,'--remote-debugging-pipe'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
  let next=0, buffer=''; const pending=new Map();
  child.on('error',error=>{for(const task of pending.values())task.reject(error);pending.clear();});
  child.on('exit',code=>{for(const task of pending.values())task.reject(Error('Browser exited before replying: '+code));pending.clear();});
  child.stdio[4].on('data',chunk=>{buffer+=chunk.toString();let end;while((end=buffer.indexOf('\0'))>=0){const message=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);const task=pending.get(message.id);if(task){pending.delete(message.id);message.error?task.reject(Error(JSON.stringify(message.error))):task.resolve(message.result);}}});
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');});
  try {
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const call=(method,params={})=>send(method,params,sessionId);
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
        assert.equal(metrics.buttons,1);assert(await evaluate(`document.querySelector('a[href="/dashboard/scene?projectId=123"]').getBoundingClientRect().top<document.querySelector('#starting-paths-title').getBoundingClientRect().top`));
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
        for (let i = 0; i < 50 && !await evaluate("document.querySelector('input[name=favorite]') !== null"); i++) await delay(50);
      }
      const text = await evaluate('document.body.innerText');
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, group);
      if (viewer === 'owner') {
        assert.match(text, /Resume · Private reading room/);
        assert.match(text, /Created /);
        assert.match(text, /2 direct collaborators/);
        assert.match(text, /Project copies/);
        assert.match(text, /Client reviews/);
        await evaluate("[...document.querySelectorAll('summary')].find(el=>el.textContent==='Client reviews').click()");
        await delay(150);
        assert(await evaluate("document.body.innerText.includes('It excludes later Project edits and Project comments.')"));
        assert(await evaluate("document.body.innerText.includes('Sample reviewer')"));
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
        await evaluate(`document.querySelector('input[name=archived]').closest('details').open=true;
          document.querySelector('input[name=archived]').click();
          document.querySelector('input[name=favorite]').click();
          document.querySelector('input[name=archived]').form.requestSubmit()`);
        await delay(150);
        assert(!await evaluate(visible), 'Archived Project is absent from active cards');
        assert(!await evaluate("document.body.innerText.includes('Resume ·')"));
        await evaluate(`const menu=document.querySelector('[aria-label="Project organization"]');
          menu.value='Archived';menu.dispatchEvent(new Event('change',{bubbles:true}))`);
        await delay(150);
        assert(await evaluate(visible));
        assert(await evaluate("document.querySelector('input[name=favorite]').checked"));
        await evaluate(`document.querySelector('input[name=archived]').click();
          document.querySelector('input[name=archived]').form.requestSubmit()`);
        await delay(150);
        assert(!await evaluate(visible));
        await evaluate("menu.value='Favorites';menu.dispatchEvent(new Event('change',{bubbles:true}))");
        await delay(150);
        assert(await evaluate(visible), 'Restored favorite is visible');
        await evaluate(`window.deferSave=true;
          document.querySelector('input[name=favorite]').click();
          document.querySelector('input[name=favorite]').form.requestSubmit();
          menu.value='Archived';menu.dispatchEvent(new Event('change',{bubbles:true}))`);
        await delay(150);
        assert(!await evaluate(visible));
        await evaluate("menu.value='Active';menu.dispatchEvent(new Event('change',{bubbles:true}))");
        await delay(150);
        assert(await evaluate("document.querySelector('input[name=favorite]').matches(':disabled')"), 'Pending save survives filtering');
        await evaluate("window.deferSave=false;window.finishSave()");
        await delay(150);
        assert(!await evaluate("document.querySelector('input[name=favorite]').checked"));
        await evaluate(`window.remote.revision++;
          window.remote.details.client='Saved elsewhere';
          document.querySelector('input[name=favorite]').click();
          document.querySelector('input[name=favorite]').form.requestSubmit()`);
        await delay(150);
        assert(await evaluate("document.querySelector('[role=alert]').textContent.includes('Saved elsewhere')"));
        assert(await evaluate("document.querySelector('[role=alert]').closest('details').open"));
        assert(await evaluate("document.querySelector('input[name=favorite]').checked"), 'Stale draft retained');
        await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Keep editing my draft').click()");
        await delay(150);
        await evaluate("document.querySelector('input[name=favorite]').form.requestSubmit()");
        await delay(150);
        assert(await evaluate("window.remote.revision===5 && window.remote.details.favorite"), 'Explicitly reconciled draft saved once');
        await evaluate(`window.remote.revision++;
          window.remote.details.client='Newer client';
          document.querySelector('input[name=favorite]').click();
          document.querySelector('input[name=favorite]').form.requestSubmit()`);
        await delay(150);
        await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Discard draft and use saved').click()");
        await delay(150);
        assert(await evaluate("document.querySelector('input[name=client]').value==='Newer client' && window.remote.revision===6"), 'Discarding a draft performs no write');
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
          assert.match(text, /1 unread/);
          await evaluate("[...document.querySelectorAll('summary')].find(el=>el.textContent.startsWith('Project comments')).click()");
          await delay(150);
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
    assert(await evaluate(`document.querySelector('section[aria-label="Recent Projects"]').innerText.includes('Project #123')`));
    assert(!await evaluate(`document.querySelector('section[aria-label="Recent Projects"]').innerText.includes('Project #124')`));
    assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    console.log('PASS same-name owned and shared Projects have distinct destinations and owner-only recent activity.');
    console.log('PASS native page layout in both themes at 1440/640/375/320px (coarse pointer at narrow widths); guide anchor clearance. Captures: '+temp);
  } finally { await send('Browser.close').catch(()=>{}); child.kill(); }
}
const timeout=setTimeout(()=>{console.error('Native presentation check timed out');process.exit(1);},60000);
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>clearTimeout(timeout));
