// components/admin/dashboard/AdminDashboard.tsx
'use client';

import { PageHeadingText } from '@/components/layout/AppPageTitle';
import { useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  CircleHelp,
  ArrowUpDown,
  Package,
  Plus,
  FolderOpen,
  Box,
  Car,
  Music,
  Layers,
  ArrowRight,
  Users,
  LayoutDashboard,
  Activity,
  BarChart3,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface DashboardData {
  review?: {
    models: { withoutTextureAssignments: number; withoutTopView: number; withoutThumbnail: number };
    characters: { withoutModel: number; withoutLibraryAnimations: number };
    projects: { withActiveScenarios: number; withActiveSimulations: number; withUnfinalizedRuns: number };
  };
  user: {
    id: string;
    name: string | null;
    email: string | null;
    createdAt: Date | null;
  };
  stats: {
    models: number;
    characters: number;
    projects: number;
    modules: {
      total: number;
      threed: number;
      traffic: number;
      multimedia: number;
    };
    projectModules: {
      total: number;
      threed: number;
      traffic: number;
      multimedia: number;
    };
    assets: {
      total: number;
      byModuleType: Array<{ moduleType: string; count: number }>;
    };
  };
  recentProjects: Array<{
    id: number;
    name: string;
    description: string | null;
    slug: string;
    isActive: boolean;
    isPublic: boolean;
    createdAt: Date | null;
    updatedAt: Date | null;
  }>;
}

interface AdminDashboardProps {
  data: DashboardData;
}

function OverviewHelp({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <TooltipProvider delayDuration={200}><Tooltip open={open} onOpenChange={setOpen}><TooltipTrigger asChild><Button type="button" variant="ghost" size="icon" className="threed-field-help h-6 w-6 shrink-0 text-muted-foreground" aria-label={label + ' help'} onClick={() => setOpen(value => !value)}><CircleHelp aria-hidden="true" className="h-3.5 w-3.5" /></Button></TooltipTrigger><TooltipContent className="font-normal leading-relaxed">{children}</TooltipContent></Tooltip></TooltipProvider>;
}

export function AdminDashboard({ data }: AdminDashboardProps) {
  const router = useRouter();
  const [updatedSort, setUpdatedSort] = useState<'asc' | 'desc' | null>(null);
  const recentProjects = [...data.recentProjects];
  if (updatedSort) recentProjects.sort((a, b) => {
    const left = a.updatedAt ? new Date(a.updatedAt).getTime() : NaN;
    const right = b.updatedAt ? new Date(b.updatedAt).getTime() : NaN;
    if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : a.id - b.id;
    if (!Number.isFinite(right)) return -1;
    return (updatedSort === 'desc' ? right - left : left - right) || a.id - b.id;
  });

  const formatDate = (date: Date | null) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const { stats } = data;
  const totals = [
    {
      label: 'Total Projects',
      value: stats.projects,
      Icon: FolderOpen,
      color: 'text-purple-500',
    },
    {
      label: 'Total Modules',
      value: stats.modules.total,
      Icon: Layers,
      color: 'text-cyan-500',
    },
    {
      label: 'Assignments',
      value: stats.projectModules.total,
      Icon: BarChart3,
      color: 'text-blue-500',
    },
    {
      label: 'Total Assets',
      value: stats.assets.total,
      Icon: Package,
      color: 'text-amber-500',
    },
    {
      label: 'Total Models',
      value: stats.models,
      Icon: Box,
      color: 'text-emerald-500',
    },
    {
      label: 'Total Characters',
      value: stats.characters,
      Icon: Users,
      color: 'text-violet-500',
    },
  ];
  const modules = [
    {
      key: 'threed',
      title: 'ThreeD',
      Icon: Box,
      color: 'text-emerald-500',
    },
    {
      key: 'traffic',
      title: 'Traffic',
      Icon: Car,
      color: 'text-blue-500',
    },
    {
      key: 'multimedia',
      title: 'Multimedia',
      Icon: Music,
      color: 'text-purple-500',
    },
  ] as const;

  return (
    <div className="@container min-w-0 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <h1 className="flex items-center gap-2 text-sm font-semibold">
          <LayoutDashboard aria-hidden="true" className="size-4 text-emerald-500" />
          <PageHeadingText>Overview</PageHeadingText>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="success" size="sm" className="h-8 gap-1.5 px-2 text-xs md:h-7"
            onClick={() => router.push('/admin/projects/new')}>
            <Plus aria-hidden="true" className="size-4" />Add Project
          </Button>
          {data.review && (
            <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs md:h-7">
              <Link href="/admin/threed/characters/new"><Plus aria-hidden="true" className="size-4" />Add Character</Link>
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
        <span className="font-medium text-foreground">{data.user.name || 'My account'}</span>
        {data.user.email && <span className="break-all">{data.user.email}</span>}
        {data.user.createdAt && <span>Joined {formatDate(data.user.createdAt)}</span>}
      </div>
      <dl className="grid grid-cols-2 gap-2 @[30rem]:grid-cols-3 @[56rem]:grid-cols-6">
        {totals.map(({ label, value, Icon, color }) => (
          <div key={label} className="rounded-lg border bg-card/50 px-3 py-2">
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <Icon aria-hidden="true" className={`size-4 shrink-0 ${color}`} />{label}
            </dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-2 @[60rem]:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="recent-title" className="min-w-0 overflow-hidden rounded-lg border">
          <div className="flex items-center justify-between border-b bg-card/50 px-2 py-1">
            <h2 id="recent-title" className="flex items-center gap-1.5 font-semibold">
              <FolderOpen aria-hidden="true" className="size-4 text-purple-500" />Recent Projects
              <OverviewHelp label="Recent Projects">Your five newest Projects by creation date. Updated sorts only the Projects shown here.</OverviewHelp>
            </h2>
            <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => router.push('/admin/projects')}>
              View All <ArrowRight aria-hidden="true" className="size-3.5" />
            </Button>
          </div>
          {recentProjects.length === 0 ? (
            <div className="space-y-2 py-6 text-center">
              <p className="text-muted-foreground">No Projects yet</p>
              <Button variant="success" size="sm" className="text-xs" onClick={() => router.push('/admin/projects/new')}>Create Project</Button>
            </div>
          ) : (
            <Table className="table-fixed text-xs [&_th]:h-8 [&_td]:py-1.5">
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead className="hidden w-28 @[33rem]:table-cell">Created</TableHead>
                  <TableHead className="w-26" aria-sort={updatedSort === null ? 'none' : updatedSort === 'desc' ? 'descending' : 'ascending'}>
                    <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
                      aria-label={updatedSort === 'desc' ? 'Sort Updated oldest first' : 'Sort Updated newest first'}
                      onClick={() => setUpdatedSort(current => current === 'desc' ? 'asc' : 'desc')}>
                      Updated <ArrowUpDown aria-hidden="true" className="size-3.5" />
                    </button>
                  </TableHead>
                  <TableHead className="w-20 text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentProjects.map(project => (
                  <TableRow key={project.id}>
                    <TableCell>
                      <Link href={`/admin/projects/${project.id}`} title={project.name} className="block truncate rounded-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">{project.name}</Link>
                      <div className="truncate text-muted-foreground" title={project.description || undefined}>
                        #{project.id} &middot; {project.isPublic ? 'Public' : 'Private'}{project.description && <span className="hidden @[30rem]:inline"> &middot; {project.description}</span>}
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground @[33rem]:table-cell">{formatDate(project.createdAt)}</TableCell>
                    <TableCell>{formatDate(project.updatedAt)}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant="outline" className="gap-1 text-[10px]">
                        <span aria-hidden="true" className={`size-1.5 rounded-full ${project.isActive ? 'bg-emerald-500' : 'bg-muted-foreground'}`} />
                        {project.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        <section aria-labelledby="modules-title" className="min-w-0 overflow-hidden rounded-lg border">
          <h2 id="modules-title" className="flex min-h-9 items-center gap-1.5 border-b bg-card/50 px-2 font-semibold">
            <Layers aria-hidden="true" className="size-4 text-cyan-500" />Modules
            <OverviewHelp label="Modules">Saved Module instances and their assignments to Projects. Choose a Module to manage it.</OverviewHelp>
          </h2>
          <Table className="text-xs [&_th]:h-8">
            <TableHeader>
              <TableRow>
                <TableHead>Module</TableHead>
                <TableHead className="text-right">Saved</TableHead>
                <TableHead className="text-right">Assignments</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {modules.map(({ key, title, Icon, color }) => (
                <TableRow key={key}>
                  <TableCell className="py-1">
                    <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-1 text-xs" onClick={() => router.push('/admin/' + key)}>
                      <Icon aria-hidden="true" className={`size-4 ${color}`} />{title}
                      <ArrowRight aria-hidden="true" className="size-3 text-muted-foreground" />
                    </Button>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{stats.modules[key]}</TableCell>
                  <TableCell className="text-right tabular-nums">{stats.projectModules[key]}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="border-t p-2 text-muted-foreground">{stats.assets.total.toLocaleString()} assets across {stats.assets.byModuleType.length} Module types</p>
        </section>
      </div>
      {data.review && <section aria-labelledby="review-title" className="space-y-1">
        <h2 id="review-title" className="flex items-center gap-2 min-h-8 text-sm font-semibold"><Activity aria-hidden="true" className="size-4 text-amber-600 dark:text-amber-400" />Setup review and Project activity<OverviewHelp label="Setup review and Project activity">Your saved records at page load. Counts identify records to review; links open their management pages.</OverviewHelp></h2>
        <div className="grid gap-2 @[50rem]:grid-cols-3">
          {[
            { title: 'Projects', Icon: FolderOpen, iconColor: 'text-cyan-600 dark:text-cyan-400', note: 'Active means available. Unfinalized runs are saved as running and may be interrupted; this is not live execution status.', rows: [
              { label: 'With active Scenarios', count: data.review.projects.withActiveScenarios, href: '/admin/threed/scenarios' },
              { label: 'With active Simulations', count: data.review.projects.withActiveSimulations, href: '/admin/threed/simulations' },
              { label: 'With unfinalized Simulation runs', count: data.review.projects.withUnfinalizedRuns, href: '/admin/threed/simulation-results' }] },
            { title: 'Characters', Icon: Users, iconColor: 'text-violet-600 dark:text-violet-400', note: 'Animation tally includes Model inheritance and Character overrides. Embedded or legacy animations may still work.', rows: [
              { label: 'Missing a linked Model', count: data.review.characters.withoutModel, href: '/admin/threed/characters' },
              { label: 'Missing active Library Animation assignments', count: data.review.characters.withoutLibraryAnimations, href: '/admin/threed/characters' }] },
            { title: 'Models', Icon: Box, iconColor: 'text-emerald-600 dark:text-emerald-400', note: 'No assignment does not mean broken: embedded textures, attached Files and material colors may be valid.', rows: [
              { label: 'Missing Texture assignments', count: data.review.models.withoutTextureAssignments, href: '/admin/threed/models?missingTextures=true' },
              { label: 'Missing Image Top View', count: data.review.models.withoutTopView, href: '/admin/threed/models?missingTopView=true' },
              { label: 'Missing a thumbnail', count: data.review.models.withoutThumbnail, href: '/admin/threed/models?missingThumbnail=true' }] },
          ].map(group => (
            <section key={group.title} className="min-w-0 overflow-hidden rounded-lg border">
              <h3 className="flex items-center gap-1.5 border-b bg-card/50 px-2 py-1 font-semibold">
                <group.Icon aria-hidden="true" className={`size-4 shrink-0 ${group.iconColor}`} />
                {group.title}<OverviewHelp label={group.title}>{group.note}</OverviewHelp>
              </h3>
              <div className="divide-y">
                {group.rows.map(row => (
                  <Link key={row.label} href={row.href} className="flex min-h-9 items-center justify-between gap-2 px-2 py-1 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                    <span>{row.label}</span>
                    <Badge variant="secondary" className="tabular-nums">{row.count}</Badge>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>}
    </div>
  );
}
