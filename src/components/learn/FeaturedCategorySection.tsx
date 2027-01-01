'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export function FeaturedCategorySection({ children }: { children: ReactNode }) {
  const section = useRef<HTMLElement>(null);
  // The streamed category can mount after the browser's initial fragment jump.
  useEffect(() => {
    if (window.location.hash === '#building-standards' || window.location.hash === '#standards-title') {
      section.current?.scrollIntoView({ block: 'start' });
    }
  }, []);

  return (
    <section ref={section} id="building-standards" aria-labelledby="standards-title"
      className="grid scroll-mt-24 gap-5 rounded-2xl border border-emerald-600/30 bg-emerald-500/5 p-5 sm:p-7 lg:grid-cols-[2fr_3fr] lg:items-center lg:gap-10">
      {children}
    </section>
  );
}
