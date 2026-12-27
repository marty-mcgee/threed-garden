const assert = require('node:assert/strict');
const { measureProductCohort } = require('../services/dashboard/product-metrics.ts');

const day = 1440;
const month = day * 30;
const account = (...observations) => ({
  ageMinutes: month,
  observations,
});
const event = (event, minute) => ({
  event,
  minute,
});
const measure = (...timelines) => measureProductCohort(() => timelines, 'synthetic');
const disabled = () => assert.fail('Disabled measurement read input');
assert.equal(measureProductCohort(disabled), null);
assert.equal(measureProductCohort(disabled, 'live'), null);
assert.equal(measure().firstProject.fraction, null);
assert.equal(measure().medianDesignMinutes, null);

const sessions = [
  account(
    event('saved', 12),
    event('created', 0),
    event('created', 1),
    event('saved', 12),
    event('designed', 4),
    event('estimated', 10),
    event('estimated', 11),
    event('sessionStarted', 7 * day),
    event('sessionStarted', 7 * day + 10),
    event('checkoutStarted', 13),
    event('checkoutStarted', 18),
    event('subscriptionConfirmed', 19),
    event('paymentConfirmed', 19),
    event('paymentConfirmed', 20),
    {
      ...event('cancelled', 30),
      reason: 'cost',
    },
    event('cancelled', 31),
  ),
  account(
    event('saved', 0),
    event('created', 1),
    event('designed', 11),
    event('estimated', month),
    event('sessionStarted', 8 * day),
    event('checkoutStarted', 0),
    event('subscriptionConfirmed', day),
    event('cancelled', day + 1),
  ),
  account(event('checkoutStarted', month - day), event('paymentConfirmed', month - 1)),
  account(event('checkoutStarted', 100), event('checkoutStarted', 101)),
  {
    ageMinutes: 8 * day,
    observations: [event('sessionStarted', 8 * day - 1)],
  },
  {
    ageMinutes: 7 * day,
    observations: [event('sessionStarted', 7 * day)],
  },
];
const report = measure(...sessions);
for (const [metric, count, eligible] of [
  ['firstProject', 2, 4],
  ['firstSave', 1, 2],
  ['firstDesign', 2, 2],
  ['firstEstimate', 1, 2],
  ['sevenDayReturn', 2, 5],
  ['checkoutStarted', 4, 4],
  ['subscriptionConfirmed', 2, 4],
  ['paidConversion', 1, 4],
  ['upgradeAbandonment', 2, 3],
]) {
  assert.deepEqual(report[metric], {
    count,
    eligible,
    fraction: count / eligible,
  }, metric);
}
assert.equal(report.medianDesignMinutes, 7);
assert.equal(report.cancellationReasons.eligible, 2);
assert.equal(report.cancellationReasons.counts.cost, 1);
assert.equal(report.cancellationReasons.counts.declined, 1);
assert.deepEqual(measure(...sessions.toReversed()), report);
for (const invalid of [
  event('checkoutReturn', 1),
  event('saved', -1),
  event('created', month + 1),
  event('created', NaN),
  {
    ...event('cancelled', 1),
    reason: 'private free text',
  },
  {
    ...event('created', 1),
    name: 'private',
  },
]) assert.throws(() => measure(account(invalid)), /Invalid observation/);
assert.throws(() => measure({
  ...account(),
  userId: 123,
}), /Invalid timeline/);
console.log('PASS: Synthetic account cohorts, maturity, retries, billing confirmation, restricted fields and disabled measurement.');
