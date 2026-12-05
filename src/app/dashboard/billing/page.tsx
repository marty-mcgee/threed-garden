import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/libraries/auth';
import { readBillingReports } from '@/libraries/services/billing/reports';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Billing reports | ThreeD Garden' };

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
  const knownBytes = report.fileTypes.reduce((sum, row) => sum + BigInt(row.knownBytes), BigInt(0));
  const total = (rows: { total: number }[]) => rows.reduce((sum, row) => sum + row.total, 0);

  return <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-8 [&_section]:space-y-3 [&_h2]:text-lg [&_h2]:font-semibold">
    <header><Link className="text-sm underline" href="/dashboard/account">My account</Link>
      <h1 className="mt-2 text-2xl font-semibold">Billing reports</h1>
      <p className="text-sm text-muted-foreground">Lifetime usage for your account</p></header>
    <section><h2>Projects ({report.projects.length})</h2>
      {report.projects.length ? <ReportTable headers={['Project','Saved Simulations','Saved Scenarios','Simulation Results','Tracked Scenario runs']}>
        {report.projects.map(p => <tr key={p.id}><td><Link className="underline" href={`/dashboard/scene?projectId=${p.id}`}>{p.name}</Link></td>
          <td>{p.simulations}</td><td>{p.scenarios}</td><td>{p.results}</td><td>{p.runs}</td></tr>)}
      </ReportTable> : <p>No owned Projects.</p>}</section>
    <section><h2>Simulation Results ({total(report.outcomes)})</h2>
      {report.outcomes.length ? <ul>{report.outcomes.map(row => <li key={row.status}>{formatStatus(row.status)} · {row.total}</li>)}</ul> : <p>No saved Results.</p>}</section>
    <section><h2>Scenario member history</h2><p className="text-sm text-muted-foreground">All saved Results for Simulations in each current Scenario definition, including standalone attempts. A shared Simulation can contribute to several Scenarios.</p>
      {report.memberOutcomes.length ? <ReportTable headers={['Scenario','Project','Member outcome','Simulation Results']}>
        {report.memberOutcomes.map(row => <tr key={row.id + '/' + row.status}><td>{row.name}</td><td>{projectNames.get(row.projectId)}</td>
          <td>{row.status ? formatStatus(row.status) : 'No Results'}</td><td>{row.total}</td></tr>)}
      </ReportTable> : <p>No saved Scenarios.</p>}</section>
    <section><h2>Tracked Scenario runs ({total(report.runTotals)})</h2>
      <p className="text-sm text-muted-foreground">Launch history begins when tracking is enabled. Expand a run to see its ordered steps and saved Results.</p>
      <p>{report.runTotals.map(row => formatStatus(row.status) + ' · ' + row.total).join(' / ')}</p>
      {report.history.length ? report.history.map(run => <details key={run.id} className="rounded-lg border p-3">
        <summary className="cursor-pointer">{run.name} · {projectNames.get(run.projectId)} · {run.startedAt.toISOString().replace('T',' ').slice(0,19)} UTC · {formatStatus(run.status)}</summary>
        <ol className="ml-7 mt-2 list-decimal text-sm">{run.steps.map(step => <li key={step.resultRunId}>{step.name}
          {step.parallelWithPrevious && ' (simultaneous with previous)'} · {step.result
            ? <Link className="underline" href={`/admin/threed/simulation-results/${step.resultRunId}`}>Result #{step.result.id} · {formatStatus(step.result.status)}</Link>
            : 'No saved Result'}</li>)}</ol></details>) : <p>No tracked runs on this page.</p>}
      <nav aria-label="Scenario run history" className="flex gap-4 text-sm underline">
        {page > 1 && <Link href={`?page=${page - 1}`}>Newer runs</Link>}
        {report.hasOlder && <Link href={`?page=${page + 1}`}>Older runs</Link>}
      </nav></section>
    <section><h2>Model Files ({total(report.fileTypes)})</h2>
      <p className="text-sm text-muted-foreground">Each owned File record counts once. Total recorded size is {knownBytes.toLocaleString('en-US')} bytes.</p>
      {report.fileTypes.length ? <ReportTable headers={['File type','Files','Known bytes','Files with unknown size']}>
        {report.fileTypes.map(row => <tr key={row.type}><td>{row.type}</td><td>{row.total}</td><td>{BigInt(row.knownBytes).toLocaleString('en-US')}</td><td>{row.unknownSizes}</td></tr>)}
      </ReportTable> : <p>No owned Model Files.</p>}</section>
  </main>;
}

