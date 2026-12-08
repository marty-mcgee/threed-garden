// app/admin/settings/page.tsx
import { canManageAppSettings } from '@/libraries/config/user-roles';
import { auth } from '@/libraries/auth';
import { redirect } from 'next/navigation';
import { SettingsManager } from '@/components/admin/settings/SettingsManager';

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/auth/sign-in');
  if (!canManageAppSettings(session.user.role)) redirect('/dashboard/account');
  return <SettingsManager />;
}
