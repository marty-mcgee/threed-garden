'use client';

import { DollarSign } from 'lucide-react';
import { Fragment } from 'react';
import { Separator } from '@/components/ui/separator';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ModuleIcon } from '@/components/settings/ModuleAppearanceProvider';
import { cn } from '@/libraries/utils';
import { workspaceSurfaces } from '@/libraries/config/module-appearance';

export function HeaderSeparator() {
  return <Separator orientation="vertical" className="mx-0.5 bg-foreground/10 min-[480px]:mx-1 data-[orientation=vertical]:h-5" />;
}

function headerLinkClass(active: boolean) {
  return cn(
    'threed-header-link relative shrink-0 gap-1 text-xs hover:bg-transparent dark:hover:bg-transparent',
    active
      ? 'text-green-700 hover:text-green-700 dark:text-green-400 dark:hover:text-green-400'
      : 'text-muted-foreground hover:text-foreground',
  );
}

export function PlansHeaderLink({ prefetch }: { prefetch?: false } = {}) {
  const pathname = usePathname();
  const label = 'Plans + Pricing';
  const active = pathname === '/plans' || pathname?.startsWith('/plans/');
  return (
    <Button variant="ghost" size="icon-sm" className={headerLinkClass(active)} asChild>
      <Link prefetch={prefetch} href="/plans" aria-label={label} title={label} aria-current={active ? 'page' : undefined}>
        <DollarSign aria-hidden="true" className="size-4" />
        <span className="threed-header-label">{label}</span>
      </Link>
    </Button>
  );
}

export function WorkspaceSurfaceNav({ prefetch }: { prefetch?: false } = {}) {
  const pathname = usePathname();
  const isAuthEntry = pathname === '/auth/sign-in' || pathname === '/auth/sign-up';

  return (
    <nav aria-label="Workspace surfaces" className="flex shrink-0 items-center">
      {workspaceSurfaces.map(({ label, href, moduleKey }, index) => {
        const isActive = pathname === href || pathname?.startsWith(href + '/') ||
          (isAuthEntry && moduleKey === 'admin');

        return (
          <Fragment key={href}>
            {index > 0 && <HeaderSeparator />}
            <Button
              variant="ghost"
              size="icon-sm"
              className={headerLinkClass(isActive)}
              asChild
            >
              <Link prefetch={prefetch} href={href} aria-label={label} title={label} aria-current={isActive ? 'page' : undefined}>
                <ModuleIcon moduleKey={moduleKey} className="size-4" inheritColor />
                <span className="threed-header-label">{label}</span>
              </Link>
            </Button>
          </Fragment>
        );
      })}
    </nav>
  );
}
