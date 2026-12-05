import 'server-only';

export function stripeCustomerConfig(liveMode: boolean) {
  const modeKey = liveMode ? process.env.STRIPE_LIVE_SECRET_KEY : process.env.STRIPE_TEST_SECRET_KEY;
  const secretKey = modeKey ?? process.env.STRIPE_SECRET_KEY;
  const modeAccount = liveMode ? process.env.STRIPE_LIVE_ACCOUNT_ID : process.env.STRIPE_TEST_ACCOUNT_ID;
  const accountId = modeAccount ?? process.env.STRIPE_ACCOUNT_ID;
  const keyMode = /^(?:rk|sk)_(test|live)_.+$/.exec(secretKey ?? '')?.[1];
  if (!secretKey || keyMode !== (liveMode ? 'live' : 'test')) return null;
  if (!accountId || !/^(?:acct_)?[a-zA-Z0-9]+$/.test(accountId)) return null;
  return { secretKey, scope: { accountId, liveMode } };
}
