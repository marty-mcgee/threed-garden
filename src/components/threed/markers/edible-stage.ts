import { Box3, BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, SphereGeometry, Vector3 } from 'three';

// Only the original Naturalistic exports have this layout. Check the GLB node
// and index stream so replacing a File or assigning a custom Model opts out.
const layouts = new Map<string, number>([
  ['orchard-apple', 3372970702],
  ['golden-pear', 823859809],
  ['garden-tomato', 2738745732],
  ['bell-pepper', 938221062],
  ['strawberry', 2223219007],
  ['sweet-basil', 669422415],
  ['rosemary', 1680613029],
  ['garden-sage', 2720194449],
  ['lemon-tree', 3319734351],
  ['orange-tree', 1986769621],
  ['grapevine', 2894080829],
  ['blueberry-bush', 1683144420],
]);

interface Part {
  start: number;
  end: number;
  faces: number;
}

const partsByGeometry = new WeakMap<BufferGeometry, { signature: number; parts: Part[] }>();

// The exporter appends independent indexed primitives consecutively. A cut
// is safe only after the last triangle using every vertex seen so far.
function readParts(geometry: BufferGeometry, signature: number) {
  const index = geometry.index!;
  const positions = geometry.getAttribute('position');
  const last = new Uint32Array(positions.count);
  let actual = 0;
  for (let i = 0; i < index.count; i++) {
    const v = index.getX(i);
    last[v] = i;
    actual = (Math.imul(actual, 31) + v) >>> 0;
  }
  if (actual !== signature) return;
  const parts: Part[] = [];
  let start = 0;
  let end = 0;
  for (let i = 0; i < index.count; i++) {
    end = Math.max(end, last[index.getX(i)]);
    if (i === end && i % 3 === 2) {
      parts.push({
        start,
        end: i + 1,
        faces: (i + 1 - start) / 3,
      });
      start = i + 1;
    }
  }
  return parts;
}

