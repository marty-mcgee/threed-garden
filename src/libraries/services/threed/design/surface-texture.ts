import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { designSurfaceFinishes } from './document';
import { createDesignSurfacePixels } from './surface-pixels';

export function createDesignSurfaceTexture(surface: keyof typeof designSurfaceFinishes | 'masonry'): DataTexture {
  const { pixels, width, size } = createDesignSurfacePixels(surface);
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
