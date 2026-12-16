import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, test, type APIRequestContext, type APIResponse } from '@playwright/test';
import { exportCapture } from '../../src/libraries/scripts/capture-media';
import {
  createProjectCharacterLibraryPlacementRequest,
  createProjectModelLibraryPlacementRequest,
} from '../../src/libraries/services/threed/markers/library-placement-client-core';
import type { SimulationDefinition, SimulationStep } from '../../src/libraries/services/threed/simulations/simulation-input';
import { localDemoUrl } from './local-demo';
import { soccerScenarioPanel } from './soccer-scenario';

const viewport = { width: 1280, height: 720 };
const scenarioName = 'Starter Soccer Run + Kick';
const simulations = [
  { name: 'Run to the Ball', slug: 'starter-run-to-ball', action: 'runToTarget', timeoutMs: 20_000 },
  { name: 'Kick the Ball', slug: 'starter-kick-ball', action: 'kickBall', timeoutMs: 10_000 },
] as const;

async function readData<T>(response: APIResponse, operation: string): Promise<T> {
  const result = await response.json();
  if (!response.ok() || result.success !== true) {
    throw new Error(operation + ' failed (HTTP ' + response.status() + '): ' + (result.error ?? 'Request failed.'));
  }
  return result.data as T;
}

async function create<T>(request: APIRequestContext, path: string, data: object): Promise<T> {
  return readData<T>(await request.post(localDemoUrl(path), { data, maxRedirects: 0 }), 'POST ' + path);
}

async function readStarterScenario(request: APIRequestContext, scenarioId: string) {
  expect(scenarioId).toMatch(/^[1-9]\d*$/);
  const saved = await readData<{ id: number; projectId: number; projectName: string; name: string; setup: { simulationIds: number[] } }>(
    await request.get(localDemoUrl('/api/threed/scenarios?id=' + scenarioId)), 'Read saved starter Scenario',
  );
  expect(saved.name).toBe(scenarioName);
  expect(saved.projectName).toMatch(/^Starter Soccer Demo [\da-f]{8}$/);
  expect(saved.setup.simulationIds).toHaveLength(simulations.length);
  return { projectId: saved.projectId, scenarioId: saved.id, simulationIds: saved.setup.simulationIds };
}

