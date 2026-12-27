import { parseEstimate, type Revision } from '../threed/design/estimate-contract';
import { calculateEstimate, dollars } from '../threed/design/material-estimate';

export type ProposalImage = {
  caption: string;
  src: string;
};

export type DisplayChoices = {
  materials: boolean;
  totals: boolean;
  brand: string;
};

function present(revision: Revision, choices: DisplayChoices) {
  const report = calculateEstimate(revision, [], revision.quantities);
  if (choices.totals && !report.valid) throw new Error('Invalid totals');
  return {
    date: revision.date,
    materials: choices.materials ? [...new Set(report.lines.map(line => line.rule.material))] : [],
    total: choices.totals ? dollars(report.totals.Total) : null,
    cents: choices.totals ? report.totals.Total : null,
  };
}

export function proposalFor(config: unknown, selected: unknown, baseline: unknown, choices: DisplayChoices, images: ProposalImage[]) {
  if (!config || typeof config !== 'object' || !('threeDEstimate' in config)) throw new Error('Save Project first');
  const saved = parseEstimate(config.threeDEstimate);
  function match(value: unknown) {
    const [normalized] = parseEstimate({
      ...saved,
      revisions: [value],
    }).revisions;
    const found = saved.revisions.find(item => item.date === normalized.date);
    if (!found || JSON.stringify(found) !== JSON.stringify(normalized)) throw new Error('Stale revision');
    return present(found, choices);
  }
  const after = match(selected);
  const before = baseline ? match(baseline) : null;
  if (before?.date === after.date || (!after.materials.length && !after.total && !images.length)) throw new Error('Invalid proposal');
  const change = before?.cents != null && after.cents != null ? dollars(after.cents - before.cents) : null;
  return {
    brand: choices.brand,
    after,
    before,
    change,
    images,
  };
}

export type Proposal = ReturnType<typeof proposalFor>;
export type Decision = 'approved' | 'changes';
export type ReviewSummary = {
  id: string;
  reviewer: string;
  date: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  decision: Decision | null;
  feedback: string | null;
  decidedAt: string | null;
};

export function validReviewId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
}

export function reviewFeedback(value: unknown, decision: unknown) {
  if (decision !== 'approved' && decision !== 'changes') throw new Error();
  if (typeof value !== 'string' || value.length > 1000 || value.includes('\0')) throw new Error();
  const feedback = value.trim();
  if (!feedback && decision === 'changes') throw new Error();
  return {
    decision: decision as Decision,
    feedback,
  };
}
