// Exercise the dialog's real handlers without starting an App or writing a Project.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function compile(file) {
  return ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
}
const dialog = compile('src/components/map/panels/ProjectDuplicateDialog.tsx');
const feedback = { exports: {}, require: () => ({}) };
vm.runInNewContext(compile('src/components/map/hooks/useWorkspaceSaveFeedback.ts'), feedback);
const jsx = (type, props) => typeof type === 'function' ? type(props) : {
  type,
  props,
};
const runtime = {
  jsx,
  jsxs: jsx,
};
const ui = new Proxy({}, { get: (_, key) => String(key) });
const identity = {};
vm.runInNewContext(compile('src/components/project/ProjectIdentityFields.tsx'), {
  exports: identity,
  require: name => name === 'react/jsx-runtime' ? runtime : ui,
});
function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object') return [];
  return [node, ...elements(node.props?.children)];
}

function mount(attempts = new Map()) {
  const slots = [], requests = [], opened = [];
  let cursor = 0, releases = 0, closes = 0;
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => { slots[i] = value; }];
    },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useEffect(effect) { const i = cursor++; slots[i] ??= { clean: effect() }; },
  };
  const exports = {};
  vm.runInNewContext(dialog, {
    exports,
    crypto: require('node:crypto').webcrypto,
    fetch: (url, options) => new Promise((resolve, reject) => {
      assert.equal(url, '/api/project/duplicate');
      assert.equal(options.method, 'POST');
      requests.push({ body: options.body, resolve, reject });
    }),
    require(name) {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return runtime;
      if (name === '@/components/project/ProjectIdentityFields') return identity;
      if (name.endsWith('useWorkspaceSaveFeedback')) return feedback.exports;
      return ui;
    },
  });
  const capturedDraft = {};
  const props = {
    sourceProjectId: 18,
    sourceName: 'Home',
    attempts,
    capture: () => ({ capturedDraft, snapshot: { viewState: { savedAt: new Date().toISOString() }, architecture: { wall: 1 } } }),
    begin: () => () => releases++,
    onOpenProject: (id, retired) => { assert.equal(retired, capturedDraft); opened.push(id); return true; },
    onClose: () => closes++,
  };
  function render() {
    cursor = 0;
    return elements(exports.ProjectDuplicateDialog(props));
  }
  function submit() { return render().find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); }
  function respond(status, data) {
    requests.at(-1).resolve(Response.json(data, { status }));
  }
  function unmount() { slots.forEach(slot => slot?.clean?.()); }
  return { attempts, requests, opened, props, render, submit, respond, unmount, releases: () => releases, closes: () => closes };
}

const receipt = { success: true, data: { projectId: 80, name: 'Home v001' } };

function mountAssetCopy(attempts, kind = 'character', terrainRevision) {
  const slots = [], requests = [], saved = [], used = [];
  let cursor = 0, closes = 0;
  const react = {
    useState(initial) {
      const slot = cursor++;
      if (!(slot in slots)) slots[slot] = initial;
      return [slots[slot], next => { slots[slot] = next; }];
    },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useId() { return 'copy-name'; },
    useEffect(effect) { slots[cursor++] ??= { cleanup: effect() }; },
  };
  const exports = {};
  vm.runInNewContext(compile('src/components/map/panels/ProjectAssetCopyDialog.tsx'), {
    exports,
    crypto: require('node:crypto').webcrypto,
    require: name => name === 'react' ? react : name === 'react/jsx-runtime' ? { jsx, jsxs: jsx, Fragment: 'Fragment' } : ui,
    fetch: (url, options) => new Promise((resolve, reject) => {
      assert.equal(url, '/api/threed/duplicate');
      assert.equal(options.method, 'POST');
      requests.push({ body: options.body, resolve, reject });
    }),
  });
  const props = {
    kind, terrainRevision, attempts, sourceId: 19, sourceName: 'Source',
    description: 'Copy the source', primaryResultLabel: 'Use copy',
    onSaved: id => saved.push(id),
    onCreated: id => used.push(id),
    onClose: () => closes++,
  };
  function find(type, label) {
    cursor = 0;
    return elements(exports.ProjectAssetCopyDialog(props)).find(node => node.type === type &&
      (label === undefined || node.props.children === label));
  }
  return {
    props, requests, saved, used, find, submit: () => find('form').props.onSubmit({ preventDefault() {} }),
    unmount: () => slots.forEach(slot => slot?.cleanup?.()), closes: () => closes,
  };
}

async function checkAssetCopy() {
  const attempts = new Map();
  const character = mountAssetCopy(attempts);
  const pending = character.submit();
  await character.submit();
  assert.equal(character.requests.length, 1);
  character.requests[0].resolve(Response.json({ id: 22 }, { status: 201 }));
  await pending;
  assert.deepEqual(character.saved, [22]);
  assert.deepEqual(character.used, [], 'Saving a Character must not start placement');
  character.props.onCreated = () => { throw new Error('Temporary placement lookup error'); };
  await character.find('Button', 'Use copy').props.onClick();
  character.props.onCreated = id => character.used.push(id);
  await character.find('Button', 'Use copy').props.onClick();
  assert.deepEqual(character.used, [22]);
  assert.equal(character.requests.length, 1, 'Retrying use of the saved copy must not create another');
  assert.equal(character.closes(), 1);

  const terrain = mountAssetCopy(attempts, 'terrain', 3);
  const interrupted = terrain.submit();
  terrain.requests[0].reject(new Error('Connection interrupted'));
  await interrupted;
  terrain.unmount();
  const reopened = mountAssetCopy(attempts, 'terrain', 4);
  const retry = reopened.submit();
  assert.equal(reopened.requests[0].body, terrain.requests[0].body, 'Retry keeps the original source revision');
  assert.equal(JSON.parse(reopened.requests[0].body).terrainRevision, 3);
  reopened.unmount();
  reopened.requests[0].resolve(Response.json({ id: 31 }, { status: 200 }));
  await retry;
  assert.deepEqual(reopened.saved, [], 'A closed dialog leaves its former picker untouched');
  const confirmed = mountAssetCopy(attempts, 'terrain', 4);
  await confirmed.find('Button', 'Use copy').props.onClick();
  assert.deepEqual(confirmed.used, [31]);
  assert.equal(confirmed.requests.length, 0, 'Reopening an acknowledged copy preserves the destination');
  console.log('PASS: Dashboard asset copy waits for explicit use, reuses the submitted Terrain revision on retry, and recovers the confirmed destination across reopen.');
}

