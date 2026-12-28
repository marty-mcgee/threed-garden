import type { ReactNode } from 'react';
import { PublicFooter } from './PublicFooter';

export default function StandalonePageLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col print:block print:min-h-0">
      <div className="min-w-0 flex-1">{children}</div>
      <PublicFooter prefetch={false} />
    </div>
  );
}
