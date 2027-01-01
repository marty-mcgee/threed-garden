'use client'

import { useEffect, useState } from 'react'
import { BookOpen, Settings, Plus, RefreshCw, Search } from 'lucide-react'
import { AdminWorkspaceHeader, AdminWorkspaceLink } from '@/components/admin/layout/AdminWorkspaceHeader'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { catalog, label, rights, relationshipTypes, areas, transitions, type Resource, type Row, type Field } from '@/libraries/services/building-standards/catalog'

const guidance: Record<Resource, string> = {
  jurisdictions: 'Define a geographic area. Choose a parent to place it within a country, state or county.',
  authorities: 'Record the issuing organization and its official website. Review source evidence in Setup before adding proposed entries.',
  standards: 'Identify the publication and its issuer. Manage individual versions in Editions.',
  editions: 'Check the edition, publication date and usage rights before review. Publish the edition before reviewing its provisions.',
  provisions: 'Identify a section by its edition and locator. Leave the summary blank for link-only editions.',
  adoptions: 'Record the adopting authority, jurisdiction and legal instrument. Verify the dates and scope for this edition.',
  relationships: 'Link the Edition making a change to the Edition it affects. Cite the official document and section. Publish both Editions before review.',
}
const fieldLabel = (key: string) => label(key).replace(/\bid\b/gi, 'ID').replace(/\burl\b/gi, 'URL')

