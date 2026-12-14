import SignUpForm from '@/components/auth/SignUpForm';
import { registrationEnabled } from '@/libraries/auth/registration-policy';
import { getSignupProtection, signupUnavailableMessage } from '@/libraries/auth/signup-protection';
import { getSignupEmailVerification } from '@/libraries/auth/signup-email-verification';

export const dynamic = 'force-dynamic';

export default function SignUpPage() {
  if (!registrationEnabled) return <SignUpForm />;
  const protection = getSignupProtection();
  const verification = getSignupEmailVerification();
  if (verification.mode === 'unavailable' || protection.mode === 'unavailable'
    || verification.mode === 'enabled' && protection.mode !== 'protected') {
    return <SignUpForm unavailableMessage={signupUnavailableMessage} />;
  }
  return <SignUpForm
    siteKey={protection.mode === 'protected' ? protection.siteKey : undefined}
    requireEmailVerification={verification.mode === 'enabled'}
  />;
}
