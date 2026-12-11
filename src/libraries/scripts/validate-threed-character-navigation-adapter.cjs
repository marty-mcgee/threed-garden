// Real hook and Three.js bounds with a simulated controller body and physics steps.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const THREE = require('three');
const scene = new THREE.Scene(), target = new THREE.Group();
target.name = 'threed-marker-target';
target.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)));
target.position.set(10, 1, 0); scene.add(target);
const actor = new THREE.Group(); actor.name = 'threed-marker-actor'; scene.add(actor);
let now = 0, effects = [], messages = [], beforeStep;
const listeners = new Map();
const window = { addEventListener: (name, handler) => listeners.set(name, handler), removeEventListener: name => listeners.delete(name), dispatchEvent: event => { messages.push(event); listeners.get(event.type)?.(event); } };
class CustomEvent { constructor(type, { detail }) { this.type = type; this.detail = detail; } }
const colliderStates = new Map();
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file);
  const exports = {}; cache.set(file, exports);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, window, CustomEvent, performance: { now: () => now },
    require(name) {
      if (name === 'react') return { useRef: value => ({ current: value }), useCallback: fn => fn, useEffect: fn => effects.push(fn) };
      if (name === '@react-three/fiber') return { useThree: () => ({ scene }) };
      if (name === '@react-three/rapier') return { useRapier: () => ({ colliderStates }), useBeforePhysicsStep: fn => { beforeStep = fn; } };
      if (name === 'three') return THREE;
      if (name.startsWith('@/')) return load(path.resolve('src', name.slice(2)) + '.ts');
      if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name.endsWith('.ts') ? name : `${name}.ts`));
      throw new Error(`Unexpected dependency ${name}`);
    },
  }); return exports;
}
const { useCharacterNavigation } = load('src/components/threed/shared/useCharacterNavigation.ts');
const { NAVIGATION_REQUEST, NAVIGATION_STATUS } = load('src/libraries/services/threed/orchestration/navigation-events.ts');
const taskLocked = { current: false };
let canKick = true;
let ballVelocity = { x: 0, y: 0, z: 0 };
const gait = { current: null };
let actorPosition = { x: 10, y: 1, z: 0 }, velocity = { x: 0, y: 0, z: 0 };
const body = { translation: () => actorPosition, linvel: () => velocity, setLinvel: value => { velocity = value; } };
let bound = false;
const { stepNavigation: step, readyKickClip } = useCharacterNavigation({ controller: { current: { body } }, gait, markerId: 'actor', targetMarkerId: 'target', controlled: true, enabled: true, taskLocked, clearance: 1, onReady: () => { bound = listeners.has(NAVIGATION_REQUEST); }, canStartKick: () => canKick, runSpeed: 5.25 });
assert.equal(bound, false, 'Grouped navigation is not ready before the Canvas effect');
const cleanup = effects[0]();
assert.equal(bound, true, 'The group can dispatch after the Canvas listener is installed');
const request = (command = 'walk', actorMarkerId = 'actor', targetMarkerId = 'target') => window.dispatchEvent(new CustomEvent(NAVIGATION_REQUEST, { detail: { requestId: 'test', command, actorMarkerId, targetMarkerId } }));
const phase = () => messages.filter(m => m.type === NAVIGATION_STATUS).at(-1)?.detail.phase;
const highlight = new THREE.Mesh(new THREE.RingGeometry(5, 7, 32));
highlight.rotation.x = -Math.PI / 2; highlight.userData.navigationDecoration = true;
target.add(highlight); request();
assert.ok(step({ x: 5, y: 1, z: 0 }, false), 'Highlight must not cause premature arrival outside the target');
highlight.scale.setScalar(2);
assert.ok(step({ x: 5, y: 1, z: 0 }, false), 'Pulsing highlight must not change arrival');
target.remove(highlight); request('stop');
for (const file of ['PulseRing', 'FadingRing']) assert.match(fs.readFileSync(`src/components/threed/shared/${file}.tsx`, 'utf8'), /navigationDecoration:\s*true/, 'Production highlights declare navigation-only exclusion');
const { navigationVisualBounds } = load('src/libraries/services/threed/orchestration/navigation-visual-bounds.ts');
const realRing = new THREE.Mesh(new THREE.RingGeometry(1, 2, 16));
const transformed = new THREE.Group(); transformed.position.set(3, 2, 1); transformed.rotation.y = 0.7; transformed.scale.setScalar(2); transformed.add(realRing);
assert.deepEqual(navigationVisualBounds(transformed, new THREE.Box3(), new THREE.Box3()), new THREE.Box3().setFromObject(transformed), 'Real untagged geometry retains normal world-space bounds');
request('walk', 'other'); assert.equal(step({ x: 0, y: 1, z: 0 }, false), null);
request(); assert.equal(phase(), 'walking');
assert.equal(step({ x: 0, y: 1, z: 0 }, false).x, 1);
assert.equal(step({ x: 8, y: 1, z: 0 }, false), null); assert.equal(phase(), 'arrived', 'Arrives at bounds, not target origin');
request(); step({ x: 0, y: 1, z: 0 }, true); assert.equal(phase(), 'cancelled');
request(); taskLocked.current = true; step({ x: 0, y: 1, z: 0 }, false); assert.equal(phase(), 'cancelled'); taskLocked.current = false;
request(); target.visible = false; step({ x: 0, y: 1, z: 0 }, false); assert.equal(phase(), 'cancelled'); target.visible = true;
request(); step({ x: 0, y: 1, z: 0 }, false); now = 4001; step({ x: 0, y: 1, z: 0 }, false); assert.equal(phase(), 'blocked');
request(); actor.visible = false; step({ x: 0, y: 1, z: 0 }, false); assert.equal(phase(), 'cancelled'); actor.visible = true;
request(); request('stop'); assert.equal(phase(), 'cancelled');
request(); request('teleport'); assert.equal(phase(), 'cancelled'); assert.equal(step({ x: 0, y: 1, z: 0 }, false), null, 'Teleport cancels automatic walking');
request(); scene.remove(target); step({ x: 0, y: 1, z: 0 }, false); assert.equal(phase(), 'cancelled'); scene.add(target);
request('run'); assert.equal(step({ x: 0, y: 1, z: 0 }, false).run, true, 'Run intent retains steering and uses run speed');
assert.equal(step({ x: 7.5, y: 1, z: 0 }, false).run, false, 'Final approach brakes through normal walk speed');
assert.equal(gait.current, 'RUN', 'Braking keeps the requested running animation');
window.dispatchEvent(new CustomEvent(NAVIGATION_REQUEST, { detail: { requestId: 'old-stop', command: 'stop', actorMarkerId: 'actor', targetMarkerId: 'target', cancelRequestId: 'older-request' } }));
assert.equal(phase(), 'walking', 'Scoped Stop cannot cancel a newer request');
window.dispatchEvent(new CustomEvent(NAVIGATION_REQUEST, { detail: { requestId: 'stop', command: 'stop', actorMarkerId: 'actor', targetMarkerId: 'target', cancelRequestId: 'test' } }));
assert.equal(phase(), 'cancelled');
const center = { x: 12, y: 1, z: 0 };
colliderStates.set(41, { object: { name: 'kick-ball-target' }, collider: {
  handle: 41, translation: () => center, radius: () => 0.44, isEnabled: () => true,
  parent: () => ({ linvel: () => ballVelocity }),
} });
const approach = kickingFoot => window.dispatchEvent(new CustomEvent(NAVIGATION_REQUEST, { detail: {
  requestId: 'approach', command: 'run', actorMarkerId: 'actor', targetMarkerId: 'target', kickingFoot, kickAnimation: 'right-foot-kick',
} }));
approach('either');
actorPosition.x = 8;
ballVelocity.z = 4;
assert.ok(step(actorPosition, false).z > 0.2, 'A grouped runner leads a rolling ball from a distance');
ballVelocity.z = 0;
assert.equal(step(actorPosition, false).z, 0, 'A stationary ball uses direct steering');
actorPosition.x = 10;
approach('left-foot');
const left = step({ x: 10, y: 1, z: 0 }, false);
assert.ok(left && left.x > 0, 'Keep approaching the live center even inside the visual bounds');
approach('right-foot');
assert.ok(step({ x: 10, y: 1, z: 0 }, false).z * left.z < 0, 'Left and right feet approach opposite sides');
actorPosition.x = 11.13;
velocity = { x: 4, y: -0.2, z: 0 };
beforeStep({ timestep: 1 / 60 });
const stationaryLimit = velocity.x;
velocity = { x: 4, y: -0.2, z: 0 };
ballVelocity.x = 1;
beforeStep({ timestep: 1 / 60 });
assert.ok(Math.abs(velocity.x - stationaryLimit - 1) < 1e-6, 'Braking measures closing speed against a rolling target');
ballVelocity.x = 0;
actorPosition.x = 10;
// Hold full run input across render frames. The physics guard must stop the
// capsule outside the ball even when steering hasn't seen the new position.
for (let i = 0; i < 90; i++) {
  velocity = { x: 7, y: -0.2, z: 0 };
  beforeStep({ timestep: 1 / 60 });
  actorPosition.x += velocity.x / 60;
  assert.ok(center.x - actorPosition.x > 0.44 + 0.3);
  assert.equal(velocity.y, -0.2);
  if (velocity.x === 0) break;
}
assert.equal(velocity.x, 0);
assert.equal(step(actorPosition, false), null);
assert.equal(phase(), 'arrived', 'A physics step that plants the Character hands off on the next frame');
assert.equal(readyKickClip.current, undefined, 'An open kick slot needs no intermediate pose');
approach('right-foot');
actorPosition = { x: 11.25, y: 1, z: 0 };
assert.equal(step(actorPosition, false), null);
assert.equal(phase(), 'walking', 'Wait for the physics brake before dispatching the kick');
assert.equal(gait.current, 'KICK_STANCE');
beforeStep({ timestep: 1 / 60 });
center.x += 0.095;
beforeStep({ timestep: 1 / 60 });
assert.equal(step(actorPosition, false), null);
assert.equal(phase(), 'arrived', 'A target that drifts slightly after planting still allows Kick');
center.x -= 0.095;
approach('right-foot');
actorPosition = { x: 11.34, y: 1, z: 0 };
assert.ok(step(actorPosition, false).x < 0, 'Back away if another actor pushed the ball into the capsule');
assert.equal(gait.current, 'WALK', 'A small correction away from the ball should not play the running clip');
actorPosition.x = 11.19;
canKick = false;
beforeStep({ timestep: 1 / 60 });
assert.equal(step(actorPosition, false), null);
assert.equal(gait.current, 'KICK_STANCE', 'The runner plants while the other actor kicks');
assert.equal(readyKickClip.current, 'right-foot-kick', 'Wait in the mapped kick clip’s ready pose');
center.x += 0.03;
velocity = { x: 1, y: -0.2, z: 0 };
beforeStep({ timestep: 1 / 60 });
assert.equal(velocity.x, 0, 'Small movement beyond the stance edge should not restart movement while waiting');
assert.equal(step(actorPosition, false), null);
assert.equal(gait.current, 'KICK_STANCE');
assert.equal(phase(), 'walking', 'The waiting actor has not completed navigation');
canKick = true;
assert.equal(step(actorPosition, false), null, 'Releasing the kick slot does not restart locomotion for a tiny correction');
assert.equal(phase(), 'arrived');
center.x -= 0.03;
approach('right-foot');
actorPosition.x = 11.274;
beforeStep({ timestep: 1 / 60 });
assert.equal(step(actorPosition, false), null, 'Slight projected overlap is a valid striking stance');
assert.equal(phase(), 'arrived');
approach('right-foot');
actorPosition.x = 11.19;
canKick = false;
beforeStep({ timestep: 1 / 60 });
assert.equal(step(actorPosition, false), null);
center.x += 0.2;
assert.ok(step(actorPosition, false).x > 0, 'A rolling ball should be pursued before the kick slot is free');
assert.equal(gait.current, 'RUN', 'A forward reacquisition keeps the selected Run animation while braking');
assert.equal(readyKickClip.current, undefined, 'Reacquiring the ball releases the prepared pose');
center.x += 1.5;
assert.equal(step(actorPosition, false).run, true);
assert.equal(gait.current, 'RUN', 'A ball that rolls away can still be chased at running speed');
center.x -= 1.7;
canKick = true;
for (let i = 0; i < 2; i++) beforeStep({ timestep: 1 / 60 });
assert.equal(step(actorPosition, false), null);
assert.equal(phase(), 'arrived');
velocity = { x: 4, y: 0, z: 1 };
beforeStep({ timestep: 1 / 60 });
assert.equal(velocity.x, 4, 'Release approach braking on completion');
request(); cleanup(); assert.equal(phase(), 'cancelled'); assert.ok(!listeners.has(NAVIGATION_REQUEST));
assert.ok(!messages.some(m => /action-complete/.test(m.type)));
console.log('PASS: navigation adapter actor isolation, real bounds arrival, input/task/visibility/removal cancellation, blocked path, stop and teardown.');

