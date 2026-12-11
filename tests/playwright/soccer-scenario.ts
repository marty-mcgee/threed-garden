import { expect, type Page } from '@playwright/test';

export const soccerScenarioName = 'Soccer Run + Kick';
const characters = [
  'Farmer Boy',
  'Farmer Girl',
  'Farmer Joey',
  'Farmer Kate',
  'Gardener Marty',
  'Scare Crow',
];

export function soccerScenarioPanel(page: Page) {
  return page.getByRole('region', { name: 'Scenario sequences', exact: true });
}

export async function waitForSoccerScenario(page: Page, timeout: number, scenarioName = soccerScenarioName) {
  const status = soccerScenarioPanel(page).getByRole('status');
  const escapedName = scenarioName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const terminal = new RegExp(`^(?:${escapedName} finished · \\d+ of \\d+ Simulations completed successfully\\.|Scenario stopped\\b)`);
  await expect(status).toHaveText(terminal, { timeout });
}

export async function expectSoccerScenarioCompleted(page: Page, scenarioName = soccerScenarioName) {
  const panel = soccerScenarioPanel(page);
  const count = characters.length;
  await expect(panel.getByRole('status')).toHaveText(
    `${scenarioName} finished · ${count} of ${count} Simulations completed successfully.`,
    { timeout: 1_000 },
  );
  await expect(panel.getByRole('list', { name: 'Scenario results' }).getByRole('listitem')).toHaveText(
    characters.map(character => `${character} Run + Kick · completed`),
    { timeout: 1_000 },
  );
}
