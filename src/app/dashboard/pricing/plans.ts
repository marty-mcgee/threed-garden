export const plans = [
  {
    name: 'Explorer',
    purpose: 'Try a home design or build a first soccer drill.',
    monthly: 0,
    projects: 2,
    storageGB: 0.5,
  },
  {
    name: 'Creator',
    purpose: 'Keep multiple designs, Scenarios and uploaded assets in progress.',
    monthly: 12,
    projects: 20,
    storageGB: 10,
  },
  {
    name: 'Studio',
    purpose: 'Manage a larger portfolio and media library under one account.',
    monthly: 29,
    projects: 100,
    storageGB: 50,
  },
] as const;

export type Plan = typeof plans[number];

export function annualPrice(plan: Plan) {
  return plan.monthly * 10;
}

export function estimatePlan(projects: string, storage: string) {
  const projectCount = Number(projects);
  const storageGB = Number(storage);
  if (!projects.trim() || !storage.trim() || !Number.isSafeInteger(projectCount) ||
      projectCount < 0 || !Number.isFinite(storageGB) || storageGB < 0) return undefined;
  return plans.find(plan => projectCount <= plan.projects && storageGB <= plan.storageGB) ?? null;
}
