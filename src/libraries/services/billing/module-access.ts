/** Pure policy for server-verified facts. Never pass client claims as evidence. */
export type PaidPlan = 'plus' | 'pro' | 'ultra';
export type ModuleKey = 'building-standards';
export type ModuleAccess = 'none' | 'read' | 'full';

export type AccessEvidence = Readonly<{
  module: ModuleKey;
  historicalAccess: boolean;
  cancellationScheduled?: boolean;
  current: 'verified' | 'unavailable' | 'conflicting';
  plan: PaidPlan | null;
  // Active paid periods use UTC epoch milliseconds, with an exclusive end.
  base: PaidPeriod | null;
  addon: PaidPeriod | null;
}>;

type PaidPeriod = Readonly<{
  startsAt: number;
  endsAt: number;
}>;

function active(period: PaidPeriod | null, now: number) {
  return period != null && Number.isSafeInteger(period.startsAt) &&
    Number.isSafeInteger(period.endsAt) && period.startsAt <= now && now < period.endsAt;
}

export function moduleAccess(facts: AccessEvidence, now: number): ModuleAccess {
  if (facts.module !== 'building-standards') return 'none';
  const eligible = facts.plan === 'plus' || facts.plan === 'pro' || facts.plan === 'ultra';
  if (facts.current === 'verified' && eligible && Number.isSafeInteger(now) &&
      active(facts.base, now) && active(facts.addon, now)) return 'full';
  return facts.historicalAccess === true ? 'read' : 'none';
}

const operations = {
  viewHistory: 'read',
  viewSavedLinks: 'read',
  viewSavedReport: 'read',
  discuss: 'full',
  refreshSources: 'full',
  inspectDesign: 'full',
  compareDesign: 'full',
  saveProgress: 'full',
  changeAssociations: 'full',
  generateReport: 'full',
} as const;

export type StandardsOperation = keyof typeof operations;
export type FullStandardsOperation = {
  [K in StandardsOperation]: typeof operations[K] extends 'full' ? K : never
}[StandardsOperation];

/** Re-evaluate at each operation, including autosave, retries and Save as Copy. */
export function allowsStandardsOperation(
  facts: AccessEvidence,
  operation: StandardsOperation,
  resourceAuthorized: boolean,
  now: number,
): boolean {
  return resourceAuthorized === true && hasStandardsEntitlement(facts, operation, now);
}

/** Billing only. Resource services must independently authorize the requested records. */
export function hasStandardsEntitlement(facts: AccessEvidence, operation: StandardsOperation, now: number): boolean {
  if (typeof operation !== 'string' || !Object.hasOwn(operations, operation)) return false;
  const access = moduleAccess(facts, now);
  return access === 'full' || (access === 'read' && operations[operation] === 'read');
}
