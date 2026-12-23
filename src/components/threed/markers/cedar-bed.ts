import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute } from 'three';

export function usesCedarBed(shape?: string | null) {
  return shape === 'raised' || shape === 'rectangle' || shape === 'square';
}

/** Local Scene feet. The marker owns rotation and scale. Keep the entire soil plane plantable. */
export function cedarBedGeometry(width: number, length: number, height: number, soilColor: string) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const unit = new BoxGeometry();
  const corners = unit.getAttribute('position');
  const faces = unit.getIndex()!;
  let seed = 51;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function vertex(x: number, y: number, z: number, color: Color, light: number) {
    positions.push(x, y, z);
    colors.push(color.r * light, color.g * light, color.b * light);
  }
  function board(x: number, y: number, z: number, w: number, h: number, d: number, color: Color) {
    const start = positions.length / 3;
    for (let i = 0; i < corners.count; i++) {
      vertex(
        x + corners.getX(i) * w,
        y + corners.getY(i) * h,
        z + corners.getZ(i) * d,
        color,
        0.85 + random() * 0.25,
      );
    }
    for (let i = 0; i < faces.count; i++) indices.push(start + faces.getX(i));
  }

  // The fixed collider adds 0.05 ft on each side and 0.15 ft above the soil.
  const rim = 0.05;
  const courses = Math.min(12, Math.ceil(height / 0.5));
  const pitch = (height + 0.07) / courses;
  const cap = new Color('#cf9460');
  const cedar = new Color('#b97848');
  const joint = new Color('#76452e');
  const bolt = new Color('#493b32');
  for (const alongX of [true, false]) {
    const span = alongX ? width + 2 * rim : length;
    const edge = (alongX ? length : width) / 2;
    for (const sign of [-1, 1]) {
      function strip(x: number, y: number, offset: number, w: number, h: number, d: number, color: Color) {
        const center = sign * (edge + offset);
        if (alongX) board(x, y, center, w, h, d, color);
        else board(center, y, x, d, h, w, color);
      }
      strip(0, height + 0.11, rim / 2, span, 0.08, rim, cap);
      for (let i = 0; i < courses; i++) {
        const y = (i + 0.5) * pitch;
        const wood = cedar.clone().multiplyScalar(0.86 + random() * 0.22);
        strip(0, y - 0.005, 0.022, span, pitch - 0.01, 0.044, wood);
        strip(0, y + pitch / 2 - 0.005, 0.02, span, 0.01, 0.04, joint);
        const streaks = Math.min(40, Math.ceil(span * 5));
        for (let j = 0; j < streaks; j++) {
          const size = span * (0.04 + random() * 0.38);
          const grain = wood.clone().multiplyScalar(0.62 + random() * 0.68);
          const level = y + pitch * 0.8 * ((j + 0.5) / streaks - 0.5);
          strip((random() - 0.5) * (span - size), level, 0.045, size, 0.006, 0.002, grain);
        }
        if (span > 0.4) {
          for (const end of [-1, 1]) {
            for (const side of [-1, 1]) {
              strip(end * (span / 2 - 0.11), y + side * pitch * 0.25, 0.047, 0.031, 0.031, 0.006, bolt);
            }
          }
        }
      }
    }
  }
  const soil = new Color(soilColor);
  board(0, 0.005, 0, width, 0.01, length, soil);
  unit.dispose();

  // Shade the flat surface without moving the hit point or introducing extra colliders.
  const nx = Math.min(96, Math.ceil(width * 12));
  const nz = Math.min(96, Math.ceil(length * 12));
  const start = positions.length / 3;
  for (let z = 0; z <= nz; z++) {
    for (let x = 0; x <= nx; x++) {
      const border = !x || !z || x === nx || z === nz;
      vertex(width * (x / nx - 0.5), height, length * (z / nz - 0.5), soil, border ? 0.48 : 0.7 + random() * 0.6);
      if (x && z) {
        const i = start + z * (nx + 1) + x;
        indices.push(i - nx - 2, i - 1, i, i - nx - 2, i, i - nx - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
