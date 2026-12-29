// src/app/dashboard/layout.tsx
'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ThreeDProjectLoadingPresentation } from '@/components/map/presentation/ThreeDProjectLoadingPresentation';
import { AppHeader } from '@/components/layout/AppHeader';
import { PublicFooter } from '@/components/layout/PublicFooter';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDashboard = pathname === '/dashboard';
  const isScenePage = pathname === '/dashboard/scene';
  const [isClientMounted, setIsClientMounted] = useState(false);

  useEffect(() => {
    setIsClientMounted(true);
  }, []);

  return (
    <div className={isDashboard ? "flex min-h-dvh flex-col bg-slate-50 dark:bg-[#0D1420]" : isScenePage ? "min-h-screen bg-gradient-to-br from-background to-muted/20" : "flex min-h-dvh flex-col bg-gradient-to-br from-background to-muted/20"}>
      <AppHeader surface="dashboard" />

      {/* Main Content */}
      <div className={isScenePage ? "relative w-full p-0" : "flex w-full flex-1 flex-col"}>
        {/* Page Content */}
        <div className={isDashboard ? "min-w-0 flex-1" : `bg-background/50 backdrop-blur-sm ${isScenePage ? '' : isClientMounted ? 'flex-1 md:mx-0.5 lg:mx-1' : 'grid flex-1 md:mx-0.5 lg:mx-1'}`}>
          {isClientMounted ? children : (
            <ThreeDProjectLoadingPresentation
              progress={5}
              label="Starting Project workspace…"
              className={isScenePage ? "threed-scene-height" : undefined}
            />
          )}
        </div>
        
        <PublicFooter />
      </div>
    </div>
  );
}
