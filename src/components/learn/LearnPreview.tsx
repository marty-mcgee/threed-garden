import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Expand } from 'lucide-react';
import { APP_DEMO_HREF } from '@/libraries/config/app-links';

const projectCapture = '/learn/screenshots/inglenook-home-design-project-20.webp';

export function LearnPreview() {
  return (
    <figure className="min-w-0 overflow-hidden rounded-2xl border border-emerald-200/20 bg-[#10251e] shadow-2xl shadow-black/30">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5 sm:px-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">Inglenook Home Design v003</p>
          <p className="text-xs text-emerald-100/70">Project 20 · Design view</p>
        </div>
        <a
          href={projectCapture}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-white/15 text-emerald-100 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
          aria-label="View the full-size Project 20 screenshot (opens in a new tab)"
        >
          <Expand aria-hidden="true" className="size-4" />
        </a>
      </div>
      <Image
        src={projectCapture}
        alt="Inglenook Home Design in the ThreeD App, with a house and a site plan photo in the 3D Scene above the 2D floor plan."
        width={2152}
        height={1351}
        sizes="(min-width: 1440px) 760px, (min-width: 1024px) 60vw, 100vw"
        preload
        className="block h-auto w-full"
      />
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-white/10 px-4 py-3 sm:px-5">
        <span className="text-xs leading-relaxed text-emerald-100/75">
          3D Scene above the 2D plan. App capture from <time dateTime="2026-11-25">Nov 25, 2026</time>.
        </span>
        <Link
          href={APP_DEMO_HREF}
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-emerald-300"
        >
          Explore the Garden Project
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      </figcaption>
    </figure>
  );
}
