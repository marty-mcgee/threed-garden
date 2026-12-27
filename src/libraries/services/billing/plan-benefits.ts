import type { checkoutContext, currentSubscription } from './checkout';

type Scope = Awaited<ReturnType<typeof checkoutContext>>['scope'];
type Subscription = Awaited<ReturnType<typeof currentSubscription>>;

const features = [
  'Material Library',
  'Professional PDFs',
  'Custom branding',
  'Collaboration',
  'Advanced Simulations',
] as const;

export type PlanBenefits = Readonly<{
  ownedProjects?: number;
  modelFileBytes?: number;
  revisionsPerProject?: number;
  includes: readonly typeof features[number][];
}>;

type Binding = Scope & {
  productId: string;
  priceId: string;
  benefits: PlanBenefits;
  trialBenefits?: PlanBenefits;
};

// Empty until the commercial terms and exact Stripe identities are confirmed.
// Never use this comparison data to authorize a Project operation.
const approvedBenefits: readonly Binding[] = [];

export function offerBenefits(scope: Scope, productId: string, priceId: string,
  bindings: readonly Binding[] = approvedBenefits, trial = false): PlanBenefits | null {
  if (!scope.accountId || typeof scope.liveMode !== 'boolean' || !productId || !priceId) return null;
  const matches = bindings.filter(binding => binding.accountId === scope.accountId &&
    binding.liveMode === scope.liveMode && binding.priceId === priceId);
  if (matches.length !== 1 || matches[0].productId !== productId) return null;
  const benefits = trial ? matches[0].trialBenefits : matches[0].benefits;
  if (!benefits || !Array.isArray(benefits.includes) || benefits.includes.some(feature => !features.includes(feature)) ||
    new Set(benefits.includes).size !== benefits.includes.length) return null;
  const limits = [benefits.ownedProjects, benefits.modelFileBytes, benefits.revisionsPerProject];
  return limits.every(value => value === undefined || (Number.isSafeInteger(value) && value >= 0)) ? benefits : null;
}

/** Describe only verified differences. An unspecified limit has no numeric meaning. */
export function compareBenefits(current: PlanBenefits | null, offer: PlanBenefits | null) {
  const changes: string[] = [];
  if (!current || !offer) return changes;
  const limits = [
    ['ownedProjects', 'Owned Projects'],
    ['modelFileBytes', 'Model File storage in bytes'],
    ['revisionsPerProject', 'Estimate revisions per Project'],
  ] as const;
  for (const [key, label] of limits) {
    const from = current[key];
    const to = offer[key];
    if (from !== undefined && to !== undefined && from !== to) {
      changes.push(label + ' from ' + from.toLocaleString('en-US') + ' to ' + to.toLocaleString('en-US'));
    }
  }
  for (const feature of features) {
    if (current.includes.includes(feature) && !offer.includes.includes(feature)) changes.push(feature + ' is absent from this offer’s benefits list');
    if (!current.includes.includes(feature) && offer.includes.includes(feature)) changes.push(feature + ' is listed on this offer');
  }
  return changes;
}

export function subscriptionBenefits(scope: Scope, subscription: Subscription | undefined,
  bindings: readonly Binding[] = approvedBenefits) {
  if (!subscription || !subscription.productId || subscription.liveMode !== scope.liveMode ||
    subscription.priceIds.length !== 1 || !['active', 'trialing'].includes(subscription.status)) return null;
  return offerBenefits(scope, subscription.productId, subscription.priceIds[0], bindings, subscription.status === 'trialing');
}

export function projectCapacity(benefits: PlanBenefits | null, used: number | undefined) {
  const limit = benefits?.ownedProjects;
  if (limit === undefined || used === undefined || !Number.isSafeInteger(used) || used < 0) return null;
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    over: Math.max(0, used - limit),
  };
}
