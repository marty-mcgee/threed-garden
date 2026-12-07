import Link from 'next/link';

const links = [
  ['Plans + Pricing', '/plans'],
  ['ThreeD', '/dashboard'],
  ['Multimedia', '/dashboard/multimedia'],
  ['Traffic', '/dashboard/traffic'],
  ['Learn', '/learn'],
] as const;

const linkClass = 'inline-flex min-h-11 items-center hover:text-foreground';

export function PublicFooter() {
  return (
    <footer className="border-t bg-background/40 px-6 py-6">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
        <p>ThreeD Garden &copy; 2026 Marty McGee</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1">
          {links.map(([label, href]) => <Link key={href} href={href} className={linkClass}>{label}</Link>)}
          <a href="https://github.com/marty-mcgee/threed-garden" target="_blank" rel="noopener noreferrer" className={linkClass}>GitHub</a>
        </nav>
      </div>
    </footer>
  );
}
