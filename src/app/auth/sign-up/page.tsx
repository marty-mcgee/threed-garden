import SignUpForm from '@/components/auth/SignUpForm';
import { registrationEnabled } from '@/libraries/auth/registration-policy';
import { getSignupProtection, signupUnavailableMessage } from '@/libraries/auth/signup-protection';
import { getSignupEmailVerification } from '@/libraries/auth/signup-email-verification';
import { FIRST_PROJECT_INTENT, INSTALL_INTENT } from '@/libraries/config/app-links';

export const dynamic = 'force-dynamic';

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const from = (await searchParams).from;
  const firstProject = from === FIRST_PROJECT_INTENT;
  const install = from === INSTALL_INTENT;
  if (!registrationEnabled) return <SignUpForm firstProject={firstProject} install={install} />;
  const protection = getSignupProtection();
  const verification = getSignupEmailVerification();
  if ((install && verification.mode !== 'enabled') || verification.mode === 'unavailable' || protection.mode === 'unavailable'
    || verification.mode === 'enabled' && protection.mode !== 'protected') {
    return <SignUpForm firstProject={firstProject} install={install} unavailableMessage={signupUnavailableMessage} />;
  }
  return <SignUpForm
    firstProject={firstProject}
    install={install}
    siteKey={protection.mode === 'protected' ? protection.siteKey : undefined}
    requireEmailVerification={verification.mode === 'enabled'}
  />;
}
