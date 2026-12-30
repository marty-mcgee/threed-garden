'use client';

import { useLayoutEffect, useState } from 'react';
import { CanvasTexture, EquirectangularReflectionMapping, RepeatWrapping, SRGBColorSpace } from 'three';

// One repeatable panorama for the background, terrain edge and window glass.
// Integer frequencies keep the ridges continuous across the longitude seam.
export function createNaturalSky() {
  const canvas = document.createElement('canvas');
  const width = canvas.width = 2048;
  const height = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Natural sky requires a 2D canvas.');
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#23578d');
  gradient.addColorStop(.45, '#428bca');
  gradient.addColorStop(.48, '#7bb8e1');
  gradient.addColorStop(.505, '#f4e9d0');
  gradient.addColorStop(.56, '#899775');
  gradient.addColorStop(1, '#455035');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  let seed = 137;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let band = 0; band < 32; band++) {
    const start = random() * width;
    const y = 375 + random() * 125;
    for (let i = 0; i < 42; i++) {
      const x = (start + random() * 155) % width;
      const top = y - random() * 18;
      const radius = 10 + random() * 39;
      for (const cx of [x, x < width / 2 ? x + width : x - width]) {
        if (cx < -radius || cx > width + radius) continue;
        ctx.save();
        ctx.translate(cx, top);
        ctx.scale(1, .35);
        const cloud = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        cloud.addColorStop(0, 'rgba(255,251,239,.15)');
        cloud.addColorStop(1, 'rgba(255,251,239,0)');
        ctx.fillStyle = cloud;
        ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
        ctx.restore();
      }
    }
  }
  const ridges = [
    '#9aafb6',
    '#798f91',
    '#586f64',
    '#526341',
  ];
  ridges.forEach((color, layer) => {
    const base = 512 + layer * 19;
    const haze = ctx.createLinearGradient(0, base - 14, 0, base + 48);
    haze.addColorStop(0, color);
    haze.addColorStop(1, layer === 3 ? '#66724d' : '#bec5b2');
    ctx.fillStyle = haze;
    for (let x = 0; x < width; x++) {
      const a = x * Math.PI * 2 / width;
      const y = base + 10 * Math.sin(5 * a + layer) + 6 * Math.sin(11 * a - layer)
        + 3 * Math.sin(26 * a) + 1.4 * Math.sin(67 * a) + random() * 2;
      ctx.fillRect(x, y, 1, height - y);
      if (layer < 2 || random() < .35) continue;
      const h = (3 + random() ** 2 * 10) * (layer - 1);
      const broad = random() < .45;
      const shade = random() < .5 ? '26,56,46' : '168,176,102';
      for (let branch = 0; branch < h + 5; branch++) {
        const radius = broad ? Math.sqrt(branch * (h + 5 - branch)) * .53 : branch * .19;
        const spread = (.42 + random() * .92) * radius;
        const tint = 'rgba(' + shade + ',' + (.08 + random() * .22) + ')';
        const left = (x - spread + width) % width;
        const size = spread * 2 + 1;
        for (let start = left; start + size > 0; start -= width) {
          ctx.fillStyle = haze;
          ctx.fillRect(start, y - h + branch, size, 2);
          ctx.fillStyle = tint;
          ctx.fillRect(start, y - h + branch, size, 2);
        }
      }
      ctx.fillStyle = haze;
    }
  });
  const map = new CanvasTexture(canvas);
  map.mapping = EquirectangularReflectionMapping;
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  return map;
}

export function useNaturalSky(enabled: boolean) {
  const [sky, setSky] = useState<CanvasTexture | null>(null);
  useLayoutEffect(() => {
    if (!enabled) {
      setSky(null);
      return;
    }
    let map: CanvasTexture;
    try {
      map = createNaturalSky();
    } catch (error) {
      console.warn('Using the solid Scene background because Natural sky was unavailable.', error);
      setSky(null);
      return;
    }
    setSky(map);
    return () => map.dispose();
  }, [enabled]);
  return enabled ? sky : null;
}
