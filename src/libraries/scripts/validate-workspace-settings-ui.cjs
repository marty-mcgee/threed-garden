// Actual provider and Settings form with a small hook harness. No browser/database.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript'), vm = require('node:vm');
const element = (type, props) => ({ type, props });
function load(file, modules, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports, Error, require: key => key === '@/libraries/utils/input-validation' ? require('../utils/input-validation.ts') : key === '@/components/settings/SettingsSection' ? {SettingsSection:'settings-section'} : modules[key] ?? require(key), ...globals,
  });
  return exports;
}
const contract = load('src/libraries/config/workspace-settings.ts', {});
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
(async () => {
  const h = harness();
  let session = { status: 'unauthenticated', data: null }, theme = 'light', requests = [];
  const provider = load('src/components/settings/WorkspaceSettingsProvider.tsx', {
    react: h.react, 'react/jsx-runtime': { jsx: element, jsxs: element },
    'next-auth/react': { useSession: () => session },
    '@/components/themes/provider': { useTheme: () => ({ theme, setTheme: value => { theme = value; } }) },
    '@/libraries/config/workspace-settings': contract,
  }, { fetch: (url, init = {}) => new Promise(resolve => requests.push({ init, resolve })), console });
  const render = () => h.render(() => provider.WorkspaceSettingsProvider({ children: 'persistent scene' })).props.value;
  assert.equal(render().snapshot, null); assert.equal(requests.length, 0);
  session = { status: 'authenticated', data: { user: { id: 'alice' } } }; render();
  const aliceRequest = requests.shift();
  session = { status: 'authenticated', data: { user: { id: 'bob' } } }; render();
  const bobRequest = requests.shift();
  const alicePreferences = contract.defaultWorkspaceSettings(); alicePreferences.modules.traffic = false; alicePreferences.theme = 'dark';
  const bobPreferences = contract.defaultWorkspaceSettings(); bobPreferences.theme = 'system';
  const revision = 'd737dc13-bf05-4338-98f7-c74dc1e7a4a0';
  aliceRequest.resolve({ ok: true, json: async () => ({ preferences: alicePreferences, revision }) }); await flush();
  assert.equal(render().snapshot, null, 'Late prior-account response must be ignored'); assert.equal(theme, 'light');
  bobRequest.resolve({ ok: true, json: async () => ({ preferences: bobPreferences, revision }) }); await flush();
  let state = render(); assert.equal(state.preferences.modules.traffic, true); assert.equal(theme, 'system');
  const next = { ...bobPreferences, theme: 'dark' };
  let pending = state.save(next, revision); render();
  requests.shift().resolve({ ok: false, status: 503 }); await assert.rejects(pending); state = render();
  assert.equal(state.preferences.theme, 'system'); assert.equal(state.saving, false);
  pending = state.save(next, revision); render();
  requests.shift().resolve({ ok: true, json: async () => ({ preferences: next, revision }) }); await pending; state = render();
  assert.equal(theme, 'dark'); assert.equal(state.preferences.theme, 'dark');
  const browser = { ...next, theme: 'browser' };
  pending = state.save(browser, revision); render();
  requests.shift().resolve({ ok: true, json: async () => ({ preferences: browser, revision }) }); await pending; state = render();
  assert.equal(theme, 'light', 'Browser choice restores pre-override appearance');
  session = { status: 'unauthenticated', data: null }; state = render();
  assert.equal(state.snapshot, null); assert.equal(state.preferences.theme, 'browser');

  const formHarness = harness(); let saveCalls = [], failSave = true, confirmResult = false, refreshCount = 0;
  let context = { snapshot: { preferences: contract.defaultWorkspaceSettings(), revision }, loading: false, saving: false, error: null,
    refresh: async () => { refreshCount++; },
    save: async (preferences, previousRevision) => {
      saveCalls.push([preferences, previousRevision]);
      if (failSave) throw new Error('Mock save failure');
      context.snapshot = {
        preferences,
        revision,
      };
    },
  };
  const panelAppearance = load('src/components/settings/PanelAppearance.tsx', {
    react: formHarness.react, 'react/jsx-runtime': { jsx: element, jsxs: element },
    '@/components/ui/button': { Button: 'Button' },
  });
  let opacityWrites = 0, failOpacitySave = false;
  const panelState = { value: {idle:80,hover:98,headerIdle:15,headerHover:90,lightSurface:'#f8fafc',darkSurface:'#111a28',lightControl:'#0f172a',darkControl:'#f8fafc',lightControlText:'#0f172a',darkControlText:'#f8fafc',controlIdle:0,controlHover:8,controlActive:12}, ready:true, stored:true, update(value) {
    opacityWrites++;
    if (failOpacitySave) return false;
    panelState.value = value;
    return true;
  } };
  const moduleContract = load('src/libraries/config/module-appearance.ts', {});
  let moduleWrites = 0;
  let failModuleSave = false;
  let moduleRefreshes = 0;
  let moduleState = {
    snapshot: moduleContract.defaultModuleAppearance(),
    loaded: true,
    canEdit: true,
    busy: false,
    error: null,
    async save(value) {
      moduleWrites++;
      if (failModuleSave) throw new Error('Mock Module save failure');
      moduleState = {
        ...moduleState,
        snapshot: JSON.parse(JSON.stringify(value)),
      };
    },
    async reload() { moduleRefreshes++; },
  };
  const moduleEditor = load('src/components/settings/ModuleAppearanceSettings.tsx', {
    react: formHarness.react,
    'react/jsx-runtime': { jsx: element, jsxs: element },
    '@/components/ui/button': { Button: 'Button' },
    '@/libraries/config/module-appearance': moduleContract,
    './ModuleAppearanceProvider': { useModuleAppearance: () => moduleState },
    './module-icons': { moduleIcons: new Proxy({}, { get: (_, key) => key }) },
  }, { window: { addEventListener() {}, removeEventListener() {}, confirm: () => confirmResult } });
  let metaSaves = 0, metaDiscards = 0;
  const metaEditor = { dirty: false, busy: false, disabled: false, reload() {}, discard() { metaDiscards++; this.dirty = false; }, async save() { metaSaves++; this.dirty = false; } };
  const form = load('src/components/admin/settings/SettingsManager.tsx', {
    react: formHarness.react, 'react/jsx-runtime': { jsx: element, jsxs: element },
    'lucide-react': new Proxy({}, { get: (_, key) => key }),
    '@/components/admin/layout/AdminWorkspaceHeader': { AdminWorkspaceHeader: 'Header' },
    '@/components/settings/ModelPreviewSettings': load('src/components/settings/ModelPreviewSettings.tsx', { react: formHarness.react, 'react/jsx-runtime': { jsx: element, jsxs: element }, '@/components/ui/button': { Button: 'Button' } }),
    '@/components/settings/PanelAppearance': { ...panelAppearance, usePanelAppearance: () => panelState },
    '@/components/ui/button': { Button: 'Button' }, '@/components/ui/switch': { Switch: 'Switch' },
    '@/components/settings/ModuleAppearanceSettings': { ...moduleEditor, ModuleAppearanceSettings: 'module-settings' },
    '@/components/settings/MetaTagsSettings': { MetaTagsSettings: 'meta-tags', useMetaTagsEditor: () => metaEditor },
    '@/components/settings/WorkspaceSettingsProvider': { useWorkspaceSettings: () => context },
    '@/libraries/config/workspace-settings': contract,
  }, { window: { addEventListener() {}, removeEventListener() {}, confirm: () => confirmResult } });
  const renderForm = () => formHarness.render(() => form.SettingsManager());
  const button = (tree, label) => find(tree, node => node.type === 'Button' && text(node).includes(label));
  let tree = renderForm(); assert(button(tree, 'Save Changes').props.disabled);
  find(tree, node => node.props?.id === 'workspace-traffic').props.onCheckedChange(false);
  tree = renderForm(); assert(!button(tree, 'Save Changes').props.disabled);
  assert(find(tree, node => node.props?.htmlFor === 'workspace-traffic'), 'Switch has visible label');
  button(tree, 'Refresh').props.onClick(); assert.equal(refreshCount, 0, 'Dirty refresh requires explicit discard');
  await button(tree, 'Save Changes').props.onClick(); tree = renderForm();
  assert.equal(saveCalls[0][0].modules.traffic, false); assert.equal(saveCalls[0][1], revision);
  assert.equal(text(find(tree, node => node.props?.role === 'alert')), 'Mock save failure');
  assert.equal(find(tree, node => node.props?.id === 'workspace-traffic').props.checked, false, 'Failure retains draft');
  button(tree, 'Discard').props.onClick(); tree = renderForm(); assert(button(tree, 'Save Changes').props.disabled);
  context = { ...context, loading: true }; tree = renderForm(); assert(button(tree, 'Save Changes').props.disabled); assert(button(tree, 'Refresh').props.disabled);
  context = { ...context, loading: false };
  tree = renderForm();
  const opacityEditor = tree => find(tree, node => node.type === panelAppearance.PanelAppearanceSettings);
  opacityEditor(tree).props.onChange({...opacityEditor(tree).props.value,idle:0,hover:100});
  tree = renderForm();
  assert.equal(opacityWrites, 0, 'Editing opacity must not persist');
  assert(!button(tree, 'Save Changes').props.disabled, 'Opacity alone enables Save');
  assert(text(tree).includes('Scene appearance (this browser)'));
  button(tree, 'Discard').props.onClick(); tree = renderForm();
  assert.equal(opacityEditor(tree).props.value.idle, 80);
  assert(button(tree, 'Save Changes').props.disabled);
  opacityEditor(tree).props.onChange({...opacityEditor(tree).props.value,idle:0,hover:100}); tree = renderForm();
  const previousAccountSaves = saveCalls.length;
  failOpacitySave = true;
  await button(tree, 'Save Changes').props.onClick(); tree = renderForm();
  assert.equal(opacityEditor(tree).props.value.idle, 0, 'Storage failure retains opacity draft');
  assert.equal(panelState.value.idle, 80, 'Storage failure does not apply unsaved opacity');
  assert(!button(tree, 'Save Changes').props.disabled);
  assert(text(find(tree, node => node.props?.role === 'alert')).includes('could not be saved'));
  failOpacitySave = false;
  await button(tree, 'Save Changes').props.onClick(); tree = renderForm();
  assert.equal(panelState.value.idle, 0);
  assert.equal(saveCalls.length, previousAccountSaves, 'Opacity-only save needs no account write');
  assert(button(tree, 'Save Changes').props.disabled);
  opacityEditor(tree).props.onChange({...opacityEditor(tree).props.value,idle:50,hover:50}); tree = renderForm();
  confirmResult = false; button(tree, 'Refresh').props.onClick(); tree = renderForm();
  assert.equal(opacityEditor(tree).props.value.idle, 50);
  confirmResult = true; button(tree, 'Refresh').props.onClick(); tree = renderForm();
  assert.equal(opacityEditor(tree).props.value.idle, 0);
  const resetWrites = opacityWrites;
  const panelTree = panelAppearance.PanelAppearanceSettings(opacityEditor(tree).props);
  assert.equal(text(find(panelTree, node => node.type === 'Button')), 'Reset Defaults');
  find(panelTree, node => node.type === 'Button').props.onClick(); tree = renderForm();
  assert.equal(opacityEditor(tree).props.value.idle, 80);
  assert.equal(opacityEditor(tree).props.value.hover, 98);
  assert.equal(opacityWrites, resetWrites, 'Reset Defaults only stages changes');
  assert(!button(tree, 'Save Changes').props.disabled);
  button(tree, 'Discard').props.onClick(); tree = renderForm();
  opacityEditor(tree).props.onChange({...panelState.value, headerIdle:25, headerHover:85}); tree = renderForm();
  assert(!button(tree, 'Save Changes').props.disabled, 'Header-only changes enable Save');
  await button(tree, 'Save Changes').props.onClick(); tree = renderForm();
  assert.equal(panelState.value.headerIdle, 25);
  assert.equal(panelState.value.headerHover, 85);
  assert.equal(saveCalls.length, previousAccountSaves, 'Header save needs no account write');
  opacityEditor(tree).props.onChange({...panelState.value, lightSurface:'#abcdef', controlActive:100, lightControlText:'#ffffff'}); tree = renderForm();
  assert(!button(tree, 'Save Changes').props.disabled, 'Color and active tint changes enable Save');
  await button(tree, 'Save Changes').props.onClick(); tree = renderForm();
  assert.equal(panelState.value.lightSurface, '#abcdef');
  assert.equal(panelState.value.controlActive, 100);
  assert.equal(panelState.value.lightControlText, '#ffffff', 'Solid button backgrounds retain independent text color');
  const draftWithDarkText = {...panelState.value, darkControlText:'#132435'};
  const darkTextEditor = panelAppearance.PanelAppearanceSettings({value:draftWithDarkText, onChange: () => {}});
  const buttonPreview = find(darkTextEditor, node => node.props?.className?.includes('threed-appearance-preview threed-project-toolbar') && node.props?.style?.['--threed-dark-control-text']);
  assert.equal(buttonPreview.props.style['--threed-dark-control-text'], '#132435', 'Preview uses manually chosen text color before Save');
  assert.equal(panelState.value.darkControlText, '#f8fafc', 'Preview does not save the draft');
  console.log('PASS Opacity Settings draft: explicit Save, Discard, Refresh confirmation, no write on edit and storage failure retention');

  const moduleForm = tree => moduleEditor.ModuleAppearanceSettings(find(tree, node => node.type === 'module-settings').props);
  tree = renderForm();
  assert(button(tree, 'Save Changes').props.disabled);
  const beforeModuleAccountWrites = saveCalls.length;
  find(moduleForm(tree), node => node.type === 'select' && node.props['aria-label'] === 'Learn color').props.onChange({ target: { value: 'cyan' } });
  tree = renderForm();
  assert(!button(tree, 'Save Changes').props.disabled, 'Learn color alone enables the page Save Changes action');
  assert.match(text(tree), /Unsaved changes/);
  metaEditor.dirty = true;
  tree = renderForm();
  assert(text(tree).includes('Header and metadata (App-wide), Module colors and icons (App-wide)'));
  failModuleSave = true;
  await button(tree, 'Save Changes').props.onClick();
  tree = renderForm();
  assert.equal(find(moduleForm(tree), node => node.type === 'select' && node.props['aria-label'] === 'Learn color').props.value, 'cyan');
  assert(!button(tree, 'Save Changes').props.disabled, 'Failed Module save retains an actionable draft');
  assert.equal(metaSaves, 1);
  assert(text(tree).includes('Header and metadata saved.'));
  const partialAlert = find(tree, node => node.props?.role === 'alert');
  assert.match(partialAlert.props.className, /text-destructive/);
  assert.match(text(partialAlert), /^Mock Module save failureHeader and metadata saved\./);
  assert(text(tree).includes('Pending edits in Module colors and icons (App-wide)'));
  assert.match(text(find(tree, node => node.props?.role === 'alert')), /Mock Module save failure/);
  moduleState = { ...moduleState, busy: true };
  assert(button(renderForm(), 'Save Changes').props.disabled, 'In-flight Module writes disable shared Save');
  moduleState = { ...moduleState, busy: false, canEdit: false };
  assert(button(renderForm(), 'Save Changes').props.disabled, 'Shared Save retains Super Admin authority');
  moduleState = { ...moduleState, canEdit: true };
  failModuleSave = false;
  await button(renderForm(), 'Save Changes').props.onClick();
  tree = renderForm();
  assert.equal(moduleState.snapshot.styles.learn.color, 'cyan');
  assert(button(tree, 'Save Changes').props.disabled, 'Successful Module save clears page dirty state');
  assert.equal(moduleWrites, 2);
  assert.equal(metaSaves, 1, 'Retry skips confirmed Header settings');
  assert(!text(tree).includes('Mock Module save failure'));
  assert.equal(saveCalls.length, beforeModuleAccountWrites, 'Module-only Save does not write personal preferences');
  find(moduleForm(tree), node => node.type === 'select' && node.props['aria-label'] === 'Learn icon').props.onChange({ target: { value: 'Leaf' } });
  tree = renderForm();
  button(tree, 'Discard').props.onClick();
  tree = renderForm();
  assert.equal(find(moduleForm(tree), node => node.type === 'select' && node.props['aria-label'] === 'Learn icon').props.value, 'BookOpen');
  assert(button(tree, 'Save Changes').props.disabled, 'Shared Discard resets Module drafts');
  find(moduleForm(tree), node => node.type === 'select' && node.props['aria-label'] === 'Learn color').props.onChange({ target: { value: 'red' } });
  tree = renderForm();
  confirmResult = false;
  const beforeRefresh = moduleRefreshes;
  button(tree, 'Refresh').props.onClick();
  assert.equal(moduleRefreshes, beforeRefresh, 'Refresh protects an unsaved Module-only draft');
  confirmResult = true;
  button(renderForm(), 'Refresh').props.onClick();
  assert.equal(moduleRefreshes, beforeRefresh + 1);
  button(renderForm(), 'Discard').props.onClick();
  console.log('PASS Shared Settings Save: actual Learn color edits activate Save Changes, persist through the Module owner, retain failed drafts/permissions and honor Discard/Refresh.');
  metaEditor.dirty = true; tree = renderForm();
  assert(!button(tree, 'Save Changes').props.disabled, 'Meta-tag-only edits activate shared Save');
  assert.equal(button(tree, 'Save Changes').props.variant, 'success');
  assert(text(tree).includes('Pending edits in Header and metadata'));
  await button(tree, 'Save Changes').props.onClick(); tree = renderForm();
  assert.equal(metaSaves, 2);
  assert(button(tree, 'Save Changes').props.disabled);
  assert(!text(tree).includes('Unsaved changes'));
  context.snapshot = {
    ...context.snapshot,
    revision: null,
  };
  metaEditor.snapshot = { revision };
  tree = renderForm();
  assert.equal(text(find(tree, node => node.props?.role === 'status')), 'Saved');
  metaEditor.dirty = true; tree = renderForm();
  const beforeMetaDiscard = metaDiscards;
  button(tree, 'Discard').props.onClick(); tree = renderForm();
  assert.equal(metaDiscards, beforeMetaDiscard + 1);
  const beforeMixed = {
    header: metaSaves,
    modules: moduleWrites,
    account: saveCalls.length,
    browser: opacityWrites,
  };
  metaEditor.dirty = true;
  find(moduleForm(tree), node => node.props?.['aria-label'] === 'Learn icon').props.onChange({ target: { value: 'Leaf' } });
  find(tree, node => node.props?.id === 'workspace-traffic').props.onCheckedChange(false);
  opacityEditor(tree).props.onChange({
    ...opacityEditor(tree).props.value,
    idle: 43,
  });
  const submitPending = async () => {
    const action = button(renderForm(), 'Save Changes');
    assert(!action.props.disabled);
    await action.props.onClick();
    tree = renderForm();
  };
  failSave = true;
  await submitPending();
  assert(text(tree).includes('Header and metadata, Module colors and icons saved.'));
  assert(text(tree).includes('Pending edits in Workspace (your account), Scene appearance (this browser)'));
  assert.equal(opacityWrites, beforeMixed.browser, 'Stop at the failed account save');
  failSave = false;
  failOpacitySave = true;
  await submitPending();
  assert.equal(context.snapshot.preferences.modules.traffic, false);
  assert(text(tree).includes('Workspace saved.'));
  assert(text(tree).includes('Pending edits in Scene appearance (this browser)'));
  assert.equal(opacityEditor(tree).props.value.idle, 43);
  assert.notEqual(panelState.value.idle, 43);
  failOpacitySave = false;
  await submitPending();
  assert.equal(panelState.value.idle, 43);
  assert.equal(metaSaves, beforeMixed.header + 1);
  assert.equal(moduleWrites, beforeMixed.modules + 1);
  assert.equal(saveCalls.length, beforeMixed.account + 2);
  assert.equal(opacityWrites, beforeMixed.browser + 2);
  assert(button(tree, 'Save Changes').props.disabled);
  assert(!text(tree).includes('Pending edits'));
  assert(!text(tree).includes('could not be saved'));
  console.log('PASS: Four Settings sections retain pending edits and skip confirmed App, account and browser writes across retries.');
  metaEditor.dirty = true; metaEditor.disabled = true; tree = renderForm();
  assert(button(tree, 'Save Changes').props.disabled, 'Unavailable meta-tag draft cannot be saved');

  let savedOpacity = null;
  const css = new Map();
  function opacityHarness({ readFails = false } = {}) {
    const hooks = harness();
    let panelContext;
    const panel = load('src/components/settings/PanelAppearance.tsx', {
      react: { ...hooks.react, useContext: () => panelContext },
      'react/jsx-runtime': { jsx: element, jsxs: element },
      'lucide-react': new Proxy({}, { get: (_, key) => key }),
      '@/components/ui/button': { Button: 'Button' },
    }, {
      localStorage: { getItem: () => { if (readFails) throw new Error('Storage unavailable'); return savedOpacity; }, setItem: (_, value) => { savedOpacity = value; } },
      window: { addEventListener() {}, removeEventListener() {} },
      document: { documentElement: { style: { setProperty: (key, value) => css.set(key, value) } } },
    });
    return () => {
      panelContext = hooks.render(() => panel.PanelAppearanceProvider({children:null})).props.value;
      return panel.PanelAppearanceSettings({value:panelContext.value, onChange:panelContext.update});
    };
  }
  const renderOpacity = opacityHarness();
  const slider = (tree, label) => find(find(tree, node => node.type === 'label' && text(node).includes(label)), node => node.props?.type === 'range');
  let opacityTree = renderOpacity();
  assert.equal(slider(opacityTree, 'Project Header default').props.value, 0);
  assert.equal(slider(opacityTree, 'Project Header hover').props.value, 0);
  assert.equal(css.get('--threed-header-idle-opacity'), '0');
  assert.equal(css.get('--threed-header-hover-opacity'), '0');
  assert.equal(css.get('--threed-light-surface'), '#f8fafc');
  assert.equal(css.get('--threed-control-idle-opacity'), '26%');
  assert.equal(css.get('--threed-control-hover-opacity'), '40%');
  assert.equal(css.get('--threed-control-active-opacity'), '60%');
  assert.equal(css.get('--threed-dark-control'), '#1e293b');
  assert.equal(css.get('--threed-dark-control-text'), '#ffffff');
  assert.equal(css.get('--threed-light-control-text'), '#0f172a');
  const lightTextInput = find(opacityTree, node => node.props?.['aria-label'] === 'Light theme Button text color');
  lightTextInput.props.onChange({target:{value:'#ffffff'}});
  opacityTree = renderOpacity();
  assert.equal(css.get('--threed-light-control-text'), '#ffffff');
  slider(opacityTree, 'Project Header default').props.onChange({target:{value:'25'}});
  opacityTree = renderOpacity();
  slider(opacityTree, 'Project Header hover').props.onChange({target:{value:'85'}});
  opacityTree = renderOpacity();
  slider(opacityTree, 'Hover').props.onChange({target:{value:'30'}});
  opacityTree = renderOpacity();
  assert.equal(slider(opacityTree, 'Default').props.value, 80);
  assert.equal(slider(opacityTree, 'Hover').props.value, 30);
  slider(opacityTree, 'Default').props.onChange({target:{value:'100'}});
  opacityTree = renderOpacity();
  assert.equal(slider(opacityTree, 'Hover').props.value, 30);
  for (const label of ['Default', 'Hover']) {
    assert.equal(Number(slider(opacityTree, label).props.min), 0);
    assert.equal(Number(slider(opacityTree, label).props.max), 100);
  }
  assert.equal(css.get('--threed-panel-idle-opacity'), '1');
  assert.equal(css.get('--threed-panel-hover-opacity'), '0.3');
  opacityTree = opacityHarness()();
  assert.equal(slider(opacityTree, 'Default').props.value, 100);
  assert.equal(slider(opacityTree, 'Hover').props.value, 30, 'Independent values survive reload');
  assert.equal(slider(opacityTree, 'Project Header default').props.value, 25);
  assert.equal(slider(opacityTree, 'Project Header hover').props.value, 85);
  assert.equal(css.get('--threed-header-idle-opacity'), '0.25');
  assert.equal(css.get('--threed-header-hover-opacity'), '0.85');
  savedOpacity = JSON.stringify({idle:0,hover:0});
  opacityTree = opacityHarness()();
  assert.equal(slider(opacityTree, 'Default').props.value, 0);
  assert.equal(slider(opacityTree, 'Hover').props.value, 0);
  assert.equal(css.get('--threed-panel-idle-opacity'), '0');
  assert.equal(css.get('--threed-panel-hover-opacity'), '0');
  find(opacityTree, node => node.type === 'Button').props.onClick();
  assert.deepEqual(JSON.parse(savedOpacity), {idle:80,hover:98,headerIdle:0,headerHover:0,lightSurface:'#f8fafc',darkSurface:'#111a28',lightControl:'#0f172a',darkControl:'#1e293b',lightControlText:'#0f172a',darkControlText:'#ffffff',controlIdle:26,controlHover:40,controlActive:60});
  savedOpacity = JSON.stringify({idle:80,hover:98,headerIdle:15,headerHover:90,darkControl:'#654321',darkControlText:'#f8fafc',controlIdle:0,controlHover:8,controlActive:12});
  opacityHarness()();
  assert.equal(css.get('--threed-header-idle-opacity'), '0.15', 'Saved custom header opacity wins over new defaults');
  assert.equal(css.get('--threed-header-hover-opacity'), '0.9');
  assert.equal(css.get('--threed-dark-control'), '#654321');
  assert.equal(css.get('--threed-control-idle-opacity'), '0%');
  assert.equal(css.get('--threed-control-active-opacity'), '12%');
  opacityHarness({readFails:true})();
  assert.equal(css.get('--threed-header-idle-opacity'), '0', 'Unavailable storage retains the new safe defaults');
  assert.equal(css.get('--threed-header-hover-opacity'), '0');
  assert.equal(css.get('--threed-dark-control'), '#1e293b');
  assert.equal(css.get('--threed-dark-control-text'), '#ffffff');
  assert.equal(css.get('--threed-control-active-opacity'), '60%');
  console.log('PASS Panel Appearance: independent sliders, fixed bounds, CSS values, saved restoration and reset');
  console.log('PASS Settings provider/form: signed-out defaults, stale-account responses, saved appearance, failed-save retention, dirty/discard/refresh and accessible labels (mock React/network).');
})().catch(error => { console.error(error); process.exitCode = 1; });
