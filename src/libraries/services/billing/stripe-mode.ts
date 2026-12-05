import 'server-only';
import { eq } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { settings, settingsAuditLogs } from '@/libraries/schema/settings';
import { lockUsersAdmin, UserAdminError } from '@/libraries/services/users/admin';
import { InputValidationError, readStrictObject } from '@/libraries/utils/input-validation';
import { stripeCustomerConfig } from './stripe-config';

const key = 'billing.stripe.live-mode';
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function readStripeLiveMode(tx: Transaction) {
  const [row] = await tx.select({ value: settings.value, type: settings.type, scope: settings.scope })
    .from(settings).where(eq(settings.key, key));
  if (!row) return false;
  if (row.type !== 'boolean' || row.scope !== 'system' || typeof row.value !== 'boolean') {
    throw new UserAdminError(503, 'The saved Stripe billing mode is invalid.');
  }
  return row.value;
}

export async function saveStripeLiveMode(actorId: string, body: unknown) {
  const { liveMode } = readStrictObject(body, ['liveMode']);
  if (typeof liveMode !== 'boolean') throw new InputValidationError();
  return db.transaction(async tx => {
    await lockUsersAdmin(tx, actorId);
    const previous = await readStripeLiveMode(tx);
    if (previous === liveMode) return { liveMode };
    if (liveMode && !stripeCustomerConfig(true)) {
      throw new UserAdminError(409, 'Configure a Live Stripe key and account ID on the server before switching to Live.');
    }
    const [saved] = await tx.insert(settings).values({
      key,
      scope: 'system',
      type: 'boolean',
      label: 'Stripe live mode',
      category: 'billing',
      value: liveMode,
      defaultValue: false,
    }).onConflictDoUpdate({ target: settings.key, set: { value: liveMode, updatedAt: new Date() } })
      .returning({ id: settings.id });
    await tx.insert(settingsAuditLogs).values({
      settingId: saved.id,
      userId: actorId,
      action: 'update',
      oldValue: previous,
      newValue: liveMode,
    });
    return { liveMode };
  });
}
