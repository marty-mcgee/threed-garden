import 'server-only';
import { and, desc, eq, lt } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { learnGuides } from '@/libraries/schema/learn';
import { project } from '@/libraries/schema/project';
import { threedScenarios, threedSimulationResults, threedSimulations } from '@/libraries/schema/threed';

export const accountCollections = {
  projects: 'Projects',
  scenarios: 'Scenarios',
  simulations: 'Simulations',
  results: 'Simulation Results',
  guides: 'Learn Guides',
} as const;

export type AccountCollection = keyof typeof accountCollections;
const pageSize = 20;

export async function readAccountTotals(userId: string) {
  const [totals] = await db.select({
    projects: db.$count(project, eq(project.userId, User.id)),
    scenarios: db.$count(threedScenarios, eq(threedScenarios.userId, User.id)),
    simulations: db.$count(threedSimulations, eq(threedSimulations.userId, User.id)),
    results: db.$count(threedSimulationResults, eq(threedSimulationResults.userId, User.id)),
    guides: db.$count(learnGuides, eq(learnGuides.userId, User.id)),
  }).from(User).where(and(eq(User.id, userId), eq(User.isActive, true), eq(User.isDeleted, false)));
  return totals ?? null;
}

export async function readAccountUsage(userId: string, collection: AccountCollection, before?: number) {
  const totals = await readAccountTotals(userId);
  if (!totals) return null;

  const table = {
    projects: project,
    scenarios: threedScenarios,
    simulations: threedSimulations,
    results: threedSimulationResults,
    guides: learnGuides,
  }[collection];
  const scope = and(eq(table.userId, userId), before === undefined ? undefined : lt(table.id, before));
  async function list() {
    if ('runId' in table) {
      const rows = await db.select({ id: table.id, runId: table.runId, status: table.status }).from(table)
        .where(scope).orderBy(desc(table.id)).limit(pageSize + 1);
      return rows.map(row => ({
        id: row.id,
        name: `Result #${row.id} · ${row.status}`,
        href: `/admin/threed/simulation-results/${row.runId}`,
      }));
    }
    if ('title' in table) {
      const rows = await db.select({ id: table.id, name: table.title, slug: table.slug }).from(table)
        .where(scope).orderBy(desc(table.id)).limit(pageSize + 1);
      return rows.map(row => ({ ...row, href: `/learn/guides/${encodeURIComponent(row.slug)}` }));
    }
    const rows = await db.select({ id: table.id, name: table.name }).from(table)
      .where(scope).orderBy(desc(table.id)).limit(pageSize + 1);
    return rows.map(row => ({
      ...row,
      href: table === project ? `/dashboard/scene?projectId=${row.id}` : `/admin/threed/${collection}/${row.id}`,
    }));
  }
  const rows = await list();
  return {
    totals,
    rows: rows.slice(0, pageSize),
    next: rows.length > pageSize ? rows[pageSize - 1].id : null,
  };
}
