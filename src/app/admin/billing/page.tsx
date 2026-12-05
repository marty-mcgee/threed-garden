import { notFound, redirect } from 'next/navigation';
import { auth } from '@/libraries/auth';
import { listPaidAccounts } from '@/libraries/services/billing/admin';
import { UserAdminError } from '@/libraries/services/users/admin';
import { InputValidationError } from '@/libraries/utils/input-validation';
import { BillingWorkspace } from '@/components/admin/users/billing/BillingWorkspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Billing | Admin | ThreeD Garden' };

export default async function BillingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = (await auth())?.user?.id;
  if (!actor) redirect('/auth/sign-in');
  try {
    const list = await listPaidAccounts(actor, await searchParams);
    const key = JSON.stringify([actor, list.query]);
    return <BillingWorkspace key={key} {...list} />;
  } catch (error) {
    if (error instanceof InputValidationError) notFound();
    if (error instanceof UserAdminError && error.status === 403) return <p role="alert" className="p-4">An active Super Admin account is required to manage Billing.</p>;
    throw error;
  }
}
