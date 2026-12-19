import { chromium, expect } from '@playwright/test';

const timeout = 8 * 60 * 1000;
const stripeCheckoutOrigin = 'https://checkout.stripe.com';

function isProductionHost(hostname: string) {
  const host = hostname.replace(/\.$/, '');
  return host === 'threedgarden.com' || host.endsWith('.threedgarden.com');
}

function readAppOrigin(value: string | undefined) {
  if (!value) throw new Error('Set THREED_CHECKOUT_REHEARSAL_ORIGIN to the isolated ThreeD App origin.');
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      isProductionHost(url.hostname)) {
    throw new Error('Use an isolated ThreeD App origin outside the production domain.');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('Use HTTPS for a deployed rehearsal or HTTP on loopback.');
  }
  return url.origin;
}

function isTestCheckout(url: URL) {
  return url.origin === stripeCheckoutOrigin && /^\/c\/pay\/cs_test_[A-Za-z0-9_]+\/?$/.test(url.pathname);
}

async function rehearse() {
  const origin = readAppOrigin(process.env.THREED_CHECKOUT_REHEARSAL_ORIGIN);
  const plan = process.env.THREED_CHECKOUT_REHEARSAL_PLAN?.trim();
  if (!plan) throw new Error('Set THREED_CHECKOUT_REHEARSAL_PLAN to the exact name of an approved monthly sandbox plan.');

  let stage = 'Open the rehearsal browser';
  const browser = await chromium.launch({ headless: false }).catch(() => {
    throw new Error('The rehearsal browser could not open. Install the Playwright Chromium browser.');
  });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (isProductionHost(url.hostname) || (url.origin === stripeCheckoutOrigin &&
          url.pathname.startsWith('/c/pay/') && !isTestCheckout(url))) {
        await route.abort('blockedbyclient');
        return;
      }
      await route.continue();
    });

    const page = await context.newPage();
    const plansPath = (url: URL) => url.origin === origin && url.pathname === '/plans';
    const sandboxBanner = page.getByText('Test mode · No real charges', { exact: true });

    stage = 'Verify Test mode on the isolated Plans page';
    await page.goto(origin + '/plans?billing=month');
    await sandboxBanner.waitFor();

    stage = 'Wait for sign-in by the test User';
    console.log('Sign in to the isolated ThreeD App with a test User that has no subscription.');
    await page.goto(origin + '/auth/sign-in?from=plans');
    await page.waitForURL(plansPath, { timeout });
    await page.goto(origin + '/plans?billing=month');
    await sandboxBanner.waitFor();

    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: plan, exact: true }) });
    const checkoutForm = card.locator('form').filter({ has: page.locator('input[name="environment"][value="test"]') });

    stage = 'Open Stripe Checkout for the selected Test plan';
    await Promise.all([
      page.waitForURL(isTestCheckout, { timeout: 30_000 }),
      checkoutForm.getByRole('button', { name: 'Get Started', exact: true }).click(),
    ]);
    const sessionId = new URL(page.url()).pathname.split('/').filter(Boolean).at(-1);
    console.log('Complete the Stripe sandbox payment in the browser using a Stripe test card.');

    stage = 'Verify the return for the same Checkout Session';
    await page.waitForURL(url => plansPath(url) && url.searchParams.get('session_id') === sessionId, { timeout });
    await sandboxBanner.waitFor();
    await page.getByRole('status').filter({ hasText: 'Checkout complete. Payment status: paid.' }).waitFor();

    stage = 'Verify the selected tier is the signed-in User’s Current Plan';
    await card.getByRole('button', { name: 'Current Plan', exact: true }).waitFor();
    stage = 'Verify the paid receipt saved by the Test webhook';
    const savedReceipt = page.getByRole('status').filter({ hasText: 'Payment receipt saved.' });
    await expect.poll(async () => {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 10_000 });
      return savedReceipt.isVisible();
    }, { timeout: 60_000, intervals: [1_000, 2_000, 5_000] }).toBe(true);
    console.log('PASS: the Test Checkout Session returned paid, the selected tier shows Current Plan, and the App has a saved paid receipt.');
  } catch {
    throw new Error(stage + ' did not complete. Recheck the pilot checklist for that step.');
  } finally {
    await browser.close();
  }
}

void rehearse().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
