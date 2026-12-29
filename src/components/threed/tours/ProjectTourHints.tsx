'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProjectTourStepKey } from '@/libraries/services/project/project-tour-core';

const controls = {
  Add: 'button[data-project-add]',
  Assets: 'button[aria-label="Project Assets"]',
  Tools: 'button[data-tour-tools]',
  Scene: '#project-environment-controls-host button',
  Estimates: 'button[aria-label="Materials & Estimates"]',
  'Patio / Driveway': 'button[aria-label="Patio / Driveway"]',
  'Save As': 'button[aria-label="Save As: New Version"]',
  Dashboard: 'header a[href="/dashboard"]',
  'Design Mode': 'button[aria-label="ThreeD Design View"]',
  'Project Measurement Units': 'select[data-project-units]',
  Wall: 'button[aria-label="Wall"]',
  Select: 'button[aria-label="Select"]',
  Dimensions: 'button[aria-label="Show Dimensions"], button[aria-label="Hide Dimensions"]',
  Floor: 'button[aria-label="Floor"]',
  Door: 'button[aria-label="Door"]',
  Window: 'button[aria-label="Window"]',
  '3D View': 'button[title="3D View"]',
  'Save Project': 'button[aria-label="Save ThreeD Project"]',
  Ground: '[data-tour-action="ground"]',
  Terrain: '[data-tour-action="terrain"]',
  'Model Library': '[data-tour-action="model"]',
  'Character Library': '[data-tour-action="character"]',
  'Frame Scene': '[data-tour-action="frame"]',
};

export type Hint = readonly [keyof typeof controls, string];

export const sceneHints: Record<ProjectTourStepKey, readonly Hint[]> = {
  environment: [
    ['Ground', 'Choose Flat Grass or Flat Soil when available. Look for a level surface under the Scene.'],
    ['Terrain', 'For shaped ground, choose Terrain instead.'],
  ],
  model: [
    ['Model Library', 'Choose a starter object, then place it on the ground. Check that it appears in 3D.'],
  ],
  character: [
    ['Character Library', 'Place a Character beside the Model. Leave room for movement.'],
  ],
  review: [
    ['Frame Scene', 'Bring the ground, Model and Character into view together.'],
    ['Save Project', 'Wait for the Scene to be ready, then save and check the confirmation.'],
  ],
};

