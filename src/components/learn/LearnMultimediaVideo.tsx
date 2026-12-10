'use client';

import { Button } from '@/components/ui/button';
import { usePublicLearn } from './use-public-learn';

function readVideo(value: unknown) {
  const response = value as { success?: unknown; data?: { id?: unknown; fileUrl?: unknown } } | null;
  if (response?.success !== true || typeof response.data?.id !== 'number'
    || typeof response.data.fileUrl !== 'string') throw new Error('Invalid Multimedia response.');
  return { id: response.data.id, fileUrl: response.data.fileUrl };
}

export function LearnMultimediaVideo({ mediaId, poster, label }: { mediaId: number; poster: string; label: string }) {
  const video = usePublicLearn(`/api/multimedia/playback/media?mediaId=${mediaId}`, readVideo);
  if (video.data?.id === mediaId) {
    return <video src={video.data.fileUrl} poster={poster} aria-label={label} controls playsInline preload="none" className="aspect-video w-full rounded-lg bg-black">
      <a href={video.data.fileUrl}>Open video</a>
    </video>;
  }
  return <span className="block space-y-2">
    <img src={poster} alt={label} className="aspect-video w-full object-cover" />
    {video.status === 'loading' || video.status === 'idle'
      ? <span role="status" className="block text-muted-foreground">Loading video…</span>
      : <span className="flex flex-wrap items-center gap-2">
        <span role="status">This Multimedia video is unavailable.</span>
        <Button type="button" variant="outline" size="sm" onClick={video.retry}>Retry Video</Button>
      </span>}
  </span>;
}
