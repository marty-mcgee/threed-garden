import 'server-only';

import { and, asc, desc, eq, exists, gt, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { activeSuperAdminScope } from '@/libraries/auth/super-admin';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { project, projectAssets, projectShareInvitations as invitations, projectSupportSessions } from '@/libraries/schema/project';
import { threedScenarios, threedSimulations, threedSimulationResults } from '@/libraries/schema/threed';
import { lockUsersAdmin, readAdminUser, UserAdminError } from '@/libraries/services/users/admin';

import { isProjectInvitationId, projectShareId, PROJECT_SUPPORT_MINUTES } from './sharing-contract';

export { projectShareId as supportProjectId, PROJECT_SUPPORT_MINUTES } from './sharing-contract';
const support = projectSupportSessions;
const targetUser = alias(User, 'support_project_owner');
const privateProject = () => sql`${project.isPublic} is not true`;

export async function listProjectsForSupport(actorId: string, ownerId: string) {
  const owner = await readAdminUser(actorId, ownerId);
  if (owner.isDeleted || actorId === ownerId) return null;
  const [projects, history] = await Promise.all([
    db.select({ id: project.id, name: project.name, isActive: project.isActive }).from(project)
      .where(and(eq(project.userId, ownerId), privateProject())).orderBy(asc(project.name), asc(project.id)),
    db.select({ id: support.id, projectId: support.projectId, actorName: User.name, actorUserId: support.actorUserId,
      reason: support.reason, createdAt: support.createdAt }).from(support)
      .leftJoin(User, eq(User.id, support.actorUserId)).where(eq(support.projectOwnerId, ownerId))
      .orderBy(desc(support.createdAt), desc(support.id)).limit(20),
  ]);
  return { owner, projects, history };
}

export async function startProjectSupportView(actorId: string, ownerId: string, projectId: number, input: unknown) {
  const reason = typeof input === 'string' ? input.trim() : '';
  if (!reason || [...reason].length > 500) throw new UserAdminError(400, 'Enter a support reason up to 500 characters.');
  if (actorId === ownerId) throw new UserAdminError(404, 'Private Project unavailable.');
  return db.transaction(async tx => {
    await lockUsersAdmin(tx, actorId);
    const [owned] = await tx.select({ id: project.id }).from(project)
      .innerJoin(User, and(eq(User.id, project.userId), eq(User.isDeleted, false)))
      .where(and(eq(project.id, projectId), eq(project.userId, ownerId), privateProject())).for('share');
    if (!owned) throw new UserAdminError(404, 'Private Project unavailable.');
    const [opened] = await tx.insert(support).values({
      actorUserId: actorId,
      projectOwnerId: ownerId,
      projectId,
      reason,
      expiresAt: sql`now() + ${PROJECT_SUPPORT_MINUTES} * interval '1 minute'`,
    }).returning({ id: support.id });
    return opened.id;
  });
}

// Only the support pages and verified Scene read entry points use this check.
export async function readProjectSupportView(actorId: string | undefined, sessionId: string, projectId: number, ownerId?: string) {
  if (!actorId || !isProjectInvitationId(sessionId) || !projectShareId(String(projectId))) return null;
  const [view] = await db.select({
    id: support.id,
    userId: support.projectOwnerId,
    projectId: support.projectId,
    projectName: project.name,
    reason: support.reason,
    expiresAt: support.expiresAt,
    invitationId: support.invitationId,
  }).from(support)
    .innerJoin(User, eq(User.id, support.actorUserId))
    .innerJoin(project, and(eq(project.id, support.projectId), eq(project.userId, support.projectOwnerId), privateProject()))
    .innerJoin(targetUser, and(eq(targetUser.id, support.projectOwnerId), eq(targetUser.isDeleted, false)))
    .where(and(
      eq(support.id, sessionId),
      eq(support.actorUserId, actorId),
      ne(support.actorUserId, support.projectOwnerId),
      or(
        and(isNull(support.invitationId), activeSuperAdminScope()),
        and(eq(User.isActive, true), eq(User.isDeleted, false), isNotNull(User.emailVerified), isNotNull(support.invitationId),
          eq(targetUser.isActive, true), exists(db.select({ id: invitations.id }).from(invitations).where(and(
            eq(invitations.id, support.invitationId),
            eq(invitations.projectId, support.projectId),
            eq(invitations.ownerUserId, support.projectOwnerId),
            eq(invitations.acceptedByUserId, support.actorUserId),
            eq(invitations.role, 'support'),
            sql`lower(${User.email}) = ${invitations.recipientEmail}`,
            isNull(invitations.revokedAt),
          )))),
      ),
      eq(support.projectId, projectId),
      ownerId ? eq(support.projectOwnerId, ownerId) : undefined,
      isNull(support.endedAt),
      gt(support.expiresAt, sql`now()`),
    )).limit(1);
  return view ?? null;
}

export async function endProjectSupportView(actorId: string, sessionId: string, projectId: number, ownerId: string) {
  if (!isProjectInvitationId(sessionId)) return;
  await db.transaction(async tx => {
    await lockUsersAdmin(tx, actorId);
    await tx.update(support).set({ endedAt: sql`now()` }).where(and(eq(support.id, sessionId),
      eq(support.actorUserId, actorId), eq(support.projectId, projectId),
      eq(support.projectOwnerId, ownerId), isNull(support.invitationId), isNull(support.endedAt)));
  });
}

export async function readProjectSupportRecords(actorId: string, sessionId: string, projectId: number, ownerId: string | undefined, resultPage: number) {
  const view = await readProjectSupportView(actorId, sessionId, projectId, ownerId);
  if (!view) return null;
  const recordOwnerId = view.userId;
  const pageSize = 25;
  const [assets, scenarios, simulations, results] = await Promise.all([
    db.select({ id: projectAssets.assetId, type: projectAssets.assetType, moduleId: projectAssets.moduleId,
      isActive: projectAssets.isActive }).from(projectAssets)
      .where(and(eq(projectAssets.projectId, projectId), eq(projectAssets.userId, recordOwnerId)))
      .orderBy(asc(projectAssets.assetType), asc(projectAssets.assetId)),
    db.select({ id: threedScenarios.id, name: threedScenarios.name, description: threedScenarios.description,
      setup: threedScenarios.setup, isActive: threedScenarios.isActive }).from(threedScenarios)
      .where(and(eq(threedScenarios.projectId, projectId), eq(threedScenarios.userId, recordOwnerId))).orderBy(asc(threedScenarios.name)),
    db.select({ id: threedSimulations.id, name: threedSimulations.name, description: threedSimulations.description,
      definition: threedSimulations.definition, isActive: threedSimulations.isActive }).from(threedSimulations)
      .where(and(eq(threedSimulations.projectId, projectId), eq(threedSimulations.userId, recordOwnerId))).orderBy(asc(threedSimulations.name)),
    db.select({ id: threedSimulationResults.id, status: threedSimulationResults.status,
      name: sql<string>`${threedSimulationResults.snapshot}->>'name'`,
      report: threedSimulationResults.report, startedAt: threedSimulationResults.clientStartedAt }).from(threedSimulationResults)
      .where(and(eq(threedSimulationResults.projectId, projectId), eq(threedSimulationResults.userId, recordOwnerId)))
      .orderBy(desc(threedSimulationResults.createdAt), desc(threedSimulationResults.id)).limit(pageSize + 1).offset((resultPage - 1) * pageSize),
  ]);
  return { view, assets, scenarios, simulations, results: results.slice(0, pageSize), hasNextPage: results.length > pageSize };
}
