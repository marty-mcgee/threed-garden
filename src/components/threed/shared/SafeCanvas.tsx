'use client';

import { Canvas, useThree, type CanvasProps } from '@react-three/fiber/legacy';
import { Canvas as GPUCanvas, useThree as useGPUThree, type CanvasProps as GPUCanvasProps } from '@react-three/fiber';
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { isRecursionFailure, renderFailsafe } from './render-failsafe';

export function StoppedViewport() {
  return <div role="alert" className="flex h-full min-h-32 w-full items-center justify-center bg-background/95 p-4 text-foreground">
    <div className="max-w-md text-sm">
      <p className="font-semibold">3D rendering stopped for safety</p>
      <p className="mt-2">A rendering failure occurred. Save any available Project edits before reloading. Close other 3D tabs or previews first. Rendering will not restart automatically.</p>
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

function SceneRenderGuard({ onBackendChange }: {
  onBackendChange: (backend: SceneGraphicsBackend | null) => void;
}) {
  const renderer = useGPUThree(state => state.renderer);
  const setFrameloop = useGPUThree(state => state.setFrameloop);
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

export function SceneCanvas({ children, showGraphicsBackend = false, ...props }: GPUCanvasProps & {
  showGraphicsBackend?: boolean;
}) {
  const [graphicsBackend, setGraphicsBackend] = useState<SceneGraphicsBackend | null>(null);
  return (
    <CanvasBoundary>
      <GPUCanvas {...props}><SceneRenderGuard onBackendChange={setGraphicsBackend} />{children}</GPUCanvas>
      {showGraphicsBackend && graphicsBackend && (
        <div role="status" aria-label="Active 3D graphics backend"
          className="pointer-events-none absolute bottom-3 left-3 z-10 rounded border border-white/15 bg-slate-950/75 px-2 py-1 text-xs text-white shadow-sm">
          {graphicsBackend === 'webgpu' ? 'WebGPU' : 'WebGL 2 fallback'}
        </div>
      )}
    </CanvasBoundary>
  );
}
