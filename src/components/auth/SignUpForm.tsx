'use client';

import { PageHeadingText } from '@/components/layout/AppPageTitle';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { AuthBrand } from '@/components/auth/AuthBrand';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { registrationEnabled, registrationPausedMessage } from '@/libraries/auth/registration-policy';
import { SignUpTurnstile } from '@/components/auth/SignupTurnstile';
import { FIRST_PROJECT_SIGN_IN_HREF, FIRST_PROJECT_START_HREF, INSTALL_HREF, INSTALL_SIGN_IN_HREF } from '@/libraries/config/app-links';

export default function SignUpForm({
  siteKey,
  unavailableMessage,
  requireEmailVerification = false,
  firstProject = false,
  install = false,
}: {
  siteKey?: string;
  unavailableMessage?: string;
  requireEmailVerification?: boolean;
  firstProject?: boolean;
  install?: boolean;
}) {
  const router = useRouter();
  const signInHref = install ? INSTALL_SIGN_IN_HREF
    : firstProject ? FIRST_PROJECT_SIGN_IN_HREF : '/auth/sign-in?from=dashboard';
  const signInMessage = install
    ? 'Your account was created. Use Sign In below to finish setup.'
    : 'Your account was created. Use Sign In below to continue to the Dashboard.';
  const submitting = useRef(false);
  const [created, setCreated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challengeToken, setChallengeToken] = useState<string | undefined>();
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const [verificationCode, setVerificationCode] = useState('');
  const [codeRequested, setCodeRequested] = useState(false);
  const requestingCode = requireEmailVerification && !codeRequested;
  const needsChallenge = Boolean(siteKey && (!requireEmailVerification || requestingCode));
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registrationEnabled || unavailableMessage || needsChallenge && !challengeToken) return;
    if (submitting.current || created) return;
    setError(null);
    setLoading(true);

    if (!requestingCode && formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }

    if (!requestingCode && formData.password.length < 8) {
      setError('Password must be at least 8 characters');
      setLoading(false);
      return;
    }

    submitting.current = true;
    let accountCreated = false;
    try {
      const account = { name: formData.name, email: formData.email, password: formData.password };
      const submission = requestingCode
        ? { step: 'request', email: formData.email, challengeToken }
        : requireEmailVerification
          ? { step: 'complete', ...account, code: verificationCode }
          : { ...account, challengeToken };
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submission),
      });
      if (!response.ok) {
        const body = await response.json();
        setError(body.error || 'Signup could not be completed. Please try again.');
        return;
      }
      if (requestingCode) {
        if (response.status !== 202) throw new Error('Unexpected verification response');
        setCodeRequested(true);
        return;
      }
      if (response.status !== 201) throw new Error('Unexpected registration response');
      accountCreated = true;
      setCreated(true);
      const result = await signIn('credentials', {
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        redirect: false,
      });

      if (!result || result.error || !result.ok) {
        setError(signInMessage);
        setLoading(false);
        return;
      }

      router.replace(install ? INSTALL_HREF : firstProject ? FIRST_PROJECT_START_HREF : '/dashboard');
      router.refresh();
    } catch {
      setError(accountCreated ? signInMessage : 'Signup could not be completed. Please try again.');
    } finally {
      submitting.current = false;
      if (needsChallenge && !accountCreated) {
        setChallengeToken(undefined);
        setChallengeAttempt(attempt => attempt + 1);
      }
      setFormData((previous) => ({ ...previous, password: '', confirmPassword: '' }));
      setLoading(false);
    }
  };

  if (!registrationEnabled || unavailableMessage) {
    return (
      <AuthPageLayout appHeader>
        <div className="flex flex-1 items-center justify-center py-10 md:py-16">
          <Card className="w-full max-w-md rounded-2xl border-border/60 border-t-emerald-500/50 bg-card/95 py-7 shadow-xl shadow-black/5 sm:py-8">
            <CardHeader className="items-center gap-3">
              <AuthBrand />
              <h1 className="text-center text-2xl font-semibold leading-none">Sign Up Temporarily Unavailable</h1>
            </CardHeader>
            <CardContent className="space-y-4">
              <p role="status" className="text-center text-sm text-muted-foreground">{unavailableMessage ?? registrationPausedMessage}</p>
              <Button asChild className="w-full"><Link href={install ? INSTALL_SIGN_IN_HREF : firstProject ? FIRST_PROJECT_SIGN_IN_HREF : '/auth/sign-in'}>Sign In</Link></Button>
            </CardContent>
          </Card>
        </div>
      </AuthPageLayout>
    );
  }

  return (
    <AuthPageLayout appHeader>
      <div className="flex flex-1 items-center justify-center py-10 md:py-16">
        <Card className="w-full max-w-md rounded-2xl border-border/60 border-t-emerald-500/50 bg-card/95 py-7 shadow-xl shadow-black/5 sm:py-8">
          <CardHeader className="items-center gap-3">
            <AuthBrand />
            <h1 className="text-center text-2xl font-semibold leading-none"><PageHeadingText>Create New User</PageHeadingText></h1>
          </CardHeader>
          <CardContent>
            {error && (
              <div role="alert" className="mb-4 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-3 text-sm text-destructive">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading}>
              {codeRequested && (
                <p role="status" className="text-sm text-muted-foreground">
                  If this address is eligible for a new account, you’ll receive a verification code. If no code arrives, check your spam folder or try another email address.
                </p>
              )}
              {!requestingCode && <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  className="h-12 rounded-lg bg-background"
                  maxLength={100}
                  autoComplete="name"
                  placeholder="Your Name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  disabled={loading || created}
                />
              </div>}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  className="h-12 rounded-lg bg-background"
                  maxLength={254}
                  autoComplete="email"
                  type="email"
                  placeholder="you@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                  readOnly={codeRequested}
                  disabled={loading || created}
                />
              </div>
              {codeRequested && (
                <div className="space-y-2">
                  <Label htmlFor="verification-code">Verification Code</Label>
                  <Input
                    id="verification-code"
                    className="h-12 rounded-lg bg-background"
                    value={verificationCode}
                    onChange={event => setVerificationCode(event.target.value)}
                    autoComplete="one-time-code"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={12}
                    required
                    disabled={loading || created}
                  />
                </div>
              )}
              {!requestingCode && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      className="h-12 rounded-lg bg-background"
                      type="password"
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      required
                      minLength={8}
                      disabled={loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirm Password</Label>
                    <Input
                      id="confirmPassword"
                      className="h-12 rounded-lg bg-background"
                      type="password"
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      required
                      disabled={loading}
                    />
                  </div>
                </>
              )}
              {siteKey && needsChallenge && !created && <SignUpTurnstile key={challengeAttempt} siteKey={siteKey} onToken={setChallengeToken} />}
              <Button type="submit" className="h-12 w-full rounded-lg bg-emerald-700 font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700" disabled={loading || created || needsChallenge && !challengeToken}>
                {requestingCode
                  ? loading ? 'Sending Code…' : 'Send Verification Code'
                  : loading ? 'Creating Account…' : 'Create New User'}
              </Button>
              {codeRequested && !created && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={loading}
                  onClick={() => {
                    setCodeRequested(false);
                    setVerificationCode('');
                    setChallengeToken(undefined);
                    setError(null);
                    setFormData(previous => ({ ...previous, password: '', confirmPassword: '' }));
                  }}
                >
                  Use a Different Email or Request a New Code
                </Button>
              )}
            </form>
            <div className="mt-4 text-center text-sm text-muted-foreground">
              {!created && <>Already have an account?{' '}</>}
              <Link href={signInHref} className="text-primary hover:underline">
                Sign In
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </AuthPageLayout>
  );
}
