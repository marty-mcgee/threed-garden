// Display and editing contracts only. No browser, storage, Project API or GPU.
require('tsx/cjs');
const assert = require('node:assert/strict');
const { mock } = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { ProjectArchitectureSummary, SavedDesignAppearance } = require('../../components/admin/projects/ProjectArchitectureSummary.tsx');
const { DesignAppearanceFields, designObjectType } = require('../../components/threed/design/DesignAppearanceFields.tsx');
const { DesignFaceFinishes } = require('../../components/threed/design/DesignFaceFinishes.tsx');
const { DesignMaterialPreview } = require('../../components/threed/design/DesignMaterialPreview.tsx');
const { newDesign, faceSurfaceFinishes, wallFaceLabels } = require('../services/threed/design/document.ts');
const { readProjectArchitecture } = require('../services/threed/design/project-architecture.ts');
const { createDesignSurfacePixels } = require('../services/threed/design/surface-pixels.ts');
const { createDesignSurfaceTexture } = require('../services/threed/design/surface-texture.ts');

const vertices = ['a', 'b', 'c', 'd'];
const slab = {
  levelId: 'ground',
  vertices,
  thickness: .15,
  elevation: 0,
};
const appearance = {
  color: '#204055',
  transparency: 15,
  front: {
    texture: 'masonry',
    color: '#84aadd',
    scale: 2,
    rotation: -45,
    roughness: 0,
  },
  back: { color: '#ffffdd' },
};
const config = {
  threeDArchitecture: {
    version: 1,
    document: {
      ...newDesign(),
      version: 20,
      stairs: [],
      nodes: vertices.map((id, index) => ({
        id,
        x: index === 1 || index === 2 ? 4 : 0,
        z: index > 1 ? 3 : 0,
      })),
      walls: [{
        id: 'wall',
        name: 'South wall',
        levelId: 'ground',
        start: 'a',
        end: 'b',
        height: 3,
        thickness: .15,
        elevation: 0,
        appearance,
      }],
      floors: [{
        ...slab,
        id: 'floor',
      }],
      roofs: [{
        ...slab,
        id: 'roof',
        kind: 'gable',
        pitch: 5,
        direction: 0,
        elevation: 3,
        appearance: {
          back: { color: '#ffffff' },
        },
      }],
    },
  },
};
const doc = readProjectArchitecture(config).document;
const initial = structuredClone(doc);
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const wall = doc.walls[0];
const shared = {
  doc,
  namedObject: wall,
};
const owner = render(DesignAppearanceFields, {
  ...shared,
  change: () => assert.fail('No edits on render'),
});
const admin = render(SavedDesignAppearance, { config });
const previews = html => html.match(/<figure .*?<\/figure>/g);
assert.equal(previews(owner).length, 2);
assert.deepEqual(previews(owner), previews(admin));
for (const text of ['Inside (plan', 'Outside (plan', 'Stone masonry', '#84aadd', '2×', '-45°', 'Roughness 0', '15%']) {
  assert(admin.includes(text), 'Admin preview missing ' + text);
}
assert.doesNotMatch(admin, /<input|Choose color|Reset side|Reset appearance|Built-in materials|<form/);
assert.match(admin, /Ground · Wall · South wall/);
assert.match(render(SavedDesignAppearance, { config: {} }), /No architecture saved/);
assert.match(render(SavedDesignAppearance, { config: { threeDArchitecture: {} } }), /could not be read/);
assert.doesNotMatch(render(ProjectArchitectureSummary, {
  config,
  projectId: 20,
}), /<canvas|South wall/);
for (const text of ['Built-in materials', 'Choose color', 'Scale ×', 'Angle °', 'Roughness', 'Paint', 'Copy to other side', 'Reset appearance']) {
  assert(owner.includes(text), 'Missing editor control ' + text);
}
assert.match(render(DesignAppearanceFields, {
  ...shared,
  disabled: true,
  change: () => assert.fail('Busy'),
}), /<fieldset disabled=""/);
const ceiling = render(DesignAppearanceFields, {
  doc,
  namedObject: doc.roofs[0],
  request: { side: 'back' },
});
assert.match(ceiling, /Inside \/ ceiling material preview/);
assert.match(ceiling, /Staggered shingles/);
assert.match(render(DesignAppearanceFields, {
  doc,
  namedObject: doc.floors[0],
}), /Ceiling below/);
const deck = {
  ...doc.floors[0],
  surface: 'deck',
};
assert.equal(designObjectType(deck), 'Deck');
assert.doesNotMatch(render(DesignAppearanceFields, {
  doc,
  namedObject: deck,
}), /Side finishes/);