async function main() {
  const named = mount();
  const form = named.render();
  const fields = form.filter(node => ['Input', 'Textarea', 'Switch'].includes(node.type));
  assert.deepEqual(fields.map(node => node.props.id), ['duplicate-project-name']);
  const input = fields[0].props;
  assert.equal(input.value, 'Home v001');
  assert.equal(input.maxLength, 120);
  assert.equal(input.autoFocus, true);
  assert.equal(form.find(node => node.props.htmlFor === input.id).props.children, 'New Project name');
  input.onChange({ target: { value: '  Private copy  ' } });
  const saving = named.submit();
  assert.equal(named.render().find(node => node.props.id === input.id).props.disabled, true);
  const body = JSON.parse(named.requests[0].body);
  assert.equal(body.name, 'Private copy');
  assert.deepEqual(Object.keys(body).sort(), ['name', 'requestKey', 'snapshot', 'sourceProjectId']);
  named.respond(409, {
    success: false,
    error: 'Project settings changed',
  });
  await saving;
  assert.equal(named.render().find(node => node.props.id === input.id).props.value.trim(), 'Private copy');

  const first = mount();
  const submitted = first.submit();
  await first.submit();
  assert.equal(first.requests.length, 1, 'Double submit must capture and send once');
  first.respond(201, receipt);
  await submitted;
  assert.deepEqual(first.opened, [80]);
  assert.equal(first.attempts.size, 0);
  assert.equal(first.releases(), 1);

  const uncertain = mount();
  const lost = uncertain.submit();
  uncertain.requests[0].reject(new Error('connection interrupted after send'));
  await lost;
  assert.equal(uncertain.render().find(node => node.type === 'Input').props.disabled, true);
  uncertain.render().find(node => node.type === 'Dialog').props.onOpenChange(false);
  uncertain.unmount();
  const reopened = mount(uncertain.attempts);
  reopened.props.capture = () => ({ capturedDraft: {}, snapshot: { viewState: { savedAt: 'later' }, architecture: { wall: 2 } } });
  const retry = reopened.submit();
  assert.equal(reopened.requests[0].body, uncertain.requests[0].body, 'Retry replays the same request key and captured source bytes');
  assert.equal(JSON.parse(reopened.requests[0].body).snapshot.architecture.wall, 1);
  reopened.respond(200, receipt);
  await retry;
  assert.deepEqual(reopened.opened, [], 'Later edits keep the original editor open');
  assert.equal(reopened.attempts.get(18).createdId, 80);
  reopened.props.onOpenProject = () => false;
  await reopened.submit();
  assert.equal(reopened.closes(), 0, 'A veto must retain the confirmed copy');
  reopened.props.onOpenProject = (id, retired) => { assert.equal(retired, undefined); reopened.opened.push(id); return true; };
  await reopened.submit();
  assert.deepEqual(reopened.opened, [80]);
  assert.equal(reopened.requests.length, 1, 'Opening the confirmed copy never creates another');

  for (const viewState of [
    { threeD: { cameraPosition: { x: 3, y: 4, z: 5 } } },
    { multimedia: { reference: { mediaId: 7, view: { left: 20, zoom: 180 } } } },
  ]) {
    const changedView = mount();
    const capturedDraft = changedView.props.capture().capturedDraft;
    const creating = changedView.submit();
    changedView.props.capture = () => ({ capturedDraft, snapshot: { viewState, architecture: { wall: 1 } } });
    changedView.render();
    changedView.respond(201, receipt);
    await creating;
    assert.deepEqual(changedView.opened, [], 'Camera and reference Media changes following capture must keep the source open');
    assert.equal(changedView.attempts.get(18).createdId, 80);
  }

  const unready = mount();
  unready.props.capture = () => { throw new Error('Workspace is loading'); };
  await unready.submit();
  assert.equal(unready.requests.length, 0);
  assert.equal(unready.attempts.size, 0);

  const stale = mount();
  const pending = stale.submit();
  stale.unmount();
  stale.respond(201, receipt);
  await pending;
  assert.deepEqual(stale.opened, [], 'An old Project response cannot navigate another editor');
  assert.equal(stale.attempts.get(18).createdId, 80);

  const rejected = mount();
  const denied = rejected.submit();
  rejected.respond(409, { success: false, error: 'Project settings changed' });
  await denied;
  assert.equal(rejected.attempts.size, 0);
  assert.equal(rejected.render().find(node => node.type === 'Input').props.disabled, false);
  const invalid = rejected.submit();
  rejected.respond(200, { success: true, data: { projectId: 18, name: 'Home v001' } });
  await invalid;
  assert.deepEqual(rejected.opened, []);
  assert.equal(rejected.attempts.get(18).createdId, undefined);
  console.log('PASS: Project duplicate dialog captures once, verifies destination, replays ambiguous requests across reopen, retains newer edits and respects Project transition guards.');
  await checkAssetCopy();
}
main().catch(error => { console.error(error); process.exitCode = 1; });
