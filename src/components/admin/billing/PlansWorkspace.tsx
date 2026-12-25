'use client';

import { Fragment, useMemo, useRef, useState, useTransition, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, Layers, Pencil, Plus, Search, SlidersHorizontal, Star, type LucideIcon } from 'lucide-react';
import { BillingWorkspaceHeader } from './BillingWorkspaceHeader';
import { adminListButtonClass } from '@/components/admin/shared/AdminListControls';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { saveBillingPlan } from '@/app/admin/billing/plans/actions';
import type { BillingPlan } from '@/libraries/services/billing/plans';

const labels = {
  publishPrice: 'Publish Price', unpublishPrice: 'Unpublish Price',
  create: 'Add Plan', edit: 'Edit Plan', addPrice: 'Add Price', defaultPrice: 'Make default',
  archivePrice: 'Archive Price', restorePrice: 'Restore Price', archive: 'Archive Plan', restore: 'Restore Plan',
};
type Draft = { action: keyof typeof labels; plan?: BillingPlan; price?: BillingPlan['prices'][number] };
type Props = {
  rows: BillingPlan[];
  scope: { accountId: string; liveMode: boolean };
  archived: boolean;
  after?: string;
};
const base = '/admin/billing/plans';

function priceLabel(price: BillingPlan['prices'][number]) {
  let amount = 'Variable price';
  if (price.amount !== null) {
    amount = price.currency === 'usd'
      ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 12 }).format(Number(price.amount) / 100)
      : `${price.amount} minor units (${price.currency.toUpperCase()})`;
  }
  const period = price.count === 1 ? price.interval : `${price.count} ${price.interval}s`;
  return `${amount} / ${period}${price.metered ? ' · Metered' : ''}`;
}

type SortColumn = 'name' | 'id' | 'defaultPrice' | 'prices';
const compareText = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;

const actionColors = {
  edit: 'text-sky-700 dark:text-sky-300',
  add: 'text-emerald-700 dark:text-emerald-300',
  archive: 'text-rose-700 dark:text-rose-300',
  restore: 'text-emerald-700 dark:text-emerald-300',
};

function RowAction({ label, icon: Icon, tone, onClick }: { label: string; icon: LucideIcon; tone: keyof typeof actionColors; onClick: () => void }) {
  return <Button type="button" variant="ghost" size="icon-sm" className="size-7" title={label} aria-label={label} onClick={onClick}>
    <Icon className={`size-3.5 ${actionColors[tone]}`} aria-hidden="true" />
  </Button>;
}

