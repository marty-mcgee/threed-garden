'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, CreditCard, Pencil, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { BillingWorkspaceHeader } from '@/components/admin/billing/BillingWorkspaceHeader';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { BillingActionsMenu } from '@/components/admin/billing/BillingActionsMenu';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { AccountSelection, BillingListQuery, PaidAccount } from '@/libraries/services/billing/admin-contract';
import { BillingDialog, type BillingDraft } from './BillingDialog';
import { StripeCustomerAction } from './StripeCustomerAction';

type Props = {
  query: BillingListQuery;
  rows: PaidAccount[];
  total: number;
  pages: number;
  stripeLiveMode: boolean;
  stripeScope: { accountId: string; liveMode: boolean } | null;
};
const base = '/admin/billing';

export function BillingWorkspace({ query, rows, total, pages, stripeLiveMode, stripeScope }: Props) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [selected, setSelected] = useState<AccountSelection[]>([]);
  const [draft, setDraft] = useState<BillingDraft | null>(null);
  const [notice, setNotice] = useState('');
  const [savingMode, setSavingMode] = useState(false);
  const [modeError, setModeError] = useState('');
  async function changeStripeMode(liveMode: boolean) {
    setModeError('');
    setSavingMode(true);
    try {
      const response = await fetch('/api/admin/billing/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ liveMode }),
      });
      if (!response.ok) throw Error((await response.json()).error || 'Unable to save the Stripe mode.');
    } catch (error) {
      setModeError(error instanceof Error ? error.message : 'Unable to save the Stripe mode.');
    } finally {
      refresh();
      setSavingMode(false);
    }
  }
  const chosen = rows.filter(row => selected.some(account => row.id === account.id && row.userId === account.userId));
  function refresh() {
    setSelected([]);
    startRefresh(() => router.refresh());
  }
  function href(page: number, sort = query.sort, direction = query.direction) {
    return base + '?' + new URLSearchParams({
      search: query.search, sort, direction, size: String(query.size), page: String(page),
    });
  }
  function pageButton(label: string, page: number, disabled: boolean) {
    return disabled
      ? <Button size="sm" variant="outline" className="h-7 text-xs" disabled>{label}</Button>
      : <Button asChild size="sm" variant="outline" className="h-7 text-xs"><Link href={href(page)}>{label}</Link></Button>;
  }
  function heading(label: string, key: BillingListQuery['sort']) {
    const active = query.sort === key;
    const SortIcon = active ? (query.direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
    return <TableHead aria-sort={active ? query.direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
      <Link className="inline-flex items-center gap-1 hover:underline" href={href(1, key, active && query.direction === 'asc' ? 'desc' : 'asc')}>
        {label}<SortIcon aria-hidden="true" className="size-3 text-muted-foreground" />
      </Link>
    </TableHead>;
  }
  function open(mode: BillingDraft['mode'], records: PaidAccount[]) {
    setNotice('');
    setDraft({ mode, records });
  }
  return <div className="flex h-full min-h-0 min-w-0 flex-col gap-2">
    <BillingWorkspaceHeader title="Billing" description="Manage User-owned Paid Accounts" icon={CreditCard}
      count={total} addLabel="Add Paid Account" onAdd={() => open('create', [])} onRefresh={refresh} disabled={refreshing}>
      <form id="billing-search" action={base} method="get" role="search" className="relative min-w-0 w-full flex-auto sm:w-auto sm:min-w-48 sm:flex-1">
        <button type="submit" aria-label="Apply account search" title="Apply search"
          className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">
          <Search aria-hidden="true" className="size-3.5" />
        </button>
        <Input name="search" aria-label="Search Paid Accounts" placeholder="Account ID, owner name or email"
          defaultValue={query.search} maxLength={100} className="pl-7 pr-7 h-7 text-xs" />
        {query.search && <Link href={base} aria-label="Clear search" title="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2"><X className="size-3.5" /></Link>}
        <input type="hidden" name="sort" value={query.sort} /><input type="hidden" name="direction" value={query.direction} />
      </form>
      <section aria-label="Billing settings" className="flex min-h-9 max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-2 py-px text-xs">
        <h2 className="inline-flex items-center gap-1.5 font-semibold"><SlidersHorizontal className="size-3.5" aria-hidden="true" />Billing settings</h2>
        <ModelFieldHelp label="Paid Accounts">Each User can own one Paid Account.</ModelFieldHelp>
        <label className="flex items-center gap-2">
          <span>Stripe Environment: <strong id="stripe-environment-value" className={stripeLiveMode
            ? 'text-green-700 dark:text-green-400'
            : 'text-orange-700 dark:text-orange-400'}>{stripeLiveMode ? 'Live' : 'Test'}</strong></span>
          <Switch aria-label="Stripe Environment" aria-describedby="stripe-environment-value" checked={stripeLiveMode}
            onCheckedChange={changeStripeMode} disabled={savingMode || refreshing}
            className="data-[state=checked]:bg-green-700 data-[state=unchecked]:bg-orange-700 dark:data-[state=checked]:bg-green-400 dark:data-[state=unchecked]:bg-orange-400" />
        </label>
      </section>
    </BillingWorkspaceHeader>
    {modeError && <p role="alert" className="text-xs text-destructive">{modeError}</p>}
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span>{total ? (query.page - 1) * query.size + 1 : 0}–{(query.page - 1) * query.size + rows.length} of {total} Paid Accounts</span>
        <span aria-hidden="true">|</span><span>{chosen.length} selected</span>
        <Button size="sm" variant="outline" className="h-7 text-xs" disabled={refreshing || chosen.length !== 1} onClick={() => open('edit', chosen)}>
          <Pencil className="mr-1 size-3" />Edit selected
        </Button>
        <Button size="sm" variant="outline" className="h-7 text-xs" disabled={refreshing || !chosen.length} onClick={() => open('delete', chosen)}>Delete selected ({chosen.length})</Button>
        <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!chosen.length} onClick={() => setSelected([])}>Clear selection</Button>
      </div>
      <nav aria-label="Paid Account pages" className="flex flex-wrap items-center gap-2">
        <label>Per page <select aria-label="Paid Accounts per page" form="billing-search" name="size" defaultValue={query.size}
          className="rounded border bg-background p-1 text-xs" onChange={event => event.currentTarget.form?.requestSubmit()}>
          {[10, 25, 50].map(size => <option key={size}>{size}</option>)}
        </select></label>
        {pageButton('First', 1, query.page <= 1)}
        {pageButton('Previous', query.page - 1, query.page <= 1)}
        <span>Page {query.page} of {pages}</span>
        {pageButton('Next', query.page + 1, query.page >= pages)}
        {pageButton('Last', pages, query.page >= pages)}
      </nav>
    </div>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <div className="min-w-0 rounded-md border [&_[data-slot=table-container]]:max-h-[70dvh] [&_[data-slot=table-container]]:overflow-auto">
      <Table className="text-xs [&_td]:py-1 [&_th]:h-8"><TableHeader className="sticky top-0 z-10 bg-background"><TableRow>
        <TableHead className="w-8"><input type="checkbox" ref={input => { if (input) input.indeterminate = chosen.length > 0 && chosen.length < rows.length; }} aria-label="Select all Paid Accounts on this page" checked={rows.length > 0 && chosen.length === rows.length}
          disabled={!rows.length || refreshing} onChange={e => setSelected(e.target.checked ? rows : [])} /></TableHead>
        {heading('Paid Account ID','id')}{heading('Owner','name')}{heading('Owner email','email')}
        <TableHead>Stripe Customer{stripeScope && (stripeScope.liveMode ? ' · Live' : ' · Test')}</TableHead><TableHead className="w-16 text-right">Actions</TableHead>
      </TableRow></TableHeader><TableBody>{rows.map(row => <TableRow key={row.id} data-state={chosen.includes(row) ? 'selected' : undefined}>
        <TableCell><input type="checkbox" aria-label={`Select Paid Account #${row.id}`} checked={chosen.includes(row)} disabled={refreshing}
          onChange={e => setSelected(e.target.checked ? [...chosen, row] : chosen.filter(account => account.id !== row.id))} /></TableCell>
        <TableCell className="font-mono text-muted-foreground">#{row.id}</TableCell><TableCell><Link className="text-sm font-medium hover:underline" href={'/admin/users/' + encodeURIComponent(row.userId)}>{row.name || row.email}</Link></TableCell>
        <TableCell>{row.email}</TableCell>
        <TableCell>{stripeScope
          ? <StripeCustomerAction key={[row.id, row.userId, stripeScope.accountId, stripeScope.liveMode].join('/')} row={row} scope={stripeScope} disabled={savingMode || refreshing} onSaved={refresh} />
          : 'Stripe is not configured'}</TableCell>
        <TableCell className="text-right">
          <BillingActionsMenu label={`Actions for Paid Account #${row.id}`} disabled={refreshing}>
            <DropdownMenuItem onSelect={() => open('edit', [row])}><Pencil />Edit Paid Account</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => open('delete', [row])}><Trash2 />Delete Paid Account</DropdownMenuItem>
          </BillingActionsMenu>
        </TableCell></TableRow>)}
        {!rows.length && <TableRow><TableCell colSpan={6} className="h-16 text-center text-muted-foreground">{query.search ? 'No Paid Accounts match this search.' : 'No Paid Accounts yet.'}</TableCell></TableRow>}
      </TableBody></Table>
    </div>
    {draft && <BillingDialog draft={draft} onClose={() => setDraft(null)} onSaved={message => {
      setDraft(null); setNotice(message); refresh();
    }} />}
  </div>;
}
