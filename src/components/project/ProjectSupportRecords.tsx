import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { readProjectSupportRecords } from '@/libraries/services/project/support-view';

export function ProjectSupportRecords({ records, supportHref, pageNumber }: {
  records: NonNullable<Awaited<ReturnType<typeof readProjectSupportRecords>>>;
  supportHref: string;
  pageNumber: number;
}) {
  const { assets, scenarios, simulations, results, hasNextPage } = records;
  const simulationNames = new Map(simulations.map(item => [item.id, item.name]));
  return (
  <section className="admin-editor-panel space-y-3 rounded-md border p-3 text-sm">
    <h2 className="font-semibold">Saved Scenarios</h2>
    {scenarios.length ? scenarios.map(item => <details className="rounded-md border p-2" key={item.id}>
      <summary className="cursor-pointer">{item.name} · #{item.id}{item.isActive ? '' : ' · Inactive'}</summary>
      {item.description && <p className="mt-1 text-muted-foreground">{item.description}</p>}
      {!!item.setup?.simulationIds?.length && <ol className="mt-2 list-decimal pl-5">
        {item.setup.simulationIds.map((simulation, index) => <li key={index}>
          {simulationNames.get(simulation) ?? 'Simulation #' + simulation}
          {item.setup?.parallelWithPrevious?.includes(index) ? ' · Runs With Previous' : ''}
        </li>)}
      </ol>}
    </details>) : <p className="text-muted-foreground">No saved Scenarios.</p>}
    <h2 className="font-semibold">Saved Simulations</h2>
    {simulations.length ? simulations.map(item => <details className="rounded-md border p-2" key={item.id}>
      <summary className="cursor-pointer">{item.name} · #{item.id}{item.isActive ? '' : ' · Inactive'}</summary>
      {item.description && <p className="mt-1 text-muted-foreground">{item.description}</p>}
      <ol className="mt-2 list-decimal pl-5">
        {item.definition.steps.map((step, index) => <li key={index}>{String(step.label ?? step.action ?? 'Action')}</li>)}
      </ol>
    </details>) : <p className="text-muted-foreground">No saved Simulations.</p>}
    <h2 className="font-semibold">Simulation Results</h2>
    {results.length ? results.map(item => <details className="rounded-md border p-2" key={item.id}>
      <summary className="cursor-pointer">{item.name} · #{item.id} · <span className="capitalize">{item.status}</span> · {item.startedAt.toISOString()}</summary>
      {item.report?.reason && <p className="mt-1 text-muted-foreground">{item.report.reason}</p>}
      <ul className="mt-2 space-y-1">
        {item.report?.outcomes.map(outcome => <li key={outcome.stepId}>
          {outcome.action} · {outcome.status} · {outcome.endedAt - outcome.startedAt} ms
          {outcome.reason ? ' · ' + outcome.reason : ''}
        </li>)}
      </ul>
    </details>) : <p className="text-muted-foreground">{pageNumber > 1 ? 'No Results on this page.' : 'No saved Results.'}</p>}
    {(pageNumber > 1 || hasNextPage) && <nav aria-label="Simulation Results" className="flex items-center gap-2">
      {pageNumber > 1 && <Button asChild variant="outline" size="sm"><Link prefetch={false} href={supportHref + '?page=' + (pageNumber - 1)}>Previous</Link></Button>}
      <span>Page {pageNumber}</span>
      {hasNextPage && <Button asChild variant="outline" size="sm"><Link prefetch={false} href={supportHref + '?page=' + (pageNumber + 1)}>Next</Link></Button>}
    </nav>}
    <details className="rounded-md border p-2">
      <summary className="cursor-pointer font-semibold">Assigned Assets ({assets.length})</summary>
      <ul className="mt-2 space-y-1">
        {assets.map(item => <li key={item.moduleId + ':' + item.type + ':' + item.id}>{item.type.replaceAll('_', ' ')} · #{item.id}{item.isActive === true ? '' : ' · Inactive'}</li>)}
      </ul>
    </details>
  </section>
  );
}
