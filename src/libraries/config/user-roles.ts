import { readChoice } from '@/libraries/utils/input-validation';

// Staged authority model. Wire into global authorization only with bootstrap.
// Content ownership remains a separate user_id check, never inferred from role.
export type AppRole = 'admin' | 'super_admin';
export const parseAppRole = (value: unknown): AppRole => readChoice(value, [
  'admin',
  'super_admin',
]);
export const appSettingsRoles = ['admin', 'super_admin'] as const;

export function canManageAppSettings(role: string | null | undefined) {
  return appSettingsRoles.some(allowedRole => allowedRole === role);
}

export const defaultAccountRole = 'user';
export const appRoleLabels: Record<AppRole, string> = {
  admin: 'Admin',
  super_admin: 'Super Admin',
};

// Audit rows can include public signup and administrator roles.
export const parseAuditedRole = (value: unknown): 'user' | AppRole => readChoice(value, [
  'user',
  'admin',
  'super_admin',
]);

export function isActiveSuperAdmin(account: {
  role: string | null;
  isActive: boolean | null;
  isDeleted: boolean;
} | null | undefined): boolean {
  return account?.role === 'super_admin' && account.isActive === true && account.isDeleted === false;
}
