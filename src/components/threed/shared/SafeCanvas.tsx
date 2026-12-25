'use client';

import { Canvas, useThree, type CanvasProps } from '@react-three/fiber/legacy';
import { Canvas as GPUCanvas, useFrame as useGPUFrame, useThree as useGPUThree, type CanvasProps as GPUCanvasProps } from '@react-three/fiber';
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { isRecursionFailure, renderFailsafe } from './render-failsafe';
import { SceneSurfaceViewport } from './SceneSurfaceViewport';

export function StoppedViewport({ children }: { children?: ReactNode }) {
  return <div role="alert" className="flex h-full min-h-32 w-full items-center justify-center bg-background/95 p-4 text-foreground">
    <div className="max-w-md text-sm">
      <p className="font-semibold">3D rendering stopped for safety</p>
      <p className="mt-2">A rendering failure occurred. Save any available Project edits before reloading. Close other 3D tabs or previews first. Rendering will not restart automatically.</p>
      {children}
    </div>
  </div>;
}

class RenderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) {
    console.error('[ThreeD rendering fail-safe]', error);
    renderFailsafe.trip('render-error');
  }
  render() { return this.state.failed ? <StoppedViewport /> : this.props.children; }
}

function RenderGuard() {
  const renderer = useThree(state => state.renderer);
  const setFrameloop = useThree(state => state.setFrameloop);
  useEffect(() => {
    const unregister = renderFailsafe.register(() => setFrameloop('never'));
    const lost = (event: Event) => {
      event.preventDefault();
      renderFailsafe.trip('webgl-context-lost');
    };
    renderer.domElement.addEventListener('webglcontextlost', lost);
    return () => {
      unregister();
      renderer.domElement.removeEventListener('webglcontextlost', lost);
    };
  }, [renderer, setFrameloop]);
  return null;
}

const serverSnapshot = () => null;

export function useRenderFailure() {
  return useSyncExternalStore(renderFailsafe.subscribe, renderFailsafe.getSnapshot, serverSnapshot);
}

/** Retains the caller's Canvas children, context and callbacks during normal use. */
function CanvasBoundary({ children }: { children: ReactNode }) {
  const failure = useRenderFailure();
  useEffect(() => {
    const error = (event: ErrorEvent) => {
      if (isRecursionFailure(event.error) || isRecursionFailure(event.message)) renderFailsafe.trip('recursion');
    };
    const rejection = (event: PromiseRejectionEvent) => {
      if (isRecursionFailure(event.reason)) renderFailsafe.trip('recursion');
    };
    window.addEventListener('error', error);
    window.addEventListener('unhandledrejection', rejection);
    return () => {
      window.removeEventListener('error', error);
      window.removeEventListener('unhandledrejection', rejection);
    };
  }, []);
  if (failure) return <StoppedViewport />;
  return <RenderBoundary>{children}</RenderBoundary>;
}

export function SafeCanvas({ children, ...props }: CanvasProps) {
  return <CanvasBoundary><Canvas {...props}><RenderGuard />{children}</Canvas></CanvasBoundary>;
}

type SceneGraphicsBackend = 'webgpu' | 'webgl2';

type SceneGraphicsSample = {
  bytes: number | null;
  textures: number;
  geometries: number;
  width: number;
  height: number;
};

function SceneGraphicsSampler({ onSample }: { onSample: (sample: SceneGraphicsSample) => void }) {
  const renderer = useGPUThree(state => state.renderer);
  useEffect(() => {
    const sample = () => {
      const memory = renderer.info.memory;
      const canvas = renderer.domElement;
      onSample({
        bytes: Number.isFinite(memory.total) && memory.total >= 0 ? memory.total : null,
        textures: memory.textures,
        geometries: memory.geometries,
        width: canvas.width,
        height: canvas.height,
      });
    };
    const interval = window.setInterval(sample, 1000);
    sample();
    return () => window.clearInterval(interval);
  }, [renderer, onSample]);
  return null;
}

type GraphicsUsageRenderer = (metrics: ReactNode) => ReactNode;

function SceneGraphicsUsage({ sample, render }: { sample: SceneGraphicsSample; render?: GraphicsUsageRenderer }) {
  const metrics = (
    <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 tabular-nums">
      <dt>Tracked Graphics Memory</dt><dd>{sample.bytes === null ? 'Unavailable' : `${(sample.bytes / (1024 * 1024)).toFixed(1)} MiB`}</dd>
      <dt>Textures / Geometries</dt><dd>{sample.textures} / {sample.geometries}</dd>
      <dt>Canvas Buffer</dt><dd>{sample.width} × {sample.height} px</dd>
    </dl>
  );
  if (render) return render(metrics);
  return (
    <section data-scene-hover-obstacle aria-label="Scene Graphics Usage"
      className="pointer-events-none absolute bottom-10 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded border border-white/15 bg-slate-950/90 px-2 py-1.5 text-xs text-white">
      <h2 className="font-medium">Scene Graphics Usage</h2>
      {metrics}
    </section>
  );
}