const api = '/api/building-standards/'
const control = 'rounded-md border bg-background px-2 h-7 text-xs focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11'
const small = 'h-7 text-xs [@media(pointer:coarse)]:min-h-11'
type Result = {
  records: Row[]
  total: number
}
type Editor = {
  action: string
  rows: Row[]
}
async function load(resource: Resource, params: URLSearchParams, signal: AbortSignal): Promise<Result> {
  const response = await fetch(api + resource + '?' + params, { signal })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error)
  return body
}
function Reference({ resource, name, initial, required }: {
  resource: Resource
  name: string
  initial: string
  required: boolean
}) {
  const [query, search] = useState('')
  const [value, choose] = useState(initial)
  const [items, setItems] = useState<Row[]>([])
  const [error, report] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      load(resource, new URLSearchParams({ query }), controller.signal).then(result => {
        setItems(result.records)
        report(result.total > 25 ? 'Showing 25 matches. Refine search or enter an ID.' : '')
      }).catch(() => {
        if (!controller.signal.aborted) report('Lookup unavailable.')
      })
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [resource,query])
  return <div className="space-y-1">
    <div className="flex gap-1">
      <Input className="w-24" name={name} type="number" min={1} required={required} aria-label={label(name)} value={value} onChange={event => choose(event.target.value)} />
      <Input aria-label={'Search ' + resource} placeholder={'Search ' + resource} value={query} onChange={event => search(event.target.value)} />
    </div>
    <select className={control + ' w-full'} aria-label={'Choose from ' + resource} value={items.some(row => String(row.id) === value) ? value : ''} onChange={event => choose(event.target.value)}>
      <option value="">Choose a match or enter an ID above</option>
      {items.map(row => <option key={row.id} value={row.id}>#{row.id} · {row[catalog[resource].fields[0].key]} {row.review_status} {row.revision && 'r' + row.revision}</option>)}
    </select>
    {error}
  </div>
}

function FieldInput({ field, row, bulk }: { field: Field, row?: Row, bulk: boolean }) {
  const [enabled, enable] = useState(!bulk)
  const { key, type, reference, optional } = field
  const initial = String(row?.[key] ?? (key === 'revision' ? 1 : ''))
  const props = {
    name: key,
    required: !optional,
    'aria-label': fieldLabel(key),
    defaultValue: initial,
  }
  return <div className="min-w-0 space-y-1 text-xs">
    <label className="flex items-center gap-2 font-medium">
      {bulk && <input type="checkbox" checked={enabled} onChange={event => enable(event.target.checked)} />}
      {fieldLabel(key)}{optional ? ' (optional)' : ''}
    </label>
    {enabled && (reference ? <Reference resource={reference} name={key} initial={initial} required={!optional} />
      : type === 'relationship' ? <select className={control + ' w-full'} {...props}>
        <option value="">Choose a relationship</option>
        {relationshipTypes.map(value => <option key={value} value={value}>{label(value)}</option>)}
      </select> : type === 'rights' ? <select className={control + ' w-full'} {...props}>
        {rights.map(value => <option key={value} value={value}>{label(value)}</option>)}
      </select> : type === 'textarea' ? <textarea className="min-h-20 w-full rounded border bg-background p-2" {...props} maxLength={5000} />
      : <Input {...props} type={type} min={type === 'number' ? 1 : undefined} maxLength={2048} />)}
  </div>
}
function display(value: Row[string]) {
  return typeof value === 'string' && /^https:\/\//i.test(value)
    ? <a className="underline underline-offset-2 [overflow-wrap:anywhere]" target="_blank" rel="noopener noreferrer" href={value}>{value}</a>
    : value ?? '—'
}
export default function CatalogWorkspace({ resource }: { resource: Resource }) {
  const { fields } = catalog[resource]
  const reviewed = fields.some(field => field.key === 'revision')
  const [page, go] = useState(1)
  const [size, resize] = useState(25)
  const [query, search] = useState('')
  const [area, setArea] = useState('')
  const [status, filter] = useState('')
  const [sort, order] = useState('id')
  const [direction, direct] = useState('asc')
  const [refresh, reload] = useState(0)
  const [result, setResult] = useState<Result>()
  const [selected, select] = useState<Row[]>([])
  const [editor, edit] = useState<Editor>()
  const [busy, saving] = useState(false)
  const [error, report] = useState('')
  const [notice, notify] = useState('')
  const [failure, fail] = useState('')
  const total = result?.total ?? 0
  const pages = Math.max(1,Math.ceil(total / size))
  const records = result?.records ?? []
  const editable = records.filter(row => !row.review_status || row.review_status === 'draft')
  useEffect(() => {
    const controller = new AbortController()
    select([])
    setResult(undefined)
    report('')
    const timer = setTimeout(() => {
      load(resource, new URLSearchParams({
        page: String(page),
        size: String(size),
        query,
        area,
        status,
        sort,
        direction,
      }), controller.signal).then(data => {
        if (controller.signal.aborted) return
        const last = Math.max(1,Math.ceil(data.total / size))
        if (page > last) go(last)
        else setResult(data)
      }).catch(error => {
        if (!controller.signal.aborted) report(error.message)
      })
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [resource,page,size,query,area,status,sort,direction,refresh])
  function open(action: string, rows: Row[] = []) {
    fail('')
    notify('')
    edit({
      action,
      rows,
    })
  }
  const action = editor?.action ?? ''
  const row = editor?.rows[0]
  const editing = ['create','update','bulk'].includes(action)
  async function submit(form: FormData) {
    if (!editor || busy) return
    const values = Object.fromEntries(fields.filter(field => form.has(field.key)).map(field => {
      const value = form.get(field.key)
      return [field.key, field.type === 'number' && value ? Number(value) : value]
    }))
    if (action === 'bulk' && !Object.keys(values).length) return fail('Select at least one field.')
    saving(true)
    fail('')
    try {
      const response = await fetch(api + resource, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          targets: editor.rows.length ? editor.rows.map(item => ({
            id: item.id,
            stamp: item.stamp,
          })) : undefined,
          values: editing ? values : undefined,
        }),
      })
      if (!response.ok) throw new Error((await response.json()).error)
      edit(undefined)
      notify('Catalog updated.')
      reload(value => value + 1)
    } catch (error) {
      fail(error instanceof Error ? error.message : 'Save failed.')
    } finally {
      saving(false)
    }
  }
  const primary = fields[0].key
  const columns = [
    primary,
    ...(reviewed ? ['review_status'] : []),
    'id',
    ...fields.slice(1).map(field => field.key),
    ...(resource === 'authorities' ? ['area', 'topic'] : []),
    ...(reviewed ? ['verified_on', 'reviewed_at'] : []),
  ]
  const details = columns.filter(key => key !== primary && key !== 'review_status')
  function sortButton(key: string) {
    return <button className="min-h-7 rounded px-1 hover:underline" onClick={() => {
      direct(sort === key && direction === 'asc' ? 'desc' : 'asc')
      order(key)
      go(1)
    }}>{fieldLabel(key)} {sort === key && (direction === 'asc' ? '↑' : '↓')}</button>
  }
  return <div className="flex h-full min-h-0 min-w-0 flex-col gap-2 overflow-auto [&_input[type=checkbox]]:size-4 [&_input[type=checkbox]]:accent-primary [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-ring">
    <AdminWorkspaceHeader icon={BookOpen} title={label(resource)} description="Building Standards · United States reference catalog" showModuleAlbums={false} className="shrink-0">
      <AdminWorkspaceLink href="/admin/building-standards/setup" icon={Settings}>Setup</AdminWorkspaceLink>
    </AdminWorkspaceHeader>
    <p className="text-xs leading-5 text-muted-foreground">{guidance[resource]}</p>
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="secondary" className="text-xs">{total}</Badge>
      <div className="relative w-full min-w-0 flex-auto sm:w-auto sm:min-w-48 sm:flex-1">
        <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-7 pl-7 text-xs" aria-label="Search records" placeholder={'Search ' + resource} maxLength={200} value={query} onChange={event => { search(event.target.value); go(1) }} />
      </div>
      {reviewed && <select className={control} aria-label="Review status" value={status} onChange={event => { filter(event.target.value); go(1) }}>
        <option value="">All statuses</option>
        {['draft','reviewed','published','withdrawn','superseded'].map(s => <option key={s} value={s}>{label(s)}</option>)}
      </select>}
      {resource === 'authorities' && <select className={control + ' max-w-full'} aria-label="Authority area" value={area} onChange={event => { setArea(event.target.value); go(1) }}>
        <option value="">All authority areas</option>
        {areas.map(path => <option key={path} value={path}>{path.split('/').map(part => part.length === 2 ? part.toUpperCase() : label(part.replaceAll('-', ' '))).join(' / ')}</option>)}
      </select>}
      <Button variant="success" size="sm" className={small} onClick={() => open('create')}><Plus />Add</Button>
      <Button variant="outline" size="sm" className={small} onClick={() => reload(value => value + 1)}><RefreshCw />Refresh</Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        {total ? (page-1)*size+1 : 0}–{Math.min(page*size,total)} of {total} · {selected.length} selected
        <Button variant="outline" size="sm" className={small} disabled={!selected.length} onClick={() => open('bulk',selected)}>Bulk Edit</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 [&_button]:min-h-7 [&_button]:rounded [&_button]:px-1 [&_button:disabled]:opacity-50 [&_button:enabled:hover]:bg-muted">
        <label>Per page <select className={control} value={size} onChange={event => { resize(Number(event.target.value)); go(1) }}>
          {[25,50,100,200].map(n => <option key={n}>{n}</option>)}
        </select></label>
        <button disabled={page <= 1} onClick={() => go(1)}>First</button>
        <button disabled={page <= 1} onClick={() => go(page-1)}>Previous</button>
        Page {page} of {pages}
        <button disabled={page >= pages} onClick={() => go(page+1)}>Next</button>
        <button disabled={page >= pages} onClick={() => go(pages)}>Last</button>
      </div>
    </div>
    {notice && <p role="status" className="text-xs">{notice}</p>}
    {error ? <p role="alert" className="rounded-md border border-destructive/50 p-3 text-sm">{error}</p> : !records.length ? <p role="status" className="rounded-lg border border-dashed bg-muted/20 p-6 text-center text-sm text-muted-foreground">{result ? 'No matching records.' : 'Loading…'}</p> :
      <div className="min-h-48 w-full min-w-0 flex-1 overflow-hidden rounded-md border [&>div]:h-full [&>div]:overflow-auto">
        <Table aria-label={label(resource)} className="text-xs">
          <TableHeader className="sticky top-0 z-10 bg-muted"><TableRow>
            <TableHead><input type="checkbox" aria-label="Select editable rows" disabled={!editable.length} checked={!!editable.length && selected.length === editable.length} onChange={event => select(event.target.checked ? editable : [])} /></TableHead>
            <TableHead aria-sort={sort === primary ? (direction === 'asc' ? 'ascending' : 'descending') : undefined}>
              {sortButton(primary)}
            </TableHead>
            {reviewed && <TableHead>Review status</TableHead>}
            <TableHead>Actions</TableHead>
            {details.map(key => <TableHead key={key} aria-sort={sort === key ? (direction === 'asc' ? 'ascending' : 'descending') : undefined}>
              {key === 'id' || fields.some(field => field.key === key) ? sortButton(key) : fieldLabel(key)}
            </TableHead>)}
          </TableRow></TableHeader>
          <TableBody>{records.map(item => <TableRow key={item.id} data-state={selected.includes(item) ? 'selected' : undefined}>
            <TableCell><input type="checkbox" aria-label={'Select ' + item.id} disabled={!editable.includes(item)} checked={selected.includes(item)} onChange={event => select(event.target.checked ? [...selected,item] : selected.filter(r => r !== item))} /></TableCell>
            <TableCell className="min-w-36 max-w-64 font-medium whitespace-normal [overflow-wrap:anywhere]">
              {resource === 'relationships'
                ? `Edition #${item.source_edition_id} ${item.relationship_type} Edition #${item.target_edition_id}`
                : item[primary]}
              <span className="block text-xs font-normal text-muted-foreground">#{item.id}</span>
            </TableCell>
            {reviewed && <TableCell><Badge variant={item.review_status === 'published' ? 'default' : 'secondary'}>
              {label(item.review_status ?? '')}
            </Badge></TableCell>}
            <TableCell>
              {['view', ...(editable.includes(item) ? ['update','delete'] : []), ...Object.keys(transitions[item.review_status ?? ''] ?? {})].map(key =>
                <Button key={key} aria-label={(key === 'update' ? 'Edit' : label(key)) + ' ' + item[primary]} variant="ghost" size="sm" className={small} onClick={() => open(key,[item])}>{key === 'update' ? 'Edit' : fieldLabel(key)}</Button>)}
            </TableCell>
            {details.map(key => <TableCell key={key} className="max-w-64 truncate">{display(item[key])}</TableCell>)}
          </TableRow>)}</TableBody>
        </Table>
      </div>}
    <Dialog open={!!editor} onOpenChange={value => { if (!value && !busy) edit(undefined) }}>
      <DialogContent className="max-h-[90dvh] grid-cols-1 overflow-auto sm:max-w-xl [&_input[type=checkbox]]:size-4 [&_input[type=checkbox]]:accent-primary">
        <DialogHeader>
          <DialogTitle>{action === 'bulk' ? 'Bulk Edit' : label(action)} · {label(resource)}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{action === 'bulk' ? 'Only checked fields will change. Blank optional values clear the field. IDs ' + editor?.rows.map(r => r.id).join(', ')
            : row ? 'Record #' + row.id + ' · ' + row[fields[0].key] : 'Complete the required fields. Use HTTPS for official sources.'}</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); void submit(new FormData(event.currentTarget)) }}>
          {resource === 'relationships' && action !== 'bulk' && <div className="space-y-1 rounded-lg border bg-muted/40 p-3 text-sm">
            {editing ? <>
              <p className="font-medium">Which Edition changes the other?</p>
              <p>Choose the new instrument as the source and the affected Edition as the target. Cite the page or section in the evidence locator. Leave the effective date blank if unconfirmed.</p>
            </> : row && <p className="font-medium">Edition #{row.source_edition_id} {row.relationship_type} Edition #{row.target_edition_id}</p>}
          </div>}
          {editing ? fields.filter(field => action !== 'bulk' || field.bulk).map(field => <FieldInput key={field.key} field={field} bulk={action === 'bulk'} row={action === 'bulk' ? undefined : row} />)
            : row && <dl className="divide-y rounded-md border px-3 text-sm">{columns.map(key => <div key={key} className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr]"><dt className="font-medium text-muted-foreground">{fieldLabel(key)}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{display(row[key])}</dd></div>)}</dl>}
          {action === 'review' && <label className="text-sm"><input type="checkbox" required /> I verified the official source, scope and usage rights today.</label>}
          {action === 'publish' && <p>Publish this reviewed revision? Its content will be locked.</p>}
          {action === 'delete' && <p>Permanently delete this record?</p>}
          {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => edit(undefined)}>{action === 'view' ? 'Close' : 'Cancel'}</Button>
            {action !== 'view' && <Button type="submit" disabled={busy} variant={action === 'delete' ? 'destructive' : 'success'}>{busy ? 'Saving…' : editing ? 'Save' : label(action)}</Button>}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </div>
}
