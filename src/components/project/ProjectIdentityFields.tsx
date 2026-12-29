'use client';

import type { ReactNode } from 'react';
import { FolderOpen, ShieldCheck } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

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

interface ProjectNameProps {
  id: string;
  label?: string;
  value: string;
  onChange: (text: string) => void;
  disabled: boolean;
  maxLength?: number;
  autoFocus?: boolean;
}

// Save As only accepts a name. A copy always starts private.
export function ProjectNameField({
  id, label = 'Project Name', value, onChange, disabled, maxLength, autoFocus,
}: ProjectNameProps) {
  return <div className="min-w-0 space-y-1">
    <Label htmlFor={id} className="text-sm">{label}</Label>
    <Input id={id} required autoFocus={autoFocus} maxLength={maxLength} disabled={disabled}
      value={value} onChange={event => onChange(event.target.value)} placeholder="My ThreeD Project" />
  </div>;
}

interface ProjectIdentityProps {
  idPrefix: string;
  name: string;
  description: string;
  isPublic: boolean;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onPublicChange: (value: boolean) => void;
  disabled: boolean;
  autoFocus?: boolean;
  nameMaxLength?: number;
  descriptionMaxLength?: number;
  children?: ReactNode;
  activeControl?: ReactNode;
}

// Hosts supply their own limits, extra fields and Save workflow.
export function ProjectIdentityFields({
  idPrefix, name, description, isPublic, onNameChange, onDescriptionChange, onPublicChange,
  disabled, autoFocus, nameMaxLength, descriptionMaxLength, children, activeControl,
}: ProjectIdentityProps) {
  const descriptionId = `${idPrefix}-description`;
  const publicId = `${idPrefix}-public`;
  return <>
    <ProjectNameField id={`${idPrefix}-name`} value={name} disabled={disabled} autoFocus={autoFocus}
      maxLength={nameMaxLength} onChange={onNameChange} />
    <div className="min-w-0 space-y-1">
      <Label htmlFor={descriptionId} className="text-sm">Description</Label>
      <Textarea id={descriptionId} rows={3} className="resize-y" value={description} disabled={disabled}
        maxLength={descriptionMaxLength} placeholder="What will this Project contain?"
        onChange={event => onDescriptionChange(event.target.value)} />
    </div>
    {children}
    <fieldset className="project-setup-panel">
      <legend className="project-setup-legend flex items-center gap-2">
        <ShieldCheck aria-hidden="true" className="size-4 text-violet-600 dark:text-violet-400" />
        {activeControl ? 'Visibility and Status' : 'Accessibility'}
      </legend>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex min-h-9 items-center gap-2">
          <Switch id={publicId} checked={isPublic} onCheckedChange={onPublicChange} disabled={disabled}
            aria-describedby={`${publicId}-help`} />
          <Label htmlFor={publicId} className="text-sm">Public Project</Label>
        </div>
        {activeControl}
      </div>
      <p id={`${publicId}-help`} className="text-xs text-muted-foreground">
        {activeControl && !isPublic
          ? 'Only people with access can open this private Project.'
          : 'Anyone with the link can view a public Project. Other users can discover it when it is active and has a visible, active asset.'}
      </p>
    </fieldset>
  </>;
}
