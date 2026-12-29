import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, PanelLeft } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { AdminBrand } from './AdminBrand';
import { adminBreadcrumbs } from './admin-navigation';

export function AdminHeader({ mobile, open, onToggle }: {
  mobile: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const trail = adminBreadcrumbs(usePathname());
  const parentVisibility = trail.length <= 2 ? '@[9rem]:flex' : '@[19rem]:flex';
  return (
    <AppHeader surface="admin">
      {!mobile && <div className="min-w-0 max-w-[45%]"><AdminBrand /></div>}
      {mobile && !open && <AdminBrand compact />}
      {mobile && (
        <Button type="button" variant="ghost" size="icon-sm" aria-controls="admin-sidebar"
          aria-expanded={open} aria-label="Open Admin navigation" onClick={onToggle}>
          <PanelLeft className="size-4" />
        </Button>
      )}
      <nav aria-label="Breadcrumb" className="@container min-w-0 flex-1 text-xs">
        <ol className="flex items-center gap-1.5 text-muted-foreground">
          {trail.map(({ title, href }, index) => {
            const current = index === trail.length - 1;
            return (
              <li key={href + ':' + index} aria-current={current ? 'page' : undefined}
                className={current ? 'flex min-w-0 items-center gap-1.5' : `hidden shrink-0 items-center gap-1.5 ${parentVisibility}`}>
                <ChevronRight aria-hidden="true" className={`size-3 shrink-0 text-foreground/50 ${mobile && current ? `hidden ${parentVisibility}` : ''}`} />
                {current ? (
                  <span title={title} className="truncate font-medium text-foreground">{title}</span>
                ) : (
                  <Link href={href} className="hover:text-foreground focus-visible:underline">{title}</Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </AppHeader>
  );
}
