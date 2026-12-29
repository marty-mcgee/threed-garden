'use client';

import { useState, type ReactNode } from 'react';
import { ImageIcon, Layers } from 'lucide-react';
import { parseProjectFeaturedImage } from '@/libraries/services/project/featured-image';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { ProjectIdentityFields } from '@/components/project/ProjectIdentityFields';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { PROJECT_MODULE_TITLES, PROJECT_MODULE_TYPES, type ProjectTemplateModuleType } from '@/libraries/services/project/project-templates';

export interface ProjectDetailsValues {
  name: string;
  featured_image: string;
  description: string;
  isPublic: boolean;
  isActive: boolean;
}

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
    {children}
  </ProjectIdentityFields>;
}

export function ProjectFeaturedImage({ value, onChange, disabled, idPrefix }: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  idPrefix: string;
}) {
  const id = `${idPrefix}-featured-image`;
  // Keep the last preview while a URL is being typed. Never request partial paths.
  const [whileEditing, setWhileEditing] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const candidate = whileEditing ?? value;
  let src: string | null;
  try {
    src = parseProjectFeaturedImage(candidate);
  } catch {
    src = null;
  }
  return <section aria-labelledby={id + '-title'} className="min-w-0 space-y-2 rounded-xl border bg-card p-3">
    <h2 id={id + '-title'} className="flex items-center gap-2 text-sm font-semibold">
      <ImageIcon aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />Featured Image
    </h2>
    <div className="grid aspect-video place-items-center overflow-hidden rounded-lg border bg-muted/30">
      {src && src !== failed
        ? <img key={src} src={src} alt="Project Featured Image" referrerPolicy="no-referrer"
            className="h-full w-full min-w-0 min-h-0 object-contain" onError={() => setFailed(src)} />
        : <div className="space-y-2 px-4 text-center text-xs text-muted-foreground">
            <ImageIcon aria-hidden="true" className="mx-auto size-7 opacity-70" />
            <p>{candidate.trim() ? 'Preview unavailable. Check the image address.' : 'Add a Featured Image to make this Project easier to find on the Dashboard.'}</p>
          </div>}
    </div>
    <details className="text-xs">
      <summary className="w-fit cursor-pointer rounded-md border px-2 py-1.5 font-medium hover:bg-muted">Edit Featured Image</summary>
      <div className="mt-2 space-y-1">
        <div className="flex items-center gap-1">
          <Label htmlFor={id} className="text-xs">App image path or HTTPS URL</Label>
          <ModelFieldHelp label="Featured Image">Leave empty to remove the image when you save the Project.</ModelFieldHelp>
        </div>
        <Input id={id} value={value} className="h-8 text-xs" maxLength={2048} placeholder="https://example.com/project.jpg"
          disabled={disabled} aria-describedby={idPrefix === 'edit' ? 'edit-featured-image-hint' : undefined}
          onFocus={() => setWhileEditing(value)} onBlur={() => setWhileEditing(null)}
          onChange={event => {
            setFailed(null);
            onChange(event.target.value);
          }} />
      </div>
    </details>
    {idPrefix === 'edit' && <p id="edit-featured-image-hint" className="text-xs text-muted-foreground">
      In Design View, choose Tools &gt; Capture Featured Image to use the current view.
    </p>}
  </section>;
}

export function ProjectModuleFields({ idPrefix, disabled, isEnabled, isLocked, onChange }: {
  idPrefix: string;
  disabled: boolean;
  isEnabled: (type: ProjectTemplateModuleType) => boolean;
  isLocked?: (type: ProjectTemplateModuleType) => boolean;
  onChange: (type: ProjectTemplateModuleType, enabled: boolean) => void;
}) {
  return <fieldset className="space-y-3 rounded-xl border p-3">
    <legend className="flex items-center gap-2 px-1 text-sm font-semibold"><Layers aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />Project Modules</legend>
    <div className="flex flex-wrap gap-x-4 gap-y-3">
      {PROJECT_MODULE_TYPES.map(type => (
        <div key={type} className="flex items-center gap-2">
          <Switch id={`${idPrefix}-module-${type}`} disabled={disabled || isLocked?.(type)} checked={isEnabled(type)} onCheckedChange={enabled => onChange(type, enabled)} />
          <Label htmlFor={`${idPrefix}-module-${type}`}>{PROJECT_MODULE_TITLES[type]}</Label>
        </div>
      ))}
    </div>
  </fieldset>;
}
