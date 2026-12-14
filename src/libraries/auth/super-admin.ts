import 'server-only';
import { and, eq, isNotNull } from 'drizzle-orm';
import { User } from '@/libraries/schema/auth';

export const accountRoleFields = {
  role: User.role,
  isActive: User.isActive,
  isDeleted: User.isDeleted,
  emailVerified: User.emailVerified,
};

export function activeSuperAdminScope() {
  return and(
    eq(User.role, 'super_admin'),
    eq(User.isActive, true),
    eq(User.isDeleted, false),
    isNotNull(User.emailVerified),
  );
}
