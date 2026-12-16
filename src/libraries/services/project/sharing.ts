import 'server-only';

import { and, asc, desc, eq, gt, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, type Transaction } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { project, projectShareInvitations as invitations, projectSupportSessions as support, projectUserPermissions as grants } from '@/libraries/schema/project';
import { isProjectInvitationId, PROJECT_INVITATION_DAYS, PROJECT_SUPPORT_MINUTES } from './sharing-contract';
import { hasProjectGrant } from './project-grants';

export class ProjectSharingError extends Error {
  constructor(public readonly code: 'missing' | 'invalid' | 'conflict', message: string) {
    super(message);
  }
}

const unavailable = () => new ProjectSharingError('missing', 'Project access is unavailable.');
const normalizeEmail = (email: string) => email.trim().toLowerCase();
const isCollaborator = (role: unknown): role is 'contributor' | 'editor' => role === 'contributor' || role === 'editor';
const activeAccounts = () => and(eq(User.isActive, true), eq(User.isDeleted, false));
const isPrivate = () => sql`${project.isPublic} is not true`;
const validOwner = alias(User, 'project_inviter');

async function lockProject(tx: Transaction, projectId: number, ownerId: string) {
  const [owner] = await tx.select({ email: User.email }).from(User)
    .where(and(eq(User.id, ownerId), activeAccounts())).for('share').limit(1);
  if (!owner) throw unavailable();

  const [owned] = await tx.select({ id: project.id, isPublic: project.isPublic }).from(project)
    .where(and(eq(project.id, projectId), eq(project.userId, ownerId))).for('no key update').limit(1);
  if (!owned) throw unavailable();
  return { ...owned, ownerEmail: owner.email };
}

function pendingInvitation() {
  return and(isNull(invitations.revokedAt), isNull(invitations.acceptedAt), gt(invitations.expiresAt, sql`now()`));
}

export async function readSentProjectInvitations(
  ownerId: string,
  { projectId, pendingOnly }: { projectId?: number; pendingOnly?: boolean } = {},
) {
  return db.select({
    id: invitations.id,
    projectId: project.id,
    projectName: project.name,
    email: invitations.recipientEmail,
    role: invitations.role,
    createdAt: invitations.createdAt,
    expiresAt: invitations.expiresAt,
    status: sql<'pending' | 'accepted' | 'cancelled' | 'revoked' | 'expired' | 'unavailable'>`case
      when ${invitations.revokedAt} is not null and ${invitations.acceptedAt} is not null then 'revoked'
      when ${invitations.revokedAt} is not null then 'cancelled'
      when ${invitations.acceptedAt} is not null then 'accepted'
      when ${invitations.expiresAt} <= now() then 'expired'
      when ${invitations.role} = 'support' and ${project.isPublic} is true then 'unavailable'
      else 'pending'
    end`,
  }).from(invitations)
    .innerJoin(project, and(eq(project.id, invitations.projectId), eq(project.userId, invitations.ownerUserId)))
    .innerJoin(User, and(eq(User.id, project.userId), activeAccounts()))
    .where(and(
      eq(invitations.ownerUserId, ownerId),
      projectId !== undefined ? eq(project.id, projectId) : undefined,
      pendingOnly ? and(pendingInvitation(), or(ne(invitations.role, 'support'), isPrivate())) : undefined,
    ))
    .orderBy(desc(invitations.createdAt), desc(invitations.id));
}

async function saveProjectRole(tx: Transaction, projectId: number, userId: string, role: 'contributor' | 'editor' | 'blocked') {
  await tx.insert(grants).values({ projectId, userId, role }).onConflictDoUpdate({
    target: [grants.userId, grants.projectId],
    targetWhere: sql`${grants.projectId} is not null`,
    set: { role },
  });
}

export async function readProjectSharing(ownerId: string, projectId: number) {
  const [owned] = await db.select({ id: project.id, name: project.name, isPublic: project.isPublic }).from(project)
    .innerJoin(User, and(eq(User.id, project.userId), activeAccounts()))
    .where(and(eq(project.id, projectId), eq(project.userId, ownerId))).limit(1);
  if (!owned) return null;
  const [pending, collaboration, supportHistory] = await Promise.all([
    readSentProjectInvitations(ownerId, { projectId, pendingOnly: true }),
    db.selectDistinctOn([grants.userId], { id: grants.userId, name: User.name, email: User.email, role: grants.role, scope: grants.projectId })
      .from(grants).innerJoin(User, and(eq(User.id, grants.userId), activeAccounts()))
      .where(and(ne(grants.userId, ownerId), or(eq(grants.projectId, projectId), isNull(grants.projectId))))
      .orderBy(asc(grants.userId), sql`${grants.projectId} nulls last`),
    db.select({ id: support.id, invitationId: support.invitationId, name: User.name, actorId: support.actorUserId,
      reason: support.reason, createdAt: support.createdAt, expiresAt: support.expiresAt, endedAt: support.endedAt,
      active: sql<boolean>`${support.endedAt} is null and ${support.expiresAt} > now()`, revokedAt: invitations.revokedAt })
      .from(support).leftJoin(User, eq(User.id, support.actorUserId))
      .leftJoin(invitations, eq(invitations.id, support.invitationId))
      .where(and(eq(support.projectId, projectId), eq(support.projectOwnerId, ownerId)))
      .orderBy(desc(support.createdAt), desc(support.id)).limit(25),
  ]);
  return { project: owned, pending, collaborators: collaboration.filter(person => isCollaborator(person.role)), supportHistory };
}

