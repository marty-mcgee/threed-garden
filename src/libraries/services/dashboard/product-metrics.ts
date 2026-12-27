// Offline analysis only. One anonymous timeline per newly registered account.
const workflows = [
  'templateCreated',
  'assemblyMerged',
  'proposalApproved',
  'versionRecorded',
  'versionRecovered',
  'commentPosted',
] as const;

const events = [
  ...workflows,
  'created',
  'saved',
  'designed',
  'estimated',
  'sessionStarted',
  'checkoutStarted',
  'subscriptionConfirmed',
  'paymentConfirmed',
  'cancelled',
] as const;

const reasons = [
  'cost',
  'missingFeature',
  'noLongerNeeded',
  'other',
] as const;

type Reason = typeof reasons[number];
type Observation = {
  minute: number;
} & ({
  event: Exclude<typeof events[number], 'cancelled'>;
} | {
  event: 'cancelled';
  reason?: Reason;
});

export type AccountTimeline = {
  ageMinutes: number;
  observations: readonly Observation[];
};

const day = 1440;
const month = 30 * day;

function validMinute(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

function validate(timeline: AccountTimeline) {
  if (!validMinute(timeline.ageMinutes) || !Array.isArray(timeline.observations)
    || Object.keys(timeline).some(key => key !== 'ageMinutes' && key !== 'observations')) {
    throw new Error('Invalid timeline');
  }
  for (const item of timeline.observations) {
    if (!validMinute(item.minute) || item.minute > timeline.ageMinutes || !events.includes(item.event)
      || Object.keys(item).some(key => key !== 'minute' && key !== 'event' &&
        !(key === 'reason' && item.event === 'cancelled' && reasons.includes(item.reason!)))) {
      throw new Error('Invalid observation');
    }
  }
}

function rate(count: number, eligible: number) {
  return {
    count,
    eligible,
    fraction: eligible ? count / eligible : null,
  };
}

/** No browser or server collector. Disabled calls never request the input. */
export function measureProductCohort(read: () => readonly AccountTimeline[], mode: 'disabled' | 'synthetic' = 'disabled') {
  if (mode !== 'synthetic') return null;
  let weekEligible = 0;
  let returning = 0;
  let eligible = 0;
  let created = 0;
  let saved = 0;
  let estimated = 0;
  let started = 0;
  let confirmed = 0;
  let paid = 0;
  let matureStarts = 0;
  let abandoned = 0;
  let cancelled = 0;
  const outcomes = workflows.map(event => ({
    event,
    reached: 0,
    started: 0,
    paid: 0,
  }));
  const designMinutes: number[] = [];
  const cancellations = {
    cost: 0,
    missingFeature: 0,
    noLongerNeeded: 0,
    other: 0,
    declined: 0,
  };
  for (const timeline of read()) {
    validate(timeline);
    const { observations, ageMinutes } = timeline;
    if (ageMinutes >= 8 * day) {
      weekEligible++;
      if (observations.some(item => item.event === 'sessionStarted' &&
        item.minute >= 7 * day && item.minute < 8 * day)) returning++;
    }
    if (ageMinutes < month) continue;
    eligible++;
    const ordered = observations.filter(item => item.minute < month).sort((a, b) => a.minute - b.minute);
    const first = (event: Observation['event'], after = 0) =>
      ordered.find(item => item.event === event && item.minute >= after)?.minute;
    const project = first('created');
    if (project !== undefined) {
      created++;
      if (first('saved', project) !== undefined) saved++;
      if (first('estimated', project) !== undefined) estimated++;
      const design = first('designed', project);
      if (design !== undefined) designMinutes.push(design - project);
    }
    const subscription = first('subscriptionConfirmed');
    const checkout = first('checkoutStarted');
    for (const outcome of outcomes) {
      const activity = first(outcome.event);
      if (activity === undefined) continue;
      outcome.reached++;
      // A later retry cannot turn a pre-existing checkout into a new one.
      if (checkout === undefined || checkout <= activity || (subscription !== undefined && subscription < checkout)) continue;
      outcome.started++;
      if (subscription !== undefined && first('paymentConfirmed', subscription) !== undefined) outcome.paid++;
    }
    if (checkout !== undefined && (subscription === undefined || checkout <= subscription)) {
      started++;
      if (checkout < month - day) {
        matureStarts++;
        if (subscription === undefined || subscription >= checkout + day) abandoned++;
      }
    }
    if (subscription === undefined) continue;
    confirmed++;
    if (first('paymentConfirmed', subscription) !== undefined) paid++;
    const cancellation = ordered.find(item => item.event === 'cancelled' && item.minute >= subscription);
    if (cancellation?.event === 'cancelled') {
      cancelled++;
      cancellations[cancellation.reason ?? 'declined']++;
    }
  }
  designMinutes.sort((a, b) => a - b);
  const middle = Math.floor(designMinutes.length / 2);
  return {
    professionalWorkflows: outcomes.map(outcome => ({
      event: outcome.event,
      adoption: rate(outcome.reached, eligible),
      subsequentCheckout: rate(outcome.started, outcome.reached),
      paidAfterCheckout: rate(outcome.paid, outcome.started),
    })),
    firstProject: rate(created, eligible),
    firstSave: rate(saved, created),
    firstDesign: rate(designMinutes.length, created),
    medianDesignMinutes: designMinutes.length
      ? (designMinutes[middle] + designMinutes[Math.floor((designMinutes.length - 1) / 2)]) / 2
      : null,
    firstEstimate: rate(estimated, created),
    sevenDayReturn: rate(returning, weekEligible),
    checkoutStarted: rate(started, eligible),
    subscriptionConfirmed: rate(confirmed, eligible),
    paidConversion: rate(paid, eligible),
    upgradeAbandonment: rate(abandoned, matureStarts),
    cancellationReasons: {
      eligible: cancelled,
      counts: cancellations,
    },
  };
}