async function provisionStarterScenario(request: APIRequestContext, userId: string, resumeProjectId?: string) {
  const library = await readData<Array<{ id: number; name: string; isMovable: boolean; canManage: boolean; scaleMultiplier: string | number | null }>>(
    await request.get(localDemoUrl('/api/threed/characters?scope=library&search=Farmer%20Kate')),
    'Find Farmer Kate in the Character Library',
  );
  const character = library.find(item => item.name === 'Farmer Kate' && item.isMovable);
  if (!character) throw new Error('Farmer Kate is unavailable as a movable Character in the signed-in Character Library.');


  let projectId: number;
  let threedId: number;
  let suffix: string;
  if (resumeProjectId) {
    expect(resumeProjectId).toMatch(/^[1-9]\d*$/);
    const existing = await readData<{ id: number; userId: string; isPublic: boolean; name: string; metadata: { projectTemplateKey?: string } }>(
      await request.get(localDemoUrl('/api/project?id=' + resumeProjectId)), 'Read the starter Project',
    );
    const match = /^Starter Soccer Demo ([\da-f]{8})$/.exec(existing.name);
    if (existing.userId !== userId || existing.isPublic || !match || existing.metadata?.projectTemplateKey !== 'threed-starter') {
      throw new Error('Resume requires an owned private Starter Soccer Demo Project.');
    }
    const modules = await readData<{ threed: Array<{ id: number }> }>(
      await request.get(localDemoUrl('/api/project/modules?projectId=' + existing.id)), 'Read the starter ThreeD module',
    );
    const markers = await readData<unknown[]>(
      await request.get(localDemoUrl('/api/project/threed-markers?projectId=' + existing.id)), 'Read the starter placements',
    );
    expect(modules.threed).toHaveLength(1);
    expect(markers, 'Resume setup only while the demo Project is empty').toHaveLength(0);
    projectId = existing.id;
    threedId = modules.threed[0].id;
    suffix = match[1];
  } else {
    suffix = randomUUID().slice(0, 8);
    const starter = await create<{ project: { id: number; isPublic: boolean }; moduleIds: { threed: number } }>(
      request, '/api/project/templates', {
        name: 'Starter Soccer Demo ' + suffix,
        templateKey: 'threed-starter',
        isPublic: false,
      },
    );
    expect(starter.project.isPublic).toBe(false);
    projectId = starter.project.id;
    threedId = starter.moduleIds.threed;
  }
  expect(threedId).toBeGreaterThan(0);
  console.log('Private starter Project #' + projectId + ' / ' + localDemoUrl('/dashboard/scene?projectId=' + projectId));

  let characterId = character.id;
  if (!character.canManage) {
    const response = await request.post(localDemoUrl('/api/threed/duplicate'), {
      data: { kind: 'character', sourceId: character.id, name: 'Farmer Kate (Starter ' + suffix + ')', requestKey: randomUUID() },
      maxRedirects: 0,
    });
    const copy = await response.json();
    if (!response.ok()) throw new Error('Copy the public Character (HTTP ' + response.status() + '): ' + copy.error);
    expect(copy.id).toBeGreaterThan(0);
    characterId = copy.id;
  }

  const actor = await create<{ marker: { markerId: string } }>(
    request, '/api/project/threed-markers', createProjectCharacterLibraryPlacementRequest({
      projectId: String(projectId), threedId, character: { ...character, id: characterId }, position: { x: -8, y: 0.5, z: 0 },
    }),
  );
  const model = await create<{ id: number; modelName: string }>(request, '/api/threed/models', {
    modelName: 'Starter Soccer Ball ' + suffix,
    modelType: 'procedural',
    filePath: '',
    isActive: true,
    status: 'active',
    isLibraryItem: true,
    isPublic: false,
    isDefault: false,
    scale: '1.0',
    metadata: { fallbackShape: 'sphere' },
  });
  const ball = await create<{ markerId: string }>(request, '/api/project/threed-markers', {
    ...createProjectModelLibraryPlacementRequest({
      projectId: String(projectId), threedId, model, position: { x: 0, y: 0.4, z: 0 },
      scaleMultiplier: 0.72, placementRole: 'object',
    }),
    metadata: { physicsMode: 'ball' },
  });

  const simulationIds: number[] = [];
  for (const { name, slug, action, timeoutMs } of simulations) {
    const step: SimulationStep = {
      id: slug, action, timeoutMs, onFailure: 'stop',
      actorMarkerId: actor.marker.markerId, targetMarkerId: ball.markerId,
    };
    const definition: SimulationDefinition = { version: 1, steps: [step], observations: [] };
    const { id } = await create<{ id: number }>(request, '/api/threed/simulations', {
      projectId, threedId, name, slug, isActive: true, definition,
    });
    simulationIds.push(id);
  }
  const scenario = await create<{ id: number }>(request, '/api/threed/scenarios', {
    projectId, threedId, name: scenarioName, slug: 'starter-soccer-run-and-kick', isActive: true,
    setup: { version: 1, kind: 'outline', environmentMarkerId: null, sensorGroupId: null, simulationIds },
  });
  const saved = await readData<{ setup: { simulationIds: number[] } }>(
    await request.get(localDemoUrl('/api/threed/scenarios?id=' + scenario.id)), 'Read back the Scenario',
  );
  expect(saved.setup.simulationIds).toEqual(simulationIds);
  return { projectId, scenarioId: scenario.id, simulationIds };
}

