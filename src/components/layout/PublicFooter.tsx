'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Box, Clapperboard, DollarSign, TrafficCone } from 'lucide-react';
import { AppIcon } from '@/components/settings/AppIcon';
import { useHeaderIcon, useHeaderName } from './AppPageTitle';

const links = [
  ['Plans + Pricing', '/plans', DollarSign],
  ['ThreeD', '/dashboard', Box],
  ['Multimedia', '/dashboard/multimedia', Clapperboard],
  ['Traffic', '/dashboard/traffic', TrafficCone],
  ['Learn', '/learn', BookOpen],
] as const;

const linkClass = 'relative inline-flex min-h-11 items-center justify-center gap-1 rounded-md px-1 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function PublicFooter({ prefetch }: { prefetch?: false } = {}) {
  // Leave the Learn link reachable beside the local Next.js development badge.
  const badgeSpace = process.env.NODE_ENV === 'development' ? 'threed-footer-badge-space' : '';
  const pathname = usePathname();
  const name = useHeaderName();
  const icon = useHeaderIcon();
  return (
    <footer className="threed-app-footer w-full shrink-0 border-t border-foreground/10 bg-[var(--threed-surface-color)] text-xs text-muted-foreground backdrop-blur-xl print:hidden">
      <div className="threed-footer-content items-center px-1">
        <div className="flex min-h-11 min-w-0 max-w-full items-center gap-2">
          <Link prefetch={prefetch} href="/" title={name} className="flex min-h-11 min-w-0 items-center gap-1 rounded-md text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <AppIcon value={icon} />
            <span className="truncate">{name}</span>
          </Link>
          <span className="shrink-0">&copy; 2026 Marty McGee</span>
        </div>
        <nav aria-label="Footer" className={`threed-footer-links items-center ${badgeSpace}`}>
          {links.map(([label, href, Icon]) => {
            const active = pathname === href;
            return (
              <Link key={href} prefetch={prefetch} href={href} aria-current={active ? 'page' : undefined}
                className={`${linkClass} ${active
                  ? 'text-green-700 dark:text-green-400 after:absolute after:inset-x-1.5 after:bottom-1 after:h-[3px] after:rounded-full after:bg-current'
                  : 'hover:text-foreground'}`}>
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span className="text-center">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </footer>
  );
}
