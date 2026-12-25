'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from 'react';
import type { ProjectOverlayPositions } from '@/libraries/services/threed/markers/project-view-state-core';

export const ProjectOverlayLayoutContext = createContext<{
  positions: ProjectOverlayPositions;
  canEditProject?: boolean;
  projectKey?: string;
  resetAll?: () => void;
  move: (id: keyof ProjectOverlayPositions, position: ProjectOverlayPositions[keyof ProjectOverlayPositions]) => void;
} | null>(null);

// Leave some vertical travel even when the form would fill the pane. The body
// scrolls in the remaining space and the header and footer stay accessible.
function panelReserve(available: number) {
  return Math.min(available, Math.max(144, Math.floor(available * 0.75)));
}

/** Positions are fractions of available travel, independent of screen resolution. */
export function useProjectOverlayPosition(id: keyof ProjectOverlayPositions) {
  const layout = useContext(ProjectOverlayLayoutContext);
  const ref = useRef<HTMLElement | null>(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0, top: 40, bottom: 0 });
  const drag = useRef<{ pointer: number; x: number; y: number; left: number; top: number } | null>(null);
  const position = layout?.positions[id];
  const growsDown = id === 'scenarios' || id === 'sensors';
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    // The renderer keeps a 300 px minimum even when the split pane is shorter.
    const pane = id === 'compass'
      ? element.parentElement?.parentElement
      : element.closest?.('[data-threed-presentation-phase]')?.parentElement;
    const measure = () => {
      const parent = element.offsetParent;
      if (!(parent instanceof HTMLElement)) return;
      const box = parent.getBoundingClientRect();
      const width = Math.max(0, Math.min(parent.clientWidth, window.innerWidth - box.left) - element.offsetWidth);
      const paneBottom = pane?.getBoundingClientRect().bottom ?? window.innerHeight;
      const bottom = Math.max(0, Math.min(parent.clientHeight, Math.min(window.innerHeight, paneBottom) - box.top) - 8);
      // Scene and Dashboard panels have different containing blocks. Reserve
      // only the toolbar's actual overlap, rather than adding another fixed gap.
      const toolbar = document.querySelector('.threed-project-toolbar');
      const top = Math.max(0, (toolbar?.getBoundingClientRect().bottom ?? box.top) - box.top);
      const available = Math.max(0, bottom - top);
      // Live Scenarios and Sensors have a stable anchor as their content grows.
      // The Compass always requires its full diameter.
      const reserved = id === 'compass' ? element.offsetHeight
        : growsDown ? Math.min(144, available)
        : Math.min(element.offsetHeight, panelReserve(available));
      const height = Math.max(0, bottom - reserved);
      setBounds(current => current.width === width && current.height === height && current.top === top && current.bottom === bottom ? current : { width, height, top, bottom });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (pane) observer.observe(pane);
    if (element.offsetParent instanceof HTMLElement) observer.observe(element.offsetParent);
    const toolbar = document.querySelector('.threed-project-toolbar');
    if (toolbar) observer.observe(toolbar);
    window.addEventListener('resize', measure);
    measure();
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  });
  const panelTop = bounds.top + (position?.y ?? 0) * Math.max(0, bounds.height - bounds.top);
  // A short panel may grow again after a resize or new content arrives.
  const maxHeight = Math.max(bounds.bottom - panelTop, growsDown ? 0 : panelReserve(Math.max(0, bounds.bottom - bounds.top)));
  const move = (left: number, top: number) => layout?.move(id, {
    x: bounds.width ? Math.max(0, Math.min(1, left / bounds.width)) : position?.x ?? 0,
    y: bounds.height > bounds.top ? Math.max(0, Math.min(1, (top - bounds.top) / (bounds.height - bounds.top))) : position?.y ?? 0,
  });
  const origin = () => {
    const element = ref.current;
    const parent = element?.offsetParent;
    if (!element || !(parent instanceof HTMLElement)) return null;
    const box = element.getBoundingClientRect(), parentBox = parent.getBoundingClientRect();
    return { left: box.left - parentBox.left, top: box.top - parentBox.top };
  };
  const endDrag = (event: PointerEvent<HTMLElement>) => {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return {
    id,
    ref,
    bounds,
    position,
    projectKey: layout?.projectKey,
    reset: () => layout?.move(id, undefined),
    // Tailwind 4 centering uses the independent translate property; clearing
    // transform alone still leaves the panel shifted by half its own width.
    style: position ? {
      left: position.x * bounds.width,
      top: panelTop,
      right: 'auto',
      bottom: 'auto',
      maxHeight: bounds.bottom ? maxHeight : undefined,
      transform: 'none',
      translate: 'none',
    } : undefined,
    handle: {
      role: 'button' as const, tabIndex: 0, 'aria-label': `Move ${id === 'tour' ? 'Project Tour' : id} panel`,
      title: 'Drag or use the arrow keys to move. ' + (layout?.canEditProject === false ? 'Movement is temporary in this view.' : 'Save Project to keep this position.'),
      className: 'cursor-grab touch-none select-none active:cursor-grabbing',
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (!layout || drag.current || event.button !== 0 || (event.target as HTMLElement).closest('a,button,input,select,textarea,summary,[data-overlay-control]')) return;
        const start = origin(); if (!start) return;
        event.preventDefault(); event.stopPropagation();
        event.currentTarget.focus?.({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, ...start };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const start = drag.current; if (!start || start.pointer !== event.pointerId) return;
        event.stopPropagation(); move(start.left + event.clientX - start.x, start.top + event.clientY - start.y);
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onLostPointerCapture: endDrag,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        const start = origin(); if (!start) return;
        event.preventDefault(); event.stopPropagation();
        move(start.left + (event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0), start.top + (event.key === 'ArrowUp' ? -16 : event.key === 'ArrowDown' ? 16 : 0));
      },
    },
  };
}
