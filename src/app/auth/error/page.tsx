// app/auth/error/page.tsx
'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AuthBrand } from '@/components/auth/AuthBrand';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

// ✅ Separate component that uses useSearchParams
function AuthErrorContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  const errorMessages: Record<string, string> = {
    default: 'An unexpected error occurred',
    Configuration: 'There is a problem with the server configuration. Please check your environment variables.',
    AccessDenied: 'You do not have permission to sign in',
    Verification: 'The verification link is invalid or expired',
    OAuthSignin: 'An error occurred while signing in with OAuth',
    OAuthCallback: 'An error occurred during the OAuth callback',
    OAuthCreateAccount: 'Could not create OAuth account',
    EmailCreateAccount: 'Could not create email account',
    Callback: 'An error occurred during the callback',
    OAuthAccountNotLinked: 'This email is already associated with another account',
    EmailSignin: 'An error occurred during email sign in',
    CredentialsSignin: 'Invalid email or password',
    SessionRequired: 'You must be signed in to access this page',
  };

  const errorMessage = errorMessages[error as keyof typeof errorMessages] || errorMessages.default;

  return (
    <Card className="w-full max-w-md rounded-2xl border-border/60 border-t-emerald-500/50 bg-card/95 py-7 shadow-xl shadow-black/5 sm:py-8">
      <CardHeader className="items-center gap-3">
        <AuthBrand />
        <CardTitle className="text-2xl text-center text-destructive">Authentication Error</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div role="alert" className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-3 text-sm text-destructive">
          <p className="font-medium">Error: {error || 'Unknown Error'}</p>
          <p className="mt-1">{errorMessage}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Button asChild className="h-12 w-full rounded-lg bg-emerald-700 font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700">
            <Link href="/auth/sign-in">Back to Sign In</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ✅ Main page with Suspense boundary
export default function AuthErrorPage() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-to-br from-emerald-500/10 via-background to-blue-500/10 p-4 text-foreground">
      <Suspense fallback={
        <Card className="w-full max-w-md rounded-2xl border-border/60 border-t-emerald-500/50 bg-card/95 py-7 shadow-xl shadow-black/5 sm:py-8">
          <CardContent className="flex items-center justify-center py-8">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </CardContent>
        </Card>
      }>
        <AuthErrorContent />
      </Suspense>
    </div>
  );
}