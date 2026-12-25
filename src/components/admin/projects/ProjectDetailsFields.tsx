'use client';

import type { ReactNode } from 'react';
import { Layers } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { ProjectIdentityFields } from '@/components/project/ProjectIdentityFields';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { PROJECT_MODULE_TITLES, PROJECT_MODULE_TYPES, type ProjectTemplateModuleType } from '@/libraries/services/project/project-templates';

export interface ProjectDetailsValues { name: string; featured_image?: string; description: string; isPublic: boolean; isActive: boolean }

export { ProjectDetailsCard } from '@/components/project/ProjectIdentityFields';

/** Shared New/Edit fields; draft and persistence stay with the owning page. */
export function ProjectDetailsFields({ value, onChange, disabled, idPrefix, children }: {
  value: ProjectDetailsValues; onChange: (value: ProjectDetailsValues) => void; disabled: boolean; idPrefix: string; children?: ReactNode;
}) {
  return <ProjectIdentityFields
    idPrefix={idPrefix}
    name={value.name}
    description={value.description}
    isPublic={value.isPublic}
    disabled={disabled}
    onNameChange={name => onChange({
      ...value,
      name,
    })}
    onDescriptionChange={description => onChange({
      ...value,
      description,
    })}
    onPublicChange={isPublic => onChange({
      ...value,
      isPublic,
    })}
    activeControl={<div className="flex min-h-9 items-center gap-2">
      <Switch id={`${idPrefix}-active`} checked={value.isActive} disabled={disabled}
        onCheckedChange={isActive => onChange({
          ...value,
          isActive,
        })} />
      <Label htmlFor={`${idPrefix}-active`} className="text-sm">Active</Label>
    </div>}
  >
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <Label htmlFor={`${idPrefix}-featured-image`} className="text-sm">Featured Image</Label>
        <ModelFieldHelp label="Featured Image">App image path or HTTPS image URL. Leave empty to remove the image. Saved with Project details.</ModelFieldHelp>
      </div>
      <Input id={`${idPrefix}-featured-image`} value={value.featured_image ?? ''} maxLength={2048}
        placeholder="/home/showcase/garden-project.png or https://?" disabled={disabled}
        onChange={event => onChange({
          ...value,
          featured_image: event.target.value,
        })} />
    </div>
    {children}
  </ProjectIdentityFields>;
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