export function PlansWorkspace({ rows, scope, archived, after }: Props) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [sort, setSort] = useState<{ key: SortColumn; descending: boolean }>({ key: 'name', descending: false });
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [requestedPage, setPage] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const ordered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const items = rows.filter(plan => (plan.name + ' ' + plan.id).toLowerCase().includes(needle))
      .map(plan => ({ plan, rate: plan.prices.find(price => price.id === plan.defaultPrice) }));
    return items.sort((a, b) => {
      let result: number;
      if (sort.key === 'prices') result = a.plan.prices.length - b.plan.prices.length;
      else if (sort.key === 'defaultPrice') {
        // Variable or missing prices follow fixed rates in either direction.
        const first = a.rate?.amount;
        const second = b.rate?.amount;
        if ((first == null) !== (second == null)) return first == null ? 1 : -1;
        result = compareText(a.rate?.currency ?? '', b.rate?.currency ?? '') || Number(first ?? 0) - Number(second ?? 0);
      } else result = compareText(a.plan[sort.key], b.plan[sort.key]);
      return (sort.descending ? -result : result) || a.plan.id.localeCompare(b.plan.id);
    });
  }, [rows, search, sort]);
  const pages = Math.max(1, Math.ceil(ordered.length / pageSize));
  // Older bookmarks use the last Stripe Product ID as a cursor.
  const initialOffset = after ? ordered.findIndex(({ plan }) => plan.id === after) + 1 : 0;
  const page = Math.min(requestedPage ?? Math.floor(initialOffset / pageSize) + 1, pages);
  const offset = (page - 1) * pageSize;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestId = useRef('');
  const pending = useRef(false);
  const mode = scope.liveMode ? 'Live' : 'Test';
  function heading(label: string, key: SortColumn) {
    const current = sort.key === key;
    const Icon = current ? (sort.descending ? ArrowDown : ArrowUp) : ArrowUpDown;
    return <TableHead scope="col" aria-sort={current ? (sort.descending ? 'descending' : 'ascending') : undefined}>
      <button type="button" className="inline-flex items-center gap-1 py-1 text-xs font-semibold hover:underline"
        onClick={() => { setSort({ key, descending: current && !sort.descending }); setPage(1); }}>
        {label}<Icon aria-hidden="true" className="size-3" />
      </button>
    </TableHead>;
  }

  function open(action: Draft['action'], plan?: BillingPlan, price?: Draft['price']) {
    requestId.current = crypto.randomUUID();
    setError('');
    setNotice('');
    setDraft({ action, plan, price });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !draft) return;
    const form = new FormData(event.currentTarget);
    form.set('accountId', scope.accountId);
    form.set('mode', scope.liveMode ? 'live' : 'test');
    form.set('action', draft.action);
    form.set('requestId', requestId.current);
    if (draft.plan) {
      form.set('product', draft.plan.id);
      form.set('previousName', draft.plan.name);
      form.set('previousDescription', draft.plan.description);
    }
    if (draft.price) form.set('price', draft.price.id);
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await saveBillingPlan(form);
      if (result.error) setError(result.error);
      else {
        if (draft.action === 'addPrice' && draft.plan) setExpanded(draft.plan.id);
        setDraft(null);
        if (draft.action === 'publishPrice') setNotice(`Price published to Plans + Pricing (${mode}).`);
        else if (draft.action === 'unpublishPrice') setNotice(`Price unpublished from Plans + Pricing (${mode}).`);
        else setNotice(`Saved in Stripe (${mode}).`);
      }
    } catch {
      setError('The response was interrupted. Retry to confirm this request.');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  return <div className="flex h-full min-h-0 min-w-0 flex-col gap-2">
    <BillingWorkspaceHeader title="Plans" description="Manage Stripe subscription plans and recurring prices" icon={Layers}
      count={rows.length} addLabel="Add Plan" onAdd={() => open('create')}
      onRefresh={() => startTransition(() => router.refresh())} disabled={refreshing || busy}>
      <div className="relative min-w-0 w-full flex-auto sm:w-auto sm:min-w-48 sm:flex-1">
        <Search aria-hidden="true" className="absolute left-2 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
        <Input aria-label="Search Plans" placeholder="Search Plans by name or ID" value={search}
          onChange={event => { setSearch(event.target.value); setPage(1); }} className="pl-7 h-7 text-xs" />
      </div>
      <Select value={archived ? 'archived' : 'active'} disabled={refreshing || busy}
        onValueChange={status => startTransition(() => router.push(status === 'archived' ? base + '?status=archived' : base))}>
        <SelectTrigger aria-label="Filter Plans by status" size="sm" className="w-28 px-2 py-1 text-xs data-[size=sm]:h-7 [@media(pointer:coarse)]:min-h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="active" className="text-xs">Active</SelectItem>
          <SelectItem value="archived" className="text-xs">Archived</SelectItem>
        </SelectContent>
      </Select>
      <Button asChild size="sm" variant="outline" className="h-7 text-xs">
        <Link href="/admin/billing"><SlidersHorizontal />Stripe Environment: <strong className={scope.liveMode
          ? 'text-green-700 dark:text-green-400' : 'text-orange-700 dark:text-orange-400'}>{mode}</strong></Link>
      </Button>
    </BillingWorkspaceHeader>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
      <span>{ordered.length ? offset + 1 : 0}–{Math.min(offset + pageSize, ordered.length)} of {ordered.length} Plans</span>
      <nav aria-label="Plan pages" className="flex flex-wrap items-center gap-2 [&_button]:h-7 [&_button]:text-xs">
        <label>Per page <select aria-label="Plans per page" className="rounded border bg-background p-1 text-xs" value={pageSize}
          onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
          {[10, 25, 50].map(size => <option key={size}>{size}</option>)}
        </select></label>
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(1)}>First</Button>
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span className="tabular-nums">Page {page} of {pages}</span>
        <Button variant="outline" size="sm" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</Button>
        <Button variant="outline" size="sm" disabled={page === pages} onClick={() => setPage(pages)}>Last</Button>
      </nav>
    </div>
    <div className="min-w-0 rounded-md border [&_[data-slot=table-container]]:max-h-[70dvh] [&_[data-slot=table-container]]:overflow-auto">
      <Table aria-label="Plans" className="min-w-[680px] text-xs [&_td]:py-1 [&_th]:h-8">
        <TableHeader className="sticky top-0 z-10 bg-background"><TableRow className="hover:bg-transparent">
          {heading('Plan name', 'name')}{heading('Stripe Product ID', 'id')}
          {heading('Default price', 'defaultPrice')}{heading('Prices', 'prices')}
          <TableHead scope="col" className="text-right">Actions</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {ordered.slice(offset, offset + pageSize).map(({ plan, rate }) => {
            const showing = expanded === plan.id;
            const Chevron = showing ? ChevronDown : ChevronRight;
            return <Fragment key={plan.id}>
              <TableRow>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <Button type="button" size="icon-sm" variant="ghost" className="size-7" aria-expanded={showing}
                      aria-controls={showing ? 'rates-' + plan.id : undefined} aria-label={`Recurring prices for ${plan.name}`}
                      title={showing ? 'Hide recurring prices' : 'Show recurring prices'} onClick={() => setExpanded(showing ? null : plan.id)}>
                      <Chevron className="size-3.5" />
                    </Button>
                    <div><span className="text-sm font-medium">{plan.name}</span>
                      {plan.description && <p className="max-w-md whitespace-normal text-xs text-muted-foreground">{plan.description}</p>}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-muted-foreground">{plan.id}</TableCell>
                <TableCell className="tabular-nums">{rate ? priceLabel(rate) : '—'}</TableCell>
                <TableCell className="tabular-nums">
                  <Button type="button" variant="outline" size="sm" className={adminListButtonClass} aria-expanded={showing}
                    onClick={() => setExpanded(showing ? null : plan.id)}>
                    {showing ? 'Hide Prices' : 'Manage Prices'} ({plan.prices.length})
                  </Button>
                </TableCell>
                <TableCell><div className="flex justify-end gap-0.5">
                  {plan.active && <>
                    <RowAction label={`Edit Plan · ${plan.name}`} icon={Pencil} tone="edit" onClick={() => open('edit', plan)} />
                    <RowAction label={`Add Price · ${plan.name}`} icon={Plus} tone="add" onClick={() => open('addPrice', plan)} />
                  </>}
                  <RowAction label={`${plan.active ? labels.archive : labels.restore} · ${plan.name}`} icon={plan.active ? Archive : ArchiveRestore} tone={plan.active ? 'archive' : 'restore'}
                    onClick={() => open(plan.active ? 'archive' : 'restore', plan)} />
                </div></TableCell>
              </TableRow>
              {showing && <TableRow id={'rates-' + plan.id} className="bg-muted/20 hover:bg-muted/20">
                <TableCell colSpan={5} className="pl-9">
                  <Table aria-label={`Prices for ${plan.name}`} className="text-xs">
                    <TableHeader><TableRow><TableHead>Recurring price</TableHead><TableHead>Stripe Price ID</TableHead>
                      <TableHead>Status</TableHead><TableHead className="text-right">Price actions</TableHead></TableRow></TableHeader>
                    <TableBody>{plan.prices.map(price => <TableRow key={price.id}>
                      <TableCell className="tabular-nums">{priceLabel(price)}</TableCell>
                      <TableCell className="font-mono text-muted-foreground">{price.id}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="outline" className={price.active
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'bg-muted text-muted-foreground'}>
                            {price.active ? 'Active' : 'Archived'}
                          </Badge>
                          {price.approved && <Badge variant="outline">Approved for Subscribers</Badge>}
                          {price.id === plan.defaultPrice && (
                            <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300">Default</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell><div className="flex flex-wrap justify-end gap-1">
                        {(price.approved || price.canPublish) && <Button type="button" size="sm" variant="outline"
                          onClick={() => open(price.approved ? 'unpublishPrice' : 'publishPrice', plan, price)}>
                          {price.approved ? labels.unpublishPrice : labels.publishPrice}
                        </Button>}
                        {plan.active && price.id !== plan.defaultPrice && <>
                        {price.active && <Button type="button" size="sm" variant="outline" onClick={() => open('defaultPrice', plan, price)}><Star className="text-amber-700 dark:text-amber-300" aria-hidden="true" />Make default</Button>}
                        <RowAction label={`${price.active ? labels.archivePrice : labels.restorePrice} · ${price.id}`}
                          icon={price.active ? Archive : ArchiveRestore} tone={price.active ? 'archive' : 'restore'} onClick={() => open(price.active ? 'archivePrice' : 'restorePrice', plan, price)} />
                        </>}
                      </div></TableCell>
                    </TableRow>)}</TableBody>
                  </Table>
                </TableCell>
              </TableRow>}
            </Fragment>;
          })}
          {!ordered.length && <TableRow><TableCell colSpan={5} className="h-16 text-center text-muted-foreground">
            {search.trim() ? 'No Plans match this search.' : `No ${archived ? 'archived' : 'active'} Plans with recurring prices.`}
          </TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
    <Dialog open={!!draft} onOpenChange={value => { if (!value && !pending.current) setDraft(null); }}>
      {draft && <DialogContent className="max-h-[90dvh] gap-3 overflow-auto p-4 sm:max-w-lg" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle className="text-base">{labels[draft.action]}</DialogTitle>
          <DialogDescription className="text-xs">{draft.plan && draft.plan.name + ' · '}{draft.price && priceLabel(draft.price) + ' · '}Stripe Environment: {mode}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} onChange={() => { requestId.current = crypto.randomUUID(); }} className="space-y-3">
          <fieldset disabled={busy} className="admin-editor-panel space-y-3 [&_input]:mt-1 [&_input]:h-8 [&_input]:text-xs [&_label]:text-xs">
            {(draft.action === 'create' || draft.action === 'edit') && <>
              <label className="block text-sm">Plan name<Input name="name" required maxLength={250} defaultValue={draft.plan?.name} /></label>
              <label className="block text-sm">Description<Input name="description" maxLength={1000} defaultValue={draft.plan?.description} /></label>
            </>}
            {(draft.action === 'create' || draft.action === 'addPrice') && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-sm">Amount (USD)<Input name="amount" type="number" min="0" max="999999.99" step="0.01" required /></label>
              <label className="block text-sm">Billing interval<select name="interval" className="mt-1 block h-8 w-full rounded-md border bg-background px-2 text-xs">
                <option value="month">Monthly</option><option value="year">Yearly</option></select></label>
            </div>}
            {draft.action === 'publishPrice' && <p className="text-sm">Offer this price on Plans + Pricing in the selected Stripe environment.</p>}
            {draft.action === 'unpublishPrice' && <p className="text-sm">Remove this price from Plans + Pricing. Existing subscriptions continue.</p>}
            {draft.action === 'archive' && <p className="text-sm">This archives the entire Stripe Product for new purchases. Existing subscriptions continue.</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter className="border-t pt-3 [&_button]:h-8 [&_button]:text-xs">
              <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" variant={draft.action === 'archive' || draft.action === 'archivePrice' ? 'destructive' : 'success'}>{busy ? 'Saving…' : labels[draft.action]}</Button>
            </DialogFooter>
          </fieldset>
        </form>
      </DialogContent>}
    </Dialog>
  </div>;
}
