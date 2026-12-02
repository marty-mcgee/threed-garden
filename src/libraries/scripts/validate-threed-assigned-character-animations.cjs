const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const THREE = require('three');
const { FBXLoader } = require('three/examples/jsm/loaders/FBXLoader.js');
function load(path, deps, extra = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, console, AbortSignal, Error, ...extra, require: name => { assert.ok(name in deps, name); return deps[name]; } });
  return exports;
}
const animation = load('src/libraries/utils/animation.ts', {});
const contracts = load('src/libraries/services/threed/animations/contracts.ts', { '@/libraries/utils/animation': animation });
const bytes = fs.readFileSync('public/assets/animations/Idle.fbx');
const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const root = new FBXLoader().parse(buffer, '');
let own, model, sourceFetches, legacy, urls, sourceFailure;
const source = { id: 46, isActive: true, format: 'fbx', filePath: 'https://example.invalid/shared.fbx', clipIndex: 0 };
const external = {
  getExternalAnimationSourcesForModel: () => ['idle', 'walk', 'watering'].map(action => ({ action, filePath: '/' + action + '.fbx' })),
  loadExternalCharacterAnimations: async sources => {
    legacy = sources.map(s => s.action);
    return { clips: sources.map(({ action, filePath }) => {
      const clip = action === 'run'
        ? new FBXLoader().parse(Uint8Array.from(fs.readFileSync('public' + filePath)).buffer, '').animations[0]
        : root.animations[0].clone();
      clip.name = action;
      return clip;
    }) };
  },
};
const runtime = load('src/libraries/utils/assignedCharacterAnimations.ts', {
  three: THREE, 'three/examples/jsm/loaders/FBXLoader.js': { FBXLoader },
  'three/examples/jsm/loaders/GLTFLoader.js': { GLTFLoader: class { register() {} async parseAsync() { return { scene: new THREE.Group(), animations: [new THREE.AnimationClip('internal', 1, [new THREE.NumberKeyframeTrack('.position[x]', [0, 1], [0, 1])])] }; } } },
  '@/libraries/services/threed/animations/contracts': contracts,
  './externalCharacterAnimations': external,
}, { fetch: async url => {
  urls.push(url);
  if (!url.startsWith('/api/')) { sourceFetches++; if (sourceFailure) return { ok: false }; return { ok: true, arrayBuffer: async () => buffer }; }
  return { ok: true, json: async () => ({ success: true, data: url.includes('target=character') ? own : model }) };
} });
const assignment = (actionKey, animationId = 46, mode = 'assigned') => ({ actionKey, animationId, mode });
const reset = () => { own = { modelId: 5, assignments: [], inherited: [], animations: [source] }; model = { assignments: [], animations: [source] }; sourceFetches = 0; urls = []; sourceFailure = false; };
const run = () => runtime.loadAssignedCharacterAnimations(11, 5, 'Character', '/primary.fbx', root);
async function verifySceneInspector() {
  const { inspectSceneAnimations } = load('src/components/admin/threed/animations/inspectSceneAnimations.ts', {
    '@/libraries/services/threed/animations/contracts': contracts,
    '@/libraries/utils/assignedCharacterAnimations': runtime,
    '@/libraries/utils/externalCharacterAnimations': external,
    '@/libraries/utils/animation': animation,
    '@/libraries/utils/sceneAnimationClips': load('src/libraries/utils/sceneAnimationClips.ts', {
      './animation': animation, './assignedCharacterAnimations': runtime,
    }),
  });
  reset();
  const rigModel = { id: 5, modelName: 'Character', filePath: '/primary.fbx',
    metadata: { animationMap: { walk: root.animations[0].name } } };
  const inspect = () => inspectSceneAnimations(root, rigModel, 11, own);
  own.animations = [{ ...source, name: 'Resting' }];
  own.inherited = [assignment('idle'), assignment('run')];
  const { report, playable } = await inspect();
  assert.equal(report.garden.idle.name, 'Resting');
  assert.equal(report.garden.walk.name, 'walk.fbx', 'Garden favors the direct bundled clip');
  assert.equal(report.controlled.walk.name, root.animations[0].name, 'Controlled movement honors the Model map');
  assert.equal(report.garden.wave.fallback, 'idle');
  assert.equal(playable.get('garden:wave'), playable.get('garden:idle'));
  assert.ok(!playable.has('controlled:wave'), 'Controlled tasks require an exact clip');
  assert.equal(report.garden.run.name, 'Resting');
  assert.equal(report.controlled.run.rule, 'App Run substitution', 'Duplicate Walk motion replaced only for controlled Run');
  const replacement = playable.get('controlled:run');
  assert.ok(replacement.tracks.length > 0 && replacement.duration !== playable.get('garden:run').duration);
  own.assignments = [assignment('run', null, 'disabled'), assignment('walk', 999)];
  own.slots = [{ actionKey: 'watering', isActive: false }];
  const invalid = await inspect();
  for (const mode of ['controlled', 'garden']) {
    assert.match(invalid.report[mode].walk.error, /unavailable/);
    assert.equal(invalid.report[mode].idle.name, 'Resting', 'A broken assignment leaves unrelated previews usable');
    for (const action of ['walk', 'run', 'watering']) assert.ok(!invalid.playable.has(mode + ':' + action));
  }
  assert.ok(urls.every(url => !url.startsWith('/api/')), 'Inspect the supplied draft only');
  console.log('PASS: Scene inspector resolves embedded, bundled, inherited, blocked, failed and substituted clips per playback mode');
}
(async () => {
  reset();
  const preview = await runtime.loadCharacterPreviewAnimation(source, root);
  assert.equal(preview.clips[0].name, 'idle');
  assert.equal(sourceFetches, 1);
  assert.ok(urls.every(url => !url.startsWith('/api/')), 'Draft preview does not read or write saved assignments');
  await assert.rejects(runtime.loadCharacterPreviewAnimation({ ...source, isActive: false }, root), /unavailable/);
  await assert.rejects(runtime.loadCharacterPreviewAnimation(source, new THREE.Group()), /does not match/);
  reset(); let result = await run(); assert.deepEqual(legacy, ['idle', 'walk', 'watering']); assert.equal(sourceFetches, 0);
  reset(); own.inherited = [assignment('idle')]; own.assignments = [assignment('walk'), assignment('watering', null, 'disabled')];
  result = await run(); assert.equal(sourceFetches, 1, 'One shared source fetch for multiple actions');
  assert.equal(result.clips.find(c => c.name === 'idle').tracks.length, root.animations[0].tracks.length);
  assert.deepEqual(legacy, []); assert.ok(result.blocked.has('watering'));
  const map = runtime.assignedAnimationMap(animation.buildAnimationMap(['idle', 'walk'], { idle: 'walk' }), result.blocked, result.assigned);
  assert.equal(map.resolve('IDLE'), 'idle', 'Library assignments override legacy metadata'); assert.equal(map.resolve('watering'), null);
  reset(); own.inherited = [assignment('idle')]; own.assignments = [assignment('idle', null, 'disabled')]; result = await run(); assert.equal(sourceFetches, 0); assert.ok(result.blocked.has('idle'));
  reset(); own.modelId = 9; own.inherited = [assignment('run')]; model.assignments = [assignment('idle')]; result = await run();
  assert.ok(urls.some(url => url.includes('target=model&targetId=5'))); assert.ok(result.assigned.has('idle')); assert.ok(!result.assigned.has('run'));
  for (const slot of ['custom_' + 'a'.repeat(32)]) {

    contracts.parseAssignment({ target: 'character', targetId: 11, actionKey: slot, mode: 'assigned', animationId: 46 });
    reset(); own.inherited = [assignment(slot)]; result = await run();
    assert.ok(result.assigned.has(slot.toLowerCase()), 'User-defined Model defaults load for Characters');
    assert.equal(result.clips.find(clip => clip.name === slot).tracks.length, root.animations[0].tracks.length);
    reset(); own.inherited = [assignment(slot)]; own.assignments = [assignment(slot, null, 'disabled')]; result = await run();
    assert.ok(result.blocked.has(slot.toLowerCase())); assert.equal(sourceFetches, 0);
  }
  reset(); own.inherited = [assignment('custom_' + 'a'.repeat(32))]; own.slots = [{ actionKey: 'custom_' + 'a'.repeat(32), isActive: false }]; result = await run(); assert.equal(sourceFetches, 0); assert.ok(result.blocked.has('custom_' + 'a'.repeat(32)));
  reset(); own.assignments = [assignment('idle')]; own.animations = [{ ...source, isActive: false }]; await assert.rejects(run(), /unavailable/);
  reset(); own.assignments = [assignment('idle')]; own.animations = [{ ...source, clipIndex: 999 }]; await assert.rejects(run(), /not found/);
  reset(); own.assignments = [assignment('idle')]; await assert.rejects(runtime.loadAssignedCharacterAnimations(11, 5, 'Wrong rig', '', new THREE.Group()), /does not match/);
  reset(); own.assignments = [assignment('idle')]; own.animations = [{ ...source, format: 'glb' }]; result = await run(); assert.equal(result.clips.find(c => c.name === 'idle').tracks.length, 1);
  reset(); sourceFailure = true; own.assignments = [assignment('idle')];
  await assert.rejects(run(), /idle — Character #11 override, animation #46: .*inaccessible.*Characters → Animations & Preview/);
  reset(); sourceFailure = true; own.modelId = 9; model.assignments = [assignment('walk')];
  await assert.rejects(run(), /walk — Model #5 default, animation #46: .*inaccessible.*Models → Animation defaults/);
  reset(); own.inherited = [assignment('idle')]; own.assignments = [assignment('walk'), assignment('watering', null, 'disabled')];
  result = await runtime.loadAssignedCharacterAnimations(11, 5, 'Character', '/primary.fbx', root, own);
  assert.ok(urls.every(url => !url.startsWith('/api/')), 'Public Project mapping must not call authenticated assignment APIs');
  assert.ok(result.assigned.has('idle')); assert.ok(result.assigned.has('walk')); assert.ok(result.blocked.has('watering'));
  reset();
  result = await runtime.loadAssignedCharacterAnimations(11, 5, 'Character', '/primary.fbx', root, { modelId: 5, assignments: [], inherited: [], animations: [] });
  assert.equal(urls.length, 0, 'An intentionally empty Project mapping must not trigger an Admin API request');
  assert.deepEqual(legacy, ['idle', 'walk', 'watering']);
  await verifySceneInspector();
  console.log('PASS: public Character mappings retain inherited/override/disabled/legacy behavior without assignment API requests');
  console.log('PASS: real FBX rig binding, GLB clip selection, shared-source fetch, inheritance/override/disabled mapping, project Model selection and explicit invalid-clip rejection (mocked requests)');
})().catch(error => { console.error(error); process.exitCode = 1; });
