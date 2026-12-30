import type { faceSurfaceFinishes } from './document';

/** Each 256 texels cover 1.2 metres. The neutral shading lets the material supply the paint color. */
export function createDesignSurfacePixels(surface: keyof typeof faceSurfaceFinishes) {
  const size = surface === 'patio' ? 512 : 256;
  const width = surface === 'deck' ? 768 : size;
  const courseHeight = 32;
  const shingleWidth = 64;
  const pixels = new Uint8Array(width * size * 4);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / courseHeight);
    const inCourse = y % courseHeight;
    // Spread the lap across a quarter of the board so mipmaps retain the
    // overlap without increasing the paint's 20-step tonal range.
    const lap = Math.min(1, Math.max(0, (inCourse - 6) / 5));
    for (let x = 0; x < width; x++) {
      let shade: number;
      if (surface === 'masonry') {
        // Four courses per 1.2 m, with staggered vertical joints and chipped edges.
        const course = Math.floor(y / 64);
        const offset = [0, 61, 12, 79][course];
        const seam = [108, 135, 148, 120][course];
        const u = (x + offset) % size;
        const v = y % 64;
        const edge = Math.min(u, size - u, Math.abs(u - seam), v, 64 - v)
          + .8 * Math.sin(.45 * x + .3 * y) + .6 * Math.cos(.22 * x - .15 * y);
        const grit = ((x * 17 + y * 47) ^ (x * y)) % 19;
        // Broad mineral bands survive minification. Change the grain at each joint.
        const block = course * 2 + Number(u >= seam);
        const stone = 173 + (block * 37) % 57;
        const strata = v + 5 * Math.sin(u * .055 + block) + u * (.06 - .02 * block);
        const veins = 10 * Math.sin(strata * .29) + 7 * Math.cos(u * .13 - strata * .19);
        const bevel = Math.max(0, 1 - edge / 7);
        shade = edge < 1.6 ? 83 + grit : stone + veins + grit - 82 * bevel;
      } else if (surface === 'wall') {
        const phase = 2 * Math.PI * x / size + row * 1.7;
        const grainLine = inCourse + 2.6 * Math.sin(phase) + 1.2 * Math.sin(3 * phase);
        const grain = 1.5 * Math.sin(2.3 * grainLine) + .5 * Math.sin(4.8 * grainLine + row);
        const face = 244 - (3 * row) % 4 + grain;
        shade = 225 + lap * (face - 225) - Math.max(0, inCourse - 20) * .3;
      } else if (surface === 'roof') {
        const across = (x + (row % 2) * shingleWidth / 2) % size;
        const column = Math.floor(across / shingleWidth);
        const grain = ((37 * x + 19 * y) ^ (x * y)) % 23;
        const face = 210 + ((row * 31 + column * 13 + row * column * 7) % 17) + grain;
        const joint = Math.min(inCourse, across % shingleWidth);
        shade = joint < 3 ? 142 + 25 * joint : face;
      } else if (surface === 'deck') {
        // Stagger end joints on 3.6 m boards. Bend grain around a small knot.
        const along = (x + row * 293) % width;
        const phase = 2 * Math.PI * along / width + 2.4 * row;
        const dx = (along - 180 - (row * 73) % 390) / 28;
        const dy = (inCourse - 15 - 4 * Math.sin(row)) / 5;
        const radius = dx * dx + dy * dy;
        const knot = Math.exp(-radius);
        const line = inCourse + 3 * Math.sin(phase) + Math.sin(5 * phase) + 5 * dy * knot;
        const grain = 10 * Math.sin(1.3 * line + row) + 5 * Math.sin(3.7 * line);
        const board = 201 + (31 * row + 5 * row * row) % 44;
        const streak = 8 * Math.sin(.46 * line + Math.cos(phase) + row);
        const edge = Math.min(inCourse, along);
        const bevel = 7 * Math.max(0, inCourse - 29);
        shade = edge < 3 ? 94 + 46 * edge : board + grain + streak + bevel - 70 * knot;
      } else {
        // 600 × 300 mm pavers in running bond, with recessed joints and a speckled face.
        const stoneWidth = 128, stoneHeight = 64;
        const course = Math.floor(y / stoneHeight);
        const across = (x + (course % 2) * stoneWidth / 2) % size;
        const column = Math.floor(across / stoneWidth);
        const u = across % stoneWidth, v = y % stoneHeight;
        const aggregate = ((x * 37 + y * 19) ^ (x * y)) % 19;
        const mottling = 4 * Math.sin(x * .25 + y * .12) + 3 * Math.cos(y * .19 - x * .08);
        const face = 194 + (17 * course + 29 * column + column * course) % 39 + aggregate + mottling;
        // Dark bedding between stones, with opposing chamfers on each paver.
        const joint = Math.min(u, v, stoneWidth - u, stoneHeight - v);
        const bevel = Math.min(u, v) < 5 ? 12 : -18;
        shade = joint < 2 ? 110 + aggregate : face + bevel * Math.max(0, (5 - joint) / 3);
      }
      const i = (y * width + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.min(255, Math.max(0, shade));
      pixels[i + 3] = 255;
    }
  }
  return {
    pixels,
    width,
    size,
  };
}
