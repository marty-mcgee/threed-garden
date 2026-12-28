import { PageHeadingText } from '@/components/layout/AppPageTitle';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/libraries/auth';
import { readBillingReports } from '@/libraries/services/billing/reports';

export const dynamic = 'force-dynamic';

function ReportTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return <div className="overflow-x-auto rounded-lg border"><table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
    <thead className="bg-muted"><tr>{headers.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody className="divide-y tabular-nums">{children}</tbody>
  </table></div>;
}

const formatStatus = (status: string) => status === 'open' ? 'Outcome unconfirmed' : status[0].toUpperCase() + status.slice(1);

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect('/auth/sign-in');
  const raw = (await searchParams).page ?? '1';
  if (typeof raw !== 'string' || !/^[1-9]\d{0,6}$/.test(raw)) notFound();
  const page = Number(raw);
  const report = await readBillingReports(session.user.id, page);
  if (!report) notFound();
  const projectNames = new Map(report.projects.map(p => [p.id, p.name]));
  const storage = new Map(report.storage.map(row => [row.projectId, row]));
  const knownBytes = report.fileTypes.reduce((sum, row) => sum + BigInt(row.knownBytes), BigInt(0));
  const total = (rows: { total: number }[]) => rows.reduce((sum, row) => sum + row.total, 0);

  const summaries = [
    { id: 'projects', label: 'Projects', value: report.projects.length, color: 'border-emerald-500/35 from-emerald-100/90 dark:from-emerald-950/70' },
    { id: 'results', label: 'Simulation Results', value: total(report.outcomes), color: 'border-sky-500/35 from-sky-100/90 dark:from-sky-950/70' },
    { id: 'runs', label: 'Tracked Scenario Runs', value: total(report.runTotals), color: 'border-violet-500/35 from-violet-100/90 dark:from-violet-950/70' },
    { id: 'files', label: 'Model Files', value: total(report.fileTypes), color: 'border-amber-500/40 from-amber-100/90 dark:from-amber-950/70' },
  ];

  return <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-8 [&_section]:scroll-mt-20 [&_section]:space-y-3 [&_section]:rounded-2xl [&_section]:border [&_section]:bg-card [&_section]:p-4 sm:[&_section]:p-6 [&_h2]:text-lg [&_h2]:font-semibold">
    <header className="threed-presentation-surface threed-presentation-featured rounded-2xl border p-5 sm:p-7"><Link className="text-sm underline underline-offset-4" href="/dashboard/account">My Account</Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight"><PageHeadingText>Billing Reports</PageHeadingText></h1>
      <p className="text-sm text-muted-foreground">Lifetime usage for your account</p>
      <Link className="text-sm underline" href="/plans">Plans and Subscription</Link></header>
    <nav aria-label="Usage report sections" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {summaries.map(({ id, label, value, color }) => (
        <a key={id} href={`#${id}`} className={`flex min-w-0 flex-col gap-2 rounded-xl border border-t-4 bg-card bg-gradient-to-b to-card p-4 transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary ${color}`}>
          <span className="text-sm font-medium">{label}</span>
          <strong className="text-3xl font-bold tabular-nums">{value.toLocaleString('en-US')}</strong>
        </a>
      ))}
    </nav>
    <section id="projects"><h2>Projects ({report.projects.length})</h2>
      <p className="text-sm text-muted-foreground">Storage includes owned Files on Models assigned directly to active ThreeD Modules. Each File counts once per Project. Reused Models can appear in several Projects. See <a href="#files" className="underline">Model Files</a> for the account total.</p>
      {report.projects.length ? <ReportTable headers={['Project','Model Files','Recorded Bytes','Unknown Sizes','Saved Simulations','Saved Scenarios','Simulation Results','Tracked Scenario Runs']}>
        {report.projects.map(p => <tr key={p.id}><td><Link className="underline" href={`/dashboard/scene?projectId=${p.id}`}>{p.name}</Link></td>
          <td>{storage.get(p.id)?.total ?? 0}</td>
          <td>{BigInt(storage.get(p.id)?.knownBytes ?? 0).toLocaleString('en-US')}</td>
          <td>{storage.get(p.id)?.unknownSizes ?? 0}</td>
          <td>{p.simulations}</td><td>{p.scenarios}</td><td>{p.results}</td><td>{p.runs}</td></tr>)}
      </ReportTable> : <p>No owned Projects.</p>}</section>
    <section id="results"><h2>Simulation Results ({total(report.outcomes)})</h2>
      {report.outcomes.length ? <ul>{report.outcomes.map(row => <li key={row.status}>{formatStatus(row.status)} · {row.total}</li>)}</ul> : <p>No saved Results.</p>}</section>
    <section><h2>Scenario Member History</h2><p className="text-sm text-muted-foreground">All saved Results for Simulations in each current Scenario definition, including standalone attempts. A shared Simulation can contribute to several Scenarios.</p>
      {report.memberOutcomes.length ? <ReportTable headers={['Scenario','Project','Member Outcome','Simulation Results']}>
        {report.memberOutcomes.map(row => <tr key={row.id + '/' + row.status}><td>{row.name}</td><td>{projectNames.get(row.projectId)}</td>
          <td>{row.status ? formatStatus(row.status) : 'No Results'}</td><td>{row.total}</td></tr>)}
      </ReportTable> : <p>No saved Scenarios.</p>}</section>
    <section id="runs"><h2>Tracked Scenario Runs ({total(report.runTotals)})</h2>
      <p className="text-sm text-muted-foreground">Launch history begins when tracking is enabled. Expand a run to see its ordered steps and saved Results.</p>
      <p>{report.runTotals.map(row => formatStatus(row.status) + ' · ' + row.total).join(' / ')}</p>
      {report.history.length ? report.history.map(run => <details key={run.id} className="rounded-lg border p-3">
        <summary className="cursor-pointer">{run.name} · {projectNames.get(run.projectId)} · {run.startedAt.toISOString().replace('T',' ').slice(0,19)} UTC · {formatStatus(run.status)}</summary>
        <ol className="ml-7 mt-2 list-decimal text-sm">{run.steps.map(step => <li key={step.resultRunId}>{step.name}
          {step.parallelWithPrevious && ' (simultaneous with previous)'} · {step.result
            ? <Link className="underline" href={`/admin/threed/simulation-results/${step.resultRunId}`}>Result #{step.result.id} · {formatStatus(step.result.status)}</Link>
            : 'No saved Result'}</li>)}</ol></details>) : <p>No tracked runs on this page.</p>}
      <nav aria-label="Scenario run history" className="flex gap-4 text-sm underline">
        {page > 1 && <Link href={`?page=${page - 1}`}>Newer Runs</Link>}
        {report.hasOlder && <Link href={`?page=${page + 1}`}>Older Runs</Link>}
      </nav></section>
    <section id="files"><h2>Model Files ({total(report.fileTypes)})</h2>
      <p className="text-sm text-muted-foreground">Each owned File record counts once. Total recorded size is {knownBytes.toLocaleString('en-US')} bytes.</p>
      {report.fileTypes.length ? <ReportTable headers={['File Type','Files','Known Bytes','Files with Unknown Size']}>
        {report.fileTypes.map(row => <tr key={row.type}><td>{row.type}</td><td>{row.total}</td><td>{BigInt(row.knownBytes).toLocaleString('en-US')}</td><td>{row.unknownSizes}</td></tr>)}
      </ReportTable> : <p>No owned Model Files.</p>}
      {report.largestFiles.length > 0 && <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">Review largest Model Files</summary>
        <p className="my-3 text-sm text-muted-foreground">Up to ten Files with recorded sizes on Models you own. Check where a Model is used and which Files it needs before removing anything. Removing a placement does not remove the File.</p>
        <ol className="divide-y">{report.largestFiles.map(file => <li key={file.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
          <Link className="min-w-0 break-all underline" href={`/admin/threed/models/${file.modelId}/files/${file.id}`}>{file.modelName} · {file.name}</Link>
          <span className="tabular-nums">{file.size?.toLocaleString('en-US')} bytes</span>
        </li>)}</ol>
      </details>}
    </section>
  </main>;
}

