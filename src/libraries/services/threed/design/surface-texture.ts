import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { designSurfaceFinishes } from './document';

/** Each 256 texels cover 1.2 metres. The neutral shading lets the material supply the paint color. */
export function createDesignSurfaceTexture(surface: keyof typeof designSurfaceFinishes | 'masonry'): DataTexture {
  const size = surface === 'patio' ? 512 : 256;
  const width = surface === 'deck' ? 768 : size;
  const courseHeight = 32;
  const shingleWidth = 64;
  const pixels = new Uint8Array(width * size * 4);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / courseHeight);
    const inCourse = y % courseHeight;
    for (let x = 0; x < width; x++) {
      let shade: number;
      if (surface === 'masonry') {
        // Four courses per 1.2 m, with staggered vertical joints and chipped edges.
        const course = Math.floor(y / 64);
        const offset = [0, 61, 12, 79][course];
        const seam = [108, 135, 148, 120][course];
        const u = (x + offset) % size;
        const edge = Math.min(u, size - u, Math.abs(u - seam), y % 64, 64 - y % 64)
          + .6 * Math.sin(.45 * x + .3 * y);
        const grit = ((x * 17 + y * 47) ^ (x * y)) % 19;
        const stone = 205 + (course * 13 + (u >= seam ? 17 : 0)) % 22;
        const veins = 6 * Math.sin(x * .14 + y * .2) + 4 * Math.cos(x * .32 - y * .09);
        shade = edge < 1.5 ? 98 + grit : edge < 3 ? 155 + grit : stone + veins + grit;
      } else if (surface === 'wall') {
        const phase = 2 * Math.PI * x / size + row * 1.7;
        const grainLine = inCourse + 2.6 * Math.sin(phase) + 1.2 * Math.sin(3 * phase);
        const grain = 2 * Math.sin(2.3 * grainLine) + Math.sin(4.8 * grainLine + row);
        const face = 242 - (3 * row) % 5 + grain;
        // Recessed board joints and a bevel rising into the face of each course.
        shade = inCourse < 2 ? 226 + inCourse * 7 : face - (inCourse - 2) / 15;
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
        const grain = 7 * Math.sin(1.3 * line + row) + 4 * Math.sin(3.7 * line);
        const board = 220 + (13 * row) % 22;
        const edge = Math.min(inCourse, along);
        shade = edge < 3 ? 113 + 41 * edge : board + grain - 50 * knot;
      } else {
        // 600 × 300 mm pavers in running bond, with recessed joints and a speckled face.
        const stoneWidth = 128, stoneHeight = 64;
        const course = Math.floor(y / stoneHeight);
        const across = (x + (course % 2) * stoneWidth / 2) % size;
        const column = Math.floor(across / stoneWidth);
        const u = across % stoneWidth, v = y % stoneHeight;
        const aggregate = ((x * 37 + y * 19) ^ (x * y)) % 19;
        const mottling = 4 * Math.sin(x * .25 + y * .12) + 3 * Math.cos(y * .19 - x * .08);
        const face = 209 + (17 * course + 11 * column + column * course) % 21 + aggregate + mottling;
        const joint = Math.min(u, v);
        shade = joint < 3 ? 167 + 21 * joint : face;
      }
      const i = (y * width + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = shade;
      pixels[i + 3] = 255;
    }
  }
  const texture = new DataTexture(pixels, width, size);
  texture.name = surface === 'masonry' ? 'Foundation stone' : designSurfaceFinishes[surface];
  texture.channel = 1;
  texture.repeat.set(256 / (width * 1.2), 256 / (size * 1.2));
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