// Exercise the actual Ecctrl frame callback: automatic steering must use its movement API.
const source = ts.createSourceFile('EcctrlCharacter.tsx', fs.readFileSync('src/components/threed/shared/EcctrlCharacter.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const resolverNode = source.statements.find(node => node.name?.text === 'createAnimationResolver');
const resolverCode = ts.transpileModule(resolverNode.getText(source), {}).outputText;
const intent = { current: 'RUN' };
const resolveGait = vm.runInNewContext(resolverCode + '\ncreateAnimationResolver(intent)', { intent });
const moving = { isOnGround: true, wasOnGround: true, isMoving: true, runActive: false };
assert.equal(resolveGait(moving), 'RUN');
assert.equal(resolveGait({ ...moving, isMoving: false }), 'RUN', 'An active automatic route owns gait across one stale Ecctrl movement frame');
intent.current = 'WALK';
assert.equal(resolveGait(moving), 'WALK');
intent.current = 'KICK_STANCE';
assert.equal(resolveGait(moving), 'IDLE', 'A planted actor ignores stale movement input');
assert.equal(resolveGait({ ...moving, isOnGround: false, isFalling: true }), 'JUMP_FALL', 'Airborne physics still drives the animation');
intent.current = null;
assert.equal(resolveGait({ ...moving, runActive: true }), 'RUN');
let callback;
function visit(node) {
  if (ts.isCallExpression(node) && node.expression.getText(source) === 'useFrame' && node.arguments[0]?.getText(source).includes('const navigationKeys')) callback = node.arguments[0];
  ts.forEachChild(node, visit);
}
visit(source); assert.ok(callback);
const writes = [], forward = [], reports = [], animations = [], poses = [];
const context = {
  physicsEnabled: true, simulationControlled: false,
  navigationGait: { current: null }, lastLocomotionStateRef: { current: 'RUN' }, playAnimation: value => animations.push(value),
  preparedKickRef: { current: null }, readyKickClip: { current: undefined }, prepareKickPose: clip => poses.push(clip),
  planThreeDTargetRelativeNavigation: load('src/libraries/services/threed/orchestration/interaction-core.ts').planThreeDTargetRelativeNavigation,
  ecctrlRef: { current: { body: {}, isOnGround: true, currQuat: new THREE.Quaternion(), setLockForward() {}, currPos: { x: 0, y: 1, z: 0 }, setMovement: value => writes.push(value), setForwardDir: value => forward.push(value.clone()) } },
  keys: { current: { w: false, a: false, s: false, d: false, space: false, shift: false } },
  stepNavigation: () => ({ x: 1, y: 0, z: 0 }),
  targetForwardDirectionRef: { current: new THREE.Vector3() },
  restingForwardDirectionRef: { current: new THREE.Vector3(0, 0, 1) },
  cameraRelativeTargetMovement: false, camera: { getWorldDirection: value => value.set(0, -0.5, -1) },
  isControlled: true, movementTargetPosition: undefined, taskLockedRef: { current: false }, cameraFollowRef: null, livePositionsRef: { current: new Map() }, markerId: 'actor', reportControlledPosition: value => reports.push(value),
};
vm.createContext(context);
vm.runInContext(ts.transpileModule(`var frame = ${callback.getText(source)};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
context.frame(null, 0.016);
assert.deepEqual(JSON.parse(JSON.stringify(writes.at(-1))), { joystick: { x: 0, y: 1 }, run: false, jump: false });
assert.equal(forward.at(-1).x, 1); assert.equal(reports.length, 1);
context.stepNavigation = () => ({ x: 1, y: 0, z: 0, run: true }); context.frame(null, 0.016);
assert.equal(writes.at(-1).run, true, 'Automatic run reaches the existing Ecctrl movement API');
context.stepNavigation = () => null; context.keys.current.w = true; context.keys.current.shift = true;
context.frame(null, 0.016);
assert.equal(writes.at(-1).run, true); assert.equal(writes.at(-1).joystick.y, 1);
context.keys.current.w = false; context.keys.current.shift = false;
context.frame(null, 0.016); assert.equal(writes.at(-1).joystick.y, 0);
context.navigationGait.current = 'KICK_STANCE';
context.frame(null, 0.016);
assert.deepEqual(animations, [], 'A free kick leaves the current animation alone at the plant');
assert.deepEqual(poses, []);
context.readyKickClip.current = 'right-foot-kick';
context.frame(null, 0.016);
assert.deepEqual(poses, ['right-foot-kick'], 'A queued kick poses the assigned animation');
assert.deepEqual(animations, [], 'A queued kick does not request Idle');
context.readyKickClip.current = undefined;
context.navigationGait.current = 'RUN';
context.stepNavigation = () => { context.navigationGait.current = null; return null; };
context.frame(null, 0.016);
assert.equal(animations.at(-1), 'IDLE', 'A navigation-only arrival transitions directly to Idle');
assert.equal(context.lastLocomotionStateRef.current, 'IDLE');
context.stepNavigation = () => null;
console.log('PASS: real Ecctrl frame feeds walk-only steering, retains manual run and returns zero movement after navigation.');

context.cameraRelativeTargetMovement = true;
context.movementTargetPosition = { x: 10, y: 1, z: 0 };
context.keys.current.w = true;
const forwardBeforeBall = forward.length;
context.frame(null, 0.016);
assert.equal(forward.length, forwardBeforeBall, 'Manual WASD with a selected ball must leave Ecctrl native camera forward in charge');
context.movementTargetPosition = { x: -10, y: 1, z: 0 };
context.frame(null, 0.016);
assert.equal(forward.length, forwardBeforeBall, 'Repositioning the selected ball must not reintroduce custom forward');
context.stepNavigation = () => ({ x: 1, y: 0, z: 0 });
context.frame(null, 0.016);
assert.equal(forward.at(-1).x, 1, 'Walk to Target still supplies navigation steering for a ball');
context.stepNavigation = () => null;
context.cameraRelativeTargetMovement = false;
context.frame(null, 0.016);
assert.equal(forward.at(-1).x, -1, 'Stationary target-relative interactions retain their existing direction');
context.isControlled = false;
context.restingForwardDirectionRef.current.set(1, 0, 0);
let locked = false;
const reportsBeforeIdle = reports.length;
context.livePositionsRef.current.clear();
context.ecctrlRef.current.currPos = { x: 2, y: 1, z: 3 };
context.ecctrlRef.current.setLockForward = value => { locked = value; };
context.frame(null, 0.016);
assert.equal(locked, true);
assert.equal(forward.at(-1).x, 1, 'Explicit saved facing controls released Character heading');
const idlePosition = context.livePositionsRef.current.get('actor');
assert.deepEqual({ ...idlePosition }, { x: 2, y: 1, z: 3 }, 'The next group sees idle Character positions before taking control');
assert.equal(reports.length, reportsBeforeIdle, 'Sampling idle physics does not report a placement edit');
context.ecctrlRef.current.currPos.x = NaN;
context.frame(null, 0.016);
assert.equal(context.livePositionsRef.current.get('actor'), idlePosition, 'An invalid physics frame does not corrupt the Scene registry');
let modeExpression, statusEffect;
function findControllerMode(node) {
  if (ts.isJsxAttribute(node) && node.name.getText(source) === 'useCustomForward' && node.initializer && ts.isJsxExpression(node.initializer)) modeExpression = node.initializer.expression;
  if (ts.isCallExpression(node) && node.expression.getText(source) === 'useEffect'
    && node.arguments[0]?.getText(source).includes('setIsAutoWalking(detail.phase')) statusEffect = node.arguments[0];
  ts.forEachChild(node, findControllerMode);
}
findControllerMode(source); assert(modeExpression && statusEffect);
// Evaluate with a mutable context so an explicit walk and later cancellation change the actual JSX mode.
const modeContext = { isControlled: true, movementTargetPosition: { x: 10, y: 1, z: 0 }, cameraRelativeTargetMovement: true, isAutoWalking: false };
const evaluateMode = vm.runInNewContext(ts.transpileModule(`const mode = () => ${modeExpression.getText(source)}; mode;`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, modeContext);
assert.equal(evaluateMode(), false, 'Selected ball uses Ecctrl native camera steering');
modeContext.isAutoWalking = true; assert.equal(evaluateMode(), true, 'Explicit walking uses world steering');
modeContext.isAutoWalking = false; assert.equal(evaluateMode(), false, 'Stopping walking restores native camera steering');
modeContext.cameraRelativeTargetMovement = false; assert.equal(evaluateMode(), true, 'Non-ball target retains target-relative steering');
const walkingListeners = new Map();
const walkingPhases = [];
const effect = vm.runInNewContext(ts.transpileModule(`const effect = ${statusEffect.getText(source)}; effect;`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, {
  markerId: 'actor', NAVIGATION_STATUS,
  setIsAutoWalking: value => walkingPhases.push(value),
  window: { addEventListener: (name, listener) => walkingListeners.set(name, listener), removeEventListener: name => walkingListeners.delete(name) },
});
const stopStatus = effect();
walkingListeners.get(NAVIGATION_STATUS)({ detail: { actorMarkerId: 'other', phase: 'walking' } });
assert.equal(walkingPhases.length, 0, 'Other actors cannot change this controller');
walkingListeners.get(NAVIGATION_STATUS)({ detail: { actorMarkerId: 'actor', phase: 'walking' } });
walkingListeners.get(NAVIGATION_STATUS)({ detail: { actorMarkerId: 'actor', phase: 'cancelled' } });
assert.deepEqual(walkingPhases, [true, false]);
stopStatus(); assert(!walkingListeners.has(NAVIGATION_STATUS));
console.log('PASS: ball-target WASD uses native camera controls after kicks and placement; Walk to Target, other targets and released facing retain their intended modes.');
