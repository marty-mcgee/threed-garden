'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { ModuleIcon } from '@/components/settings/ModuleAppearanceProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LearnGuideReader } from './LearnGuideReader';
import { guideCardScreenshots } from './guide-illustrations';
import { learnGuideNavigationQuery, learnGuideOffsetLimit, learnGuidePageSizes, readLearnGuideNavigation, type LearnGuideNavigation } from './learn-guide-navigation';
import { isLearnGuideSlug, readPublicLearnPage } from './learn-public-data';
import { usePublicLearn } from './use-public-learn';

const sectionAnchors = new Set([
  'first-project',
  'building-standards',
  'standards-title',
  'how-to',
  'troubleshooting',
  'about',
  'learn-path-title',
  'learn-title',
  'learn-guides-title',
  'learn-help-title',
  'learn-resources-title',
  'why-threed-app-title',
]);

export function LearnGuideLibrary() {
  const params = useSearchParams();
  const navigation = readLearnGuideNavigation(key => params.get(key));
  const { search, limit, offset } = navigation;
  const [input, setInput] = useState(search);
  const [legacySlug, setLegacySlug] = useState<string | null>(null);
  const updateNavigation = (changes: Partial<LearnGuideNavigation>) => {
    const next = learnGuideNavigationQuery({ ...navigation, ...changes });
    window.history.replaceState(null, '', `/learn${next}${window.location.hash}`);
  };
  const query = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (search) query.set('search', search);
  const request = usePublicLearn(`/api/learn/public/guides?${query}`, readPublicLearnPage);
  useEffect(() => setInput(search), [search]);
  useEffect(() => {
    const readHash = () => {
      let hash = '';
      try { hash = decodeURIComponent(window.location.hash.slice(1)); } catch { /* Ignore malformed anchors. */ }
      setLegacySlug(isLearnGuideSlug(hash) && !sectionAnchors.has(hash) ? hash : null);
    };
    readHash();
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, []);
  const page = request.data;
  const busy = request.status === 'loading';
  const unavailable = request.status === 'error' || request.status === 'missing';
  return <div className="space-y-5">
    <form role="search" aria-label="Search Learn guides" className="flex max-w-2xl flex-wrap items-end gap-2 rounded-xl border bg-card p-4" onSubmit={event => { event.preventDefault(); updateNavigation({ search: input.trim(), offset: 0 }); }}>
      <label className="block min-w-0 flex-1 basis-56 space-y-1.5 text-sm font-medium"><span className="block">Search guides</span><input type="search" maxLength={200} value={input} onChange={event => setInput(event.target.value)} placeholder="Try Models, drawing or saving…" className="h-11 w-full rounded-lg border border-input bg-background px-3 font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" /></label>
      <Button type="submit" variant="outline" className="h-11"><Search aria-hidden="true" className="size-4" />Search</Button>
      {(input || search) && <Button type="button" variant="ghost" className="h-11" onClick={() => { setInput(''); updateNavigation({ search: '', offset: 0 }); }}>Clear</Button>}
    </form>
    {legacySlug && <LearnGuideReader key={legacySlug} slug={legacySlug} navigation={navigation} embedded />}
    <div aria-busy={busy} className="space-y-4">
      {busy && <p role="status" className="rounded-xl border p-5 text-center text-muted-foreground">Loading Learn guides…</p>}
      {unavailable && <div role="alert" className="space-y-3 rounded-xl border p-5 text-center"><p>Learn guides could not be loaded. Please try again.</p><Button variant="outline" onClick={request.retry}>Retry guides</Button></div>}
      {page && <>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p role="status">{page.data.length ? `${page.pagination.offset + 1}–${page.pagination.offset + page.data.length} of ${page.pagination.total} guides` : `${page.pagination.total} guides`}{search && <> matching “{search}”</>}</p>
          <label className="flex items-center gap-2">Per page<select value={limit} onChange={event => updateNavigation({ limit: Number(event.target.value), offset: 0 })} className="h-9 rounded-md border border-input bg-background px-2">{learnGuidePageSizes.map(size => <option key={size} value={size}>{size}</option>)}</select></label>
        </div>
        {page.data.length > 0 ? <div className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          {page.data.map(guide => {
            const screenshot = guideCardScreenshots.get(guide.slug);
            return <Card key={guide.slug} id={guide.slug === legacySlug || sectionAnchors.has(guide.slug) ? undefined : guide.slug} className="threed-workspace-panel threed-presentation-surface scroll-mt-24 gap-0 rounded-xl shadow-none">
              <CardContent className="flex h-full flex-col gap-3 p-5">
                <h3 className="flex items-start gap-2 text-lg font-semibold"><ModuleIcon moduleKey="learn" className="mt-1 size-4 shrink-0" />{guide.title}</h3>
                {screenshot && <figure className="space-y-1.5">
                  <a href={screenshot.src} target="_blank" rel="noopener noreferrer" className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                    <Image
                      src={screenshot.src}
                      alt={screenshot.alt}
                      width={screenshot.width}
                      height={screenshot.height}
                      unoptimized
                      loading="lazy"
                      className="block h-auto w-full rounded-lg border"
                    />
                    <span className="sr-only">View Full-Size Screenshot (Opens in a New Tab)</span>
                  </a>
                  <figcaption className="text-xs text-muted-foreground">{screenshot.caption}</figcaption>
                </figure>}
                <p className="flex-1 text-sm leading-7 text-muted-foreground">{guide.summary}</p>
                <Button asChild variant="outline" className="group h-11 w-full justify-between gap-4 rounded-lg sm:w-auto sm:self-start"><Link href={`/learn/guides/${guide.slug}${learnGuideNavigationQuery(navigation)}`} aria-label={`Read ${guide.title}`}>Read guide<ArrowRight aria-hidden="true" className="size-4 text-muted-foreground group-hover:text-foreground" /></Link></Button>
              </CardContent>
            </Card>;
          })}
        </div> : <p role="status" className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">{search ? 'No guides match this search. Try another term or clear the search.' : page.pagination.total ? 'No guides on this page. Return to the previous page.' : 'No Guides are available. You can still use the first-Project steps and troubleshooting on this page.'}</p>}
        {(page.pagination.total > limit || offset > 0) && <nav aria-label="Guide pages" className="flex flex-wrap items-center justify-center gap-3">
          <Button variant="outline" disabled={busy || offset === 0} onClick={() => updateNavigation({ offset: Math.max(0, offset - limit) })}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {Math.floor(offset / limit) + 1} of {Math.max(1, Math.ceil(page.pagination.total / limit))}</span>
          <Button variant="outline" disabled={busy || offset + limit >= page.pagination.total || offset + limit > learnGuideOffsetLimit} onClick={() => updateNavigation({ offset: offset + limit })}>Next</Button>
        </nav>}
      </>}
    </div>
  </div>;
}
