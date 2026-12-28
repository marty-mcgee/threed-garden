import { PageHeadingText } from '@/components/layout/AppPageTitle';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/libraries/auth';
import { billingPlanError, listBillingPlans } from '@/libraries/services/billing/plans';
import { PlansWorkspace } from '@/components/admin/billing/PlansWorkspace';

export const dynamic = 'force-dynamic';

export default async function PlansPage({ searchParams }: {
  searchParams: Promise<{ status?: string; after?: string }>;
}) {
  const actorId = (await auth())?.user?.id;
  if (!actorId) redirect('/auth/sign-in');
  const { status, after } = await searchParams;
  const archived = status === 'archived';
  try {
    const catalog = await listBillingPlans(actorId, archived);
    return <PlansWorkspace key={[catalog.scope.accountId, catalog.scope.liveMode, archived, after].join('/')}
      {...catalog} archived={archived} after={after} />;
  } catch (error) {
    return <main className="space-y-3 p-4"><h1 className="font-semibold"><PageHeadingText>Billing Plans</PageHeadingText></h1>
      <p role="alert">{billingPlanError(error)}</p>
      <Link className="underline" href="/admin/billing/plans">Reload Plans</Link>
      <Link className="ml-3 underline" href="/admin/billing">Billing settings</Link>
    </main>;
  }
}
