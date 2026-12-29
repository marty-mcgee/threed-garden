'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

export function FeaturedImageCapture({ projectId, file, onClose }: {
  file: Blob;
  projectId: string;
  onClose: (saved: boolean) => void;
}) {
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => {
      URL.revokeObjectURL(url);
      pending.current?.abort();
    };
  }, [file]);

  async function save() {
    if (!preview || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    setError('');
    const timer = window.setTimeout(() => controller.abort(), 30000);
    const uncertain = 'Save could not be confirmed. Check the Project in Admin before retrying.';
    try {
      const result = await fetch('/api/project/featured-image?id=' + encodeURIComponent(projectId), {
        method: 'POST',
        body: file,
        signal: controller.signal,
      });
      if (result.status === 204) onClose(true);
      else if (result.status === 409) setError('The Project changed. Check the current Featured Image before retrying.');
      else if (result.status === 401 || result.status === 404) setError('Sign in as the Project owner to save this image.');
      else setError(result.status === 502 ? 'Image upload failed. Try again.' : uncertain);
    } catch {
      setError(uncertain);
    } finally {
      window.clearTimeout(timer);
      pending.current = null;
      setSaving(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending.current) onClose(false); }}>
    <DialogContent layerClassName="z-[2100]" showCloseButton={!saving} className="max-h-[90dvh] gap-3 overflow-y-auto p-4 sm:max-w-xl">
      <DialogTitle className="text-sm">Featured Image for Project #{projectId}</DialogTitle>
      <DialogDescription className="text-xs">
        Check visible panels and overlays for private details. Saving replaces the Featured Image. Anyone with the image URL can view it, even if the Project is private. Scene edits are saved separately.
      </DialogDescription>
      {preview && <img src={preview} alt="Visible Project workspace including open panels and overlays" className="mx-auto h-auto max-h-[55dvh] w-auto max-w-full rounded border" />}
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => onClose(false)}>Cancel</Button>
        <Button type="button" variant="success" size="sm" disabled={!preview || saving} onClick={save}>
          {saving ? 'Uploading...' : 'Save Featured Image'}
        </Button>
      </div>
    </DialogContent>
  </Dialog>;
}
