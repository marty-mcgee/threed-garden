import { AppHeader } from '@/components/layout/AppHeader';
import { PublicFooter } from '@/components/layout/PublicFooter';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Sprout } from 'lucide-react';
import { Button } from '@/components/ui/button';

type AuthLayoutProps = {
  children: ReactNode;
} & ({ appHeader: true; navigationLabel?: never } | { appHeader?: false; navigationLabel: string });

export function AuthPageLayout({ appHeader, navigationLabel, children }: AuthLayoutProps) {
  if (appHeader) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppHeader surface="auth" />
        <main className="flex flex-1 flex-col bg-gradient-to-br from-emerald-500/10 via-background to-blue-500/10 text-foreground">
          <div className="mx-auto flex flex-1 w-full max-w-5xl flex-col px-4 py-6 sm:px-8 sm:py-10">
            {children}
          </div>
        </main>
        <PublicFooter prefetch={false} />
      </div>
    );
  }

  return (
    <main className="min-h-svh bg-gradient-to-br from-emerald-500/10 via-background to-blue-500/10 text-foreground">
      <div className="mx-auto flex min-h-svh w-full max-w-5xl flex-col px-4 py-6 sm:px-8 sm:py-10">
        <nav aria-label={navigationLabel} className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Sprout aria-hidden="true" className="h-5 w-5" />
            </span>
            ThreeD Garden
          </Link>
          <Button asChild variant="ghost" className="min-h-11 gap-2 text-muted-foreground">
            <Link href="/">
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back to Home
            </Link>
          </Button>
          <Link href="/plans" className="text-sm underline">Plans + Pricing</Link>
        </nav>
        {children}
      </div>
    </main>
  );
}
