import SignUpForm from '@/components/auth/SignUpForm';
import { registrationEnabled } from '@/libraries/auth/registration-policy';
import { getSignupProtection, signupUnavailableMessage } from '@/libraries/auth/signup-protection';

export const dynamic = 'force-dynamic';

export default function SignUpPage() {
  if (!registrationEnabled) return <SignUpForm />;
  const protection = getSignupProtection();
  if (protection.mode === 'unavailable') return <SignUpForm unavailableMessage={signupUnavailableMessage} />;
  return <SignUpForm siteKey={protection.mode === 'protected' ? protection.siteKey : undefined} />;
}
