'use client';

import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { Building2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useProjectOverlayPosition } from '@/components/map/panels/ProjectOverlayLayout';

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
    '--design-details-left': `${leftOffsetRem}rem`,
    backgroundColor: 'var(--threed-details-background, rgba(17, 26, 40, 0.5))',
    ...overlay.style,
  } as CSSProperties;

  return (
    <section
      ref={overlay.ref}
      aria-label={`${objectType} DetailsCard`}
      data-positioned={overlay.style ? 'true' : undefined}
      className="threed-workspace-panel threed-details-surface threed-inspector pointer-events-auto absolute top-[38px] left-(--design-details-left) z-40 flex max-h-[calc(100%-38px)] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-lg border border-foreground/15 text-foreground shadow-xl"
      style={style}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div {...overlay.handle} aria-label={`Move ${objectType} DetailsCard`} className={`${overlay.handle.className} flex shrink-0 items-start justify-between gap-2 border-b border-foreground/10 p-3`}>
        <div className="flex min-w-0 items-start gap-2">
          <Building2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-cyan-600 dark:text-cyan-300" />
          <div className="min-w-0">
            <h2 id={titleId} className="break-words text-sm font-semibold">{name || objectType}</h2>
            {name && <p className="text-xs text-muted-foreground">{objectType}</p>}
          </div>
        </div>
        <Button ref={closeButton} type="button" size="icon" variant="ghost" className="size-7 shrink-0" aria-label="Close DetailsCard" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
        </Button>
      </div>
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
    </section>
  );
}