export async function createProjectInvitation(ownerId: string, projectId: number, input: FormData) {
  const rawEmail = input.get('email');
  const email = typeof rawEmail === 'string' ? normalizeEmail(rawEmail) : '';
  const role = input.get('role');
  const rawReason = input.get('reason');
  const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (!isCollaborator(role) && role !== 'support')
    || (role === 'support' && (!reason || [...reason].length > 500))) {
    throw new ProjectSharingError('invalid', 'Enter an email, choose access, and include a reason for Temporary Support.');
  }

  return db.transaction(async tx => {
    const owned = await lockProject(tx, projectId, ownerId);
    if (normalizeEmail(owned.ownerEmail) === email) throw new ProjectSharingError('invalid', 'Choose someone other than yourself.');
    if (role === 'support' && owned.isPublic === true) throw new ProjectSharingError('invalid', 'Temporary Support is available for private Projects.');
    const pending = await tx.select({ id: invitations.id, role: invitations.role, email: invitations.recipientEmail })
      .from(invitations).where(and(eq(invitations.projectId, projectId), eq(invitations.ownerUserId, ownerId), pendingInvitation()));
    const existing = pending.find(item => item.email === email);
    if (existing?.role === role) return existing.id;
    if (existing) throw new ProjectSharingError('conflict', 'Cancel the pending invitation before choosing different access.');
    if (pending.length >= 50) throw new ProjectSharingError('conflict', 'Cancel an existing invitation before adding another.');
    const [created] = await tx.insert(invitations).values({
      projectId, ownerUserId: ownerId, recipientEmail: email, role,
      reason: role === 'support' ? reason : null,
      expiresAt: sql`now() + ${PROJECT_INVITATION_DAYS} * interval '1 day'`,
    }).returning({ id: invitations.id });
    return created.id;
  });
}

export async function readProjectInvitations(actorId: string) {
  const verifiedAccount = and(eq(User.id, actorId), activeAccounts(), isNotNull(User.emailVerified));
  return db.select({
    id: invitations.id, projectId: project.id, projectName: project.name, role: invitations.role,
    reason: invitations.reason, expiresAt: invitations.expiresAt, acceptedAt: invitations.acceptedAt,
    senderName: validOwner.name, senderDisplayName: validOwner.displayName,
    supportId: support.id, supportExpiresAt: support.expiresAt,
  }).from(invitations)
    .innerJoin(User, and(verifiedAccount, sql`lower(${User.email}) = ${invitations.recipientEmail}`))
    .innerJoin(project, and(eq(project.id, invitations.projectId), eq(project.userId, invitations.ownerUserId)))
    .innerJoin(validOwner, and(eq(validOwner.id, invitations.ownerUserId), eq(validOwner.isActive, true), eq(validOwner.isDeleted, false)))
    .leftJoin(support, and(eq(support.invitationId, invitations.id), eq(support.actorUserId, actorId), isNull(support.endedAt), gt(support.expiresAt, sql`now()`)))
    .where(and(ne(invitations.ownerUserId, actorId), isNull(invitations.revokedAt),
      or(
        and(pendingInvitation(), or(ne(invitations.role, 'support'), isPrivate())),
        and(
          eq(invitations.acceptedByUserId, actorId),
          isNotNull(invitations.acceptedAt),
          or(
            and(eq(invitations.role, 'support'), isNotNull(support.id), isPrivate()),
            and(ne(invitations.role, 'support'), hasProjectGrant(actorId)),
          ),
        ),
      )))
    .orderBy(desc(invitations.createdAt), desc(invitations.id));
}

