const { tryParseInput } = require('../utils/input-validation.ts');
// Offline: real contracts, service, routes and navigation; in-memory DB/HTTP adapters.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const orm = require('drizzle-orm');
const pg = require('drizzle-orm/pg-core');
function load(file, modules, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  vm.runInNewContext(code, { exports, require: name => name === '@/libraries/utils/input-validation' ? require('../utils/input-validation.ts') : name in modules ? modules[name] : require(name), console, Request, Response, URL, TextEncoder, ...globals });
  return exports;
}

const contract=load('src/libraries/config/meta-tags.ts', { './module-appearance': load('src/libraries/config/module-appearance.ts', {}) });
const appLinks=load('src/libraries/config/app-links.ts',{});
const discovery=load('src/libraries/config/public-discovery.ts',{'./app-links':appLinks,'./meta-tags':contract});
const sitemap=load('src/app/sitemap.ts',{'@/libraries/config/public-discovery':discovery});
const authSchema=load('src/libraries/schema/auth/index.ts',{});
const superAdmin=load('src/libraries/auth/super-admin.ts',{'server-only':{},'@/libraries/schema/auth':authSchema});
const roles=load('src/libraries/config/user-roles.ts',{});
const schema=load('src/libraries/schema/settings/index.ts',{'../auth':authSchema});
const {settings,settingsAuditLogs:audits}=schema;
const {User}=authSchema;
const dialect=new pg.PgDialect();
let data={row:null,audits:[]},actor={role:'super_admin',isActive:true,isDeleted:false,emailVerified:new Date()},failAudit=false,session=null,queue=Promise.resolve(),locks=0;
const clone=v=>JSON.parse(JSON.stringify(v));
function select(){let table,condition;const chain={from(t){table=t;return chain;},where(c){condition=c;return chain;},for(kind){assert(['share','update'].includes(kind));locks++;return chain;},then(resolve,reject){return Promise.resolve().then(()=>{const query=dialect.sqlToQuery(condition);if(table===User){assert.equal(query.params[0],'admin-id');return actor?[actor]:[];}assert.equal(table,settings);assert.equal(query.params[0],'app.meta-tags.v1');return data.row?[data.row]:[];}).then(resolve,reject);}};return chain;}
function insert(table){let value;const chain={values(v){value=clone(v);return chain;},onConflictDoNothing(){return chain;},then(resolve,reject){return Promise.resolve().then(()=>{if(table===settings){data.row??={id:1,...value};}else{assert.equal(table,audits);if(failAudit)throw Error('private diagnostic');data.audits.push(value);}}).then(resolve,reject);}};return chain;}
function update(table){assert.equal(table,settings);return {set(value){return {async where(condition){assert.equal(dialect.sqlToQuery(condition).params[0],1);Object.assign(data.row,clone(value));}};}};}
const db={select,transaction(fn){const run=queue.then(async()=>{const before=clone(data);try{return await fn({select,insert,update});}catch(e){data=before;throw e;}});queue=run.catch(()=>{});return run;}};
const service=load('src/libraries/services/settings/meta-tags.ts',{'server-only':{},'@/libraries/db/client':{db},'@/libraries/schema/auth':authSchema,'@/libraries/schema/settings':schema,'@/libraries/config/meta-tags':contract,'@/libraries/auth/super-admin':superAdmin,'@/libraries/config/user-roles':roles});
const route=load('src/app/api/settings/meta-tags/route.ts',{'@/libraries/auth':{auth:async()=>session},'@/libraries/config/meta-tags':contract,'@/libraries/services/settings/meta-tags':service});
const request=(body,origin='https://example.test')=>new Request('https://example.test/api/settings/meta-tags',{method:'PUT',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
(async()=>{
 const initial=contract.defaultMetaTags();
 const defaults=contract.metaTagsMetadata(initial);
 assert.equal(defaults.description,contract.defaultDescription);
 assert(defaults.authors[0].name);assert(defaults.keywords);assert(defaults.robots);
 assert.equal(defaults.openGraph.images[0].url,contract.defaultSocialImage);
 assert.equal(defaults.openGraph.title,contract.defaultSharingTitle);
 assert.equal(defaults.openGraph.siteName,'ThreeD App');assert(defaults.openGraph.description);
 assert.equal(defaults.twitter,undefined,'No Twitter defaults are introduced');
 assert.equal(defaults.openGraph.url,'https://threedgarden.com/');
 assert.equal(defaults.facebook,undefined,'Never fabricate an App ID');
 assert.equal(defaults.alternates,undefined,'Open Graph does not introduce canonical links');
 const facebook=contract.parseMetaTags({...initial,enabled:true,tags:[{name:'og:url',content:'https://example.test/'},{name:'fb:app_id',content:'123456789012345'}]});
 assert.equal(contract.metaTagsMetadata(facebook,'/learn').openGraph.url,'https://example.test/learn');
 assert.equal(contract.metaTagsMetadata(facebook,'//attacker.test').openGraph.url,'https://example.test/');
 assert.equal(contract.metaTagsMetadata(facebook,'/learn?private=secret').openGraph.url,'https://example.test/');
 assert.equal(contract.metaTagsMetadata(facebook).facebook.appId,'123456789012345');
 for(const value of ['secret-text','123,456','0','123<script>'])assert(!tryParseInput(contract.parseMetaTags,{...initial,tags:[{name:'fb:app_id',content:value}]}).success);
 for(const value of ['http://example.test','https://user:secret@example.test','javascript:alert(1)'])assert(!tryParseInput(contract.parseMetaTags,{...initial,tags:[{name:'og:url',content:value}]}).success);
 const blank=contract.parseMetaTags({...initial,enabled:true,tags:contract.metaTagNames.map(name=>({name,content:'  '}))});
 assert.deepEqual(clone(contract.metaTagsMetadata(blank)),clone(defaults));
 assert.deepEqual(clone(contract.metaTagsOverrides(blank)),{},'Blank Project tags inherit rather than overriding defaults');
 assert.equal(contract.appTitlePrefix(blank),'ThreeD Garden');
 const custom=contract.metaTagsMetadata({...initial,enabled:true,tags:[{name:'og:title',content:'Saved sharing title'}]});
 assert.equal(custom.openGraph.title,'Saved sharing title');assert.equal(custom.openGraph.images[0].url,contract.defaultSocialImage);
 assert.deepEqual(clone(contract.metaTagsMetadata({...blank,enabled:false})),clone(defaults));
 const entryPaths = ['/', '/learn', '/learn/first-project'];
 const entryUrls = entryPaths.map(path => new URL(path, contract.defaultPublicSiteUrl).href);
 assert.deepEqual(clone(sitemap.default()), entryUrls.map(url => ({ url })));
 assert(fs.readFileSync('public/robots.txt', 'utf8').split(/\r?\n/).includes('Sitemap: ' + new URL('/sitemap.xml', contract.defaultPublicSiteUrl).href));
 for (const [index, path] of entryPaths.entries()) {
   const preview = discovery.publicDiscoveryMetadata(initial, path);
   assert.equal(preview.openGraph.url, entryUrls[index]);
   assert.equal(preview.twitter.card, 'summary_large_image');
   assert.equal(preview.twitter.title, preview.openGraph.title);
   assert(preview.openGraph.description);
   for (const { url, alt } of preview.openGraph.images) {
     const imageUrl = new URL(url);
     assert.equal(imageUrl.origin, new URL(contract.defaultPublicSiteUrl).origin);
     assert(fs.existsSync('public' + imageUrl.pathname));
     assert(alt);
   }
 }
 for (const path of ['/dashboard/scene', '/admin/projects', '/learn/guides/private', '/learn/first-project?draft=1']) {
   assert.deepEqual(clone(discovery.publicDiscoveryMetadata(initial, path)), clone(contract.metaTagsMetadata(initial, path)));
 }
 const curatedOverride = discovery.publicDiscoveryMetadata({
   ...initial,
   enabled: true,
   tags: [
     { name: 'og:title', content: 'Saved sharing title' },
     { name: 'og:image', content: 'https://example.test/saved.png' },
     { name: 'twitter:card', content: 'summary' },
   ],
 }, '/learn/first-project');
 assert.equal(curatedOverride.openGraph.title, 'Saved sharing title');
 assert.deepEqual(clone(curatedOverride.twitter.images), ['https://example.test/saved.png']);
 assert.equal(curatedOverride.twitter.card, 'summary');
 const image=fs.readFileSync('public/assets/social/project-workspace.png');
 assert.equal(image.subarray(1,4).toString(),'PNG');assert(image.readUInt32BE(16)>=1200);assert(image.readUInt32BE(20)>=630);
 const input={...initial,enabled:true,tags:[{name:'description',content:'Garden & "design" <script>'},{name:'og:title',content:'Garden'},{name:'og:image',content:'https://example.test/image.png'},{name:'robots',content:'noindex, follow'},{name:'twitter:card',content:'summary_large_image'}]};
 input.tags.push({name:'fb:app_id',content:'123456789012345'},{name:'og:url',content:'https://example.test/'});
 const metadata=contract.metaTagsMetadata(contract.parseMetaTags(input));
 assert.equal(metadata.description,input.tags[0].content);assert.equal(metadata.openGraph.title,'Garden');assert.equal(metadata.twitter.card,'summary_large_image');assert.equal(metadata.robots,'noindex, follow');assert.equal(metadata.title,undefined);
 for(const bad of [null,{...initial,unknown:1},{...initial,revision:'bad'},{...input,tags:[{name:'http-equiv',content:'refresh'}]},{...input,tags:[{name:'og:image',content:'javascript:alert(1)'}]},{...input,tags:[{name:'robots',content:'bad'}]},{...input,tags:[input.tags[0],input.tags[0]]}])assert(!tryParseInput(contract.parseMetaTags,bad).success);
 assert.equal((await route.GET()).status,401);assert.equal((await route.PUT(request(input))).status,401);
 session={user:{id:'admin-id'}};actor.role='user';assert.equal((await route.GET()).status,403);assert.equal((await route.PUT(request(input))).status,403);assert.equal(data.row,null);
 actor.role='super_admin';actor.isDeleted=true;assert.equal((await route.PUT(request(input))).status,403);actor.isDeleted=false;
 const verifiedAt=actor.emailVerified;actor.emailVerified=null;
 assert.equal((await route.PUT(request(input))).status,403);
 actor.emailVerified=verifiedAt;
 assert.equal((await route.PUT(request(input,'https://wrong.test'))).status,403);
 assert.equal((await route.PUT(request({...input,tags:[{name:'viewport',content:'bad'}]}))).status,400);
 assert.equal((await route.PUT(request({...input,extra:'x'.repeat(33000)}))).status,413);
 assert.deepEqual(clone(await service.readMetaTags()),clone(initial));
 const savedResponse=await route.PUT(request(input));assert.equal(savedResponse.status,200);const saved=await savedResponse.json();assert(saved.revision);assert.equal(data.audits.length,1);assert(locks>=2);
 assert.equal(saved.tags.find(tag=>tag.name==='fb:app_id').content,'123456789012345');
 assert.equal(contract.metaTagsMetadata(await service.readMetaTags(),'/learn').openGraph.url,'https://example.test/learn');
 assert.equal((await route.PUT(request(input))).status,409);assert.equal(data.audits.length,1);
 const deletion={...saved,tags:[],enabled:false};failAudit=true;assert.equal((await route.PUT(request(deletion))).status,503);assert.deepEqual(clone(await service.readMetaTags()),saved);failAudit=false;
 assert.equal((await route.PUT(request(deletion))).status,200);assert.deepEqual(clone(contract.metaTagsMetadata(await service.readMetaTags())),clone(defaults));
 const current = await service.readMetaTags();
 const home = {
   path: '/',
   title: 'Map & Grow',
   h1: 'Design your garden',
 };
 const plans = {
   path: '/plans',
   title: 'Compare plans',
   h1: '',
 };
 const branded = {
   ...current,
   enabled: true,
   headerName: ' Garden Studio ',
   appIcon: {
     icon: 'Leaf',
     shape: 'circle',
     light: '#116633',
     dark: '#94ffbb',
   },
   pages: [home, plans],
 };
 for (const pages of [
   [home, home],
   [{ ...home, path: '/dashboard/projects/12' }],
   [{ ...home, h1: '<script>alert(1)</script>' }],
   [{ ...home, title: 'x'.repeat(161) }],
   [{ ...home, html: true }],
 ]) assert.equal((await route.PUT(request({ ...branded, pages }))).status, 400);
 for (const patch of [
   { icon: 'constructor' },
   { shape: 'square' },
   { dark: 'url(https://example.test)' },
   { light: '#12' },
   { svg: '<svg/>' },
 ]) {
   const invalid = { ...branded, appIcon: { ...branded.appIcon, ...patch } };
   assert.equal((await route.PUT(request(invalid))).status, 400);
 }
 assert.equal((await route.PUT(request(branded))).status, 200);
 const customCopy = await service.readMetaTags();
 assert.equal(customCopy.headerName, 'Garden Studio');
 assert.deepEqual(clone(customCopy.appIcon), branded.appIcon);
 assert.deepEqual(clone(customCopy.pages), [home, plans]);
 assert.equal((await route.PUT(request(branded))).status, 409);
 const update = {
   ...customCopy,
   headerName: '',
   appIcon: undefined,
   pages: [{ ...home, h1: 'A new heading' }],
 };
 assert.equal((await route.PUT(request(update))).status, 200);
 const updated = await service.readMetaTags();
 assert.equal(updated.headerName, undefined);
 assert.equal(updated.appIcon, undefined);
 assert.deepEqual(clone(updated.pages), update.pages);
 assert.equal((await route.PUT(request({ ...updated, pages: [] }))).status, 200);
 assert.equal((await service.readMetaTags()).pages, undefined);
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');const html=renderToStaticMarkup(React.createElement('meta',{name:'description',content:input.tags[0].content}));assert(html.includes('&lt;script&gt;'));assert(!html.includes('<script>'));
 const pageUI = load('src/components/layout/AppPageTitle.tsx', {
   'next/navigation': { usePathname: () => currentPath },
 });
 let currentPath = '/';
 function Preview() {
   return React.createElement('main', null,
     React.createElement('span', null, pageUI.useHeaderName()),
     React.createElement('h1', null, React.createElement(pageUI.PageHeadingText, null, 'Original')));
 }
 const render = () => renderToStaticMarkup(React.createElement(pageUI.default, {
   headerName: customCopy.headerName,
   pages: customCopy.pages,
 }, React.createElement(Preview)));
 assert.match(render(), /<title>Map &amp; Grow<\/title>/);
 assert.match(render(), /Garden Studio/);
 assert.match(render(), /Design your garden/);
 currentPath = '/plans';
 assert.match(render(), /<title>Compare plans<\/title>/);
 assert.match(render(), /<h1>Original<\/h1>/);
 currentPath = '/admin/projects/42';
 assert.match(render(), /ThreeD Garden - Admin - Projects - #42/);
 for (const path of contract.editablePagePaths) {
   assert(fs.existsSync('src/app' + (path === '/' ? '' : path) + '/page.tsx'), path);
 }
 let draft=clone(initial);const jsx=(type,props)=>({type,props});const ui=load('src/components/settings/MetaTagsSettings.tsx', { './AppIconFields': { AppIconFields: 'app-icon-fields' }, 'react/jsx-runtime':{jsx,jsxs:jsx},react:{useState: initial => [initial, () => {}]},'lucide-react':new Proxy({},{get:(_,k)=>k}),'@/components/ui/button':{Button:'button'},'./SettingsSection':{SettingsSection:'section'},'@/libraries/config/meta-tags':contract});
 const editor={allowed:true,draft,disabled:false,dirty:true,setDraft:v=>{draft=v},snapshot:initial};const nodes=v=>Array.isArray(v)?v.flatMap(nodes):v&&typeof v==='object'?[v,...nodes(v.props?.children)]:[];const text=v=>Array.isArray(v)?v.map(text).join(''):typeof v==='string'?v:text(v?.props?.children??[]);
 let tree=nodes(ui.MetaTagsSettings({editor}));tree.find(n=>n.type==='button'&&text(n)==='Add Meta Tag').props.onClick();assert.equal(draft.tags.length,1);editor.draft=draft;tree=nodes(ui.MetaTagsSettings({editor}));tree.find(n=>n.props?.['aria-label']==='Meta tag 1').props.onChange({target:{value:'description'}});editor.draft=draft;tree=nodes(ui.MetaTagsSettings({editor}));tree.find(n=>n.props?.['aria-label']==='Content for description').props.onChange({target:{value:'New description'}});assert.equal(draft.tags[0].content,'New description');editor.draft=draft;tree=nodes(ui.MetaTagsSettings({editor}));tree.find(n=>n.props?.['aria-label']==='Remove description').props.onClick();assert.equal(draft.tags.length,0);
 const controls = () => nodes(ui.MetaTagsSettings({ editor: { ...editor, draft } }));
 for (const [placeholder, value] of [
   ['ThreeD Garden', 'New Brand'],
   ['Default browser title', 'Custom Title'],
   ['Default heading', 'Custom Heading'],
 ]) controls().find(n => n.props?.placeholder === placeholder).props.onChange({ target: { value } });
 assert.deepEqual(clone(draft.pages), [{ path: '/', title: 'Custom Title', h1: 'Custom Heading' }]);
 controls().find(n => n.type === 'button' && text(n) === 'Reset This Page').props.onClick();
 assert.equal(draft.pages.length, 0);
 assert.equal(draft.headerName, 'New Brand');
 const iconFields = () => controls().find(n => n.type === 'app-icon-fields').props;
 iconFields().onChange(branded.appIcon);
 assert.deepEqual(iconFields().value, branded.appIcon);
 controls().find(n => n.type === 'button' && text(n) === 'Clear Meta Tags').props.onClick();
 assert.deepEqual(iconFields().value, branded.appIcon);
 iconFields().onChange();
 assert.equal(draft.appIcon, undefined);
 assert.equal(draft.headerName, 'New Brand');
 console.log('PASS meta-tag contracts, metadata mapping/escaping, actual CRUD controls, owner gates, origin/size bounds, audited save/removal, stale revisions and audit rollback (mock DB).');
})().catch(error=>{console.error(error);process.exitCode=1});
