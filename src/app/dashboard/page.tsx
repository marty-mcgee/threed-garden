// app/dashboard/page.tsx — v0.14.0 "Surface Bridge"
// Dashboard Homepage: Project Discovery Hub for the Dual-Surface Platform
'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ProjectTemplateDialog } from '@/components/map/panels/ProjectTemplateDialog';
import { useWorkspaceSettings } from '@/components/settings/WorkspaceSettingsProvider';
import Link from 'next/link';
import { ProjectFeaturedImage } from '@/components/home/ProjectFeaturedImage';
import { DashboardWelcome, DashboardStartingPaths } from '@/components/home/DashboardWelcome';
import {
  FolderOpen, Map, Music, Box, Car, Loader2, ChevronRight, Search,
  BarChart3, Layers
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

import { readDashboardProjectPage, mergeDashboardProjects, filterDashboardProjects, projectActivity, type DashboardProject } from '@/libraries/services/dashboard/project-discovery';
import { FIRST_PROJECT_INTENT, FIRST_PROJECT_SIGN_UP_HREF } from '@/libraries/config/app-links';
import { OrganizationEditor, ReviewManager, useOrganization } from './ProjectOrganization';
import { SavedProjectTemplate, type TemplateAttempt, type VersionSelection } from './SavedProjectTemplate';
import { ProjectHistory } from './ProjectHistory';
import { ProjectComments, useCommentNotifications } from './ProjectComments';
import { clientPortfolios, emptyOrganization, matchesOrganization, statuses } from '@/libraries/services/project/organization';

export default function DashboardHomePage() {
  const { data: session } = useSession();
  return <Suspense fallback={<p role="status" className="p-4 text-sm">Loading Projects…</p>}>
    <DashboardProjects key={session?.user?.id ?? 'guest'} />
  </Suspense>;
}

function ProjectActivityTime({ project }: { project: DashboardProject }) {
  const activity = projectActivity(project);
  return activity && <time className="text-xs text-muted-foreground" dateTime={activity.date}>
    {activity.label} {new Date(activity.date).toLocaleString()}
  </time>;
}

function DashboardProjects() {
  const { preferences } = useWorkspaceSettings();
  const router = useRouter();
  const firstProject = useSearchParams().get('start') === FIRST_PROJECT_INTENT;
  const { status } = useSession();
  const [creating, setCreating] = useState(false);
  const [template, setTemplate] = useState<DashboardProject | null>(null);
  const [recovery, setRecovery] = useState<VersionSelection>();
  const [attempts] = useState(() => new globalThis.Map<number, TemplateAttempt>());
  useEffect(() => {
    if (firstProject && status === 'unauthenticated') router.replace(FIRST_PROJECT_SIGN_UP_HREF);
  }, [firstProject, router, status]);
  const createProject = () => {
    if (status === 'loading') return;
    if (status !== 'authenticated') {
      router.push('/auth/sign-in?from=dashboard');
      return;
    }
    setCreating(true);
  };
  const signedIn = status === 'authenticated';
  const setCreateDialogOpen = (open: boolean) => {
    setCreating(open);
    if (firstProject && !open) {
      const url = new URL(window.location.href);
      url.searchParams.delete('start');
      window.history.replaceState(null, '', url);
    }
  };
  const createDialog = <ProjectTemplateDialog open={creating || (signedIn && firstProject)}
    onOpenChange={setCreateDialogOpen} onCreated={(id, view, purpose) => {
      const query = new URLSearchParams({ projectId: id });
      if (view) query.set('view', view);
      if (purpose) query.set('start', purpose);
      router.push('/dashboard/scene?' + query);
    }} />;
  const [projects, setProjects] = useState<DashboardProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);
  const [search, setSearch] = useState('');
  const [withCollaborators, setWithCollaborators] = useState(false);
  const [module, setModule] = useState<'all' | keyof DashboardProject['modules']>('all');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const loadProjects = async () => {
      try {
        const response = await fetch(`/api/map/projects?limit=24&offset=${offset}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Project request failed');
        const page = readDashboardProjectPage(await response.json(), offset);
        if (controller.signal.aborted) return;
        setProjects(current => offset === 0 ? page.projects : mergeDashboardProjects(current, page.projects));
        setNextOffset(page.nextOffset);
        setHasMore(page.hasMore);
      } catch {
        if (!controller.signal.aborted) setError(offset === 0 ? 'Projects could not be loaded. Please retry.' : 'More Projects could not be loaded. Your loaded Projects are still available.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadProjects();
    return () => controller.abort();
  }, [offset, requestVersion]);

  const owners = signedIn ? projects.filter(item => item.isOwned) : [];
  const notifications = useCommentNotifications(signedIn
    ? projects.filter(item => item.isOwned || item.isShared).map(item => item.id).join(',')
    : '');
  const organization = useOrganization(owners.map(item => item.id).join(','));
  const [scope, setScope] = useState('Active');
  const [client, setClient] = useState<string | null>(null);
  const detailsFor = (id: number) => organization.rows[id]?.details ?? emptyOrganization;
  const portfolios = clientPortfolios(owners.map(item => detailsFor(item.id)));
  const collections = [...new Set(owners.map(item => detailsFor(item.id).collection).filter(Boolean))].sort();
  const effectiveScope = scope.startsWith('Collection:') && !collections.includes(scope.slice(11)) ? 'Active' : scope;
  const matchingProjects = filterDashboardProjects(projects, '', module, withCollaborators).filter(item => {
    const details = signedIn && item.isOwned ? detailsFor(item.id) : emptyOrganization;
    if (client !== null && (!signedIn || !item.isOwned || details.client !== client)) return false;
    if ((!signedIn || !item.isOwned) && effectiveScope !== 'Active') return false;
    if (item.isOwned && !organization.ready && !organization.failed && !organization.rows[item.id]) return false;
    return matchesOrganization(details, effectiveScope, '') &&
      (matchesOrganization(details, effectiveScope, search) || filterDashboardProjects([item], search, 'all').length > 0);
  });
  const recent = signedIn && organization.ready && client === null && effectiveScope === 'Active' && !search && module === 'all' && !withCollaborators
    ? matchingProjects.filter(projectActivity).slice(0, 3)
    : [];
  const projectGroups = [
    { title: 'My Projects', projects: matchingProjects.filter(project => project.isOwned) },
    { title: 'Shared With Me', projects: matchingProjects.filter(project => !project.isOwned && (project.isShared || !project.isPublic)) },
    { title: 'Public Projects', projects: matchingProjects.filter(project => !project.isOwned && !project.isShared && project.isPublic) },
  ];
  const welcome = <DashboardWelcome onCreate={createProject} creationPending={status === 'loading'} loading={loading} failed={Boolean(error)} signedIn={signedIn} />;
  const touchControl = 'h-8 text-xs [@media(pointer:coarse)]:min-h-11';

  if (loading && projects.length === 0) {
    return (
      <div className="threed-workspace-panel threed-presentation m-2 min-w-0 space-y-5 rounded-lg border border-foreground/10 p-3" role="status" aria-label="Loading Projects">
        {createDialog}
        {welcome}
        <DashboardHeroSkeleton />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="threed-workspace-panel threed-presentation-surface animate-pulse motion-reduce:animate-none">
              <CardContent className="p-6">
                <Skeleton className="h-5 w-2/3 mb-3" />
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-4 w-3/4 mb-4" />
                <div className="flex gap-2">
                  <Skeleton className="h-6 w-16 rounded-full" />
                  <Skeleton className="h-6 w-16 rounded-full" />
                  <Skeleton className="h-6 w-16 rounded-full" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="threed-workspace-panel threed-presentation m-2 min-w-0 space-y-5 rounded-lg border border-foreground/10 p-3">
      {createDialog}
      {signedIn && template && <SavedProjectTemplate source={template} attempts={attempts} recovery={recovery} close={() => {
        setTemplate(null);
        setRecovery(undefined);
      }} />}
      {welcome}
      {recent.length > 0 && <section aria-label="Recent Projects" className="space-y-2">
        <h2 className="text-base font-semibold">Recent Projects</h2>
        <div className="grid gap-2 md:grid-cols-3">
          {recent.map((project, index) => <Link key={project.id} href={`/dashboard/scene?projectId=${project.id}`}
            className="threed-workspace-panel threed-presentation-surface min-w-0 rounded-lg border p-3 text-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-ring">
            <span className="block break-words font-medium">{index === 0 ? 'Resume' : 'Open'} · {project.name}</span>
            <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
              <span>Project #{project.id}</span>
              <ProjectActivityTime project={project} />
            </span>
          </Link>)}
        </div>
      </section>}
      {signedIn && <Button asChild variant="outline" size="sm">
        <Link href="/admin/projects/invitations">Project Invitations</Link>
      </Button>}
      {/* Error State */}
      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-4 text-center">
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" className={`mt-2 ${touchControl}`} onClick={() => setRequestVersion(value => value + 1)}>
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Empty State */}
      {!loading && !error && projects.length === 0 && (
        <Card className="threed-workspace-panel threed-presentation-surface border-dashed">
          <CardContent className="p-6 text-center">
            <FolderOpen className="w-16 h-16 mx-auto mb-4 text-muted-foreground/40" />
            <h2 className="text-lg font-semibold mb-2">No Projects Available</h2>
            <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">
              Projects group your Multimedia, ThreeD Garden, and Traffic modules together.
              {signedIn ? 'Use Create Project above to start with a template.' : 'Sign in to create and save your own Projects.'}
            </p>

          </CardContent>
        </Card>
      )}

      {projects.length > 0 && (
        <section aria-label="Find Projects" className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Filter loaded Projects by module" value={module} onChange={event => setModule(event.target.value as typeof module)} className="h-8 rounded-md border bg-background px-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [@media(pointer:coarse)]:min-h-11">
              <option value="all">All Modules</option><option value="threed">ThreeD</option><option value="multimedia">Multimedia</option><option value="traffic">Traffic</option>
            </select>
            <div className="relative min-w-0 flex-1 basis-48">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input aria-label="Search loaded Projects" placeholder="Search loaded Projects…" value={search} onChange={event => setSearch(event.target.value)} className="h-8 w-full rounded-md border bg-background pl-8 pr-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [@media(pointer:coarse)]:min-h-11" />
            </div>
            {signedIn && <label className="flex min-h-11 items-center gap-2 text-xs">
              <input type="checkbox" checked={withCollaborators} onChange={event => setWithCollaborators(event.target.checked)} />
              My Projects with direct collaborators
            </label>}
            {owners.length > 0 && <select aria-label="Project organization" disabled={!organization.ready} value={effectiveScope} className="h-11 max-w-full rounded-md border bg-background px-2 text-xs" onChange={event => setScope(event.target.value)}>
              <option value="Active">Active Projects</option>
              <option>Favorites</option>
              <option>Archived</option>
              <optgroup label="Status">{statuses.map(value => <option key={value} value={'Status:' + value}>{value}</option>)}</optgroup>
              <optgroup label="Collections">{collections.map(value => <option key={value} value={'Collection:' + value}>{value}</option>)}</optgroup>
            </select>}
            {owners.length > 0 && <select aria-label="Client portfolio" disabled={!organization.ready}
              className="h-11 max-w-full rounded-md border bg-background px-2 text-xs"
              value={client === null ? '' : 'client:' + client}
              onChange={event => setClient(event.target.value ? event.target.value.slice(7) : null)}>
              <option value="">All clients</option>
              {client !== null && !portfolios.some(([name]) => name === client) &&
                <option value={'client:' + client}>{client || 'Unassigned'} (0)</option>}
              {portfolios.map(([name, count]) => <option key={name} value={'client:' + name}>
                {name ? 'Client · ' + name : 'Unassigned'} ({count})
              </option>)}
            </select>}
            {(search || module !== 'all' || withCollaborators || scope !== 'Active' || client !== null) && <Button variant="ghost" size="sm" className={touchControl} onClick={() => {
              setClient(null);
              setScope('Active');
              setSearch('');
              setModule('all');
              setWithCollaborators(false);
            }}>Clear Filters</Button>}
          </div>
          {organization.failed && <p role="alert">Organization unavailable. Archived Projects may appear. <Button variant="outline" onClick={organization.reload}>Retry organization</Button></p>}
          {!organization.ready && !organization.failed && <p role="status">Loading Project organization…</p>}
          {client !== null && organization.ready && <p role="status" className="break-words text-sm">
            {client ? 'Client · ' + client : 'Unassigned'} · {matchingProjects.length} shown. Portfolio counts include all loaded owned Projects, including archived work.
          </p>}
          {organization.ready && matchingProjects.length === 0 && <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">No loaded Projects match these filters.</p>}
        </section>
      )}

      {projectGroups.filter(group => group.projects.length > 0).map(group => (
        <section key={group.title} aria-label={group.title} className="space-y-3">
          <h2 className="text-base font-semibold">{group.title}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {group.projects.map((project) => (
              <Card
                key={project.id}
                className="threed-workspace-panel threed-presentation-surface group rounded-lg shadow-sm"
              >
                <CardContent className="flex h-full flex-col p-3">
                  <ProjectFeaturedImage projectId={project.id} featured_image={project.featured_image} />
                  {/* Project Header */}
                  <div className="flex items-start justify-between mb-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-sm break-words">{project.name}</h3>
                      {signedIn && (project.isOwned || project.isShared) && (
                        <p className="text-xs text-muted-foreground">Project #{project.id} · {project.isOwned ? 'Owned by you' : 'Shared with you'}</p>
                      )}
                      {project.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                          {project.description}
                        </p>
                      )}
                    </div>
                    {project.isPublic ? (
                      <Badge variant="secondary" className="text-[10px] shrink-0 ml-2">Public</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] shrink-0 ml-2">Private</Badge>
                    )}
                  </div>

                  {signedIn && project.isOwned && <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <ProjectActivityTime project={project} />
                    {Boolean(project.directCollaborators) && <span>{project.directCollaborators} direct collaborator{project.directCollaborators === 1 ? '' : 's'}</span>}
                  </div>}
                  {signedIn && project.isOwned && organization.ready && <OrganizationEditor
                    key={organization.rows[project.id]?.revision ?? 0}
                    projectId={project.id} organization={organization} />}
                  {signedIn && project.isOwned && <ReviewManager projectId={project.id} />}
                  {signedIn && (project.isOwned || project.isShared) && <ProjectComments projectId={project.id}
                    unread={notifications.counts[project.id] ?? 0} refresh={notifications.refresh} />}
                  {signedIn && project.isOwned && <ProjectHistory key={project.id} projectId={project.id} recover={selection => {
                    setRecovery(selection);
                    setTemplate(project);
                  }} />}
                  {/* Module Pills */}
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {project.modules.multimedia > 0 && (
                      <Badge variant="outline" className="text-[10px] gap-1">
                        <Music className="w-3 h-3" />
                        Multimedia
                      </Badge>
                    )}
                    {project.modules.threed > 0 && (
                      <Badge variant="outline" className="text-[10px] gap-1">
                        <Box className="w-3 h-3" />
                        ThreeD
                      </Badge>
                    )}
                    {project.modules.traffic > 0 && (
                      <Badge variant="outline" className="text-[10px] gap-1">
                        <Car className="w-3 h-3" />
                        Traffic
                      </Badge>
                    )}
                    {project.assetCount === 0 && project.sceneAssetCount === 0 && (
                      <span className="text-[10px] text-muted-foreground italic">No assets yet</span>
                    )}
                  </div>

                  {/* Stats Row */}
                  <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex shrink-0 items-center gap-1">
                      <Layers className="w-3 h-3" />
                      {project.sceneAssetCount > 0 ? `${project.sceneAssetCount} Scene asset${project.sceneAssetCount !== 1 ? 's' : ''}` : `${project.assetCount} assignment${project.assetCount !== 1 ? 's' : ''}`}
                    </span>
                    {project.sceneAssetCount > 0 && project.assetCount > 0 && <span className="shrink-0">{project.assetCount} assignment{project.assetCount !== 1 ? 's' : ''}</span>}
                    {project.slug && (
                      <span className="min-w-0 truncate">/{project.slug}</span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="mt-auto flex flex-wrap gap-2">
                    {signedIn && project.isOwned && <Button variant="outline" size="sm" className={touchControl}
                      aria-label={'Use as template: ' + project.name} onClick={() => setTemplate(project)}>Use as template</Button>}
                    {signedIn && project.isOwned && <Button asChild variant="outline" size="sm" className={touchControl}>
                      <Link href={`/dashboard/projects/${project.id}/copies`} aria-label={`Project copies: ${project.name}`}>Project copies</Link>
                    </Button>}
                    <Button asChild variant="outline" size="sm" className={`flex-1 border-emerald-600/35 bg-emerald-500/10 text-emerald-800 shadow-none hover:bg-emerald-500/20 hover:text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-100 ${touchControl}`}>
                      <Link href={`/dashboard/scene?projectId=${project.id}`} aria-label={signedIn && (project.isOwned || project.isShared)
                        ? `Open Project: ${project.name}, #${project.id}, ${project.isOwned ? 'owned by you' : 'shared with you'}`
                        : `Open Project: ${project.name}`}>
                        <Map className="w-3.5 h-3.5 mr-1" />
                        Open Project
                      </Link>
                    </Button>
                    {project.modules.multimedia > 0 && (
                      <Button asChild variant="outline" size="sm" className={touchControl}>
                        <Link href="/dashboard/multimedia" aria-label="Open Multimedia Library" title="Multimedia Library">
                          <Music className="w-3.5 h-3.5" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ))}

      {projects.length > 0 && (hasMore || loading) && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" className={touchControl} disabled={loading || Boolean(error)} onClick={() => setOffset(nextOffset)}>
            {loading && <Loader2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />}
            {loading ? 'Loading Projects…' : 'Load More Projects'}
          </Button>
        </div>
      )}
      <DashboardStartingPaths />
      <section aria-label="Other App areas" className="border-t pt-4">
      {/* Quick Links Section */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {preferences.modules.threed && <QuickLinkCard
          icon={Map}
          title="ThreeD Scenes"
          description="Open your workspace to explore, draw and arrange objects"
          href="/dashboard/scene"
          color="text-emerald-700 dark:text-emerald-300"
          bgColor="bg-emerald-500/10"
        />}
        {preferences.modules.multimedia && <QuickLinkCard
          icon={Music}
          title="Multimedia Library"
          description="Browse albums and listen to tracks"
          href="/dashboard/multimedia"
          color="text-violet-700 dark:text-violet-300"
          bgColor="bg-violet-500/10"
        />}
        {preferences.modules.traffic && <QuickLinkCard
          icon={Car}
          title="Traffic Monitor"
          description="Real-time traffic incidents and closures"
          href="/dashboard/traffic"
          color="text-amber-700 dark:text-amber-300"
          bgColor="bg-amber-500/10"
        />}
      </div>

      </section>



    </div>
  );
}

