// src/app/dashboard/layout.tsx
'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ThreeDProjectLoadingPresentation } from '@/components/map/presentation/ThreeDProjectLoadingPresentation';
import { AppHeader } from '@/components/layout/AppHeader';
import { PublicFooter } from '@/components/layout/PublicFooter';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isScenePage = pathname === '/dashboard/scene';
  const usePublicFooter = pathname === '/dashboard/account' || pathname === '/dashboard/billing' ||
    pathname === '/learn' || pathname.startsWith('/learn/');
  const [isClientMounted, setIsClientMounted] = useState(false);

  useEffect(() => {
    setIsClientMounted(true);
  }, []);

  return (
    <div className={isScenePage ? "min-h-screen bg-gradient-to-br from-background to-muted/20" : "flex min-h-dvh flex-col bg-gradient-to-br from-background to-muted/20"}>
      <AppHeader surface="dashboard" />

      {/* Main Content */}
      <div className={isScenePage ? "relative w-full p-0" : "flex w-full flex-1 flex-col px-0 md:px-0.5 lg:px-1 py-0"}>
        {/* Page Content */}
        <div className={isScenePage ? "bg-background/50 backdrop-blur-sm" : "flex-1 bg-background/50 backdrop-blur-sm"}>
          {isClientMounted ? children : (
            <ThreeDProjectLoadingPresentation
              progress={5}
              label="Starting Project workspace…"
              className={isScenePage ? "h-[calc(100dvh-48px)]" : "h-[calc(100dvh-83px)]"}
            />
          )}
        </div>
        
        {/* Footer */}
        {usePublicFooter ? <PublicFooter /> : <footer className={isScenePage ? "pointer-events-none absolute inset-x-0 bottom-0 z-40 bg-transparent px-2 py-1 text-right text-[10px] text-foreground [text-shadow:0_0_3px_var(--background)]" : "bg-transparent px-2 py-1.5 text-right text-xs text-muted-foreground"}>
          <p className={isScenePage ? "text-inherit" : "text-gray-600"}>
            Built by Marty McGee w TypeScript, React, Next.js, Neon Postgres, Drizzle ORM, Radix-UI, Three.js, React-Three, Physics
            @ <a href="https://github.com/marty-mcgee/threed-garden" target="_blank" className={isScenePage ? "pointer-events-auto text-inherit underline" : "text-gray-600"}>github</a>
          </p>
        </footer>}
      </div>
    </div>
  );
}
