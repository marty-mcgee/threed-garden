// Copy the live frame before the browser discards the WebGL drawing buffer.
// No changes to the renderer, camera, resolution or persistent Canvas.
async function copyScene(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const context = copy.getContext('2d');
  if (!context || !copy.width || !copy.height) throw Error('Scene is not ready.');
  if (canvas.getContext('2d')) {
    context.drawImage(canvas, 0, 0);
    return copy;
  }
  const { addAfterEffect } = await import('@react-three/fiber');
  signal.throwIfAborted();
  return new Promise<HTMLCanvasElement>((resolve, reject) => {
    const cleanup = () => {
      unsubscribe();
      window.clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      cleanup();
      reject(Error('Scene is not rendering. Wait for Design View to load and try again.'));
    };
    const timer = window.setTimeout(cancel, 5000);
    const unsubscribe = addAfterEffect(() => {
      cleanup();
      try {
        context.drawImage(canvas, 0, 0);
        resolve(copy);
      } catch (error) {
        reject(error);
      }
    });
    signal.addEventListener('abort', cancel, { once: true });
  });
}

export async function captureDesignView(signal: AbortSignal): Promise<Blob> {
  const workspace = document.querySelector<HTMLElement>('[data-testid="project-scene-workspace"]');
  const selector = 'canvas[data-project-scene]';
  const scene = workspace?.querySelector<HTMLCanvasElement>(selector);
  if (!workspace || !scene) throw Error('Wait for Design View to finish loading.');
  const { default: render } = await import('@/libraries/vendor/html2canvas-pro');
  // Let the Tools dropdown close before measuring and cloning.
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  signal.throwIfAborted();
  const bounds = workspace.getBoundingClientRect();
  const left = Math.max(0, bounds.left);
  const top = Math.max(0, bounds.top);
  const width = Math.floor(Math.min(innerWidth, bounds.right) - left);
  const height = Math.floor(Math.min(innerHeight, bounds.bottom) - top);
  if (width < 1 || height < 1 || !workspace.isConnected) throw Error('Design View is not visible.');
  const frame = await copyScene(scene, signal);
  const scale = Math.min(devicePixelRatio || 1, 1920 / Math.max(width, height), Math.sqrt(1600000 / (width * height)));
  const output = await render(workspace, {
    x: left - bounds.left,
    y: top - bounds.top,
    width,
    height,
    scale,
    signal,
    logging: false,
    useCORS: true,
    onclone: (_, clone) => {
      const target = clone.querySelector<HTMLCanvasElement>(selector);
      const context = target?.getContext('2d');
      if (!target || !context) throw Error('Scene image unavailable.');
      context.clearRect(0, 0, target.width, target.height);
      context.drawImage(frame, 0, 0, target.width, target.height);
    },
  });
  signal.throwIfAborted();
  const image = document.createElement('canvas');
  image.width = 1280;
  image.height = 720;
  const ctx = image.getContext('2d');
  if (!ctx || !output.width || !output.height) throw Error('Workspace image unavailable.');
  const fit = Math.min(image.width / output.width, image.height / output.height);
  const w = Math.round(output.width * fit);
  const h = Math.round(output.height * fit);
  if (w < image.width || h < image.height) {
    // Downsample for a soft edge fill even where Canvas filters are unavailable.
    const backdrop = document.createElement('canvas');
    backdrop.width = 16;
    backdrop.height = 9;
    const background = backdrop.getContext('2d');
    if (!background) throw Error('Workspace backdrop unavailable.');
    background.drawImage(output, 0, 0, 16, 9);
    ctx.drawImage(backdrop, 0, 0, image.width, image.height);
    ctx.fillStyle = 'rgba(9, 20, 35, 0.68)';
    ctx.fillRect(0, 0, image.width, image.height);
  }
  ctx.drawImage(output, Math.floor((image.width - w) / 2), Math.floor((image.height - h) / 2), w, h);
  return new Promise<Blob>((resolve, reject) => image.toBlob(
    blob => blob ? resolve(blob) : reject(Error('Could not encode the workspace image.')), 'image/jpeg', 0.92,
  ));
}
