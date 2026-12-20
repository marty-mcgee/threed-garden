import 'server-only';

import { eq, sql } from 'drizzle-orm';
import { accountRoleFields } from '@/libraries/auth/super-admin';
import { db, type Transaction } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { userRoleAudit } from '@/libraries/schema/auth/user-role-audit';
import { InputValidationError, readEmail } from '@/libraries/utils/input-validation';

type InstallationStatus = 'disabled' | 'complete' | 'sign-in' | 'ineligible' | 'ready';

const installerFields = { email: User.email, ...accountRoleFields };
type Installer = Pick<typeof User.$inferSelect, keyof typeof installerFields>;

function configuredOwner() {
  try {
    return readEmail(process.env.THREED_INSTALL_ADMIN_EMAIL).toLowerCase();
  } catch (error) {
    if (!(error instanceof InputValidationError)) throw error;
    return null;
  }
}

async function installationComplete(connection: typeof db | Transaction) {
  const [admin] = await connection.select({ id: User.id })
    .from(User).where(eq(User.role, 'super_admin')).limit(1);
  if (admin) return true;

  const [promotion] = await connection.select({ id: userRoleAudit.id })
    .from(userRoleAudit).where(eq(userRoleAudit.newRole, 'super_admin')).limit(1);
  return Boolean(promotion);
}

function canInstall(account: Installer | undefined, ownerEmail: string) {
  return account?.email === ownerEmail
    && account.isActive === true
    && account.isDeleted === false
    && account.emailVerified != null
    && (account.role === 'user' || account.role === 'admin');
}

export async function readInstallationStatus(userId: string | undefined): Promise<InstallationStatus> {
  const ownerEmail = configuredOwner();
  if (!ownerEmail) return 'disabled';
  if (await installationComplete(db)) return 'complete';
  if (!userId) return 'sign-in';

  const [account] = await db.select(installerFields).from(User).where(eq(User.id, userId)).limit(1);
  return canInstall(account, ownerEmail) ? 'ready' : 'ineligible';
}

export async function completeInstallation(userId: string) {
  const ownerEmail = configuredOwner();
  if (!ownerEmail || !userId) return false;

  return db.transaction(async tx => {
    // Share the transaction lock with the role editor and the operator CLI.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(740027, 1)`);
    if (await installationComplete(tx)) return false;

    const [account] = await tx.select(installerFields).from(User).where(eq(User.id, userId)).for('update');
    if (!account || !canInstall(account, ownerEmail)) return false;

    await tx.update(User).set({ role: 'super_admin', updatedAt: new Date() }).where(eq(User.id, userId));
    await tx.insert(userRoleAudit).values({
      actorUserId: userId,
      targetUserId: userId,
      previousRole: account.role,
      newRole: 'super_admin',
    });
    return true;
  });
}
