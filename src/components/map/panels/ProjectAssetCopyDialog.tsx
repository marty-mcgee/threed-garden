'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface ProjectAssetCopyAttempt {
  name: string;
  requestKey: string;
  terrainRevision?: number;
  createdId?: number;
}

interface Props {
  kind: 'character' | 'terrain' | 'model';
  sourceId: number;
  sourceName: string;
  terrainRevision?: number;
  description: string;
  primaryResultLabel: string;
  attempts?: Map<string, ProjectAssetCopyAttempt>;
  onSaved?: (id: number, name: string) => void;
  onCreated: (id: number, name: string) => void | Promise<void>;
  onClose: () => void;
}

export function ProjectAssetCopyDialog({
  kind, sourceId, sourceName, terrainRevision, description, primaryResultLabel, attempts, onSaved, onCreated, onClose,
}: Props) {
  const key = `${kind}:${sourceId}`;
  const previous = attempts?.get(key);
  const nameId = useId();
  const label = { character: 'Character', terrain: 'Terrain', model: 'Model' }[kind];
  const [name, setName] = useState(previous?.name ?? `${sourceName.trim().slice(0, 113)} (Copy)`);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(previous?.createdId ? { id: previous.createdId, name: previous.name } : null);
  const attempt = useRef(previous);
  const submitting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function close() {
    if (submitting.current) return;
    if (created) attempts?.delete(key);
    onClose();
  }

  async function submitCopy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    if (submitting.current || !nextName || nextName.length > 120 || created) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const current = attempt.current ??= { name: nextName, requestKey: crypto.randomUUID(), terrainRevision };
      attempts?.set(key, current);
      const response = await fetch('/api/threed/duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, sourceId, name: current.name, requestKey: current.requestKey, terrainRevision: current.terrainRevision }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !Number.isSafeInteger(result?.id) || result.id <= 0 || result.id === sourceId) {
        if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
          attempt.current = undefined;
          attempts?.delete(key);
        }
        throw new Error(result?.error || 'Could not confirm the copy. Retry the same request.');
      }
      current.createdId = result.id;
      if (!mounted.current) return;
      setCreated({ id: result.id, name: current.name });
      onSaved?.(result.id, current.name);
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : 'Could not confirm the copy. Retry the same request.');
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function useCopy() {
    if (submitting.current || !created) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await onCreated(created.id, created.name);
      if (mounted.current) {
        attempts?.delete(key);
        onClose();
      }
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : `Could not open the saved ${label} copy.`);
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const pendingRevision = attempt.current?.terrainRevision;
  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent layerClassName="z-[5100]" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>Duplicate {label}</DialogTitle>
          <DialogDescription>
            {pendingRevision !== undefined && pendingRevision !== terrainRevision
              ? `Confirm the earlier copy request for ${sourceName}, revision ${pendingRevision}.`
              : description}
          </DialogDescription>
        </DialogHeader>
        {created ? (
          <>
            <p role="status" className="text-sm">Saved {created.name}.</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={close}>Done</Button>
              <Button disabled={busy} onClick={useCopy}>{busy ? 'Working…' : primaryResultLabel}</Button>
            </DialogFooter>
          </>
        ) : (
          <form className="space-y-4" onSubmit={submitCopy}>
            <div className="space-y-2">
              <Label htmlFor={nameId}>New {label} name</Label>
              <Input id={nameId} value={name} required maxLength={120} disabled={busy || Boolean(attempt.current)} onChange={event => setName(event.target.value)} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
              <Button type="submit" disabled={busy || !name.trim()}>
                {busy ? 'Creating copy…' : attempt.current ? 'Retry same copy' : 'Create copy'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
