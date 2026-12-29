import Link from 'next/link';
import { AppIcon } from '@/components/settings/AppIcon';
import { useHeaderIcon, useHeaderName } from '@/components/layout/AppPageTitle';

export function AdminBrand({ compact = false }: { compact?: boolean }) {
  const name = useHeaderName();
  const icon = useHeaderIcon();
  return (
    <Link href="/" aria-label={name} title={name}
      className="flex h-full min-w-0 items-center gap-1 rounded text-sm font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring">
      <AppIcon value={icon} />
      {!compact && <span className="truncate">{name}</span>}
    </Link>
  );
}
