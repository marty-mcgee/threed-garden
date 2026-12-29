'use client';

import type { TourProgress, WalkthroughId } from '@/libraries/services/threed/markers/project-view-state-core';
import type { walkthroughs } from './walkthroughs';

export function WalkthroughLibrary({
  catalog,
  guide,
  progress,
  count,
  total,
  change,
}: {
  catalog: ReturnType<typeof walkthroughs>;
  guide: WalkthroughId;
  progress: TourProgress;
  count: (id: WalkthroughId) => number;
  total: (id: WalkthroughId) => number;
  change: (id: WalkthroughId) => void;
}) {
  const ids = Object.keys(catalog) as WalkthroughId[];
  return (
    <div role="group" aria-label="Choose a walkthrough" className="grid gap-1">
      {ids.map(id => (
        <button key={id} type="button" aria-pressed={guide === id} onClick={() => change(id)}
          className="rounded-lg border px-2 py-1.5 text-left hover:bg-muted aria-pressed:border-cyan-500 aria-pressed:bg-cyan-500/10">
          <span className="float-right text-muted-foreground">{count(id) === total(id) ? 'Review' : progress[id] || count(id) ? 'Resume' : 'Start'} {count(id)}/{total(id)}</span>
          <strong>{catalog[id].name}</strong>
          <span className="block text-muted-foreground">{catalog[id].objective}</span>
        </button>
      ))}
      <p>Use Save Project to keep your place in each walkthrough.</p>
    </div>
  );
}