// Fiber's measurement hook also applies the scroll debounce to ResizeObserver.
// Deliver the newly resized Scene frame promptly before the fade-in.
const sceneCanvasResize = { debounce: 0 };

function SceneRenderGuard({ onBackendChange, onFramePresented }: {
  onBackendChange: (backend: SceneGraphicsBackend | null) => void;
  onFramePresented: (width: number, height: number) => void;
}) {
  const renderer = useGPUThree(state => state.renderer);
  const setFrameloop = useGPUThree(state => state.setFrameloop);
  const presentedSize = useRef<{ width: number; height: number } | null>(null);

  // Keep the previous frame at its draw size while the workspace layout changes.
  // Publish the new CSS dimensions after Fiber's render phase.
  useGPUFrame(({ size }) => {
    if (size.width <= 0 || size.height <= 0) return;
    if (presentedSize.current?.width !== size.width || presentedSize.current.height !== size.height) {
      const { style } = renderer.domElement;
      style.setProperty('--threed-scene-frame-width', size.width + 'px');
      style.setProperty('--threed-scene-frame-height', size.height + 'px');
      presentedSize.current = { width: size.width, height: size.height };
    }
    onFramePresented(size.width, size.height);
  }, { phase: 'finish' });

  useEffect(() => {
    const canvas = renderer.domElement;
    const context = renderer.getContext();
    const backend = renderer.backend;
    let activeBackend: SceneGraphicsBackend | null = null;
    if (context != null) {
      if ('isWebGPUBackend' in backend && backend.isWebGPUBackend === true) activeBackend = 'webgpu';
      if ('isWebGLBackend' in backend && backend.isWebGLBackend === true) activeBackend = 'webgl2';
    }
    if (activeBackend) canvas.dataset.graphicsContext = activeBackend;
    onBackendChange(activeBackend);
    const unregister = renderFailsafe.register(() => setFrameloop('never'));
    const onLost = (event: Event) => {
      event.preventDefault();
      renderFailsafe.trip('webgl-context-lost');
    };
    const previousDeviceLost = renderer.onDeviceLost;
    renderer.onDeviceLost = info => {
      renderFailsafe.trip('graphics-device-lost');
      previousDeviceLost.call(renderer, info);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    return () => {
      unregister();
      canvas.removeEventListener('webglcontextlost', onLost);
      renderer.onDeviceLost = previousDeviceLost;
      delete canvas.dataset.graphicsContext;
      onBackendChange(null);
    };
  }, [renderer, setFrameloop, onBackendChange]);
  return null;
}

export function SceneCanvas({ children, showGraphicsBackend = false, showGraphicsUsage = false, renderGraphicsUsage, ...props }: GPUCanvasProps & {
  showGraphicsBackend?: boolean;
  showGraphicsUsage?: boolean;
  renderGraphicsUsage?: GraphicsUsageRenderer;
}) {
  const [graphicsBackend, setGraphicsBackend] = useState<SceneGraphicsBackend | null>(null);
  const [graphicsSample, setGraphicsSample] = useState<SceneGraphicsSample | null>(null);
  return (
    <CanvasBoundary>
      <SceneSurfaceViewport>
        {onFramePresented => (
          <GPUCanvas resize={sceneCanvasResize} {...props} data-threed-scene-canvas="">
            <SceneRenderGuard onBackendChange={setGraphicsBackend} onFramePresented={onFramePresented} />
            {showGraphicsUsage && <SceneGraphicsSampler onSample={setGraphicsSample} />}
            {children}
          </GPUCanvas>
        )}
      </SceneSurfaceViewport>
      {showGraphicsBackend && graphicsBackend && (
        <div data-scene-hover-obstacle role="status" aria-label="Active 3D graphics backend"
          className="pointer-events-none absolute bottom-3 left-3 z-10 rounded border border-white/15 bg-slate-950/75 px-2 py-1 text-xs text-white shadow-sm">
          {graphicsBackend === 'webgpu' ? 'WebGPU' : 'WebGL 2 fallback'}
        </div>
      )}
      {showGraphicsUsage && graphicsSample && <SceneGraphicsUsage sample={graphicsSample} render={renderGraphicsUsage} />}
    </CanvasBoundary>
  );
}
