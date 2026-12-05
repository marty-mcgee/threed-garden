import 'server-only';
import Stripe from 'stripe';
import { and, eq } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { billing, billingStripeCustomers as links } from '@/libraries/schema/billing';
import { lockUsersAdmin, requireUsersAdmin, UserAdminError } from '@/libraries/services/users/admin';
import { readInteger, readStrictObject, readString } from '@/libraries/utils/input-validation';
import { stripeCustomerConfig } from './stripe-config';
import { readStripeLiveMode } from './stripe-mode';

const retryWindowMs = 23 * 60 * 60 * 1000;

export async function createBillingCustomer(actorId: string, body: unknown) {
  await requireUsersAdmin(actorId);
  const input = readStrictObject(body, ['id', 'userId', 'accountId', 'liveMode']);
  const id = readInteger(input.id, 1, 2147483647);
  const ownerId = readString(input.userId, 1, 256);

  return linkCustomer(ownerId, id, input, actorId);
}

export async function ensureOwnCustomer(ownerId: string, scope: { accountId: string; liveMode: boolean }) {
  return linkCustomer(ownerId, undefined, scope);
}

async function linkCustomer(ownerId: string, billingId: number | undefined, input: { accountId?: unknown; liveMode?: unknown }, actorId?: string) {
  // Freeze the request before contacting Stripe so double-clicks, profile edits and retries use the same parameters.
  const { link, config } = await db.transaction(async tx => {
    if (actorId) await lockUsersAdmin(tx, actorId);
    const liveMode = await readStripeLiveMode(tx);
    if (liveMode !== input.liveMode) throw new UserAdminError(409, 'The Stripe mode changed. Refresh Billing before creating a Customer.');
    const config = stripeCustomerConfig(liveMode);
    if (!config) throw new UserAdminError(503, 'Configure the server Stripe key and account ID for the selected mode.');
    const { scope } = config;
    if (scope.accountId !== input.accountId) throw new UserAdminError(409, 'The Stripe account changed. Refresh Billing before creating a Customer.');
    let id = billingId;
    if (id === undefined) {
      const [user] = await tx.select({ id: User.id }).from(User)
        .where(and(eq(User.id, ownerId), eq(User.isActive, true), eq(User.isDeleted, false))).for('update');
      if (!user) throw new UserAdminError(403, 'An active account is required.');
      await tx.insert(billing).values({ userId: ownerId }).onConflictDoNothing();
      const [account] = await tx.select({ id: billing.id }).from(billing).where(eq(billing.userId, ownerId));
      id = account.id;
    }
    const [owner] = await tx.select({ name: User.name, email: User.email }).from(billing)
      .innerJoin(User, eq(User.id, billing.userId))
      .where(and(eq(billing.id, id), eq(billing.userId, ownerId), eq(User.isDeleted, false))).for('update');
    if (!owner) throw new UserAdminError(409, 'The Paid Account or its owner changed. Refresh Billing.');
    const where = and(eq(links.billingId, id), eq(links.stripeAccountId, scope.accountId), eq(links.liveMode, scope.liveMode));
    const [existing] = await tx.select().from(links).where(where);
    if (existing) return { link: existing, config };
    const [created] = await tx.insert(links).values({
      billingId: id,
      stripeAccountId: scope.accountId,
      liveMode: scope.liveMode,
      ownerName: owner.name,
      ownerEmail: owner.email,
    }).returning();
    return { link: created, config };
  });
  const { scope } = config;
  if (link.customerId) return { customerId: link.customerId, liveMode: scope.liveMode };
  const stripe = new Stripe(config.secretKey, { timeout: 10000, maxNetworkRetries: 1 });
  const account = await stripe.accounts.retrieve(null).catch((error: unknown) => {
    if (error instanceof Stripe.errors.StripePermissionError && error.code === 'more_permissions_required') {
      throw new UserAdminError(503, 'Stripe could not verify the account. Enable Accounts → Read (connected_account_read) on the configured Stripe key, then retry.');
    }
    throw error;
  });
  if (account.id !== scope.accountId) throw new UserAdminError(503, 'The Stripe key belongs to a different account. Check the server configuration.');

  let customer: Stripe.Customer;
  if (Date.now() - link.requestedAt.getTime() < retryWindowMs) {
    customer = await stripe.customers.create({
      email: link.ownerEmail,
      ...(link.ownerName ? { name: link.ownerName } : {}),
      metadata: {
        threed_billing_id: String(link.billingId),
        threed_user_id: ownerId,
        threed_request_id: link.requestId,
      },
    }, { idempotencyKey: 'threed-billing-' + link.requestId });
  } else {
    // Stripe can prune old idempotency keys. Only recover an exact match after the retry window.
    const found = await stripe.customers.search({ query: "metadata['threed_request_id']:'" + link.requestId + "'", limit: 2 });
    if (found.data.length !== 1 || found.has_more) {
      throw new UserAdminError(409, 'Review Stripe request ' + link.requestId + ' in the Dashboard before proceeding. A unique Customer could not be recovered.');
    }
    customer = found.data[0];
  }
  if (customer.livemode !== scope.liveMode || customer.metadata.threed_request_id !== link.requestId ||
      customer.metadata.threed_user_id !== ownerId || customer.metadata.threed_billing_id !== String(link.billingId)) {
    throw new UserAdminError(409, 'Stripe Customer details do not match this Paid Account.');
  }
  const saved = await db.update(links).set({ customerId: customer.id })
    .where(eq(links.requestId, link.requestId)).returning({ customerId: links.customerId });
  if (!saved.length) throw new UserAdminError(409, 'Ownership changed during creation. Refresh Billing and review the Customer in Stripe.');
  return { customerId: customer.id, liveMode: scope.liveMode };
}
