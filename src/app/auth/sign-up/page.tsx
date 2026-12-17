import SignUpForm from '@/components/auth/SignUpForm';
import { registrationEnabled } from '@/libraries/auth/registration-policy';
import { getSignupProtection, signupUnavailableMessage } from '@/libraries/auth/signup-protection';
import { getSignupEmailVerification } from '@/libraries/auth/signup-email-verification';
import { FIRST_PROJECT_INTENT } from '@/libraries/config/app-links';

export const dynamic = 'force-dynamic';

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const firstProject = (await searchParams).from === FIRST_PROJECT_INTENT;
  if (!registrationEnabled) return <SignUpForm firstProject={firstProject} />;
  const protection = getSignupProtection();
  const verification = getSignupEmailVerification();
  if (verification.mode === 'unavailable' || protection.mode === 'unavailable'
    || verification.mode === 'enabled' && protection.mode !== 'protected') {
    return <SignUpForm firstProject={firstProject} unavailableMessage={signupUnavailableMessage} />;
  }
  return <SignUpForm
    firstProject={firstProject}
    siteKey={protection.mode === 'protected' ? protection.siteKey : undefined}
    requireEmailVerification={verification.mode === 'enabled'}
  />;
}