test('build and capture a private starter Scenario', async ({ browser }) => {
  const context = await browser.newContext({ viewport, colorScheme: 'dark' });
  try {
    const page = await context.newPage();
    await page.bringToFront();
    await page.goto(localDemoUrl('/auth/sign-in'), { waitUntil: 'domcontentloaded' });
    console.log('Sign in to ThreeD Garden in the dedicated Edge window.');
    let userId: string | undefined;
    await expect.poll(async () => {
      const response = await context.request.get(localDemoUrl('/api/auth/session'), { maxRedirects: 0 });
      userId = response.ok() ? (await response.json())?.user?.id : undefined;
      return Boolean(userId);
    }, { timeout: 420_000, intervals: [2000], message: 'Wait for a signed-in ThreeD Garden session' }).toBe(true);

    const request = context.request;
    const replayScenarioId = process.env.THREED_CAPTURE_STARTER_SCENARIO_ID;
    const resumeProjectId = process.env.THREED_CAPTURE_STARTER_PROJECT_ID;
    const { projectId, scenarioId, simulationIds } = replayScenarioId
      ? await readStarterScenario(request, replayScenarioId)
      : await provisionStarterScenario(request, userId!, resumeProjectId);
    console.log('Saved Scenario #' + scenarioId + ' / Simulations ' + simulationIds.join(', '));
    const sceneUrl = localDemoUrl('/dashboard/scene?projectId=' + projectId);
    const kick = await readData<{ kickMappings: unknown[] }>(
      await request.get(localDemoUrl('/api/project/simulations?projectId=' + projectId + '&id=' + simulationIds[1])),
      'Read the kick Animation mappings',
    );
    expect(kick.kickMappings.length, 'The placed Character needs an active foot-kick Action').toBeGreaterThan(0);

    await page.goto(sceneUrl, { waitUntil: 'domcontentloaded' });
    const workspace = page.getByTestId('project-scene-workspace');
    await expect(workspace).toHaveAttribute('aria-busy', 'false', { timeout: 60_000 });
    const view = page.getByTitle('3D View', { exact: true });
    await view.click();
    const canvas = workspace.locator('canvas[data-graphics-context]').first();
    await expect(canvas).toHaveAttribute('data-graphics-context', /^(webgpu|webgl2)$/, { timeout: 60_000 });

    const tour = page.getByRole('region', { name: 'Project Tour', exact: true });
    const tools = page.getByRole('button', { name: 'Tools', exact: true });
    if (!replayScenarioId && !await tour.isVisible()) {
      await tools.click();
      await page.getByRole('menuitem', { name: 'Project Tour', exact: true }).click();
    }
    if (!replayScenarioId) {
      const grass = tour.getByRole('button', { name: /^Flat Grass/ });
      if (!await grass.isVisible()) await tour.getByRole('button', { name: /Choose Environment/ }).click();
      await grass.click();
      await expect(tour.getByText('Ready to Review and Save')).toBeVisible({ timeout: 60_000 });
      await tour.getByRole('button', { name: 'Frame Scene', exact: true }).click();
      const save = page.waitForResponse(response =>
        response.request().method() === 'PUT' && new URL(response.url()).pathname === '/api/project/threed-markers',
      );
      await tour.getByRole('button', { name: 'Save Project', exact: true }).click();
      expect((await save).ok(), 'Save the reviewed starter Scene').toBe(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(workspace).toHaveAttribute('aria-busy', 'false', { timeout: 60_000 });
      await expect(canvas).toHaveAttribute('data-graphics-context', /^(webgpu|webgl2)$/, { timeout: 60_000 });
      if (await tour.isVisible()) await tour.getByRole('button', { name: 'Close Project Tour' }).click();
    }

    const panel = soccerScenarioPanel(page);
    if (!await panel.isVisible()) {
      await tools.click();
      await page.getByRole('menuitem', { name: 'Simulations', exact: true }).click();
    }
    if (await tour.isVisible()) await tour.getByRole('button', { name: 'Close Project Tour' }).click();
    const handle = page.getByRole('button', { name: 'Move simulations panel' });
    const bounds = await handle.boundingBox();
    if (bounds) {
      const x = bounds.x + 36;
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(viewport.width - bounds.width + 28, y, { steps: 8 });
      await page.mouse.up();
    }
    await page.addStyleTag({ content: 'button[aria-label^="Account menu"] { visibility: hidden; }' });
    const run = panel.getByRole('button', { name: 'Run Scenario: ' + scenarioName, exact: true });
    await expect(run).toBeEnabled({ timeout: 30_000 });
    const captures = resolve('reference/captures');
    await mkdir(captures, { recursive: true });
    const directory = await mkdtemp(join(captures, 'starter-soccer-' + projectId + '-'));
    console.log('Capture directory: ' + directory);
    await page.screenshot({ path: join(directory, '01-scenario.png') });

    await page.screencast.start({ path: join(directory, 'capture.webm'), size: viewport, fps: 30 });
    try {
      await page.waitForTimeout(1_000);
      await run.click();
      const summary = panel.getByRole('status').filter({ hasText: /^(Starter Soccer Run \+ Kick finished|Scenario stopped)/ });
      await expect(summary).toBeVisible({ timeout: 70_000 });
      await expect(summary).toContainText('2 of 2 Simulations completed successfully.');
      const results = panel.getByRole('list', { name: 'Scenario results' }).getByRole('listitem');
      await expect(results).toHaveCount(2);
      for (const [index, simulation] of simulations.entries()) {
        const row = results.nth(index);
        await expect(row).toHaveText(new RegExp('^' + simulation.name + ' \\u00b7 completed'));
        const resultLink = row.getByRole('link', { name: /^Result #\d+$/ });
        await expect(resultLink).toBeVisible();
        const href = await resultLink.getAttribute('href');
        const runId = href?.split('/').at(-1);
        expect(runId).toBeTruthy();
        const result = await readData<{ simulationId: number; status: string; report: { outcomes: unknown[] } }>(
          await request.get(localDemoUrl('/api/threed/simulation-results?runId=' + runId)), 'Read saved Simulation result',
        );
        expect(result.simulationId).toBe(simulationIds[index]);
        expect(result.status).toBe('completed');
        expect(result.report.outcomes).toEqual([expect.objectContaining({ action: simulation.action, status: 'completed' })]);
        console.log(simulation.name + ' / ' + localDemoUrl(href!));
      }
      await page.screenshot({ path: join(directory, '02-scene.png') });
      await page.waitForTimeout(1_500);
    } catch (error) {
      const details = page.getByText(/^Simulation details /).first();
      if (await details.isVisible()) await details.click();
      await page.screenshot({ path: join(directory, 'failure.png') });
      throw error;
    } finally {
      await page.screencast.stop();
    }

    const movie = await exportCapture(directory);
    expect({ width: movie.width, height: movie.height }).toEqual(viewport);
    console.log(movie.seconds.toFixed(2) + ' s / ' + join(directory, 'demo.mp4'));
  } finally {
    await context.close();
  }
});

