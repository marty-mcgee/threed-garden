'use client';

import type { ReactNode } from 'react';
import { FolderOpen, Layers, ShieldCheck } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { PROJECT_MODULE_TITLES, PROJECT_MODULE_TYPES, type ProjectTemplateModuleType } from '@/libraries/services/project/project-templates';

export interface ProjectDetailsValues { name: string; featured_image?: string; description: string; isPublic: boolean; isActive: boolean }

export function ProjectDetailsCard({ children }: { children: ReactNode }) {
  return <Card className="min-w-0 gap-0 overflow-hidden border-t-2 border-t-emerald-500/60 py-0">
    <CardHeader className="px-4 pb-1 pt-3">
      <div className="flex items-center gap-1">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <FolderOpen aria-hidden="true" className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          Project Details and Access
        </h2>
        <ModelFieldHelp label="Project Details and Access">Name your Project and choose who can view it.</ModelFieldHelp>
      </div>
    </CardHeader>
    <CardContent className="space-y-2 px-4 pb-4">{children}</CardContent>
  </Card>;
}

/** Shared New/Edit fields; draft and persistence stay with the owning page. */
export function ProjectDetailsFields({ value, onChange, disabled, idPrefix, children }: {
  value: ProjectDetailsValues; onChange: (value: ProjectDetailsValues) => void; disabled: boolean; idPrefix: string; children?: ReactNode;
}) {
  return <>
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="space-y-1"><Label htmlFor={`${idPrefix}-name`} className="text-sm">Project Name</Label><Input id={`${idPrefix}-name`} required value={value.name} onChange={event => onChange({ ...value, name: event.target.value })} disabled={disabled} /></div>
      <div className="space-y-1"><Label htmlFor={`${idPrefix}-description`} className="text-sm">Description</Label><Input id={`${idPrefix}-description`} value={value.description} onChange={event => onChange({ ...value, description: event.target.value })} disabled={disabled} /></div>
    </div>
    <div className="space-y-1"><div className="flex items-center gap-1"><Label htmlFor={`${idPrefix}-featured-image`} className="text-sm">Featured Image</Label><ModelFieldHelp label="Featured Image">App image path or HTTPS image URL. Leave empty to remove the image. Saved with Project details.</ModelFieldHelp></div><Input id={`${idPrefix}-featured-image`} value={value.featured_image ?? ''} maxLength={2048} placeholder="/home/showcase/garden-project.png or https://?" onChange={event => onChange({ ...value, featured_image: event.target.value })} disabled={disabled} /></div>
    {children}
    <fieldset className="space-y-3 rounded-xl border p-3">
      <legend className="flex items-center gap-2 px-1 text-sm font-semibold"><ShieldCheck aria-hidden="true" className="size-4 text-violet-600 dark:text-violet-400" />Accessibility</legend>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2"><Switch id={`${idPrefix}-public`} checked={value.isPublic} onCheckedChange={checked => onChange({ ...value, isPublic: checked })} disabled={disabled} /><Label htmlFor={`${idPrefix}-public`} className="text-sm">Public</Label></div>
        <div className="flex items-center gap-2"><Switch id={`${idPrefix}-active`} checked={value.isActive} onCheckedChange={checked => onChange({ ...value, isActive: checked })} disabled={disabled} /><Label htmlFor={`${idPrefix}-active`} className="text-sm">Active</Label></div>
      </div>
    </fieldset>
  </>;
}

export function ProjectModuleFields({ idPrefix, disabled, isEnabled, onChange }: {
  idPrefix: string;
  disabled: boolean;
  isEnabled: (type: ProjectTemplateModuleType) => boolean;
  onChange: (type: ProjectTemplateModuleType, enabled: boolean) => void;
}) {
  return <fieldset className="space-y-3 rounded-xl border p-3">
    <legend className="flex items-center gap-2 px-1 text-sm font-semibold"><Layers aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />Project Modules</legend>
    <div className="flex flex-wrap gap-x-4 gap-y-3">
      {PROJECT_MODULE_TYPES.map(type => (
        <div key={type} className="flex items-center gap-2">
          <Switch id={`${idPrefix}-module-${type}`} disabled={disabled} checked={isEnabled(type)} onCheckedChange={enabled => onChange(type, enabled)} />
          <Label htmlFor={`${idPrefix}-module-${type}`}>{PROJECT_MODULE_TITLES[type]}</Label>
        </div>
      ))}
    </div>
  </fieldset>;
}