function QuickLinkCard({
  icon: Icon,
  title,
  description,
  href,
  color,
  bgColor
}: {
  icon: any;
  title: string;
  description: string;
  href: string;
  color: string;
  bgColor: string;
}) {
  return (
    <Link href={href} className="block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <Card className="threed-workspace-panel threed-presentation-surface group h-full cursor-pointer shadow-none">
        <CardContent className="p-4 flex items-start gap-3">
          <div className={`w-10 h-10 rounded-lg ${bgColor} flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform motion-reduce:transform-none motion-reduce:transition-none`}>
            <Icon className={`w-5 h-5 ${color}`} />
          </div>
          <div>
            <h3 className="font-medium text-sm">{title}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          </div>
          <ChevronRight aria-hidden="true" className="w-3.5 h-3.5 text-muted-foreground/40 ml-auto mt-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
        </CardContent>
      </Card>
    </Link>
  );
}

function DashboardHeroSkeleton() {
  return (
    <div className="threed-workspace-panel threed-presentation-surface animate-pulse motion-reduce:animate-none">
      <div className="flex items-center gap-3 mb-2">
        <Skeleton className="w-10 h-10 rounded-xl" />
        <div>
          <Skeleton className="h-7 w-48 mb-1" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
      </div>
    </div>
  );
}
