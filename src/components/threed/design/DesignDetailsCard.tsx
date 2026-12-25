'use client';

import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { Building2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useProjectOverlayPosition } from '@/components/map/panels/ProjectOverlayLayout';
import { SceneOverlay } from '@/components/map/panels/SceneOverlay';

export function DesignDetailsCard({ name, objectType, leftOffsetRem, children, outlineEditor, onClose, onSave, saving, disabled, error }: {
  name?: string;
  objectType: string;
  leftOffsetRem: number;
  children: ReactNode;
  outlineEditor?: ReactNode;
  onClose: () => void;
  onSave?: () => Promise<void>;
  saving: boolean;
  disabled: boolean;
  error?: string;
}) {
  const titleId = useId();
  const overlay = useProjectOverlayPosition('details');
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => closeButton.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  const style = {
    '--threed-inspector-left': `${leftOffsetRem}rem`,
    backgroundColor: 'var(--threed-details-background, rgba(17, 26, 40, 0.5))',
  } as CSSProperties;

  return (
    <SceneOverlay
      overlay={overlay}
      label={`${objectType} DetailsCard`}
      moveLabel={`Move ${objectType} DetailsCard`}
      icon={<Building2 aria-hidden="true" className="size-4 shrink-0 text-cyan-600 dark:text-cyan-300" />}
      titleId={titleId}
      heading={name || objectType}
      subtitle={name && objectType}
      close={
        <Button ref={closeButton} type="button" size="icon" variant="ghost" className="size-7 shrink-0" aria-label="Close DetailsCard" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
        </Button>
      }
      className="threed-workspace-panel threed-details-surface threed-inspector pointer-events-auto absolute top-[38px] left-[clamp(0px,var(--threed-inspector-left),100%_-_22rem)] z-40 flex max-h-[calc(100%-38px)] w-[min(22rem,calc(100vw-1.5rem))] max-w-full flex-col overflow-hidden rounded-lg border border-foreground/15 text-foreground shadow-xl"
      style={style}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain p-3 [&_input]:min-w-0 [&_label]:min-w-0 [&_select]:max-w-full">
        {outlineEditor}
        <fieldset aria-labelledby={titleId} disabled={disabled} className="min-w-0 space-y-2 border-0 p-0">
          {children}
        </fieldset>
      </div>
      {(onSave || error) && <div className="shrink-0 space-y-2 border-t border-foreground/10 px-3 py-2">
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        {onSave && <Button type="button" size="sm" disabled={saving || disabled} onClick={() => void onSave()}>{saving ? 'Saving Project…' : 'Save Project'}</Button>}
      </div>}
    </SceneOverlay>
  );
}
