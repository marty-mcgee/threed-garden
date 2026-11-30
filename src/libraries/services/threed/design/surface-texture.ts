import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { designSurfaceFinishes } from './document';

/** One tile covers 1.2 metres. The neutral shading lets the material supply the paint color. */
export function createDesignSurfaceTexture(surface: keyof typeof designSurfaceFinishes): DataTexture {
  const size = 128;
  const courseHeight = 16;
  const shingleWidth = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / courseHeight);
    const inCourse = y % courseHeight;
    for (let x = 0; x < size; x++) {
      let shade: number;
      if (surface === 'wall') {
        // A shadow below each lap and a narrow highlight along the board edge.
        shade = inCourse === 0 ? 200 : inCourse === 1 ? 226 : 255 - Math.floor(inCourse / 3);
      } else if (surface === 'roof') {
        const across = (x + (row % 2) * shingleWidth / 2) % size;
        const column = Math.floor(across / shingleWidth);
        const grain = (13 * x + 17 * y + 7 * (x ^ y)) % 9;
        const face = 237 + (7 * row + 11 * column) % 10 + grain;
        shade = inCourse < 2 ? 189 + 15 * inCourse : across % shingleWidth === 0 ? 202 : face;
      } else if (surface === 'deck') {
        // Long boards with 150 mm spacing. Periodic grain meets at the tile's ends.
        const phase = 2 * Math.PI * x / size + 2.4 * row;
        const grainLine = inCourse + .95 * Math.sin(phase) + .35 * Math.sin(2 * phase);
        const grain = Math.round(4 * Math.sin(2.1 * grainLine + row) + 2 * Math.sin(4.7 * grainLine));
        const board = 240 + (5 * row) % 9;
        shade = inCourse === 0 ? 178 : inCourse === 1 ? 221 : board + grain;
      } else {
        // 600 × 300 mm pavers in running bond, with recessed joints and a speckled face.
        const stoneWidth = 64, stoneHeight = 32;
        const course = Math.floor(y / stoneHeight);
        const across = (x + (course % 2) * stoneWidth / 2) % size;
        const column = Math.floor(across / stoneWidth);
        const u = across % stoneWidth, v = y % stoneHeight;
        const aggregate = ((x * 37 + y * 19) ^ (x * y)) % 11;
        const face = 232 + (7 * course + 5 * column) % 12 + aggregate;
        if (u === 0 || v === 0) shade = 181;
        else if (u === 1 || v === 1) shade = 217;
        else shade = face;
      }
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = shade;
      pixels[i + 3] = 255;
    }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.name = designSurfaceFinishes[surface];
  texture.channel = 1;
  texture.repeat.set(1 / 1.2, 1 / 1.2);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
