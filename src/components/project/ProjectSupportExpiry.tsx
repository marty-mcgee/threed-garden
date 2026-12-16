'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';

export function ProjectSupportExpiry({ expiresAt, projectId, sessionId, returnHref, children }: {
  expiresAt: string;
  projectId: number;
  sessionId: string;
  returnHref: string;
  children: ReactNode;
}) {
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (unavailable) return;

    const end = Date.parse(expiresAt);
    const controller = new AbortController();
    const query = new URLSearchParams({ projectId: String(projectId), session: sessionId });
    let checking = false;
    const expire = () => setUnavailable(true);

    async function check() {
      if (Date.now() >= end) {
        expire();
        return;
      }
      if (checking || document.visibilityState === 'hidden') return;

      checking = true;
      try {
        const response = await fetch('/api/project/support-session?' + query, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!controller.signal.aborted && [401, 403, 404].includes(response.status)) expire();
      } catch {
        // Keep the local expiry timer in effect during temporary network failures.
      } finally {
        checking = false;
      }
    }

    const timer = window.setTimeout(expire, Math.max(0, end - Date.now()));
    const statusTimer = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.clearInterval(statusTimer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [expiresAt, projectId, sessionId, unavailable]);

  if (unavailable) return <div className="space-y-2 p-4 text-sm" role="status">
    <p>This Support View has ended.</p>
    <Link href={returnHref} className="underline">Return to Projects</Link>
  </div>;
  return children;
}