export function ProjectTourHints({ hints, showPointers }: {
  hints: readonly Hint[];
  showPointers: boolean;
}) {
  const list = useRef<HTMLOListElement>(null);
  const markers = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState<string | null>(null);

  function locate(name: Hint[0]) {
    const root = list.current?.closest('[data-testid="project-scene-workspace"]');
    const panel = list.current?.closest('[data-scene-overlay]');
    if (!root || !panel) return;
    const target = Array.from((name === 'Dashboard' ? root.ownerDocument : root).querySelectorAll<HTMLElement>(controls[name]))
      .find(element => element.getClientRects().length);
    if (!target) {
      setMissing(name);
      return;
    }
    setMissing(null);
    target.scrollIntoView({
      block: name === 'Project Measurement Units' ? 'center' : 'nearest',
      inline: 'center',
      behavior: 'instant',
    });
    const rect = target.getBoundingClientRect();
    const hit = target.ownerDocument.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (!panel.contains(target) && panel.contains(hit)) {
      panel.querySelector<HTMLButtonElement>('button[aria-label="Collapse Project Tour"]')?.click();
    }
    target.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const root = list.current?.closest<HTMLElement>('[data-testid="project-scene-workspace"]');
    const layer = markers.current;
    if (!root || !layer) return;
    const doc = root.ownerDocument;
    const panel = list.current?.closest('[data-scene-overlay]');
    let frame = 0;
    const position = () => {
      frame = 0;
      const active = panel?.getClientRects().length && !root.closest('[inert]');
      const overlays = Array.from(root.querySelectorAll<HTMLElement>('[data-scene-overlay]'))
        .filter(element => element.getClientRects().length)
        .map(element => ({
          element,
          bounds: element.getBoundingClientRect(),
        }));
      hints.forEach(([name], index) => {
        const marker = layer.children[index] as HTMLElement;
        marker.hidden = true;
        if (!active) return;
        for (const target of (name === 'Dashboard' ? root.ownerDocument : root).querySelectorAll<HTMLElement>(controls[name])) {
          const box = target.getBoundingClientRect();
          const x = box.left + box.width / 2;
          const y = box.top + box.height / 2;
          if (!box.width || !box.height || !target.contains(doc.elementFromPoint(x, y))) continue;
          marker.style.left = box.left + 'px';
          marker.style.top = box.top + 'px';
          marker.style.width = box.width + 'px';
          marker.style.height = box.height + 'px';
          const left = target.hasAttribute('data-tour-action');
          marker.dataset.left = String(left);
          const units = name === 'Project Measurement Units';
          const side = units && box.right + 36 < doc.documentElement.clientWidth;
          marker.dataset.below = String(!left && !side && (box.top < 40 || (units && box.bottom + 36 < doc.documentElement.clientHeight)));
          marker.dataset.side = String(side);
          marker.hidden = false;
          // A visible center can still leave the outline or badge over another panel.
          const badge = marker.firstElementChild!.getBoundingClientRect();
          const covered = overlays.some(({ element, bounds }) => {
            if (element.contains(target)) return false;
            return [box, badge].some(rect => {
              const left = Math.max(rect.left - 3, bounds.left);
              const right = Math.min(rect.right + 3, bounds.right);
              const top = Math.max(rect.top - 3, bounds.top);
              const bottom = Math.min(rect.bottom + 3, bounds.bottom);
              return left < right && top < bottom &&
                element.contains(doc.elementFromPoint((left + right) / 2, (top + bottom) / 2));
            });
          });
          if (!covered) break;
          marker.hidden = true;
        }
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(position);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(root);
    if (panel) resize.observe(panel);
    const changes = new MutationObserver(records => {
      if (records.some(record => record.attributeName !== 'style' ||
        (record.target as Element).hasAttribute('data-scene-overlay'))) schedule();
    });
    changes.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        'style',
        'data-collapsed',
        'aria-label',
        'open',
        'hidden',
      ],
    });
    doc.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    root.addEventListener('transitionend', schedule);
    panel?.addEventListener('pointermove', schedule);
    position();
    return () => {
      resize.disconnect();
      changes.disconnect();
      doc.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      root.removeEventListener('transitionend', schedule);
      panel?.removeEventListener('pointermove', schedule);
      cancelAnimationFrame(frame);
    };
  }, [hints, showPointers]);

  return <>
    <div className="space-y-1 text-xs">
      <p className="text-muted-foreground">Choose a hint to locate the control.</p>
      <ol ref={list} aria-label="Step hints">
        {hints.map(([name, tip], index) => (
          <li key={name}>
            <button type="button" className="flex min-h-8 w-full items-start gap-1.5 rounded-md py-0.5 text-left leading-normal hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => locate(name)}>
              <span className="tour-number">{index + 1}</span>
              <span><strong className="underline underline-offset-2">{name}</strong> {tip}</span>
            </button>
          </li>
        ))}
      </ol>
      {missing && <p role="status">{missing} is hidden. {hints === sceneHints.environment
        ? 'Use Choose Terrain if starter ground is unavailable.'
        : missing === 'Dashboard' ? 'Save first, then open Dashboard in the App Header.'
        : missing === 'Scene' ? 'Switch to 3D View to see Scene controls.'
        : 'Choose Design Mode and expand Design settings to see the tools.'}</p>}
    </div>
    {showPointers && typeof document !== 'undefined' && createPortal(
      <div ref={markers} aria-hidden="true" className="tour-pointers">
        {hints.map(([name], index) => (
          <div key={name} data-tour-pointer={name} className="tour-target">
            <span className="tour-number">
              {index + 1}
            </span>
          </div>
        ))}
      </div>,
      document.body,
    )}
  </>;
}
