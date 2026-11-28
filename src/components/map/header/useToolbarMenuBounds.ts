'use client';

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

/** Bound custom toolbar menus without changing their action or focus owners. */
export function useToolbarMenuBounds(open: boolean, align: 'start' | 'end' = 'start') {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>();

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!open || !menu) return;
    const trigger = menu.parentElement;
    if (!trigger) return;
    // The Project menu uses the browser's top layer to clear body-level Media viewers.
    const topLayer = menu.popover === 'manual' && typeof menu.showPopover === 'function';
    if (topLayer) menu.showPopover();
    const measure = () => {
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft ?? 0) + 8;
      const right = left + (viewport?.width ?? window.innerWidth) - 16;
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 8;
      const anchor = trigger.getBoundingClientRect();
      const toolbar = trigger.closest('.threed-project-toolbar')?.getBoundingClientRect();
      const top = Math.min(bottom - 44, Math.max((viewport?.offsetTop ?? 0) + 8, toolbar?.bottom ?? anchor.bottom));
      // Inline menus are positioned within the Dashboard's filtered stacking context.
      const parent = topLayer ? null : menu.offsetParent instanceof HTMLElement ? menu.offsetParent : trigger;
      const origin = parent?.getBoundingClientRect();
      const offsetX = parent && origin ? origin.left + parent.clientLeft - parent.scrollLeft : 0;
      const offsetY = parent && origin ? origin.top + parent.clientTop - parent.scrollTop : 0;
      const anchorLeft = align === 'end' ? anchor.right - menu.offsetWidth : anchor.left;
      setStyle({
        position: topLayer ? 'fixed' : 'absolute',
        top: top - offsetY,
        left: Math.max(left, Math.min(anchorLeft, right - menu.offsetWidth)) - offsetX,
        right: 'auto',
        bottom: 'auto',
        margin: 0,
        maxWidth: Math.max(0, right - left),
        maxHeight: Math.max(44, bottom - top),
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(trigger);
    const toolbar = trigger.closest('.threed-project-toolbar');
    if (toolbar) observer.observe(toolbar);
    window.addEventListener('resize', measure);
    if (topLayer) window.addEventListener('scroll', measure);
    viewportSubscribe(true);
    measure();
    function viewportSubscribe(add: boolean) {
      const viewport = window.visualViewport;
      if (add) {
        viewport?.addEventListener('resize', measure);
        viewport?.addEventListener('scroll', measure);
      } else {
        viewport?.removeEventListener('resize', measure);
        viewport?.removeEventListener('scroll', measure);
      }
    }
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      if (topLayer) {
        window.removeEventListener('scroll', measure);
        if (menu.isConnected && menu.matches(':popover-open')) menu.hidePopover();
      }
      viewportSubscribe(false);
    };
  }, [open, align]);

  return { ref, style };
}
