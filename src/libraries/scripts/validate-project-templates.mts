import assert from 'node:assert/strict';

import {
  getProjectTemplate,
  PROJECT_TEMPLATE_KEYS,
  PROJECT_TEMPLATES,
// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
} from '../services/project/project-templates.ts';
import {
  createProjectTourState,
  getProjectTourFrame,
// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
} from '../services/project/project-tour-core.ts';

const checks: Array<{ name: string; run: () => void }> = [
  {
    name: 'Project template keys and definitions remain unique and aligned',
    run: () => {
      assert.equal(new Set(PROJECT_TEMPLATE_KEYS).size, PROJECT_TEMPLATE_KEYS.length);
      assert.equal(new Set(PROJECT_TEMPLATES.map((template) => template.key)).size, PROJECT_TEMPLATES.length);
      assert.deepEqual(PROJECT_TEMPLATES.map((template) => template.key), [...PROJECT_TEMPLATE_KEYS]);
    },
  },
  {
    name: 'Blank Project creates no modules',
    run: () => assert.deepEqual(getProjectTemplate('blank')?.modules, []),
  },
  {
    name: 'ThreeD Starter creates only a ThreeD module foundation',
    run: () => assert.deepEqual(getProjectTemplate('threed-starter')?.modules, ['threed']),
  },
  {
    name: 'Complete App creates each supported module foundation exactly once',
    run: () => assert.deepEqual(
      getProjectTemplate('complete-app')?.modules,
      ['threed', 'traffic', 'multimedia'],
    ),
  },
  {
    name: 'Unknown and malformed template identities fail closed',
    run: () => {
      assert.equal(getProjectTemplate('unknown'), null);
      assert.equal(getProjectTemplate(null), null);
      assert.equal(getProjectTemplate({ key: 'blank' }), null);
    },
  },
  {
    name: 'Project Tour recommends Environment, Model, Character, and Scene testing in order',
    run: () => {
      assert.equal(createProjectTourState({ hasEnvironment: false, hasSceneModel: false, hasCharacter: false }).currentStep?.key, 'environment');
      assert.equal(createProjectTourState({ hasEnvironment: true, hasSceneModel: false, hasCharacter: false }).currentStep?.key, 'model');
      assert.equal(createProjectTourState({ hasEnvironment: true, hasSceneModel: true, hasCharacter: false }).currentStep?.key, 'character');
      assert.equal(createProjectTourState({ hasEnvironment: true, hasSceneModel: true, hasCharacter: true }).currentStep?.key, 'review');
    },
  },
  {
    name: 'Project Tour completes its review only when the Scene reports its ground and both assets',
    run: () => {
      const foundation = { hasEnvironment: true, hasSceneModel: true, hasCharacter: true };
      assert.equal(createProjectTourState(foundation).completedStepCount, 3);
      const sceneReadiness = { hasGround: true, hasModel: true, hasCharacter: true };
      const state = createProjectTourState({ ...foundation, sceneReadiness });
      assert.equal(state.completedStepCount, 4);
      assert.equal(state.totalStepCount, 4);
      assert.equal(createProjectTourState({ ...foundation, hasCharacter: false, sceneReadiness }).isComplete, false);
      for (const key of ['hasGround', 'hasModel', 'hasCharacter'] as const) {
        assert.equal(createProjectTourState({ ...foundation, sceneReadiness: { ...sceneReadiness, [key]: false } }).currentStep?.key, 'review');
      }
      assert.equal(state.currentStep, null);
      assert.equal(state.isComplete, true);
    },
  },
  {
    name: 'Project Tour frames valid placements above the procedural surface at Project scale',
    run: () => {
      const positions = [{ x: -8, y: -100, z: 6 }, { x: 2, y: 0, z: 2 }];
      const frame = getProjectTourFrame(positions, 0.3048, -0.1);
      assert.deepEqual(frame?.target, { x: -3, y: -0.05, z: 4 });
      assert.ok(frame && frame.camera.y > 0);
      const feet = getProjectTourFrame([positions[1]], 0.3048, -0.1);
      const metres = getProjectTourFrame([positions[1]], 1, -0.1);
      assert.ok(feet && metres && feet.camera.y > metres.camera.y);
      assert.equal(getProjectTourFrame([{ x: NaN, y: 0, z: 1 }], 1), null);
      const barn = [{ x: -4.12, y: 0, z: -4.32 }, { x: 4.12, y: 5.55, z: 4.32 }];
      const portrait = getProjectTourFrame(barn, 1, 0, { fov: 45, aspect: 0.7 });
      assert(portrait);
      assert.deepEqual(portrait.target, { x: 0, y: 2.775, z: 0 });
      const cameraDistance = Math.hypot(portrait.camera.x, portrait.camera.y - portrait.target.y, portrait.camera.z);
      const radius = Math.hypot(8.24, 5.55, 8.64) / 2;
      assert(Math.asin(radius / cameraDistance) < Math.atan(Math.tan(Math.PI / 8) * 0.7));
    },
  },
];

console.log('\nProject template contract validation');
console.log('────────────────────────────────────');
for (const check of checks) {
  check.run();
  console.log(`  ✓ ${check.name}`);
}
console.log('────────────────────────────────────');
console.log(`PASS  ${checks.length} validation groups completed`);
