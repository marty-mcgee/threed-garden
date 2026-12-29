'use client';

import Image from 'next/image';
import { useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { PROJECT_CAPTURES } from '@/libraries/config/project-showcase';

export function ProjectFeaturedImage({ projectId, featured_image }: { projectId: number; featured_image?: string | null }) {
  const capture = PROJECT_CAPTURES.find(project => project.id === projectId);
  // Project 18 shares the v003 workspace screenshot when its card has no saved image.
  const useInglenookScreenshot = projectId === 18 && !featured_image;
  const source = useInglenookScreenshot
    ? '/learn/screenshots/inglenook-home-design-project-20.webp'
    : featured_image === undefined ? capture?.featured_image : featured_image;
  const [failedSource, setFailedSource] = useState<string | null>(null);
  return (
    <div className="flex aspect-video w-full items-center justify-center overflow-hidden border-b bg-slate-100 text-muted-foreground dark:bg-slate-700/40">
      {source && failedSource !== source ? (
        <Image
          src={source}
          unoptimized
          alt={useInglenookScreenshot ? 'Inglenook Home Design v003 showing the site plan, 3D home and editable floor plan.' : source === capture?.featured_image ? capture.alt : 'Project featured image'}
          width={960}
          height={540}
          className="size-full object-contain"
          onError={() => setFailedSource(source)}
        />
      ) : (
        <>
          <FolderOpen aria-hidden="true" className="size-8" />
          <span className="sr-only">{source ? 'Project image unavailable' : 'No featured image yet'}</span>
        </>
      )}
    </div>
  );
}
