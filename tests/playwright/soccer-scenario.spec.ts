import { expect, test } from '@playwright/test';
import { playwrightDemos } from '../../src/libraries/services/multimedia/playwright-capture-contract';
import { openGuestDemo } from './local-demo';
import { expectSoccerScenarioCompleted, waitForSoccerScenario } from './soccer-scenario';

const completed = 'Soccer Run + Kick finished · 6 of 6 Simulations completed successfully.';
const simultaneous = playwrightDemos['soccer-run-and-kick-simultaneously'].label;
const results = [
  'Farmer Boy Run + Kick · completed',
  'Farmer Girl Run + Kick · completed',
  'Farmer Joey Run + Kick · completed',
  'Farmer Kate Run + Kick · completed',
  'Gardener Marty Run + Kick · completed',
  'Scare Crow Run + Kick · completed',
];

const cases = [
  { name: 'accepts the simultaneous Scenario', scenarioName: simultaneous, summary: `${simultaneous} finished · 6 of 6 Simulations completed successfully.`, rows: results, success: true },
  { name: 'accepts all six Simulations in order', summary: completed, rows: results, success: true },
  { name: 'rejects a reported kick miss', summary: 'Soccer Run + Kick finished · 5 of 6 Simulations completed successfully.', rows: [...results.slice(0, 5), 'Scare Crow Run + Kick · failed · Kick miss'], success: false },
  { name: 'rejects a stopped Scenario', summary: 'Scenario stopped at Simulation 3. Kick missed.', rows: results.slice(0, 2), success: false },
  { name: 'rejects rows in the wrong order despite the success summary', summary: completed, rows: [...results].reverse(), success: false },
];

for (const { name, scenarioName, summary, rows, success } of cases) {
  test(`Soccer Scenario capture ${name}`, async ({ page }) => {
    await page.setContent(`<section aria-label="Scenario sequences">
      <p role="status">Soccer Run + Kick · 1 of 6 · Farmer Boy Run + Kick</p>
      <ol aria-label="Scenario results"></ol>
    </section>`);
    await page.evaluate(({ summary, rows }) => {
      window.setTimeout(() => {
        const list = document.querySelector('ol')!;
        for (const row of rows) {
          const item = document.createElement('li');
          item.textContent = row;
          list.appendChild(item);
        }
        document.querySelector('[role=status]')!.textContent = summary;
      }, 50);
    }, { summary, rows });

    await waitForSoccerScenario(page, 3_000, scenarioName);
    const assertion = expectSoccerScenarioCompleted(page, scenarioName);
    if (success) await assertion;
    else await expect(assertion).rejects.toThrow();
  });
}

test('guest demo context blocks mutation requests', async ({ browser }) => {
  const { context, close } = await openGuestDemo(browser);
  try {
    const page = await context.newPage();
    const origin = 'http://playwright-fixture.invalid';
    await page.route(`${origin}/`, route => route.fulfill({ contentType: 'text/html', body: '<main>Guest fixture</main>' }));
    await page.goto(origin);
    const blocked = page.waitForEvent('requestfailed', {
      predicate: request => request.url() === `${origin}/mutation` && request.method() === 'POST',
    });
    await page.evaluate(() => fetch('/mutation', { method: 'POST' }).catch(() => undefined));
    expect((await blocked).failure()?.errorText).toMatch(/^net::ERR_BLOCKED_BY_CLIENT(?:\.Inspector)?$/);
  } finally {
    await close();
  }
});
