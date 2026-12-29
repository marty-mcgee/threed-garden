'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FIRST_PROJECT_INTENT, FIRST_PROJECT_SIGN_IN_HREF } from '@/libraries/config/app-links';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { AppIcon } from '@/components/settings/AppIcon';
import { DollarSign, LogIn, Moon, Sun, UserRound } from 'lucide-react';
import { SignOutButton } from '@/components/auth/SignOutButton';
import NavDropdown from '@/components/navigation/NavDropdown';
import { useTheme } from '@/components/themes/provider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/libraries/utils';
import { useHeaderIcon, useHeaderName } from './AppPageTitle';
import { HeaderSeparator, PlansHeaderLink, WorkspaceSurfaceNav } from './WorkspaceSurfaceNav';

const showHamburgerMenu = false;

function AccountSignIn({ isAuthPage }: { isAuthPage: boolean }) {
  const params = useSearchParams();
  const firstProject = isAuthPage && params.get('from') === FIRST_PROJECT_INTENT;
  return (
    <DropdownMenuItem asChild>
      <Link prefetch={isAuthPage ? false : undefined} href={firstProject ? FIRST_PROJECT_SIGN_IN_HREF : '/auth/sign-in'}>
        <LogIn aria-hidden="true" />Sign In
      </Link>
    </DropdownMenuItem>
  );
}

export function AppHeader({ surface, children }: {
  surface: 'dashboard' | 'admin' | 'auth';
  children?: React.ReactNode;
}) {
  const isAuthPage = surface === 'auth';
  const prefetch = isAuthPage ? false : undefined;
  const appIcon = useHeaderIcon();
  const headerName = useHeaderName();
  const { data: session, status } = useSession();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const userInitials = mounted
    ? session?.user?.name?.split(' ').map(part => part[0]).join('').toUpperCase().slice(0, 2)
      || session?.user?.email?.[0]?.toUpperCase()
      || 'U'
    : 'U';
  const userDisplayName = mounted ? session?.user?.name || session?.user?.email : 'Loading…';
  const userEmail = mounted ? session?.user?.email : '';
  const loginStatus = !mounted || status === 'loading'
    ? 'Checking login…'
    : status === 'authenticated' ? 'Signed in' : 'Signed out';
  const [gravatar, setGravatar] = useState<{ email: string; url: string } | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthPage || !userEmail || status !== 'authenticated') return;
    let cancelled = false;
    const email = userEmail;
    const loadGravatar = async () => {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (!cancelled) setGravatar({ email, url: `https://www.gravatar.com/avatar/${hash}?s=64&d=404` });
    };
    void loadGravatar().catch(() => { /* Initials remain available if hashing is unavailable. */ });
    return () => { cancelled = true; };
  }, [isAuthPage, userEmail, status]);
  const avatarUrl = !isAuthPage && mounted && status === 'authenticated' && gravatar?.email === userEmail
    ? gravatar?.url : undefined;

  return (
    <header data-surface={surface} className="threed-app-header shrink-0 sticky top-0 z-40 border-b border-foreground/10">
      <div className="grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-1 px-1">
        <div className="flex min-w-0 items-center gap-1">
          {surface === 'admin' ? children : (
            <Link prefetch={prefetch} href="/" aria-label={headerName} title={headerName} className="flex w-fit min-w-0 items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <AppIcon value={appIcon} />
              <span className="hidden min-w-0 sm:block">
                <span className="block truncate text-sm font-semibold leading-4 text-foreground">{headerName}</span>
              </span>
            </Link>
          )}
        </div>

        <div className="flex items-center justify-self-end gap-0">
          <WorkspaceSurfaceNav prefetch={prefetch} />
          <HeaderSeparator />
          <PlansHeaderLink prefetch={prefetch} />
          <HeaderSeparator />
          {showHamburgerMenu && (
            <>
              <NavDropdown />
              <HeaderSeparator />
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="relative shrink-0 rounded-full p-1 text-xs text-foreground hover:bg-foreground/15" aria-label={`Account menu — ${loginStatus}`} title={loginStatus}>
                {avatarUrl && avatarUrl !== failedAvatarUrl
                  ? <img src={avatarUrl} alt="" width={24} height={24} className="size-6 rounded-full object-cover" referrerPolicy="no-referrer" onError={() => setFailedAvatarUrl(avatarUrl)} />
                  : <span className="flex size-6 items-center justify-center rounded-full bg-foreground/10">{userInitials}</span>}
                <span aria-hidden="true" className={cn('absolute bottom-1 right-1 size-2 rounded-full border border-slate-900', mounted && status === 'authenticated' ? 'bg-green-400' : 'bg-slate-400')} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="threed-app-menu-surface w-56">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col gap-1">
                  <p className="truncate text-sm font-medium leading-none">{userDisplayName || 'Guest'}</p>
                  {status !== 'authenticated' && <p className="text-xs text-muted-foreground" role="status">{loginStatus}</p>}
                  {userEmail && <p className="truncate text-xs leading-none text-muted-foreground">{userEmail}</p>}
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {mounted && status === 'authenticated' && (
                <DropdownMenuItem asChild><Link prefetch={prefetch} href="/dashboard/account"><UserRound aria-hidden="true" />My Account</Link></DropdownMenuItem>
              )}
              <DropdownMenuItem asChild><Link prefetch={prefetch} href="/plans"><DollarSign aria-hidden="true" />Plans</Link></DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
                {resolvedTheme === 'dark' ? (
                  <><Sun aria-hidden="true" className="text-yellow-400" /> Use Light Theme</>
                ) : (
                  <><Moon aria-hidden="true" /> Use Dark Theme</>
                )}
              </DropdownMenuItem>
              {mounted && status === 'authenticated' ? (
                <DropdownMenuItem className="p-0" onSelect={event => event.preventDefault()}>
                  <SignOutButton variant="ghost" className="w-full justify-start has-[>svg]:px-2 text-red-700 dark:text-red-300 hover:bg-red-950/40 hover:text-red-200" />
                </DropdownMenuItem>
              ) : status === 'unauthenticated' && (
                <>
                  <DropdownMenuSeparator />
                  <AccountSignIn isAuthPage={isAuthPage} />
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
