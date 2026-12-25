import { useEffect, useRef, useState } from 'react';
import { faceSurfaceFinishes, isFaceSurfaceTexture, type FaceFinish } from '@/libraries/services/threed/design/document';
import { createDesignSurfacePixels } from '@/libraries/services/threed/design/surface-pixels';

/** A small, unlit sample. Share the Scene's texels without allocating Three.js resources. */
export function DesignMaterialPreview({ finish, label, planDefault }: {
  finish: FaceFinish;
  label: string;
  planDefault?: boolean;
}) {
  const { color = '#ffffff', texture, scale = 1, rotation = 0, roughness } = finish;
  const preview = useRef<HTMLCanvasElement>(null);
  const [failedTexture, setFailedTexture] = useState<string>();
  const name = !texture ? 'Paint' : isFaceSurfaceTexture(texture) ? faceSurfaceFinishes[texture] : 'Library texture';

  useEffect(() => {
    const context = preview.current?.getContext('2d');
    if (!context || !texture) return;
    const size = context.canvas.width;
    context.clearRect(0, 0, size, size);
    function draw(tile: HTMLCanvasElement | HTMLImageElement, pixelsPerTile: number) {
      const pattern = context?.createPattern(tile, 'repeat');
      if (!context || !pattern) return;
      context.save();
      context.translate(size / 2, size / 2);
      context.rotate(-rotation * Math.PI / 180);
      const factor = (size * .75 * scale) / pixelsPerTile;
      context.scale(factor, factor);
      const span = size / factor;
      context.fillStyle = pattern;
      context.fillRect(-span, -span, span * 2, span * 2);
      context.restore();
    }
    if (isFaceSurfaceTexture(texture)) {
      const { pixels, width, size: height } = createDesignSurfacePixels(texture);
      const tile = document.createElement('canvas');
      tile.width = width;
      tile.height = height;
      const source = tile.getContext('2d');
      source?.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), width, height), 0, 0);
      draw(tile, 256);
      return;
    }
    // Only the validated, applied Library texture is needed. Never enumerate files in Admin.
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    image.onload = () => {
      draw(image, image.naturalWidth);
      setFailedTexture(undefined);
    };
    image.onerror = () => setFailedTexture(texture);
    image.src = texture;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [texture, rotation, scale]);

  return <figure className="flex min-w-0 items-center gap-2 rounded-md border bg-background/50 p-2" aria-label={label + ' material preview'}>
    <div className="relative isolate size-16 shrink-0 overflow-hidden rounded-md border" style={{ backgroundColor: color }} aria-hidden="true">
      {texture && <canvas ref={preview} width={160} height={160} className="size-full mix-blend-multiply" />}
      {roughness !== undefined && <span className="absolute inset-0 bg-linear-to-br from-transparent via-white to-transparent"
        style={{ opacity: (1 - roughness) * .5 }} />}
    </div>
    <figcaption className="min-w-0 space-y-0.5 text-xs">
      <div className="font-medium">{name}</div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="size-3 rounded-sm border" style={{ backgroundColor: color }} />
        {color}{planDefault && ' · Plan default'}
      </div>
      {texture && <div>{scale}× · {rotation}°</div>}
      <div className="text-muted-foreground">Roughness {roughness ?? 'Auto'}</div>
      {texture && failedTexture === texture && <div role="status">Texture preview unavailable.</div>}
    </figcaption>
  </figure>;
}
