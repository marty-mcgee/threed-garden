'use client';

import { Layers, Settings2, SlidersHorizontal, Users } from 'lucide-react';
import type { EditorTab } from './project-editor-draft';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export function ProjectEditTabs({ owner, changed }: {
  owner: boolean;
  changed?: Record<EditorTab, boolean>;
}) {
  const pending = (tab: EditorTab) => ({
    'data-dirty': changed?.[tab],
    'aria-description': changed?.[tab] ? 'Unsaved Project changes' : undefined,
  });
  return (
    <TabsList variant="line" aria-label="Project editor" className="project-edit-tabs">
      <TabsTrigger value="setup" {...pending('setup')}>
        <Settings2 aria-hidden="true" />Setup
      </TabsTrigger>
      <TabsTrigger value="modules" {...pending('modules')}>
        <Layers aria-hidden="true" />Modules and Assets
      </TabsTrigger>
      {owner && (
        <TabsTrigger value="options" {...pending('options')}>
          <Users aria-hidden="true" />Management
        </TabsTrigger>
      )}
      <TabsTrigger value="advanced" {...pending('advanced')}>
        <SlidersHorizontal aria-hidden="true" />Advanced
      </TabsTrigger>
    </TabsList>
  );
}
