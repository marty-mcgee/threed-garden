'use client';

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ProjectViewMode } from '@/libraries/services/threed/markers/project-view-state-core';

const fadeOutMs = 100;
const fadeInMs = 150;
const resizeQuietMs = 60;
const frameWaitMs = 1200;

type ViewportSize = { width: number; height: number };
type ModeTransition = { animation: Animation; phase: 'out' | 'waiting' | 'in'; target: ProjectViewMode };
type ResizeTransition = { animation: Animation; phase: 'out' | 'waiting' | 'in' };

type SceneSurfaceMode = {
  mode: ProjectViewMode;
  modeFadeActive: () => boolean;
  onModeFramePresented: (mode: ProjectViewMode) => void;
};

export const SceneSurfaceModeContext = createContext<SceneSurfaceMode | null>(null);

function motionReduced() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function fade(element: HTMLElement, to: number, previous?: Animation) {
  const from = Number(getComputedStyle(element).opacity);
  previous?.cancel();
  return element.animate({ opacity: [from, to] }, {
    duration: to === 0 ? fadeOutMs : fadeInMs,
    easing: to === 0 ? 'ease-in' : 'ease-out',
    fill: 'forwards',
  });
}

export function useSceneSurfaceMode(initialMode: ProjectViewMode) {
  const [requested, setViewMode] = useState(initialMode);
  const [viewMode, setVisibleMode] = useState(initialMode);
  const surface = useRef<HTMLDivElement>(null);
  const transition = useRef<ModeTransition | null>(null);

  const showMode = useCallback((mode: ProjectViewMode, fromCancelledSwitch = false) => {
    const pending = transition.current;
    if (!surface.current || !pending || pending.target !== mode
      || (pending.phase !== 'waiting' && !fromCancelledSwitch)) return;
    const animation = fade(surface.current, 1, pending.animation);
    transition.current = { animation, phase: 'in', target: mode };
    animation.onfinish = () => {
      if (transition.current?.animation !== animation) return;
      animation.cancel();
      transition.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const pending = transition.current;
    if (viewMode === requested) {
      if (pending?.phase === 'out') {
        pending.target = viewMode;
        showMode(viewMode, true);
      }
      return;
    }
    const element = surface.current;
    if (!element || motionReduced()) {
      pending?.animation.cancel();
      transition.current = null;
      setVisibleMode(requested);
      return;
    }
    if (pending?.phase === 'waiting') {
      pending.target = requested;
      setVisibleMode(requested);
      return;
    }

    const animation = fade(element, 0, pending?.animation);
    transition.current = { animation, phase: 'out', target: requested };
    animation.onfinish = () => {
      const current = transition.current;
      if (current?.animation !== animation) return;
      current.phase = 'waiting';
      setVisibleMode(current.target);
    };
  }, [requested, showMode, viewMode]);

  useLayoutEffect(() => {
    if (transition.current?.phase !== 'waiting' || transition.current.target !== viewMode) return;
    // The map already owns its resize observation. Also release the fade if a
    // failed or parked Scene never reports a frame so its status stays visible.
    if (viewMode === '2d') {
      let nextFrame = requestAnimationFrame(() => {
        nextFrame = requestAnimationFrame(() => showMode(viewMode));
      });
      return () => cancelAnimationFrame(nextFrame);
    }
    const fallback = window.setTimeout(() => showMode(viewMode), frameWaitMs);
    return () => window.clearTimeout(fallback);
  }, [showMode, viewMode]);

  useLayoutEffect(() => () => {
    transition.current?.animation.cancel();
    transition.current = null;
  }, []);

  const presentation = useMemo<SceneSurfaceMode>(() => ({
    mode: viewMode,
    modeFadeActive: () => transition.current !== null,
    onModeFramePresented: showMode,
  }), [showMode, viewMode]);
  return { viewMode, setViewMode, surface, presentation };
}

function hasAspectChange(previous: ViewportSize, next: ViewportSize) {
  // Allow for integer or subpixel rounding on proportional resizes.
  return Math.abs(previous.width * next.height / previous.height - next.width) > 1;
}

export function SceneSurfaceViewport({ children }: {
  children: (onFramePresented: (width: number, height: number) => void) => ReactNode;
}) {
  const presentation = useContext(SceneSurfaceModeContext);
  const host = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const hostSize = useRef<ViewportSize | null>(null);
  const transition = useRef<ResizeTransition | null>(null);
  const quietTimer = useRef<number | undefined>(undefined);

  const onFramePresented = useCallback((width: number, height: number) => {
    const pending = transition.current;
    const modeFade = presentation?.modeFadeActive();
    if (!modeFade && pending?.phase !== 'waiting') return;
    const size = host.current?.getBoundingClientRect();
    const surface = viewport.current;
    if (!surface || !size || Math.abs(width - size.width) > 1 || Math.abs(height - size.height) > 1) return;
    if (pending?.phase === 'waiting' && surface.style.width === '') {
      const animation = fade(surface, 1, pending.animation);
      transition.current = { animation, phase: 'in' };
      animation.onfinish = () => {
        if (transition.current?.animation !== animation) return;
        animation.cancel();
        transition.current = null;
      };
    }
    if (presentation) presentation.onModeFramePresented(presentation.mode);
  }, [presentation]);

  useLayoutEffect(() => {
    const element = host.current;
    const surface = viewport.current;
    if (!element || !surface) return;
    const reset = () => {
      window.clearTimeout(quietTimer.current);
      transition.current?.animation.cancel();
      transition.current = null;
      surface.style.removeProperty('width');
      surface.style.removeProperty('height');
    };
    const applySizeWhenQuiet = () => {
      window.clearTimeout(quietTimer.current);
      quietTimer.current = window.setTimeout(() => {
        if (transition.current?.phase !== 'waiting') return;
        surface.style.removeProperty('width');
        surface.style.removeProperty('height');
      }, resizeQuietMs);
    };
    const measure = new ResizeObserver(([entry]) => {
      const previous = hostSize.current;
      const size = entry.contentRect;
      hostSize.current = size;
      if (!size.width || !size.height || presentation?.modeFadeActive() || motionReduced()) {
        reset();
        return;
      }
      const pending = transition.current;
      if (pending?.phase === 'out') return;
      if (pending?.phase === 'waiting') {
        applySizeWhenQuiet();
        return;
      }
      if (!previous?.width || !previous.height || !hasAspectChange(previous, size)) return;

      // Preserve the last viewport while it fades. Resize only after hiding it.
      surface.style.width = previous.width + 'px';
      surface.style.height = previous.height + 'px';
      const animation = fade(surface, 0, pending?.animation);
      transition.current = { animation, phase: 'out' };
      animation.onfinish = () => {
        if (transition.current?.animation !== animation) return;
        transition.current.phase = 'waiting';
        applySizeWhenQuiet();
      };
    });
    hostSize.current = element.getBoundingClientRect();
    measure.observe(element);
    return () => {
      measure.disconnect();
      reset();
    };
  }, [presentation]);

  return <div ref={host} className="relative h-full w-full overflow-hidden" data-threed-scene-viewport="">
    <div ref={viewport} className="absolute left-0 top-0 h-full w-full">{children(onFramePresented)}</div>
  </div>;
}
