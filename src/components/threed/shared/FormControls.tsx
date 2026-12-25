'use client';

import { useRef, type ReactNode } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function FormNotice({ error, status }: { error?: string | null; status?: string }) {
  return <>
    {error && <p role="alert" className="project-setup-error [overflow-wrap:anywhere]">{error}</p>}
    {status && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{status}</p>}
  </>;
}

export function ConfirmAction({ title, children, confirmLabel, onConfirm, onCancel, busy = false }: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const previous = useRef(typeof document === 'undefined' ? null : document.activeElement);
  return <Dialog open onOpenChange={open => { if (!open && !busy) onCancel(); }}>
    <DialogContent className="project-setup-dialog sm:max-w-sm" layerClassName="z-[5400]" showCloseButton={false}
      onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}
      onCloseAutoFocus={event => {
        const trigger = previous.current;
        if (trigger instanceof HTMLElement && trigger.isConnected) {
          event.preventDefault();
          trigger.focus({ preventScroll: true });
        }
      }}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{children}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} ref={cancel} onClick={onCancel}>Cancel</Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={onConfirm}>{confirmLabel}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

// The host owns the draft and mutation. Submit only when the parent deliberately supplies a form.
export function SaveDiscardActions({ busy, disabled, discardDisabled = disabled, saveLabel, discardLabel, onDiscard, onSave, children }: {
  busy: boolean;
  disabled: boolean;
  discardDisabled?: boolean;
  saveLabel: string;
  discardLabel: string;
  onDiscard: () => void;
  onSave?: () => void;
  children?: ReactNode;
}) {
  return <div className="flex flex-wrap gap-2">
    <Button type={onSave ? 'button' : 'submit'} variant="success" disabled={busy || disabled} onClick={onSave}>
      {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
      {saveLabel}
    </Button>
    <Button type="button" variant="outline" disabled={busy || discardDisabled} onClick={onDiscard}>
      <RotateCcw aria-hidden="true" className="size-4" />{discardLabel}
    </Button>
    {children}
  </div>;
}
