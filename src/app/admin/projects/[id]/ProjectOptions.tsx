'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Files, History, LayoutTemplate, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProjectComments, useCommentNotifications } from '@/components/project/ProjectComments';
import { ReviewManager } from '@/components/project/ProjectOrganization';
import { DuplicateSavedObject } from '@/components/admin/threed/DuplicateSavedObject';
import { ProjectHistory } from '@/components/project/ProjectHistory';
import { projectSharePath } from '@/libraries/services/project/sharing-contract';
import { SavedProjectTemplate, type TemplateAttempt, type VersionSelection } from '@/components/project/SavedProjectTemplate';

const sectionClass = 'min-w-0 rounded-lg border bg-card px-3 py-1 [&>details]:m-0 [&>details]:rounded-none [&>details]:border-x-0 [&>details]:border-b-0 [&>details]:border-t [&>details]:p-0 [&>details>summary]:text-xs [&>details>summary]:font-medium any-pointer-coarse:[&>details>summary]:min-h-11';

export function ProjectOptions({ project, preserveDraft }: {
  project: { id: number; name: string };
  preserveDraft: boolean;
}) {
  const [attempts] = useState(() => new Map<number, TemplateAttempt>());
  const [copy, setCopy] = useState<{ recovery?: VersionSelection }>();
  const [createdId, setCreatedId] = useState<number>();
  const notifications = useCommentNotifications(String(project.id));

  return (
    <div className="min-w-0 space-y-2 text-xs">
      <section aria-label="Collaboration" className={sectionClass}>
        <div className="flex flex-wrap items-center justify-between gap-1 py-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Users aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />Collaboration
          </h2>
          <Button asChild variant="outline" size="sm" className="h-7 text-xs any-pointer-coarse:min-h-11">
            <Link href={projectSharePath(project.id)}>Manage sharing</Link>
          </Button>
        </div>
        <ReviewManager projectId={project.id} />
        <ProjectComments projectId={project.id} unread={notifications.counts[project.id] ?? 0} refresh={notifications.refresh} />
      </section>
      <section aria-label="History and copies" className={sectionClass}>
        <h2 className="flex min-h-9 items-center gap-2 text-sm font-semibold">
          <History aria-hidden="true" className="size-4 text-violet-600 dark:text-violet-400" />History and copies
        </h2>
        <ProjectHistory projectId={project.id} recover={recovery => setCopy({ recovery })} />
        <details data-project-actions="">
          <summary className="cursor-pointer py-2">Project actions</summary>
          <div className="grid gap-1 pb-2 [&>*]:justify-start any-pointer-coarse:[&>*]:min-h-11">
            <DuplicateSavedObject kind="project" sourceId={project.id} sourceName={project.name} />
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs"
              aria-label={'Use as template: ' + project.name} onClick={() => setCopy({})}>
              <LayoutTemplate aria-hidden="true" className="size-4" />Use as template
            </Button>
            <Button asChild variant="outline" size="sm" className="h-7 text-xs">
              <Link href={`/admin/projects/${project.id}/copies`}><Files aria-hidden="true" className="size-4" />Project copies</Link>
            </Button>
          </div>
        </details>
      </section>
      <p className="text-muted-foreground">These actions use the saved Project and take effect independently of Save Changes.</p>
      {copy && <SavedProjectTemplate source={project} attempts={attempts} recovery={copy.recovery}
        onCreated={preserveDraft ? setCreatedId : undefined} close={() => setCopy(undefined)} />}
      {createdId && <p role="status">
        Private Project created.{' '}
        <Link className="underline" target="_blank" rel="noopener noreferrer" href={`/dashboard/scene?projectId=${createdId}`}>
          Open Project #{createdId} in a new tab
        </Link>
      </p>}
    </div>
  );
}