export async function acceptProjectInvitation(actorId: string, invitationId: unknown) {
  if (!isProjectInvitationId(invitationId)) throw unavailable();
  return db.transaction(async tx => {
    const [target] = await tx.select({ projectId: invitations.projectId, ownerId: invitations.ownerUserId }).from(invitations)
      .where(and(eq(invitations.id, invitationId), ne(invitations.ownerUserId, actorId))).limit(1);
    if (!target) throw unavailable();
    const owned = await lockProject(tx, target.projectId, target.ownerId);
    const [recipient] = await tx.select({ id: User.id, email: User.email }).from(User)
      .where(and(eq(User.id, actorId), activeAccounts(), isNotNull(User.emailVerified))).for('share').limit(1);
    if (!recipient) throw unavailable();

    const [invitation] = await tx.select().from(invitations)
      .where(and(eq(invitations.id, invitationId), eq(invitations.recipientEmail, normalizeEmail(recipient.email)),
        isNull(invitations.revokedAt), or(pendingInvitation(), eq(invitations.acceptedByUserId, actorId))))
      .for('update').limit(1);
    if (!invitation || (invitation.role === 'support' && owned.isPublic === true)) throw unavailable();

    let sessionId: string | null = null;
    if (invitation.role === 'support') {
      if (invitation.acceptedAt) {
        const [existing] = await tx.select({ id: support.id }).from(support).where(and(eq(support.invitationId, invitationId),
          eq(support.actorUserId, actorId), isNull(support.endedAt), gt(support.expiresAt, sql`now()`))).limit(1);
        if (!existing) throw unavailable();
        sessionId = existing.id;
      } else {
        if (!invitation.reason) throw unavailable();
        const [session] = await tx.insert(support).values({
          invitationId, actorUserId: actorId, projectOwnerId: target.ownerId, projectId: target.projectId,
          reason: invitation.reason,
          expiresAt: sql`now() + ${PROJECT_SUPPORT_MINUTES} * interval '1 minute'`,
        }).returning({ id: support.id });
        sessionId = session.id;
      }
    } else if (!invitation.acceptedAt) {
      await saveProjectRole(tx, target.projectId, actorId, invitation.role);
    }

    if (!invitation.acceptedAt) {
      await tx.update(invitations).set({ acceptedAt: sql`now()`, acceptedByUserId: actorId })
        .where(eq(invitations.id, invitationId));
    }
    return { projectId: target.projectId, sessionId };
  });
}

export async function cancelProjectInvitation(ownerId: string, projectId: number, invitationId: unknown) {
  if (!isProjectInvitationId(invitationId)) throw unavailable();
  await db.transaction(async tx => {
    await lockProject(tx, projectId, ownerId);
    await tx.update(invitations).set({ revokedAt: sql`now()` }).where(and(eq(invitations.id, invitationId),
      eq(invitations.ownerUserId, ownerId), eq(invitations.projectId, projectId), pendingInvitation()));
  });
}

export async function changeProjectCollaborator(ownerId: string, projectId: number, collaborator: unknown, role: unknown) {
  if (typeof collaborator !== 'string' || !collaborator || collaborator === ownerId || (!isCollaborator(role) && role !== 'blocked')) {
    throw new ProjectSharingError('invalid', 'Choose a collaborator and an access level.');
  }
  await db.transaction(async tx => {
    await lockProject(tx, projectId, ownerId);
    const [member] = await tx.select({ role: grants.role, email: User.email }).from(grants)
      .innerJoin(User, eq(User.id, grants.userId))
      .where(and(eq(grants.userId, collaborator), or(eq(grants.projectId, projectId), isNull(grants.projectId))))
      .orderBy(sql`${grants.projectId} nulls last`).limit(1);
    if (!member || !isCollaborator(member.role)) throw unavailable();
    await saveProjectRole(tx, projectId, collaborator, role);
    await tx.update(invitations).set({ revokedAt: sql`now()` }).where(and(
      eq(invitations.projectId, projectId), eq(invitations.ownerUserId, ownerId), ne(invitations.role, 'support'),
      isNull(invitations.revokedAt),
      or(eq(invitations.acceptedByUserId, collaborator), eq(invitations.recipientEmail, normalizeEmail(member.email))),
    ));
  });
}

export async function closeInvitedSupport(actorId: string, sessionId: unknown, scope: { projectId: number; owner?: boolean }) {
  if (!isProjectInvitationId(sessionId)) throw unavailable();
  await db.transaction(async tx => {
    if (scope.owner) await lockProject(tx, scope.projectId, actorId);
    const [closed] = await tx.update(support).set({ endedAt: sql`now()` })
      .where(and(eq(support.id, sessionId), eq(support.projectId, scope.projectId),
        scope.owner ? eq(support.projectOwnerId, actorId) : eq(support.actorUserId, actorId),
        isNotNull(support.invitationId), isNull(support.endedAt)))
      .returning({ invitationId: support.invitationId });
    if (!closed?.invitationId) return;
    await tx.update(invitations).set({ revokedAt: sql`now()` }).where(and(eq(invitations.id, closed.invitationId),
      eq(invitations.projectId, scope.projectId), isNull(invitations.revokedAt)));
  });
}
