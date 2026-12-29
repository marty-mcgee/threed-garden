import type { ReactNode } from 'react';
import { PageHeadingText } from '@/components/layout/AppPageTitle';
import Link from 'next/link';
import { APP_DEMO_HREF } from '@/libraries/config/app-links';
import { Box, Flower2, LayoutDashboard, Mail, PencilRuler, Plus } from 'lucide-react';
import { ModuleIcon } from '@/components/settings/ModuleAppearanceProvider';
import { Button } from '@/components/ui/button';

export function DashboardWelcome({ children, loading, failed, onCreate, creationPending = false, signedIn = false, hasProjects = false }: {
  children?: ReactNode;
  loading: boolean;
  failed: boolean;
  onCreate: () => void;
  creationPending?: boolean;
  signedIn?: boolean;
  hasProjects?: boolean;
}) {
  const projectHint = signedIn
    ? 'Start with the ThreeD Starter template. Your saved Projects appear under My Projects.'
    : 'Explore the Public Projects below, or sign in to create and save your own.';
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
      <h1 id="welcome-title" className="flex items-center gap-2 text-base font-semibold">
        <LayoutDashboard aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-400" />
        <PageHeadingText>Dashboard</PageHeadingText>
      </h1>
      {children && <div className="order-last flex basis-full sm:order-none sm:flex-1 sm:basis-auto">{children}</div>}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="success" size="sm" className="h-8 gap-1.5 px-2 text-xs" disabled={creationPending} onClick={onCreate}>
          <Plus aria-hidden="true" className="size-4" />Create Project
        </Button>
        {!hasProjects && <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs">
          <Link href="/learn"><ModuleIcon moduleKey="learn" />Learn ThreeD</Link>
        </Button>}
        {signedIn && <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs">
          <Link href="/admin/projects/invitations" aria-label="Project Invitations"><Mail aria-hidden="true" />Invitations</Link>
        </Button>}
      </div>
      {(failed || !hasProjects || !signedIn) && <p className="basis-full text-xs text-muted-foreground">
        {loading ? 'Loading Projects...' : failed ? 'Project discovery is unavailable. Retry below.' : projectHint}
      </p>}
    </header>
  );
}

export function DashboardStartingPaths() {
  return <section aria-labelledby="starting-paths-title" className="rounded-lg border bg-white p-3 dark:bg-[#111A28]">
    <h2 id="starting-paths-title" className="text-sm font-semibold">Find your starting point</h2>
    <div className="grid divide-y">
      {[{ title: 'Design a space', description: 'Draw walls and a floor, then inspect your room in 3D.', href: '/learn#draw-room', Icon: PencilRuler, accent: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300' },
        { title: 'Plan a garden', description: 'Arrange available Models in a Project and inspect their positions.', href: '/learn#add-model', Icon: Flower2, accent: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
        { title: 'Explore an interactive scene', description: 'Learn to orbit, zoom and switch views.', href: '/learn#view-modes', Icon: Box, accent: 'bg-violet-500/10 text-violet-700 dark:text-violet-300' }].map(({ title, description, href, Icon, accent }) =>
        <Link key={href} href={href} className="group flex items-center gap-2 py-3 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"><span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${accent}`}><Icon aria-hidden="true" className="size-4" /></span><div className="min-w-0 space-y-1"><h3 className="text-xs font-medium">{title}</h3><p className="text-xs text-muted-foreground">{description}</p></div></Link>)}
    </div>
    <p className="border-t pt-3 text-xs text-muted-foreground"><Link href={APP_DEMO_HREF} className="underline underline-offset-4">Explore the Garden Project</Link> to practice orbit and zoom. Public access does not grant permission to save changes.</p>
  </section>;
}
