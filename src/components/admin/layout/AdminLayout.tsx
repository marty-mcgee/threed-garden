// components/admin/layout/AdminLayout.tsx
'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { AdminFooter } from './AdminFooter';
import { cn } from '@/libraries/utils';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const legacyMultimediaPage = /^\/admin\/multimedia\/(albums|tracks)\/[1-9]\d*$/.test(pathname);
  const multimediaRecordWorkspace = !legacyMultimediaPage && /^\/admin\/multimedia\/(albums|tracks|media|links)\/(new|[1-9]\d*(?:\/edit)?)$/.test(pathname);
  const terrainRecordWorkspace = /^\/admin\/threed\/terrains\/(new|[1-9]\d*)$/.test(pathname);
  const fixedWorkspace = pathname.startsWith('/admin/building-standards/') || terrainRecordWorkspace || (pathname === '/admin/threed/assembly-groups' || pathname.startsWith('/admin/threed/assembly-groups/')) || (pathname === '/admin/learn' || pathname.startsWith('/admin/learn/')) || multimediaRecordWorkspace || (pathname === '/admin/threed/simulation-results' || pathname.startsWith('/admin/threed/simulation-results/')) || pathname === '/admin/threed/designs' || ['/admin/settings', '/admin/multimedia/albums', '/admin/multimedia/tracks', '/admin/multimedia/media', '/admin/multimedia/links', '/admin/multimedia/speech'].includes(pathname) || (pathname === '/admin/threed/models' || pathname.startsWith('/admin/threed/models/')) || pathname === '/admin/threed/model-categories' || pathname === '/admin/threed/model-textures' || pathname === '/admin/threed/model-files' || pathname === '/admin/threed/animations' || pathname === '/admin/threed/plants' || pathname === '/admin/threed/beds' || pathname === '/admin/threed/plantings' || (pathname === '/admin/threed/characters' || pathname.startsWith('/admin/threed/characters/')) || (pathname === '/admin/threed/simulations' || pathname.startsWith('/admin/threed/simulations/')) || pathname === '/admin/threed/scenarios' || pathname === '/admin/threed/farmbots' || pathname === '/admin/threed/watering-schedules' || pathname === '/admin/threed/harvests' || pathname === '/admin/threed/tasks';

  // ✅ Handle hydration
  useEffect(() => {
    setMounted(true);
  }, []);

  // Handle responsive
  useEffect(() => {
    if (!mounted) return;
    
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
      }
    };
    
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [mounted]);

  // Close sidebar on mobile when route changes
  useEffect(() => {
    if (!mounted) return;
    if (isMobile) {
      setIsSidebarOpen(false);
    }
  }, [pathname, isMobile, mounted]);

  const toggleSidebar = () => {
    if (isMobile) {
      setIsSidebarOpen(!isSidebarOpen);
    } else {
      setIsCollapsed(!isCollapsed);
    }
  };

  // ✅ Don't render sidebar on server to avoid hydration mismatch
  if (!mounted) {
    return (
      <div className={cn("threed-admin-shell flex bg-background [--card-gap:1rem] [--card-padding-x:1rem] [--card-padding-y:1rem]", fixedWorkspace ? "h-dvh overflow-hidden" : "min-h-screen")}>
        <div className="min-h-0 min-w-0 flex-1 flex flex-col">
          <div className="h-[var(--threed-app-header-height)] border-b border-border dark:border-white/10 bg-background/85 dark:bg-[#111A28] backdrop-blur-xl" />
          <main className={cn("flex-1 p-2", fixedWorkspace && "min-h-0 overflow-hidden")}>
            {children}
          </main>
          <AdminFooter />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("threed-admin-shell flex flex-col bg-background [--card-gap:1rem] [--card-padding-x:1rem] [--card-padding-y:1rem]", fixedWorkspace ? "h-dvh overflow-hidden" : "min-h-screen")}>
      <div className="sticky top-0 z-40 shrink-0">
        <AdminHeader mobile={isMobile} open={isSidebarOpen} onToggle={toggleSidebar} />
      </div>

      {/* Sidebar */}
      <AdminSidebar 
        isCollapsed={isCollapsed} 
        onToggle={toggleSidebar}
        isMobile={isMobile}
        isOpen={isSidebarOpen}
      />

      {/* Mobile overlay */}
      {isMobile && isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Main content */}
      <div 
        className={cn(
          "min-h-0 min-w-0 flex-1 flex flex-col",
          !isMobile && (isCollapsed ? "ml-10" : "ml-52")
        )}
      >
        <main className={cn("flex-1 p-2", fixedWorkspace ? "min-h-0 overflow-hidden" : "overflow-y-auto")}>
          {children}
        </main>
        
        <AdminFooter />
      </div>
    </div>
  );
}
