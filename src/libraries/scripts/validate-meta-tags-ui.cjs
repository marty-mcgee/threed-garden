// Actual provider and Settings form with a small hook harness. No browser/database.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript'), vm = require('node:vm');
const element = (type, props) => ({ type, props });
function load(file, modules, globals = {}) {
  const exports = {};
  const source = fs.readFileSync(file, 'utf8');
  const compiled = file.endsWith('MetaTagsSettings.tsx') ? require('next/dist/compiled/babel/core').transformSync(source, { filename: file, configFile: false, babelrc: false, parserOpts: { plugins: ['typescript', 'jsx'] }, plugins: [['babel-plugin-react-compiler', {}]] }).code : source;
  vm.runInNewContext(ts.transpileModule(compiled, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports, Error, require: key => key === '@/libraries/utils/input-validation' ? require('../utils/input-validation.ts') : key === '@/components/settings/SettingsSection' ? {SettingsSection:'settings-section'} : modules[key] ?? require(key), ...globals,
  });
  return exports;
}
const contract = load('src/libraries/config/meta-tags.ts', { './module-appearance': load('src/libraries/config/module-appearance.ts', {}) }, {URL});
function harness() {
  const slots = []; let index = 0, dirty = false, component, tree;
  const changed = (a, b) => !a || a.length !== b.length || a.some((value, i) => !Object.is(value, b[i]));
  const effects = [];
  const react = {
    createContext: () => ({ Provider: 'Provider' }), useContext: () => null,
    useState(initial) {
      const i = index++; slots[i] ??= { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, value => { const next = typeof value === 'function' ? value(slots[i].value) : value; if (!Object.is(next, slots[i].value)) { slots[i].value = next; dirty = true; } }];
    },
    useRef(initial) { const i = index++; slots[i] ??= { current: initial }; return slots[i]; },
    useCallback(fn, deps) { const i = index++; if (!slots[i] || changed(slots[i].deps, deps)) slots[i] = { fn, deps }; return slots[i].fn; },
    useEffect(fn, deps) {
      const i = index++;
      if (!slots[i] || changed(slots[i].deps, deps)) { effects.push(() => { slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; }); }
    },
  };
  return { react, render(fn = component) {
    component = fn;
    for (let pass = 0; pass < 20; pass++) {
      dirty = false; index = 0; tree = component();
      const jobs = effects.splice(0); jobs.forEach(job => job());
      if (!dirty) return tree;
    }
    throw new Error('Render loop');
  } };
}
const flush = () => new Promise(resolve => setImmediate(resolve));
const find = (node, predicate) => {
  if (Array.isArray(node)) { for (const child of node) { const result = find(child, predicate); if (result) return result; } }
  else if (node && typeof node === 'object') return predicate(node) ? node : find(node.props?.children, predicate);
};
const text = node => Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.props?.children) : typeof node === 'string' ? node : '';
(async()=>{
 const uiHarness = harness();
 const loadingUi = load('src/components/settings/MetaTagsSettings.tsx', { './AppIconFields': { AppIconFields: 'app-icon-fields' },  react: uiHarness.react, 'react/compiler-runtime': { c: size => Array(size).fill(Symbol.for('react.memo_cache_sentinel')) }, 'react/jsx-runtime': { jsx: element, jsxs: element }, 'lucide-react': {}, '@/components/ui/button': { Button: 'Button' }, './SettingsSection': { SettingsSection: 'section' }, '@/libraries/config/meta-tags': contract });
 const loadingEditor = { allowed: true, snapshot: null, draft: null, disabled: true, busy: true, setDraft() { throw Error('Loading state cannot clear'); } };
 const loadingTree = loadingUi.MetaTagsSettings({ editor: loadingEditor });
 const clear = find(loadingTree, node => node.type === 'Button' && text(node) === 'Clear Meta Tags');
 assert(clear.props.disabled);
 clear.props.onClick();
 let cleared;
 const savedEditor = { ...loadingEditor, busy: false, disabled: false, snapshot: { ...contract.defaultMetaTags(), revision: '12345678-1234-1234-1234-123456789abc' }, setDraft: value => { cleared = value; } };
 find(loadingUi.MetaTagsSettings({ editor: savedEditor }), node => node.type === 'Button' && text(node) === 'Clear Meta Tags').props.onClick();
 assert.equal(cleared.revision, savedEditor.snapshot.revision);
 assert.equal(cleared.enabled, false);
 let suggestedDraft;
 const suggestionEditor = { ...savedEditor, draft: { ...contract.defaultMetaTags(), tags: [{ name: 'description', content: 'Existing custom copy' }] }, setDraft: value => { suggestedDraft = value; } };
 const suggestionTree = loadingUi.MetaTagsSettings({ editor: suggestionEditor });
 assert.equal(suggestedDraft, undefined, 'Rendering must not replace saved copy');
 assert(!find(suggestionTree, node => node.type === 'option' && String(node.props.value).startsWith('twitter:')), 'New tag choices exclude Twitter');
 find(suggestionTree, node => node.type === 'Button' && text(node) === 'Use suggested description').props.onClick();
 assert(suggestedDraft.tags[0].content.includes('editable 2D plans'));
 assert.equal(suggestionEditor.draft.tags[0].content, 'Existing custom copy');
 const legacyTree = loadingUi.MetaTagsSettings({ editor: { ...suggestionEditor, draft: { ...suggestionEditor.draft, tags: [{ name: 'twitter:title', content: 'Retained value' }] } } });
 assert(find(legacyTree, node => node.type === 'option' && node.props.value === 'twitter:title'), 'Existing saved tags remain editable and removable');
 const h=harness();let status=200,stored=contract.defaultMetaTags(),fail=false;
 let interruption = '';
 let writes = 0;
 const ui = load('src/components/settings/MetaTagsSettings.tsx', {
   './AppIconFields': { AppIconFields: 'app-icon-fields' },
   react: h.react,
   'react/jsx-runtime': {
     jsx: element,
     jsxs: element,
   },
   'lucide-react': {},
   '@/components/ui/button': { Button: 'Button' },
   './SettingsSection': { SettingsSection: 'section' },
   '@/libraries/config/meta-tags': contract,
 }, {
   async fetch(url, options) {
     assert.equal(url, '/api/settings/meta-tags');
     if (options?.method === 'PUT') {
       writes++;
       if (fail) return {
         ok: false,
         json: async () => ({ error: 'Conflict. Draft retained.' }),
       };
       if (interruption === 'blocked' || interruption === 'offline') throw TypeError('Failed to fetch');
       stored = {
         ...JSON.parse(options.body),
         revision: require('node:crypto').randomUUID(),
       };
       if (interruption === 'different') stored.headerName = 'Another edit';
       if (interruption) throw TypeError('Failed to fetch');
     } else {
       assert.equal(options.cache, 'no-store');
       if (interruption === 'offline') throw TypeError('Failed to fetch');
     }
     return {
       status,
       ok: status === 200,
       json: async () => stored,
     };
   },
 });
 let editor=h.render(()=>ui.useMetaTagsEditor());await flush();editor=h.render();assert(editor.allowed);assert(!editor.dirty);
 editor.setDraft({...editor.draft,enabled:true,tags:[{name:'author',content:'Developer'}]});editor=h.render();assert(editor.dirty);fail=true;await assert.rejects(editor.save());editor=h.render();assert(editor.dirty);assert.equal(editor.draft.tags[0].content,'Developer');
 fail=false;await editor.save();editor=h.render();assert(!editor.dirty);assert(editor.snapshot.revision);editor.setDraft({...editor.draft,tags:[]});editor=h.render();editor.discard();editor=h.render();assert.equal(editor.draft.tags.length,1);
 const setColor = light => {
   editor.setDraft({
     ...editor.draft,
     appIcon: {
       ...contract.defaultAppIcon,
       light,
     },
   });
   editor = h.render();
 };
 setColor('#FF7700');
 assert(editor.dirty);
 fail = true;
 await assert.rejects(editor.save());
 editor = h.render();
 assert(editor.dirty);
 assert.equal(editor.draft.appIcon.light, '#FF7700');
 fail = false;
 await editor.save();
 editor = h.render();
 assert(!editor.dirty);
 await editor.reload();
 editor = h.render();
 assert.equal(editor.draft.appIcon.light, '#ff7700');
 setColor('#FF7700');
 assert(!editor.dirty, 'Equivalent hex colors are already saved');
 setColor('#FF');
 assert(editor.dirty);
 await assert.rejects(editor.save());
 editor = h.render();
 assert(editor.dirty);
 editor.discard();
 editor = h.render();
 assert(!editor.dirty);
 for (const mode of [
   'blocked',
   'offline',
   'lost',
   'different',
 ]) {
   interruption = mode;
   setColor(mode === 'different' ? '#111222' : '#abcdef');
   const before = writes;
   const revision = editor.snapshot.revision;
   if (mode === 'lost') await editor.save();
   else await assert.rejects(editor.save(), /draft/);
   editor = h.render();
   assert.equal(writes, before + 1);
   assert.equal(editor.dirty, mode !== 'lost');
   assert.equal(editor.snapshot.revision, mode === 'lost' ? stored.revision : revision);
   assert.equal(editor.draft.appIcon.light, mode === 'different' ? '#111222' : '#abcdef');
 }
 interruption = '';
 status=403;await editor.reload();editor=h.render();assert(!editor.allowed);assert(editor.disabled);
 const rootSource=fs.readFileSync('src/app/layout.tsx','utf8');let unavailable=false;
 const titles = load('src/components/layout/AppPageTitle.tsx', { react: { createContext: () => ({}) }, 'next/navigation': {}, 'react/jsx-runtime': { jsx: element, jsxs: element } });
 const titleSettings = contract.parseMetaTags({ ...contract.defaultMetaTags(), enabled: true, tags: [{ name: 'title', content: 'ThreeD App' }] });
 assert.equal(contract.appTitlePrefix(titleSettings), 'ThreeD App');
 assert.equal(contract.appTitlePrefix({ ...titleSettings, enabled: false }), 'ThreeD Garden');
 assert.equal(titles.getAppPageTitle('/admin/settings', contract.appTitlePrefix(titleSettings)), 'ThreeD App - Admin - Settings');
 assert.equal(titles.getAppPageTitle('/', contract.appTitlePrefix(titleSettings)), 'ThreeD App');
 assert.equal(titles.getAppPageTitle('/dashboard/scene'), 'ThreeD Garden - Dashboard - Scene');
 assert.equal(titles.getAppPageTitle('/admin/projects/25/share', 'ThreeD App'), 'ThreeD App - Admin - Projects - #25 - Share');
 assert.equal(titles.getAppPageTitle('/admin/projects/invitations', 'ThreeD App'), 'ThreeD App - Admin - Projects - Invitations');
 const assemblyPath = '/admin/threed/assembly-groups/05b3b80c-0ed3-4123-8bc0-bf388e45cbef';
 assert.equal(titles.getAppPageTitle(assemblyPath, 'ThreeD App', 'Garden Pavilion'), 'ThreeD App - Admin - Assembly Groups - Garden Pavilion');
 assert.equal(titles.getAppPageTitle(assemblyPath, 'ThreeD App'), 'ThreeD App - Admin - Assembly Groups', 'Loading must not expose a UUID as a page name');
 assert.equal(titles.getAppPageTitle('/admin/threed/assembly-groups/new', 'ThreeD App', 'Ignored'), 'ThreeD App - Admin - Assembly Groups - New');
 assert.equal(titles.getAppPageTitle('/admin/threed/models/15', 'ThreeD App', 'Ignored'), 'ThreeD App - Admin - Models - #15');
 assert.equal(contract.metaTagsMetadata(titleSettings).title, undefined, 'Existing title owner remains authoritative');
 const preview = loadingUi.MetaTagsSettings({ editor: { ...suggestionEditor, draft: titleSettings } });
 assert(text(preview).includes('<title>ThreeD App - [page / Project suffix]</title>'));
 const facebookDraft = { ...titleSettings, tags: [{ name: 'fb:app_id', content: '123456789012345' }] };
 const facebookTree = loadingUi.MetaTagsSettings({ editor: { ...suggestionEditor, draft: facebookDraft } });
 assert(text(facebookTree).includes('<meta property="fb:app_id" content="123456789012345" />'));
 const discovery = load('src/libraries/config/public-discovery.ts', {
   './meta-tags': contract,
   './app-links': load('src/libraries/config/app-links.ts', {}),
 }, { URL });
 const root=load('src/app/layout.tsx',{'next/headers':{headers:async()=>new Map([['x-threed-page-path','/learn']])},'./providers':{},'./globals.css':{},'./fonts':{},'@/components/layout/AppPageTitle':{},'react/jsx-runtime':{jsx:element,jsxs:element},'@/libraries/services/settings/meta-tags':{readMetaTags:async()=>{if(unavailable)throw Error('offline');return stored}},'@/libraries/config/meta-tags':contract,'@/libraries/config/public-discovery':discovery},{console:{warn(){}}});
 assert.equal((await root.generateMetadata()).authors[0].name,'Developer');
 unavailable=true;
 assert.equal((await root.generateMetadata()).openGraph.title,'Learn ThreeD Garden');
 assert(!rootSource.includes('dangerouslySetInnerHTML'));
 const { PHASE_PRODUCTION_BUILD } = require('next/constants');
 const nextConfig = load('next.config.ts', {}).default(PHASE_PRODUCTION_BUILD);
 const proxy = load('src/proxy.ts', { 'next/server': { NextResponse: { next: value => value } } }, { Headers });
 const forwarded = proxy.proxy({ headers: new Headers({ 'x-threed-page-path': '//attacker.test', host: 'attacker.test' }), nextUrl: { pathname: '/learn' } });
 assert.equal(forwarded.request.headers.get('x-threed-page-path'), '/learn');
 assert.equal((await root.generateMetadata()).openGraph.url,'https://threedgarden.com/learn');
 for (const agent of ['Mozilla/5.0', 'Twitterbot', 'Googlebot', '']) assert(nextConfig.htmlLimitedBots.test(agent), 'Every client receives blocking head metadata');
 console.log('PASS actual meta-tag editor load/save/failure/discard/permission handling and server generateMetadata defaults/failure fallback (mock HTTP/DB).');
})().catch(error=>{console.error(error);process.exitCode=1});
