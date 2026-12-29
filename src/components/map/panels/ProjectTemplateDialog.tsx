'use client';

import { useState } from 'react';
import { Box, Boxes, Check, Music, TrafficCone } from 'lucide-react';

import { FormNotice, SaveDiscardActions } from '@/components/threed/shared/FormControls';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProjectDetailsCard, ProjectIdentityFields } from '@/components/project/ProjectIdentityFields';
import {
  getProjectTemplate,
  PROJECT_STARTS,
  PROJECT_TEMPLATES,
  type ProjectStart,
  type ProjectTemplateKey,
} from '@/libraries/services/project/project-templates';

const CREATE_TIMEOUT_MS = 30_000;
const UNCONFIRMED_CREATION = 'Project creation could not be confirmed. Your draft is still here. Check Dashboard in a new tab before trying again to avoid a duplicate.';

export function ProjectTemplateDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (projectId: string, view?: ProjectStart['view'], purpose?: string) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [templateKey, setTemplateKey] = useState<ProjectTemplateKey>('threed-starter');
  const [purpose, setPurpose] = useState('');
  const start = PROJECT_STARTS.find(item => item.name === purpose);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setDescription('');
    setIsPublic(false);
    setTemplateKey('threed-starter');
    setPurpose('');
    setError(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting) return;
    onOpenChange(nextOpen);
    if (!nextOpen) reset();
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!name.trim()) {
      setError('Enter a Project name.');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CREATE_TIMEOUT_MS);
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/project/templates', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          isPublic,
          templateKey,
        }),
      });
      if (response.status === 401) {
        setError('Sign in again in another tab, then return here to create your Project.');
        return;
      }
      const payload = await response.json();
      if (!response.ok || !payload?.success || !payload?.data?.project?.id) {
        setError(response.status >= 400 && response.status < 500 && typeof payload?.error === 'string'
          ? payload.error
          : UNCONFIRMED_CREATION);
        return;
      }
      const projectId = String(payload.data.project.id);
      onOpenChange(false);
      reset();
      onCreated(projectId, start?.view, start?.name);
    } catch {
      setError(UNCONFIRMED_CREATION);
    } finally {
      window.clearTimeout(timer);
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="project-setup-dialog [@media(any-pointer:coarse)]:[&_.threed-field-help]:min-w-11 [@media(any-pointer:coarse)]:[&_.threed-field-help]:-mr-3 max-h-[90dvh] overflow-y-auto overscroll-contain p-4 sm:max-w-xl sm:p-6">
        <DialogHeader className="pr-7 text-left">
          <DialogTitle className="leading-tight">Create a Project from a Template</DialogTitle>
        </DialogHeader>
        <form className="min-w-0 space-y-4" onSubmit={handleCreate}>
          <div className="min-w-0 space-y-2">
            <label className="block text-sm font-medium" htmlFor="project-purpose">What would you like to do?</label>
            <select id="project-purpose" className="h-11 w-full rounded-md border bg-background px-3 text-sm"
              aria-describedby={start ? 'project-first-step' : undefined} value={purpose} disabled={submitting}
              onChange={event => {
                const choice = PROJECT_STARTS.find(item => item.name === event.target.value);
                setPurpose(choice?.name ?? '');
                setTemplateKey(choice?.template ?? 'threed-starter');
              }}>
              <option value="">Choose a starting point (optional)</option>
              {PROJECT_STARTS.map(item => (
                <option key={item.name} value={item.name}>
                  {item.name} {'\u00b7'} {getProjectTemplate(item.template)?.name}
                </option>
              ))}
            </select>
            {start && <div className="space-y-2 rounded-md bg-muted p-3 text-sm">
              <p id="project-first-step" aria-live="polite">{start.firstStep}</p>
              <p><strong>{start.sampleName}</strong> · {start.sampleBrief}</p>
              <button type="button" className="min-h-11 rounded border bg-background px-3 disabled:opacity-50"
                disabled={submitting || Boolean(name || description)} onClick={() => {
                  if (name || description) return;
                  setName(start.sampleName);
                  setDescription(start.sampleBrief);
                }}>Use sample name and description</button>
              <p className="text-xs">Available when both fields are empty. No objects are added. Open Search workspace for a first-Project checklist.</p>
            </div>}
          </div>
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
                        onClick={() => {
                          setTemplateKey(template.key);
                          if (start?.template !== template.key) setPurpose('');
                        }}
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

          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">Project usage and plans</summary>
            <p className="mt-2">You can continue creating this Project. Keep this tab open to retain your draft while you compare plans.</p>
            <a className="inline-flex min-h-11 items-center underline" href="/plans?from=create-project" target="_blank" rel="noopener noreferrer">
              Review usage and plans in a new tab
            </a>
          </details>
          <FormNotice error={error} status={submitting ? 'Creating Project. This can take up to 30 seconds.' : undefined} />
          {error === UNCONFIRMED_CREATION && (
            <a className="inline-flex min-h-11 items-center underline" href="/dashboard" target="_blank" rel="noopener noreferrer">
              Check Dashboard in a new tab
            </a>
          )}
          <div className="flex justify-end border-t pt-4">
            <SaveDiscardActions busy={submitting} disabled={!name.trim()} discardDisabled={false}
              saveLabel="Create & Open Project" discardLabel="Cancel" onDiscard={() => handleOpenChange(false)} />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
