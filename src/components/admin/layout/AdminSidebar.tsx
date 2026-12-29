'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AdminBrand } from './AdminBrand';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ChevronLeft, ChevronRight, ChevronDown, Home } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ModuleIcon } from '@/components/settings/ModuleAppearanceProvider';
import type { ModuleKey } from '@/libraries/config/module-appearance';
import { Button } from '@/components/ui/button';
import { useWorkspaceSettings } from '@/components/settings/WorkspaceSettingsProvider';
import { SignOutButton } from '@/components/auth/SignOutButton';
import { cn } from '@/libraries/utils';
import { activeAdminHref, navSections, readSidebarToggles } from './admin-navigation';

const currentDestination = 'relative before:pointer-events-none before:absolute before:left-0 before:inset-y-1.5 before:w-[3px] before:rounded-full before:bg-green-700 dark:before:bg-green-400';

function NavigationModuleIcon({moduleKey,fallback:Fallback,className}:{moduleKey?:ModuleKey;fallback?:LucideIcon;className:string}) {
  return moduleKey ? <ModuleIcon moduleKey={moduleKey} className={className}/> : Fallback ? <Fallback className={className}/> : null;
}

interface AdminSidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
  isMobile?: boolean;
  isOpen?: boolean;
}

export function AdminSidebar({ isCollapsed, onToggle, isMobile = false, isOpen = true }: AdminSidebarProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const owner = session?.user?.id;
  const storageKey = owner ? `threed:admin-sidebar:v1:${owner}` : null;
  const [stored, setStored] = useState<{ key: string | null; toggles: Record<string, boolean> } | null>(null);
  const { preferences } = useWorkspaceSettings();
  const activeHref = activeAdminHref(pathname);
  const collapsed = !isMobile && isCollapsed;
  const visibleSections = navSections.filter(section =>
    (!section.allowedRoles || section.allowedRoles.some(role => role === session?.user?.role)) &&
    (!section.module || preferences.modules[section.module])
  );
  const ready = stored !== null && stored.key === storageKey;
  const toggles = ready ? stored.toggles : {};

  useEffect(() => {
    let toggles = {};
    try { if (storageKey) toggles = readSidebarToggles(localStorage.getItem(storageKey)); } catch { /* Storage is optional. */ }
    setStored({ key: storageKey, toggles });
    const sync = (event: StorageEvent) => {
      if (storageKey && (event.key === storageKey || event.key === null)) {
        setStored({ key: storageKey, toggles: readSidebarToggles(event.newValue) });
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [storageKey]);

  function toggle(key: string, current: boolean) {
    const next = { ...toggles, [key]: !current };
    setStored({ key: storageKey, toggles: next });
    try { if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Retain session choices when storage is unavailable. */ }
  }

  return (
    <aside id="admin-sidebar" aria-label="Admin sidebar" hidden={isMobile && !isOpen} className={cn(
      'fixed left-0 z-50 flex flex-col border-r border-border bg-background/90 backdrop-blur-xl dark:border-white/10 dark:bg-[#111A28]/95',
      isMobile ? 'top-0 h-dvh' : 'top-[var(--threed-app-header-height)] bottom-0',
      isMobile ? 'w-64' : collapsed ? 'w-10' : 'w-52', isMobile && !isOpen && 'hidden',
    )}>
      {isMobile && <div className="flex h-[var(--threed-app-header-height)] w-64 shrink-0 items-center border-b border-foreground/10 bg-[var(--threed-surface-color)] pl-1 pr-2">
        <AdminBrand />
      </div>}
      <nav aria-label="Admin navigation" className="min-h-0 flex-1 overflow-y-auto py-1">
        {ready && <ul className="space-y-0.5 px-1">
          {visibleSections.map(section => {
            const Icon = section.icon;
            const active = section.items.some(item => item.children ? item.children.some(child => child.href === activeHref) : item.href === activeHref);
            const first = section.items[0];
            if (first.href === '/admin') return (
              <li key={first.href}>
                <Button asChild variant={active ? 'secondary' : 'ghost'} className={cn(
                  'w-full text-xs',
                  collapsed ? 'h-8 px-0 has-[>svg]:px-0' : 'h-9 justify-start gap-3 px-2 has-[>svg]:px-2 md:h-7',
                  active && currentDestination,
                )}>
                  <Link href={first.href} aria-current={active ? 'page' : undefined}
                    aria-label={first.title} title={collapsed ? first.title : undefined}>
                    <NavigationModuleIcon moduleKey={section.moduleKey} fallback={Icon} className="size-4 shrink-0" />
                    {!collapsed && first.title}
                  </Link>
                </Button>
              </li>
            );
            const open = toggles[section.title] ?? active;
            if (collapsed) return <li key={section.title}>
              <Button variant={active ? 'secondary' : 'ghost'} className={cn('h-8 w-full px-0 has-[>svg]:px-0', active && currentDestination)} title={section.title} aria-label={'Open ' + section.title + ' navigation'} onClick={() => { if (!open) toggle(section.title, false); onToggle(); }}>
                <NavigationModuleIcon moduleKey={section.moduleKey} fallback={Icon} className="h-4 w-4" />
              </Button>
            </li>;
            return <li key={section.title}>
              <Button variant="ghost" aria-expanded={open} onClick={() => toggle(section.title, open)} className={cn('h-9 w-full justify-between gap-2 px-2 py-1 text-xs has-[>svg]:px-2 md:h-7', active && 'bg-primary/10 font-medium text-primary')}>
                <span className="flex min-w-0 items-center gap-3"><NavigationModuleIcon moduleKey={section.moduleKey} fallback={Icon} className="h-4 w-4 shrink-0" /><span>{section.title}</span></span>
                {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
              </Button>
              {open && <ul className="ml-3 mt-0.5 border-l border-border pl-1 dark:border-white/10">
                {section.items.map(item => {
                  const ItemIcon = item.icon;
                  // Learn editors use document transitions so Back/Forward retains unload protection.
                  const ItemLink = item.documentNavigation ? 'a' : Link;
                  const itemActive = item.children ? item.children.some(child => child.href === activeHref) : item.href === activeHref;
                  const groupOpen = toggles[item.href] ?? itemActive;
                  const content = <><NavigationModuleIcon moduleKey={item.moduleKey} fallback={ItemIcon} className="h-4 w-4 shrink-0" /><span className="min-w-0 whitespace-normal text-left">{item.title}</span></>;
                  return <li key={item.href}>
                    {item.children ? <>
                      <Button variant="ghost" aria-expanded={groupOpen} onClick={() => toggle(item.href, groupOpen)} className={cn('h-auto min-h-9 w-full justify-start gap-2 px-2 py-1 text-xs has-[>svg]:px-2 md:min-h-7', itemActive && 'bg-primary/10 text-primary')}>
                        {content}{groupOpen ? <ChevronDown className="ml-auto h-3 w-3 shrink-0" /> : <ChevronRight className="ml-auto h-3 w-3 shrink-0" />}
                      </Button>
                      {groupOpen && <ul className="ml-3 border-l border-border pl-1 dark:border-white/10">
                        {item.children.map(child => {
                          const ChildIcon = child.icon;
                          const selected = child.href === activeHref;
                          return <li key={child.href}><Button asChild variant={selected ? 'secondary' : 'ghost'} className={cn('h-auto min-h-9 w-full justify-start gap-2 px-2 py-1 text-xs has-[>svg]:px-2 md:min-h-7', selected ? 'bg-primary/20 font-medium text-primary' : 'text-muted-foreground hover:text-foreground', selected && currentDestination)}>
                            <Link href={child.href} aria-current={selected ? 'page' : undefined}><NavigationModuleIcon moduleKey={child.moduleKey} fallback={ChildIcon} className="h-3.5 w-3.5 shrink-0" /><span className="whitespace-normal">{child.title}</span></Link>
                          </Button></li>;
                        })}
                      </ul>}
                    </> : <Button asChild variant={itemActive ? 'secondary' : 'ghost'} className={cn('h-auto min-h-9 w-full justify-start gap-2 px-2 py-1 text-xs has-[>svg]:px-2 md:min-h-7', itemActive && 'bg-primary/20 font-medium text-primary', itemActive && currentDestination)}>
                      <ItemLink href={item.href} aria-current={itemActive ? 'page' : undefined}>{content}</ItemLink>
                    </Button>}
                  </li>;
                })}
              </ul>}
            </li>;
          })}
        </ul>}
      </nav>
      <div className="shrink-0 border-t border-foreground/10 px-1">
        <Button type="button" variant="ghost" onClick={onToggle}
          aria-label={isMobile ? 'Close Admin navigation' : collapsed ? 'Expand Admin navigation' : 'Collapse Admin navigation'}
          title={isMobile ? 'Close menu' : collapsed ? 'Expand menu' : 'Collapse menu'}
          className={cn('h-10 w-full gap-3 px-2 py-1 text-xs has-[>svg]:px-2 md:h-8', !collapsed && 'justify-start')}>
          {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          {isMobile && 'Close menu'}
        </Button>
      </div>
      {/* <div className="shrink-0 space-y-1 border-t p-2">
        <Button asChild variant="ghost" className={cn('h-9 w-full justify-start gap-3 text-muted-foreground', collapsed && 'justify-center px-0')}>
          <Link href="/" aria-label="Go to Site" title={collapsed ? 'Go to Site' : undefined}><Home className="h-4 w-4 shrink-0" />{!collapsed && <span>Go to Site</span>}</Link>
        </Button>
        <SignOutButton variant="ghost" size={collapsed ? 'icon' : 'default'} showLabel={!collapsed} className={cn('h-9 w-full justify-start gap-3', collapsed && 'justify-center px-0')} />
      </div> */}
    </aside>
  );
}
