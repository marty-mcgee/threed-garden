'use client';

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { useProjectOverlayPosition } from '@/components/map/panels/ProjectOverlayLayout';
import { SceneOverlay } from '@/components/map/panels/SceneOverlay';
import { Save, Settings2, X } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';

type SetupSection = 'appearance' | 'ground' | 'map';

const Context = createContext<{
  open: boolean;
  sectionRequest: number;
  setOpen: (open: boolean) => void;
  openSection: (section: SetupSection) => void;
  host: HTMLDivElement | null;
  setHost: (host: HTMLDivElement | null) => void;
} | null>(null);

export function GroundMapInspectorWorkspace({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<{ section: SetupSection; sequence: number } | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  function openSection(section: SetupSection) {
    setOpen(true);
    setRequest(previous => ({
      section,
      sequence: (previous?.sequence ?? 0) + 1,
    }));
  }
  useLayoutEffect(() => {
    if (!host || !request) return;
    // Wait for the requested section to be visible after reopening a folded panel.
    const frame = requestAnimationFrame(() => {
      const target = host.querySelector<HTMLElement>('[data-setup-section="' + request.section + '"]');
      target?.focus({ preventScroll: true });
      if (target) host.scrollTop = request.section === 'appearance'
        ? 0
        : host.scrollTop + target.getBoundingClientRect().top - host.getBoundingClientRect().top - 12;
    });
    return () => cancelAnimationFrame(frame);
  }, [host, request]);
  return <Context.Provider value={{
    open,
    sectionRequest: request?.sequence ?? 0,
    setOpen,
    openSection,
    host,
    setHost,
  }}>{children}</Context.Provider>;
}
export const useGroundMapInspector = () => useContext(Context);

export function GroundMapInspector({ available, onSave, saving }: {
  available: boolean;
  onSave: () => void;
  saving: boolean;
}) {
  const workspace = useGroundMapInspector();
  const overlay = useProjectOverlayPosition('sceneSetup');
  const visible = workspace?.open && available;
  return <SceneOverlay
    overlay={overlay}
    label="Scene Setup"
    moveLabel="Move Scene Setup panel"
    heading="Scene Appearance"
    titleId="scene-setup-title"
    aria-labelledby="scene-setup-title"
    resetKey={String(workspace?.sectionRequest)}
    icon={<Settings2 aria-hidden="true" className="size-4 shrink-0 text-violet-600 dark:text-violet-400" />}
    help={<ModelFieldHelp label="Scene Appearance">Preview changes here and choose Save Project to keep them. To review shared settings in Admin, open Projects → Edit → Advanced → Scene Appearance.</ModelFieldHelp>}
    close={
      <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Close Scene Setup" onClick={() => workspace?.setOpen(false)}>
        <X aria-hidden="true" className="h-3.5 w-3.5" />
      </Button>
    }
    hidden={!visible}
    style={{ display: visible ? undefined : 'none' }}
    className="threed-workspace-panel threed-toolbar-dropdown-surface project-setup-dialog project-appearance-card absolute left-1/2 top-10 z-40 flex max-h-[calc(100%_-_4rem)] w-[min(26rem,calc(100%_-_1rem))] -translate-x-1/2 flex-col overflow-hidden border shadow-2xl backdrop-blur-md"
  >
    <div ref={workspace?.setHost} className="project-setup-body threed-compact-sidebar min-h-0 overflow-y-auto overscroll-contain text-xs" />
    <footer className="project-setup-actions px-2 py-1.5">
      <Button type="button" variant="success" size="sm" className="w-full text-xs" disabled={saving} onClick={onSave}>
        <Save aria-hidden="true" className="size-4" />{saving ? 'Saving\u2026' : 'Save Project'}
      </Button>
    </footer>
  </SceneOverlay>;
}
