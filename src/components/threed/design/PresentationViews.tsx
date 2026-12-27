'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

const limit = 4;
const Views = createContext<{
  projectId: number;
  files: File[];
  revision: number;
  capture: (canvas: HTMLCanvasElement) => Promise<void>;
  remove: (index: number) => void;
} | null>(null);

// Request one composited frame without changing the renderer or retaining its drawing buffer.
async function captureFrame(canvas: HTMLCanvasElement) {
  const stream = canvas.captureStream(10);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  let timer = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      timer = window.setTimeout(() => reject(new Error('Frame timeout')), 5000);
      video.requestVideoFrameCallback(() => resolve());
      void video.play().catch(reject);
    });
    const image = document.createElement('canvas');
    const scale = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight));
    image.width = Math.round(video.videoWidth * scale);
    image.height = Math.round(video.videoHeight * scale);
    const context = image.getContext('2d');
    if (!context || !image.width || !image.height) throw new Error('Frame unavailable');
    context.drawImage(video, 0, 0, image.width, image.height);
    const blob = await new Promise<Blob>((resolve, reject) => image.toBlob(
      value => value ? resolve(value) : reject(new Error('Encoding failed')), 'image/jpeg', 0.92,
    ));
    return new File([blob], 'scene-view.jpg', { type: blob.type });
  } finally {
    window.clearTimeout(timer);
    stream.getTracks().forEach(track => track.stop());
    video.srcObject = null;
  }
}

export function PresentationViews({ projectId, viewer, children }: {
  projectId: number | null;
  viewer?: string | null;
  children: ReactNode;
}) {
  const scope = projectId && viewer ? JSON.stringify([viewer, projectId]) : null;
  const [collection, setCollection] = useState({
    scope,
    revision: 0,
    files: [] as File[],
  });
  if (scope !== collection.scope) {
    setCollection({
      scope,
      revision: collection.revision + 1,
      files: [],
    });
  }
  const value = scope && projectId && scope === collection.scope ? {
    projectId,
    files: collection.files,
    revision: collection.revision,
    async capture(canvas: HTMLCanvasElement) {
      const file = await captureFrame(canvas);
      setCollection(current => current !== collection || current.files.length >= limit ? current : {
        scope,
        revision: current.revision + 1,
        files: [...current.files, file],
      });
    },
    remove(index: number) {
      setCollection(current => current !== collection ? current : {
        scope,
        revision: current.revision + 1,
        files: current.files.filter((_, position) => position !== index),
      });
    },
  } : null;
  return <Views.Provider value={value}>{children}</Views.Provider>;
}

export function usePresentationViews() {
  return useContext(Views);
}

function Thumbnail({ file, number }: { file: File; number: number }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} alt={`Captured Scene view ${number}`} className="max-h-32 w-full object-contain" />;
}

export function CapturePresentationView({ projectId, getCanvas }: {
  projectId?: number;
  getCanvas: () => HTMLCanvasElement | null;
}) {
  const views = usePresentationViews();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!views || projectId !== views.projectId) return null;
  return <details className="my-1 border-t p-2 text-xs">
    <summary className="cursor-pointer">Presentation views ({views.files.length}/{limit})</summary>
    <p className="my-2">Load a saved view or position the camera. Check visible layers, then capture the Scene for a revision preview. Images last only in this open Project.</p>
    <button type="button" className="min-h-9 rounded border px-2 disabled:opacity-50"
      disabled={busy || views.files.length >= limit} onClick={async () => {
        const canvas = getCanvas();
        if (!canvas) return setFailed(true);
        setFailed(false);
        setBusy(true);
        try {
          await views.capture(canvas);
        } catch {
          setFailed(true);
        } finally {
          setBusy(false);
        }
      }}>{busy ? 'Capturing…' : 'Capture current view'}</button>
    {failed && <p role="alert">Capture unavailable. Use Project images in Materials &amp; Estimates instead.</p>}
    {views.files.map((file, index) => <div key={index} className="mt-2">
      <Thumbnail file={file} number={index + 1} />
      <button type="button" disabled={busy} className="min-h-9 underline" onClick={() => views.remove(index)}>Remove view {index + 1}</button>
    </div>)}
  </details>;
}
