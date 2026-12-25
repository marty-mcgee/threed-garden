'use client';

import { useState } from 'react';
import { Box, Boxes, Check, Loader2, Music, TrafficCone } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProjectDetailsCard, ProjectIdentityFields } from '@/components/project/ProjectIdentityFields';
import {
  PROJECT_TEMPLATES,
  type ProjectTemplateKey,
} from '@/libraries/services/project/project-templates';

export function ProjectTemplateDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (projectId: string) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [templateKey, setTemplateKey] = useState<ProjectTemplateKey>('threed-starter');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setDescription('');
    setIsPublic(false);
    setTemplateKey('threed-starter');
    setError(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting) return;
    onOpenChange(nextOpen);
    if (!nextOpen) reset();
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a Project name.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/project/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), description: description.trim(), isPublic, templateKey }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.success || !payload?.data?.project?.id) {
        throw new Error(payload?.error || 'Failed to create Project');
      }
      const projectId = String(payload.data.project.id);
      onOpenChange(false);
      reset();
      onCreated(projectId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Failed to create Project');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="project-setup-dialog max-h-[90dvh] overflow-y-auto overscroll-contain p-4 sm:max-w-xl sm:p-6">
        <DialogHeader className="pr-7 text-left">
          <DialogTitle className="leading-tight">Create a Project from a Template</DialogTitle>
        </DialogHeader>
        <form className="min-w-0 space-y-4" onSubmit={handleCreate}>
          <ProjectDetailsCard>
            <ProjectIdentityFields
              idPrefix="template-project"
              name={name}
              description={description}
              isPublic={isPublic}
              onNameChange={setName}
              onDescriptionChange={setDescription}
              onPublicChange={setIsPublic}
              disabled={submitting}
              nameMaxLength={120}
              descriptionMaxLength={2_000}
              autoFocus
            >
              <fieldset className="project-setup-panel">
                <legend className="project-setup-legend">Project Template</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {PROJECT_TEMPLATES.map((template) => {
                    const selected = template.key === templateKey;
                    return (
                      <button
                        key={template.key}
                        type="button"
                        disabled={submitting}
                        aria-pressed={selected}
                        className={`relative flex min-w-0 flex-col items-start rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? 'border-violet-500 bg-violet-500/10' : 'border-border bg-background/50 hover:border-violet-500/50 hover:bg-muted/50'}`}
                        onClick={() => setTemplateKey(template.key)}
                      >
                        {selected && <Check className="absolute right-2 top-2 h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden="true" />}
                        <Boxes className="mb-2 h-5 w-5 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                        <div className="text-sm font-medium">{template.name}</div>
                        <p className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{template.description}</p>
                        <div className="mt-2 flex min-h-4 gap-1 text-muted-foreground" aria-label={`${template.name} modules`}>
                          {template.modules.length === 0 && <span className="text-[10px]">No modules</span>}
                          {template.modules.includes('threed') && <Box className="h-3.5 w-3.5" aria-label="ThreeD" />}
                          {template.modules.includes('traffic') && <TrafficCone className="h-3.5 w-3.5" aria-label="Traffic" />}
                          {template.modules.includes('multimedia') && <Music className="h-3.5 w-3.5" aria-label="Music" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </ProjectIdentityFields>
          </ProjectDetailsCard>

          {error && <p role="alert" className="project-setup-error">{error}</p>}

          <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" disabled={submitting} onClick={() => handleOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="success" disabled={submitting || !name.trim()}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create &amp; Open Project
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