function stageMesh(source: BufferGeometry, parts: Part[], name: string, stage: string) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  function point(p: Vector3, color: Color) {
    positions.push(p.x, p.y, p.z);
    colors.push(color.r, color.g, color.b);
    return positions.length / 3 - 1;
  }

  function oval(center: Vector3, width: number, height: number, shade: number) {
    const color = new Color(shade);
    const top = point(center.clone().setY(center.y + height), color);
    const bottom = point(center.clone().setY(center.y - height), color.clone().multiplyScalar(0.55));
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const edge = point(center.clone().add(new Vector3(Math.cos(angle) * width, 0, Math.sin(angle) * width)), color);
      const next = top + 2 + (i + 1) % 8;
      indices.push(top, next, edge, bottom, edge, next);
    }
  }

  function petal(base: Vector3, angle: number, size: number, width: number, lift: number, shade: number) {
    const color = new Color(shade);
    const along = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new Vector3(-along.z, 0, along.x).multiplyScalar(width);
    const mid = base.clone().addScaledVector(along, size * 0.56).setY(base.y + lift * 0.7);
    const n = point(base, color.clone().multiplyScalar(0.65));
    point(mid.clone().add(side), color);
    point(mid.clone().setY(mid.y + width * 0.32), color.clone().multiplyScalar(1.2));
    point(mid.clone().sub(side), color);
    point(base.clone().addScaledVector(along, size).setY(base.y + lift), color);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 1, n + 4, n + 2, n + 2, n + 4, n + 3);
  }

  function blossom(base: Vector3, size: number) {
    const shade = name === 'garden-tomato' ? 0xffce24
      : name === 'orchard-apple' ? 0xffdae3
      : name === 'garden-sage' ? 0xb491ef
      : name === 'grapevine' ? 0xc3d96c : 0xfff9e7;
    for (let i = 0; i < 5; i++) petal(base, i * Math.PI * 0.4, size, size * 0.47, size * 0.4, shade);
    oval(base, size * 0.23, size * 0.28, 0xf8ad22);
  }

  const pos = source.getAttribute('position');
  const rgb = source.getAttribute('color');
  const index = source.index!;
  const herb = name === 'sweet-basil' || name === 'garden-sage';
  const deciduous = ['orchard-apple', 'golden-pear', 'grapevine', 'blueberry-bush'].includes(name);
  if (stage === 'seed') {
    const seed = new SphereGeometry(1, 16, 10);
    const skin = new Color(0xb68145);
    const vertex = new Vector3();
    for (let i = 0; i < seed.attributes.position.count; i++) {
      vertex.fromBufferAttribute(seed.attributes.position, i);
      const taper = 1 - vertex.x * 0.26;
      const shade = vertex.y > 0 && Math.abs(vertex.z) < 0.08 ? 0.54 : 1 + 0.2 * vertex.y;
      // Keep the seed above the marker's minimum 0.025 ft collider half-height.
      vertex.multiply(new Vector3(0.135, 0.073 * taper, 0.09 * taper));
      point(vertex, skin.clone().multiplyScalar(shade));
    }
    indices.push(...seed.index!.array);
    seed.dispose();
  } else if (stage === 'seedling') {
    const height = name === 'strawberry' ? 0.17 : 0.29;
    const stem = (t: number) => new Vector3(0.018 * Math.sin(t * Math.PI), t * height, 0);
    const green = new Color(0x739e42);
    for (let ring = 0; ring <= 6; ring++) {
      const radius = 0.012 - ring * 0.001;
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const p = stem(ring / 6).add(new Vector3(radius * Math.cos(angle), 0, radius * Math.sin(angle)));
        const n = point(p, green);
        const next = 8 * ring + (i + 1) % 8;
        if (ring) indices.push(n - 8, n, next, n - 8, next, next - 8);
      }
    }
    // Cotyledons below the first pair of true leaves. Fold each blade along its midrib.
    for (let i = 0; i < 4; i++) {
      const size = i < 2 ? 0.18 : 0.12;
      const angle = i * Math.PI + (i < 2 ? 0.3 : 1.87);
      const blade = new Color(i < 2 ? 0x71ab3d : 0x93c94a);
      const width = name === 'rosemary' ? 0.12 : i < 2 ? 0.29 : 0.4;
      for (let j = 0; j <= 10; j++) {
        const t = j / 10;
        const arch = Math.sin(t * Math.PI);
        const w = size * width * (0.01 + arch ** 0.62);
        const side = new Vector3(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(w);
        const y = (i < 2 ? 0.036 : 0.091) * t + 0.033 * arch;
        const p = stem(i < 2 ? 2 / 3 : 1).add(new Vector3(size * t * Math.cos(angle), y, size * t * Math.sin(angle)));
        const n = point(p.clone().add(side), blade);
        point(p.clone().setY(p.y + w * 0.24), blade.clone().multiplyScalar(1.3));
        point(p.clone().sub(side), blade.clone().multiplyScalar(0.87));
        if (j) indices.push(n - 3, n, n + 1, n - 3, n + 1, n - 2, n - 2, n + 1, n + 2, n - 2, n + 2, n - 1);
      }
    }
  } else {
    const remap = new Uint32Array(pos.count);
    const box = new Box3();
    const p = new Vector3();
    const color = new Color();
    const dry = new Color(0x755b36);
    const anchor = new Vector3();
    let skipThrough = -1;
    for (let j = 0; j < parts.length; j++) {
      if (j <= skipThrough) continue;
      const part = parts[j];
      // Original berries and orchard fruit use icospheres at detail 0, 1 or 2.
      const fruit = part.faces === 20 || part.faces === 80 || part.faces === 180;
      const leaf = part.faces === 4 || part.faces === 28;
      if (fruit) {
        // Calyx leaves and blueberry crowns immediately follow their fruit.
        if (part.faces === 180) skipThrough = j + 6;
        if (name === 'blueberry-bush') skipThrough = j + 1;
        if (stage !== 'flowering' && stage !== 'fruiting') continue;
        box.makeEmpty();
        for (let k = part.start; k < part.end; k++) box.expandByPoint(p.fromBufferAttribute(pos, index.getX(k)));
        box.getCenter(anchor);
        if (name === 'strawberry') anchor.y = box.max.y;
        if (stage === 'flowering') {
          blossom(anchor, (box.max.x - box.min.x) * 0.55);
          continue;
        }
      }
      // Baked flowers are five four-face petals followed by an eight-face center.
      if ((name === 'rosemary' || name === 'strawberry') && stage !== 'flowering') {
        if (parts[j + 5]?.faces === 8 && leaf) {
          skipThrough = j + 5;
          continue;
        }
      }
      if (stage === 'dormant' && leaf && deciduous) continue;
      if (herb && part.faces === 10 && (stage === 'flowering' || stage === 'fruiting')) {
        const tip = new Vector3().fromBufferAttribute(pos, index.getX(part.start) + 1);
        if (stage === 'flowering') blossom(tip, 0.032);
        else oval(tip, 0.012, 0.021, 0x99773c);
      }
      for (let k = part.start; k < part.end; k++) {
        const v = index.getX(k);
        if (!remap[v]) {
          p.fromBufferAttribute(pos, v);
          color.fromBufferAttribute(rgb, v);
          if (fruit) {
            p.lerp(anchor, 0.37);
            color.setHex(0x93b943).multiplyScalar(0.85 + 0.15 * Math.sin(v));
          } else if (stage === 'dormant') {
            color.lerp(dry, 0.52).multiplyScalar(0.72);
          }
          remap[v] = point(p, color) + 1;
        }
        indices.push(remap[v] - 1);
      }
    }
  }
  const result = new BufferGeometry();
  result.setAttribute('position', new Float32BufferAttribute(positions, 3));
  result.setAttribute('color', new Float32BufferAttribute(colors, 3));
  result.setIndex(indices);
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.translate(0, -result.boundingBox!.min.y, 0);
  return result;
}

/** Keep the loader's grounded transforms and materials. Only the new geometry is owned here. */
export function edibleStageModel(source: Group, stage: string) {
  if (!['seed', 'seedling', 'vegetative', 'flowering', 'fruiting', 'dormant'].includes(stage)) return;
  const mesh = source.children[0] as Mesh;
  if (source.children.length !== 1 || !mesh.isMesh) return;
  const signature = layouts.get(mesh.name);
  const geometry = mesh.geometry;
  if (!signature || !geometry.index || !geometry.hasAttribute('color') || !geometry.hasAttribute('position')) return;
  const cached = partsByGeometry.get(geometry);
  const parts = cached?.signature === signature ? cached.parts : readParts(geometry, signature);
  if (!parts) return;
  if (!cached) partsByGeometry.set(geometry, { signature, parts });
  const model = source.clone();
  const replacement = stageMesh(geometry, parts, mesh.name, stage);
  (model.children[0] as Mesh).geometry = replacement;
  return {
    model,
    geometry: replacement,
  };
}