for (const surface of Object.keys(faceSurfaceFinishes)) {
  const tile = createDesignSurfacePixels(surface);
  const texture = createDesignSurfaceTexture(surface);
  assert.equal(tile.width, texture.image.width);
  assert.equal(tile.size, texture.image.height);
  assert.deepEqual(tile.pixels, texture.image.data);
  if (['wall', 'deck', 'masonry'].includes(surface)) {
    // Average a small footprint so a single dark texel cannot satisfy the distance check.
    function patch(x, y, width = 16, height = 8) {
      let sum = 0;
      for (let j = y; j < y + height; j++) {
        for (let i = x; i < x + width; i++) {
          const index = 4 * (j * tile.width + i);
          const tone = tile.pixels[index];
          assert.equal(tile.pixels[index + 1], tone);
          assert.equal(tile.pixels[index + 2], tone);
          assert.equal(tile.pixels[index + 3], 255);
          assert(tone > 45, 'Avoid dark specks from overflowing an eight-bit channel');
          sum += tone;
        }
      }
      return sum / (width * height);
    }
    if (surface === 'wall') {
      for (let y = 0; y < tile.size; y += 32) {
        assert(patch(0, y + 12, tile.width) > patch(0, y, tile.width) + 15,
          'Lap joints should remain distinct when reduced to four pixels per board');
      }
    } else if (surface === 'deck') {
      const boards = Array.from({ length: 8 }, (_, row) => patch(0, row * 32 + 12, tile.width));
      assert(Math.max(...boards) - Math.min(...boards) > 30, 'Plank tones survive grain averaging');
    } else {
      assert(Math.abs(patch(22, 24, 64, 24) - patch(150, 24, 64, 24)) > 20,
        'Adjacent stone blocks remain distinct away from mortar');
    }
  }
  texture.dispose();
}
function find(node, match) {
  if (!React.isValidElement(node)) return;
  if (match(node)) return node.props;
  for (const child of React.Children.toArray(node.props.children)) {
    const props = find(child, match);
    if (props) return props;
  }
}

// Exercise actual callbacks with hooks and a CPU-only 2D drawing context.
let result;
const props = {
  doc,
  appearance: wall.appearance,
  textures: [],
  labels: wallFaceLabels(doc, wall),
  change: value => { result = value; },
};
try {
  mock.method(React, 'useState', initial => [initial, () => {}]);
  mock.method(React, 'useEffect', () => {});
  const controls = DesignFaceFinishes(props);
  find(controls, node => node.type === 'select').onChange({ target: { value: 'paint' } });
  assert.deepEqual(result.front, {
    color: '#84aadd',
    roughness: 0,
  });
  assert.deepEqual(result.back, appearance.back);
  find(controls, node => node.props.children === 'Swap').onClick();
  assert.deepEqual(result.back, appearance.front);
  assert.deepEqual(result.front, appearance.back);
  find(controls, node => node.props.children === 'Reset side').onClick();
  assert.equal(result.front, undefined);
  assert.equal(result.transparency, 15);
  result = undefined;
  const locked = DesignFaceFinishes({
    ...props,
    disabled: true,
  });
  find(locked, node => node.props.children === 'Swap').onClick();
  assert.equal(result, undefined);
  assert.deepEqual(doc, initial);

  let angle, factor;
  const context = {
    canvas: { width: 160 },
    clearRect() {},
    createPattern: () => ({}),
    save() {},
    translate() {},
    rotate: value => { angle = value; },
    scale: value => { factor = value; },
    fillRect() {},
    restore() {},
  };
  global.document = { createElement: () => ({ getContext: () => ({ putImageData() {} }) }) };
  global.ImageData = class {};
  mock.method(React, 'useRef', () => ({ current: { getContext: () => context } }));
  React.useEffect.mock.mockImplementation(effect => effect());
  DesignMaterialPreview({
    finish: appearance.front,
    label: 'Inside',
  });
  assert.equal(angle, Math.PI / 4);
  assert.equal(factor, 160 * .75 * 2 / 256);
} finally {
  mock.restoreAll();
  delete global.document;
  delete global.ImageData;
}
console.log('PASS Shared Dashboard and read-only Admin finishes, side edits, selected swatches, Project parsing, procedural samples and 2D preview transform. Offline React and canvas doubles.');
