import Link from 'next/link';
import { version } from '../../../../package.json';
import { AdminBrand } from './AdminBrand';

export function AdminFooter() {
  return (
    <footer className="@container flex h-8 shrink-0 items-center gap-2 border-t border-foreground/10 bg-[var(--threed-surface-color)] px-2 text-xs text-muted-foreground print:hidden">
      <AdminBrand />
      <span className="hidden shrink-0 @[30rem]:inline">&copy; 2026 Marty McGee</span>
      <div className={`ml-auto flex shrink-0 items-center gap-2 ${process.env.NODE_ENV === 'development' ? 'pr-12' : ''}`}>
        <Link href="/learn" className="inline-flex h-7 items-center hover:text-foreground focus-visible:underline">
          <span className="hidden @[24rem]:inline">Documentation</span>
          <span className="@[24rem]:hidden">Docs</span>
        </Link>
        <span className="border-l border-foreground/15 pl-2 tabular-nums">v{version}</span>
      </div>
    </footer>
  );
}
