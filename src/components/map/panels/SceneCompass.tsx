'use client';

import { useLayoutEffect, useState, type ReactNode, type Ref } from 'react';
import { useProjectOverlayPosition } from './ProjectOverlayLayout';
import { placeCompass } from './compass-position';

const obstacleSelector = '.threed-workspace-panel, [data-scene-hover-obstacle]';

type CompassProps = {
  visible: boolean;
  showGizmoCube: boolean;
  heading: number;
  canEditProject: boolean;
  children?: ReactNode;
};

export function SceneCompass({ visible, showGizmoCube, heading, canEditProject, children }: CompassProps) {
  const { ref, handle, bounds, style } = useProjectOverlayPosition('compass');
  const [layout, setLayout] = useState<{
    size: number;
    width: number;
    obstacles: DOMRect[];
  } | null>(null);

  useLayoutEffect(() => {
    const dial = ref.current;
    const scene = dial?.parentElement;
    if (!visible || !dial || !scene) return;
    const workspace = scene.closest('[data-testid="project-scene-workspace"]') ?? scene;
    let panels: HTMLElement[] = [];
    const measure = () => {
      const box = scene.getBoundingClientRect();
      const obstacles: DOMRect[] = [];
      for (const panel of panels) {
        const rect = panel.getBoundingClientRect();
        if (!rect.width || !rect.height || rect.right <= box.left || rect.left >= box.right
          || rect.bottom <= box.top || rect.top >= box.bottom || getComputedStyle(panel).visibility === 'hidden') continue;
        obstacles.push(new DOMRect(rect.left - box.left, rect.top - box.top, rect.width, rect.height));
      }
      // The orientation gizmo is rendered inside WebGL, outside the DOM panel list.
      if (showGizmoCube) obstacles.push(new DOMRect(box.width - 96, box.height - 96, 96, 96));
      setLayout({
        size: dial.offsetWidth,
        width: Math.min(scene.clientWidth, window.innerWidth - box.left),
        obstacles,
      });
    };
    const resized = new ResizeObserver(measure);
    const moved = new MutationObserver(measure);
    const collect = () => {
      resized.disconnect();
      moved.disconnect();
      resized.observe(dial);
      panels = Array.from(workspace.querySelectorAll<HTMLElement>(obstacleSelector))
        .filter(panel => !panel.contains(dial));
      for (const panel of panels) {
        resized.observe(panel);
        moved.observe(panel, {
          attributeFilter: [
            'style',
            'hidden',
            'class',
          ],
        });
      }
      measure();
    };
    // Observe movement only on panels. Camera updates continuously rotate the needles.
    const membership = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof Element && (node.matches(obstacleSelector) || node.querySelector(obstacleSelector))))) collect();
    });
    membership.observe(workspace, {
      childList: true,
      subtree: true,
    });
    collect();
    return () => {
      membership.disconnect();
      resized.disconnect();
      moved.disconnect();
    };
  }, [ref, visible, showGizmoCube, bounds]);

  // Only the drag handle changes the Project preference. Panels can temporarily
  // displace the dial or leave no room for it, even during Save Project.
  const point = visible && layout && layout.size ? placeCompass(style ?? {
    left: bounds.width - 16,
    top: bounds.height - (showGizmoCube ? 96 : 8),
  }, {
    left: 0,
    top: bounds.top,
    right: layout.width,
    bottom: bounds.bottom,
  }, layout.size, layout.obstacles) : null;

  return (
    <div
      {...handle}
      ref={ref as Ref<HTMLDivElement>}
      data-scene-compass
      data-scene-hover-obstacle={point ? true : undefined}
      aria-label="Move Compass. True north and Scene positive X and Z axes"
      title={`True north · Project heading ${heading.toFixed(1)}°. Drag or use arrow keys to move. ${canEditProject ? 'Save Project to keep this position.' : 'This position is temporary.'}`}
      inert={!point}
      className={`${handle.className} absolute z-10 flex size-18 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white shadow-lg hover:border-cyan-300 focus-visible:outline-2 focus-visible:outline-cyan-300 [&>*]:pointer-events-none`}
      style={point ?? {
        left: 0,
        top: 0,
        opacity: 0,
        pointerEvents: 'none',
      }}
    >
      {children}
    </div>
  );
}
