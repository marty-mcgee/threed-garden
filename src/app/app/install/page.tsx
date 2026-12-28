import { PageHeadingText } from '@/components/layout/AppPageTitle';
import Link from 'next/link';
import { headers } from 'next/headers';
import { FinishSetupForm } from './FinishSetupForm';
import { redirect } from 'next/navigation';
import { AuthBrand } from '@/components/auth/AuthBrand';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { auth } from '@/libraries/auth';
import { completeInstallation, readInstallationStatus } from '@/libraries/auth/installation';
import { registrationEnabled } from '@/libraries/auth/registration-policy';
import { getSignupEmailVerification } from '@/libraries/auth/signup-email-verification';
import { getSignupProtection } from '@/libraries/auth/signup-protection';
import { INSTALL_HREF, INSTALL_SIGN_IN_HREF, INSTALL_SIGN_UP_HREF } from '@/libraries/config/app-links';

export const dynamic = 'force-dynamic';
export const metadata = {
  robots: { index: false, follow: false },
};

async function finishSetup() {
  'use server';
  // Require a browser origin. Next.js also checks it against the request host.
  if (!(await headers()).get('origin')) redirect(INSTALL_HREF);

  let completed: boolean;
  try {
    const userId = (await auth())?.user?.id;
    completed = Boolean(userId && await completeInstallation(userId));
  } catch {
    redirect(`${INSTALL_HREF}?notice=unavailable`);
  }
  if (!completed) redirect(INSTALL_HREF);
  return true;
}

export default async function InstallPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const notice = (await searchParams).notice;
  const { status, user } = await (async () => {
    const user = process.env.THREED_INSTALL_ADMIN_EMAIL ? (await auth())?.user : undefined;
    return { status: await readInstallationStatus(user?.id), user };
  })().catch(() => ({ status: 'unavailable' as const, user: undefined }));
  const canSignUp = status === 'sign-in'
    && registrationEnabled
    && getSignupEmailVerification().mode === 'enabled'
    && getSignupProtection().mode === 'protected';

  return (
    <AuthPageLayout navigationLabel="Setup navigation">
      <div className="flex flex-1 items-center justify-center py-10 md:py-16">
        <Card className="w-full max-w-md rounded-2xl border-border/60 border-t-emerald-500/50 bg-card/95 py-7 shadow-xl shadow-black/5 sm:py-8">
          <CardHeader className="items-center gap-3">
            <AuthBrand />
            <h1 className="text-center text-2xl font-semibold tracking-tight"><PageHeadingText>ThreeD App Setup</PageHeadingText></h1>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {(status === 'unavailable' || notice === 'unavailable') && (
              <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-destructive">
                Setup could not finish. Check that the database schema is installed, then try again.
              </p>
            )}
            {status === 'disabled' && <p>Setup is disabled. Set <code>THREED_INSTALL_ADMIN_EMAIL</code> on the server to the email address of the first Super Admin.</p>}
            {status === 'complete' && (
              <>
                <p>Super Admin setup is already complete.</p>
                <Button asChild className="min-h-11 w-full rounded-lg bg-emerald-700 text-white hover:bg-emerald-800">
                  <Link href="/auth/sign-in">Admin Login</Link>
                </Button>
              </>
            )}
            {status === 'sign-in' && (
              <>
                <p>Sign in with the verified account designated for this installation.</p>
                <Button asChild className="min-h-11 w-full rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"><Link href={INSTALL_SIGN_IN_HREF}>Sign In</Link></Button>
                {canSignUp ? (
                  <Button asChild variant="outline" className="min-h-11 w-full rounded-lg"><Link href={INSTALL_SIGN_UP_HREF}>Create New User</Link></Button>
                ) : (
                  <p className="text-muted-foreground">To create the account here, enable signup with email verification first.</p>
                )}
              </>
            )}
            {status === 'ineligible' && (
              <>
                <p>Use the active, verified account designated for this installation.</p>
                <Button asChild variant="outline" className="min-h-11 w-full rounded-lg"><Link href={INSTALL_SIGN_IN_HREF}>Sign In</Link></Button>
              </>
            )}
            {status === 'ready' && (
              <>
                <p>Finish setup to assign the first Super Admin role to <strong className="break-all">{user?.email}</strong>.</p>
                <FinishSetupForm finishSetupAction={finishSetup} />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </AuthPageLayout>
  );
}
