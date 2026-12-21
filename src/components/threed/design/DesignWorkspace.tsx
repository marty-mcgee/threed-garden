'use client';

import { createContext, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { ScenePanelDivider } from '@/components/map/panels/ScenePanelDivider';

// Undefined outside a DesignWorkspace, null until its portal target mounts.
export const DesignPropertiesHost = createContext<HTMLDivElement | null | undefined>(undefined);

/** Stable siblings retain the existing Scene/Canvas when Design is shown or collapsed. */
export function DesignWorkspace({ active, reserveToolbar = false, editor, children, assetsHostRef, split, onSplitChange }: { active: boolean; reserveToolbar?: boolean; editor: ReactNode; children: ReactNode; assetsHostRef?: Ref<HTMLDivElement>; split?: number; onSplitChange?: (value: number) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [propertiesHost, setPropertiesHost] = useState<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(45), [availableHeight, setAvailableHeight] = useState(700);
  const [toolbarHeight, setToolbarHeight] = useState(38);
  useEffect(() => {
    const element = container.current; if (!element) return;
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.height > 0) setAvailableHeight(entry.contentRect.height); });
    observer.observe(element); return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const workspace = container.current?.closest<HTMLElement>('[data-testid="project-scene-workspace"]');
    const toolbar = workspace?.querySelector('.threed-project-toolbar');
    if (!toolbar) return;
    const measure = () => {
      const measured = Math.ceil(toolbar.getBoundingClientRect().height);
      setToolbarHeight(measured);
      workspace?.style.setProperty('--threed-toolbar-height', `${measured}px`);
    };
    measure(); const observer = new ResizeObserver(measure); observer.observe(toolbar); return () => observer.disconnect();
  }, []);
  const minimum = Math.min(180, availableHeight * .2);
  const bottomMinimum = Math.min(260, Math.max(0, availableHeight - minimum - 6));
  const mainHeight = Math.max(minimum, Math.min(availableHeight - bottomMinimum - 6, availableHeight * (split ?? height) / 100));
  return <div ref={container} data-testid="design-scene-split" data-design-active={active} data-toolbar-reserved={active || reserveToolbar} className="threed-design-workspace absolute inset-x-0 bottom-0 flex min-h-0 min-w-0 flex-col overflow-hidden" style={{ top: active || reserveToolbar ? toolbarHeight : 0 }}>
    <div className="threed-design-layout flex h-full min-h-0 min-w-0 flex-col">
      <div data-testid="design-viewing-area" className="relative flex min-h-0 min-w-0 shrink-0" style={{ height: active ? mainHeight : '100%' }}>
        <div data-testid="design-scene-column" tabIndex={-1} className="threed-design-scene-column min-h-0 min-w-0 flex-1">{children}</div>
      </div>
      <ScenePanelDivider className="threed-design-divider" hidden={!active} containerRef={container} value={mainHeight / availableHeight * 100} onChange={onSplitChange ?? setHeight} axis="vertical" label="Resize bottom Design workspace" />
      <section hidden={!active} inert={!active} data-testid="design-bottom-panel" aria-label="Project ThreeD Design workspace" className="min-h-0 min-w-0 flex-1 overflow-hidden bg-[#0d1420]">
        <DesignPropertiesHost.Provider value={propertiesHost}>{editor}</DesignPropertiesHost.Provider>
      </section>
      <div className="threed-design-sidebar">
        <div ref={assetsHostRef} data-testid="design-assets-host" className="threed-design-assets-dock threed-scene-sidebar-size relative min-h-0 shrink-0 overflow-hidden" />
        <div ref={setPropertiesHost} className="threed-design-properties-host" hidden={!active} inert={!active} />
      </div>
    </div>
  </div>;
}
