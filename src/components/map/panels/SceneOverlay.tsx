'use client';

import { ChevronDown, ChevronUp, GripVertical, LocateFixed } from 'lucide-react';
import { useContext, useLayoutEffect, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { ProjectOverlayLayoutContext, type useProjectOverlayPosition } from './ProjectOverlayLayout';

export function SceneOverlayPositionActions({ onReset }: { onReset: () => void }) {
  const layout = useContext(ProjectOverlayLayoutContext);
  if (!layout || !Object.keys(layout.positions).length) return null;
  const itemClass = 'flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs text-foreground/70 hover:bg-foreground/10 hover:text-foreground';
  return (
    <>
      {layout.positions.compass && (
        <button type="button" className={itemClass} onClick={() => {
          layout.move('compass', undefined);
          onReset();
        }}>
          <LocateFixed aria-hidden="true" className="size-3.5" />
          Reset Compass Position
        </button>
      )}
      {layout.resetAll && (
        <button type="button" className={itemClass} onClick={() => {
          layout.resetAll?.();
          onReset();
        }}>
          <LocateFixed aria-hidden="true" className="size-3.5" />
          Reset All Overlay Positions
        </button>
      )}
    </>
  );
}

type SceneOverlayProps = ComponentPropsWithoutRef<'section'> & {
  overlay: ReturnType<typeof useProjectOverlayPosition>;
  label: string;
  moveLabel?: string;
  titleId?: string;
  icon: ReactNode;
  heading?: ReactNode;
  subtitle?: ReactNode;
  help?: ReactNode;
  actions?: ReactNode;
  close: ReactNode;
  resetKey?: string;
};

/** The caller owns the body, actions and close behavior, even while collapsed. */
export function SceneOverlay({
  overlay,
  label,
  moveLabel = `Move ${label} panel`,
  titleId,
  icon,
  heading = label,
  subtitle,
  help,
  actions,
  close,
  resetKey,
  hidden,
  style,
  children,
  ...props
}: SceneOverlayProps) {
  // Folding changes available travel. Keep the handle under the pointer until
  // the user moves or resets this panel, without changing the Project draft.
  const [fold, setFold] = useState<{ position: typeof overlay.position; top?: number } | null>(null);
  const collapsed = fold !== null;
  // Some panels stay mounted while closed, or switch the record being inspected.
  useLayoutEffect(() => setFold(null), [hidden, resetKey, overlay.projectKey]);
  const toggleLabel = `${collapsed ? 'Expand' : 'Collapse'} ${label}`;
  const resetLabel = `Reset ${label} Position`;
  const { bounds } = overlay;
  const defaultPosition = overlay.id === 'graphicsUsage'
    ? {
        bottom: `max(2.5rem, calc(100% - ${bounds.bottom}px))`,
        maxHeight: Math.max(0, bounds.bottom - bounds.top - 32),
      }
    : {
        top: bounds.top,
        maxHeight: Math.max(0, bounds.bottom - bounds.top),
      };
  return (
    <section
      aria-label={props['aria-labelledby'] ? undefined : label}
      {...props}
      hidden={hidden}
      ref={overlay.ref}
      data-scene-overlay={overlay.id}
      data-positioned={overlay.style ? 'true' : undefined}
      data-collapsed={collapsed ? 'true' : undefined}
      style={{
        ...style,
        ...(overlay.style ?? (bounds.bottom ? defaultPosition : undefined)),
        ...(fold?.top !== undefined && fold.position === overlay.position
          ? { top: Math.max(bounds.top, Math.min(fold.top, bounds.height)) }
          : undefined),
      }}
    >
      <header data-scene-overlay-header className="flex shrink-0 flex-wrap items-center gap-x-1 border-b border-foreground/10 px-2 py-1 text-left">
        <div className="flex min-w-0 flex-1 basis-28 items-center gap-1">
          <div
            {...overlay.handle}
            aria-label={moveLabel}
            className={overlay.handle.className + ' flex min-h-7 min-w-0 flex-auto items-center gap-1.5 rounded-sm [&>svg]:shrink-0'}
          >
            <GripVertical aria-hidden="true" className="size-3.5 text-muted-foreground" />
            {icon}
            <div className="min-w-0">
              <h2 id={titleId} title={typeof heading === 'string' ? heading : undefined} className="truncate text-xs font-semibold leading-5">{heading}</h2>
              {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
            </div>
          </div>
          {help && <div data-overlay-control className="flex shrink-0 items-center">{help}</div>}
        </div>
        <div data-overlay-control className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-0.5">
          {actions}
          <button type="button" title={resetLabel} aria-label={resetLabel} disabled={!overlay.style} onClick={overlay.reset}>
            <LocateFixed aria-hidden="true" className="size-3.5" />
          </button>
          <button type="button" title={toggleLabel} aria-label={toggleLabel} aria-expanded={!collapsed}
            onClick={() => setFold(collapsed ? null : {
              position: overlay.position,
              top: overlay.style?.top,
            })}>
            {collapsed ? <ChevronDown aria-hidden="true" className="size-4" /> : <ChevronUp aria-hidden="true" className="size-4" />}
          </button>
          {close}
        </div>
      </header>
      {children}
    </section>
  );
}
