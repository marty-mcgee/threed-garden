// app/dashboard/page.tsx — v0.14.0 "Surface Bridge"
// Dashboard Homepage: Project Discovery Hub for the Dual-Surface Platform
'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { researchHistoryUrl, useResearchNavigation } from './building-standards/useResearchNavigation';
import { ProjectTemplateDialog } from '@/components/map/panels/ProjectTemplateDialog';
import { useWorkspaceSettings } from '@/components/settings/WorkspaceSettingsProvider';
import Link from 'next/link';
import { ProjectFeaturedImage } from '@/components/home/ProjectFeaturedImage';
import { DashboardWelcome, DashboardStartingPaths } from '@/components/home/DashboardWelcome';
import {
  BookOpen, FolderOpen, Map, Music, Car, Loader2, ChevronRight, MessageSquare, Search, SlidersHorizontal
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

import { readDashboardProjectPage, mergeDashboardProjects, filterDashboardProjects, projectActivity, type DashboardProject } from '@/libraries/services/dashboard/project-discovery';
import { FIRST_PROJECT_INTENT, FIRST_PROJECT_SIGN_UP_HREF } from '@/libraries/config/app-links';
import { useOrganization } from '@/components/project/ProjectOrganization';
import { clientPortfolios, emptyOrganization, matchesOrganization, statuses } from '@/libraries/services/project/organization';

export default function DashboardHomePage() {
  const { data: session } = useSession();
  return <Suspense fallback={<p role="status" className="p-4 text-sm">Loading Projects…</p>}>
    <DashboardProjects key={session?.user?.id ?? 'guest'} />
  </Suspense>;
}

function DashboardProjects() {
  const { preferences } = useWorkspaceSettings();
  const router = useRouter();
  const firstProject = useSearchParams().get('start') === FIRST_PROJECT_INTENT;
  const { status } = useSession();
  const [creating, setCreating] = useState(false);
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
  const research = useResearchNavigation(signedIn);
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
  const organization = useOrganization(owners.map(item => item.id).join(','));
  const [filtersOpen, setFiltersOpen] = useState(false);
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
  const welcome = <DashboardWelcome hasProjects={owners.length > 0} onCreate={createProject} creationPending={status === 'loading'} loading={loading} failed={Boolean(error)} signedIn={signedIn}>
    {projects.length > 0 && (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 dark:[&_input]:bg-[#111A28]">
      <div className="relative min-w-0 flex-1 basis-32 sm:max-w-60">
        <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input aria-label="Search loaded Projects" placeholder="Search Projects" value={search} onChange={event => setSearch(event.target.value)} className="h-7 w-full rounded-md border bg-background pl-8 pr-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [@media(pointer:coarse)]:min-h-11" />
      </div>
      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" aria-expanded={filtersOpen}
        aria-controls="project-filters" onClick={() => setFiltersOpen(value => !value)}>
        <SlidersHorizontal aria-hidden="true" className="size-3.5" />
        {module !== 'all' || withCollaborators || effectiveScope !== 'Active' || client !== null ? 'Filtered' : 'Filters'}
      </Button>
    </div>
    )}
  </DashboardWelcome>;
  const touchControl = 'h-8 text-xs [@media(pointer:coarse)]:min-h-11';

  if (loading && projects.length === 0) {
    return (
      <div className="threed-workspace-panel mx-auto w-full max-w-[1560px] min-w-0 space-y-3 bg-transparent! p-2 lg:p-4" role="status" aria-label="Loading Projects">
        {createDialog}
        {welcome}

        <div className="grid min-w-0 gap-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="rounded-none border-x-0 border-t-0 bg-transparent shadow-none animate-pulse motion-reduce:animate-none">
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
    <div className="threed-workspace-panel mx-auto w-full max-w-[1560px] min-w-0 space-y-3 bg-transparent! p-2 lg:p-4">
      {createDialog}
      {welcome}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
        <main className="min-w-0 space-y-3">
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
            <Card className="rounded-none border-x-0 border-dashed bg-transparent shadow-none">
              <CardContent className="p-6 text-center">
                <FolderOpen className="w-16 h-16 mx-auto mb-4 text-muted-foreground/40" />
                <h2 className="text-lg font-semibold mb-2">No Projects Available</h2>
                <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">
                  Projects group your Multimedia, ThreeD Garden, and Traffic modules together.{' '}
                  {signedIn ? 'Use Create Project above to start with a template.' : 'Sign in to create and save your own Projects.'}
                </p>

              </CardContent>
            </Card>
          )}

          {projects.length > 0 && (
            <section aria-label="Find Projects" className="space-y-2 dark:[&_select]:bg-[#111A28] dark:[&_input]:bg-[#111A28]">
              <div id="project-filters" hidden={!filtersOpen} className="flex flex-wrap items-center gap-2">
                <select aria-label="Filter loaded Projects by module" value={module} onChange={event => setModule(event.target.value as typeof module)} className="h-8 rounded-md border bg-background px-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [@media(pointer:coarse)]:min-h-11">
                  <option value="all">All Modules</option><option value="threed">ThreeD</option><option value="multimedia">Multimedia</option><option value="traffic">Traffic</option>
                </select>
                {signedIn && <label className="flex min-h-8 items-center gap-2 text-xs [@media(pointer:coarse)]:min-h-11">
                  <input type="checkbox" className="size-4 min-h-0! min-w-0! accent-emerald-600" checked={withCollaborators} onChange={event => setWithCollaborators(event.target.checked)} />
                  My Projects with direct collaborators
                </label>}
                {owners.length > 0 && <select aria-label="Project organization" disabled={!organization.ready} value={effectiveScope} className="h-8 max-w-full rounded-md border bg-background px-2 text-xs" onChange={event => setScope(event.target.value)}>
                  <option value="Active">Active Projects</option>
                  <option>Favorites</option>
                  <option>Archived</option>
                  <optgroup label="Status">{statuses.map(value => <option key={value} value={'Status:' + value}>{value}</option>)}</optgroup>
                  <optgroup label="Collections">{collections.map(value => <option key={value} value={'Collection:' + value}>{value}</option>)}</optgroup>
                </select>}
                {owners.length > 0 && <select aria-label="Client portfolio" disabled={!organization.ready}
                  className="h-8 max-w-full rounded-md border bg-background px-2 text-xs"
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
              {filtersOpen && recent.length > 0 && (
                <section aria-label="Recent Projects" className="flex flex-wrap items-center gap-2 text-xs">
                  <h2 className="font-medium">Recent Projects</h2>
                  {recent.map((project, index) => (
                    <Link key={project.id} href={`/dashboard/scene?projectId=${project.id}`} className="break-all underline">
                      {index === 0 ? 'Resume' : 'Open'} &middot; {project.name} (Project #{project.id})
                    </Link>
                  ))}
                </section>
              )}
              {organization.failed && <p role="alert">Organization unavailable. Archived Projects may appear. <Button variant="outline" onClick={organization.reload}>Retry organization</Button></p>}
              {!organization.ready && !organization.failed && <p role="status">Loading Project organization…</p>}
              {client !== null && organization.ready && <p role="status" className="break-words text-sm">
                {client ? 'Client · ' + client : 'Unassigned'} · {matchingProjects.length} shown. Portfolio counts include all loaded owned Projects, including archived work.
              </p>}
              {organization.ready && matchingProjects.length === 0 && <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground" role="status">
                No loaded Projects match these filters.
                {hasMore && !loading && !error && ' Choose Load More Projects to check the next page with these filters.'}
              </p>}
            </section>
          )}

          {projectGroups.filter(group => group.projects.length > 0).map(group => (
            <section key={group.title} aria-label={group.title} className="min-w-0 space-y-2">
              <h2 className="text-sm font-semibold">{group.title}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.projects.map(project => (
                  <article key={project.id} className="relative min-w-0 overflow-hidden rounded-lg border bg-white transition-colors hover:border-emerald-600 dark:bg-[#111A28]">
                    <Link href={`/dashboard/scene?projectId=${project.id}`}
                      aria-label={signedIn && (project.isOwned || project.isShared)
                        ? `Open Project: ${project.name}, #${project.id}, ${project.isOwned ? 'owned by you' : 'shared with you'}`
                        : `Open Project: ${project.name}`}
                      className="group block focus-visible:-outline-offset-2">
                      <ProjectFeaturedImage projectId={project.id} featured_image={project.featured_image} />
                      <div className={project.isShared ? 'p-2 pr-12' : 'p-2'}>
                        <h3 className="truncate text-sm font-medium group-hover:underline" title={project.name}>{project.name}</h3>
                        <p className="text-xs text-muted-foreground">
                          Project #{project.id} &middot; {project.isOwned ? 'Owned by you' : project.isShared ? 'Shared with you' : 'Public'}
                        </p>
                      </div>
                    </Link>
                    {research !== 'none' && project.isOwned && (
                      <Link href={research === 'read' ? researchHistoryUrl : `/dashboard/projects/${project.id}/research`} prefetch={false}
                        aria-label={research === 'read' ? 'View Research History in My Account' : `My Research for ${project.name}, Project #${project.id}`}
                        className="flex min-h-9 items-center gap-2 border-t px-2 text-xs font-medium hover:bg-muted focus-visible:-outline-offset-2">
                        <BookOpen aria-hidden className={research === 'read' ? 'size-4 text-sky-700 dark:text-sky-300' : 'size-4 text-emerald-700 dark:text-emerald-300'} />
                        {research === 'read' ? 'View Research History' : 'My Research'}
                        <ChevronRight aria-hidden className="ml-auto size-4" />
                      </Link>
                    )}
                    {signedIn && project.isShared && !project.isOwned && (
                      <Button asChild variant="ghost" size="icon" className="absolute bottom-1 right-1">
                        <Link href={`/admin/projects/${project.id}/comments`} aria-label={'Project comments: ' + project.name} title="Project comments">
                          <MessageSquare aria-hidden="true" className="size-4" />
                        </Link>
                      </Button>
                    )}
                  </article>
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
        </main>
        <aside aria-label="Guides and app shortcuts" className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <DashboardStartingPaths />
          <section aria-label="Other App areas" className="rounded-lg border bg-white p-3 dark:bg-[#111A28]">
            <h2 className="text-sm font-semibold">App shortcuts</h2>
            <div className="grid divide-y">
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
              {research === 'read' && <QuickLinkCard
                icon={BookOpen}
                title="My Research"
                description="View saved Building Standards research in My Account (read-only)"
                href={researchHistoryUrl}
                color="text-sky-700 dark:text-sky-300"
                bgColor="bg-sky-500/10"
              />}
              {research === 'full' && <QuickLinkCard
                icon={BookOpen}
                title="Building Standards"
                description="Compare states and explore official sources without a Project"
                href="/dashboard/building-standards"
                color="text-teal-700 dark:text-teal-300"
                bgColor="bg-teal-500/10"
              />}
            </div>
          </section>
        </aside>
      </div>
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
    <Link href={href} className="group flex items-center gap-2 py-3 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring">
          <div className={`size-8 rounded-md ${bgColor} flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform motion-reduce:transform-none motion-reduce:transition-none`}>
            <Icon className={`size-4 ${color}`} />
          </div>
          <div>
            <h3 className="font-medium text-xs">{title}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          </div>
          <ChevronRight aria-hidden="true" className="w-3.5 h-3.5 text-muted-foreground/40 ml-auto mt-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
    </Link>
  );
}
