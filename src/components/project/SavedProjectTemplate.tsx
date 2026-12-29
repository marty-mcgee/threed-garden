'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProjectNameField } from '@/components/project/ProjectIdentityFields';
import type { ProjectConfigurationStamp } from '@/libraries/services/project/configuration';

export type VersionSelection = {
  versionId: number;
  expectedConfiguration: ProjectConfigurationStamp;
  createdAt: string;
};

export type TemplateAttempt = {
  name: string;
  sourceProjectId: number;
  requestKey: string;
  recovery?: Omit<VersionSelection, 'createdAt'>;
};

export function SavedProjectTemplate({ source, attempts, close, recovery, onCreated }: {
  source: { id: number; name: string };
  recovery?: VersionSelection;
  attempts: Map<number, TemplateAttempt>;
  onCreated?: (projectId: number) => void;
  close: () => void;
}) {
  const router = useRouter();
  const key = recovery ? -recovery.versionId : source.id;
  const attempt = attempts.get(key);
  const suffix = recovery ? ' — recovered ' + recovery.versionId : ' — copy';
  const [name, setName] = useState(attempt?.name ?? source.name.slice(0, 120 - suffix.length).trimEnd() + suffix);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current || !name.trim()) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const request = attempts.get(key) ?? {
        sourceProjectId: source.id,
        name: name.trim(),
        requestKey: crypto.randomUUID(),
        ...(recovery && {
          recovery: {
            versionId: recovery.versionId,
            expectedConfiguration: recovery.expectedConfiguration,
          },
        }),
      };
      attempts.set(key, request);
      const response = await fetch('/api/project/duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!mounted.current) return;
      if (!response.ok && result?.success === false && response.status >= 400 && response.status < 500 && response.status !== 408) {
          attempts.delete(key);
        setError(result.error || 'Unable to use this Project as a template.');
        return;
      }
      const id = result?.data?.projectId;
      if (!response.ok || result?.success !== true || !Number.isSafeInteger(id) || id <= 0 || id === source.id) throw new Error();
      attempts.delete(key);
      close();
      if (onCreated) onCreated(id);
      else router.push('/dashboard/scene?projectId=' + id);
    } catch {
      setError('Could not confirm creation. Retry here to check the same request.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending.current) close(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{recovery ? 'Recover version ' + recovery.versionId : 'Use as template'}</DialogTitle>
        <DialogDescription className="break-words">
          {recovery ? <>
            <strong>{source.name}</strong> · Project #{source.id}
            <span className="block">Saved <time dateTime={recovery.createdAt}>{new Date(recovery.createdAt).toLocaleString()}</time></span>
          </> : <>Start a private Project from the latest saved version of <strong>{source.name}</strong>.</>}
          The original stays unchanged. Unsaved edits and collaborator access stay behind.
        </DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={submit}>
        {recovery && <p className="text-sm">The new private Project uses the saved Design, placements, Groups, Terrain, estimate and workspace. Project settings, assignments and linked assets use their current state. Missing dependencies can prevent recovery.</p>}
        <p className="text-sm">Check the copied description, location, Design and estimate details before sharing with another client.</p>
        <ProjectNameField id="template-project-name" label="New Project name" value={name}
          onChange={setName} disabled={busy || Boolean(attempt)} maxLength={120} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy || !name.trim()}>
            {busy ? 'Creating…' : attempt ? 'Retry creation' : 'Create private Project'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
