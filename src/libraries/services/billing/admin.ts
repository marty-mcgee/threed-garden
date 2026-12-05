import 'server-only';
import { and, asc, count, desc, eq, ilike, inArray, notExists, or, sql } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { billing, billingStripeCustomers } from '@/libraries/schema/billing';
import { stripeCustomerConfig } from './stripe-config';
import { readStripeLiveMode } from './stripe-mode';
import { listAdminUsers, requireUsersAdmin, lockUsersAdmin, UserAdminError } from '@/libraries/services/users/admin';
import { readStrictObject, readString } from '@/libraries/utils/input-validation';
import { billingSelection, parseBillingList } from './admin-contract';

const fields = {
  id: billing.id,
  userId: billing.userId,
  name: User.name,
  email: User.email,
};

export function listAvailableOwners(actorId: string, params: unknown) {
  const filters = readStrictObject(params, ['search', 'page']);
  const hasAccount = db.select({ id: billing.id }).from(billing).where(eq(billing.userId, User.id));
  return listAdminUsers(actorId, { ...filters, status: 'current' }, notExists(hasAccount));
}

export const ownerConflictMessage = 'This User already has a Paid Account. Choose another owner.';

export async function listPaidAccounts(actorId: string, params: unknown) {
  await requireUsersAdmin(actorId);
  const query = parseBillingList(params);
  const term = '%' + query.search.replace(/[\\%_]/g, '\\$&') + '%';
  const searchedId = /^#?\d{1,10}$/.test(query.search) ? Number(query.search.replace('#', '')) : undefined;
  const where = query.search ? or(
    ilike(User.name, term),
    ilike(User.email, term),
    searchedId !== undefined && searchedId <= 2147483647 ? eq(billing.id, searchedId) : undefined,
  ) : undefined;
  const order = query.direction === 'desc' ? desc : asc;
  const sort = { id: billing.id, email: sql`lower(${User.email})`, name: sql`lower(${User.name})` }[query.sort];
  return db.transaction(async tx => {
    const [totals] = await tx.select({ total: count() }).from(billing).innerJoin(User, eq(User.id, billing.userId)).where(where);
    const pages = Math.max(1, Math.ceil(totals.total / query.size));
    const page = Math.min(pages, query.page);
    const rows = await tx.select(fields).from(billing).innerJoin(User, eq(User.id, billing.userId))
      .where(where).orderBy(order(sort), asc(billing.id)).limit(query.size).offset((page - 1) * query.size);
    const stripeLiveMode = await readStripeLiveMode(tx);
    const stripeScope = stripeCustomerConfig(stripeLiveMode)?.scope ?? null;
    const links = stripeScope && rows.length ? await tx.select({
      billingId: billingStripeCustomers.billingId,
      customerId: billingStripeCustomers.customerId,
    }).from(billingStripeCustomers).where(and(
      eq(billingStripeCustomers.stripeAccountId, stripeScope.accountId),
      eq(billingStripeCustomers.liveMode, stripeScope.liveMode),
      inArray(billingStripeCustomers.billingId, rows.map(row => row.id)),
    )) : [];
    const byAccount = new Map(links.map(link => [link.billingId, { customerId: link.customerId }]));
    return { query: { ...query, page }, rows: rows.map(row => ({ ...row, stripeCustomer: byAccount.get(row.id) })), total: totals.total, pages, stripeLiveMode, stripeScope };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

export async function mutatePaidAccounts(actorId: string, method: 'POST' | 'PATCH' | 'DELETE', value: unknown) {
  return db.transaction(async tx => {
    await lockUsersAdmin(tx, actorId);
    const input = readStrictObject(value, method === 'POST' ? ['userId'] : method === 'DELETE' ? ['selection'] : ['selection', 'userId']);
    async function targetOwner(accountId?: number) {
      const id = readString(input.userId, 1, 256);
      const [owner] = await tx.select({ id: User.id }).from(User).where(and(eq(User.id, id), eq(User.isDeleted, false))).for('share');
      if (!owner) throw new UserAdminError(404, 'The selected User is unavailable. Choose another owner.');
      const [account] = await tx.select({ id: billing.id }).from(billing).where(eq(billing.userId, id)).limit(1);
      if (account && account.id !== accountId) throw new UserAdminError(409, ownerConflictMessage);
      return owner.id;
    }
    if (method === 'POST') {
      return tx.insert(billing).values({ userId: await targetOwner() }).returning({ id: billing.id });
    }
    const selection = billingSelection(input.selection);
    if (method === 'PATCH' && selection.length !== 1) throw new UserAdminError(400, 'Reassign one Paid Account at a time.');
    const ids = selection.map(row => row.id);
    const existing = await tx.select({ id: billing.id, userId: billing.userId }).from(billing)
      .where(inArray(billing.id, ids)).orderBy(asc(billing.id)).for('update');
    const owners = new Map(existing.map(row => [row.id, row.userId]));
    if (selection.some(row => owners.get(row.id) !== row.userId)) {
      throw new UserAdminError(409, 'A Paid Account changed or was deleted. Close the dialog and refresh the list.');
    }
    if (method === 'DELETE') return tx.delete(billing).where(inArray(billing.id, ids)).returning({ id: billing.id });
    const userId = await targetOwner(ids[0]);
    if (userId !== selection[0].userId) {
      await tx.delete(billingStripeCustomers).where(eq(billingStripeCustomers.billingId, ids[0]));
    }
    return tx.update(billing).set({ userId }).where(eq(billing.id, ids[0])).returning({ id: billing.id });
  });
}
