'use client';

import { useState } from 'react';
import { annualPrice, estimatePlan } from './plans';

export function PlanEstimator() {
  const [projects, setProjects] = useState('1');
  const [storage, setStorage] = useState('0');
  const plan = estimatePlan(projects, storage);
  const inputClass = 'mt-1 block w-full rounded-md border bg-background px-3 py-2 text-base tabular-nums';

  return (
    <section aria-labelledby="estimate" className="space-y-4 rounded-lg border bg-card p-5">
      <h2 id="estimate" className="text-xl font-semibold">Estimate your plan</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Owned Projects
          <input type="number" min="0" step="1" value={projects} onChange={event => setProjects(event.target.value)} className={inputClass} />
        </label>
        <label className="text-sm font-medium">Uploaded files (GB)
          <input type="number" min="0" step="any" value={storage} onChange={event => setStorage(event.target.value)} className={inputClass} />
        </label>
      </div>
      <p aria-live="polite" aria-atomic="true" className="border-t pt-3 text-sm">
        {plan === undefined ? 'Enter a whole Project count and a storage amount of zero or more.'
          : plan === null ? 'This workload exceeds the proposed Studio allowance. A larger plan would need a separate quote.'
          : <><strong>{plan.name}</strong> fits both amounts. {plan.monthly === 0 ? 'Free.' : `$${plan.monthly} monthly or $${annualPrice(plan)} billed annually.`}</>}
      </p>
    </section>
  );
}
