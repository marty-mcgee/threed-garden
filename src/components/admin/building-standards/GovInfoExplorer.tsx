'use client'

import { useState } from 'react'
import { ExternalLink, FileText, Landmark, Library, Search, Settings } from 'lucide-react'
import Link from 'next/link'
import { reviewSignals } from '@/libraries/services/building-standards/govinfo-history'
import { federalIssuer, ruleIdentity } from '@/libraries/services/building-standards/govinfo-review'
import { explore, importRule } from '@/app/admin/building-standards/govinfo/actions'
import { AdminWorkspaceHeader, AdminWorkspaceLink } from '@/components/admin/layout/AdminWorkspaceHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type Response = Awaited<ReturnType<typeof explore>>
type Results = Extract<Response, { status: 'results' }>
type Entry = Results['entries'][number]
type Preview = Extract<Response, { status: 'preview' }>
type SearchPage = {
  phrase: string
  cursors: string[]
  results: Results
}
type HistorySearch = {
  origin: SearchPage
  source: Entry
}

function message(response: Exclude<Response, Results | Preview>) {
  if (response.status === 'denied') return 'Sign in with an active Super Admin account.'
  if (response.reason === 'rate-limited') return 'GovInfo request limit reached. Try again later.'
  if (response.reason === 'timeout') return 'GovInfo took too long to respond. Try again.'
  return 'GovInfo could not supply verified metadata. Check the official source directly.'
}

const small = 'h-7 text-xs [@media(pointer:coarse)]:min-h-11'

export default function GovInfoExplorer({ demo }: { demo: boolean }) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState<SearchPage>()
  const [related, setRelated] = useState<HistorySearch>()
  const [searching, setSearching] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, select] = useState<Entry>()
  const [preview, setPreview] = useState<Preview>()
  const [reviewing, setReviewing] = useState(false)
  const [confirmed, confirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<{ standardId: number, editionId: number }>()
  const [importError, setImportError] = useState('')
  const [detailError, setDetailError] = useState('')

  async function search(phrase: string, cursors = ['*'], history?: HistorySearch) {
    if (busy) return
    if (!/^[\p{L}\p{N}][\p{L}\p{N} .,'&/-]{1,99}$/u.test(phrase)) {
      setError('Enter a phrase of 2–100 characters starting with a letter or number. Omit quotes and search operators.')
      return
    }
    setError('')
    setSearching(true)
    setBusy(true)
    try {
      const response = await explore({
        action: 'search',
        phrase,
        cursor: cursors[cursors.length - 1],
      })
      if (response.status === 'results') {
        setPage({
          phrase,
          cursors,
          results: response,
        })
        setRelated(history)
        if (history) setQuery(phrase)
      }
      else if (response.status !== 'preview') setError(message(response))
    } catch {
      setError('Search unavailable. Try again.')
    } finally {
      setSearching(false)
      setBusy(false)
    }
  }

  async function inspect(entry: Entry) {
    if (busy) return
    setReviewing(false)
    confirm(false)
    setSaved(undefined)
    setImportError('')
    select(entry)
    setPreview(undefined)
    setDetailError('')
    setBusy(true)
    try {
      const response = await explore({
        action: 'preview',
        date: entry.date,
        id: entry.id,
      })
      if (response.status === 'preview') setPreview(response)
      else if (response.status !== 'results') setDetailError(message(response))
    } catch {
      setDetailError('Preview unavailable. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const citation = preview?.citation
  const issuer = citation && federalIssuer(citation.issuer)
  const identity = citation?.documentId && citation.documentClass === 'RULE' && issuer
    ? ruleIdentity(citation.documentId) : undefined

  async function save() {
    if (!citation?.documentId || !identity || !confirmed || saving || saved) return
    setSaving(true)
    setImportError('')
    try {
      const response = await importRule({
        confirmed,
        documentId: citation.documentId,
        issuedOn: citation.issuedOn,
        title: citation.title,
        issuer: citation.issuer,
        sourceUrl: citation.sourceUrl,
      })
      if ('error' in response) setImportError(response.error)
      else setSaved(response)
    } catch {
      setImportError('Import could not be confirmed. Check Editions before retrying.')
    } finally {
      setSaving(false)
    }
  }
  const next = page?.results.next
  return <div className="flex h-full min-h-0 min-w-0 flex-col gap-2 overflow-auto">
    <AdminWorkspaceHeader title="GovInfo Explorer" icon={Library} description="Search federal references and review draft imports" showModuleAlbums={false} className="shrink-0">
      <Badge variant="secondary">Federal Register</Badge>
      <AdminWorkspaceLink href="/admin/building-standards/setup" icon={Settings}>Setup</AdminWorkspaceLink>
    </AdminWorkspaceHeader>
    <div className="rounded-lg border bg-card p-4 text-sm">
      <h2 className="font-semibold">Search the Federal Register</h2>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">GovInfo receives your search phrase. Use public terms only. Leave out addresses and private Project details. {demo && 'The shared demo key has limited requests.'}</p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => {
        event.preventDefault()
        void search(query.trim())
      }}>
        <div className="relative min-w-36 flex-1">
          <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Federal Register phrase" className="h-7 pl-7 text-xs [@media(pointer:coarse)]:min-h-11" placeholder="Manufactured home construction" value={query} maxLength={100} onChange={event => setQuery(event.target.value)} />
        </div>
        <Button className={small} size="sm" type="submit" disabled={busy || !query.trim()}>Search</Button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1">
        {['Manufactured home construction', 'Building energy efficiency', 'Floodplain management'].map(example =>
          <Button key={example} type="button" variant="outline" size="sm" className={small} disabled={busy} onClick={() => setQuery(example)}>{example}</Button>)}
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-xs">
      {searching ? 'Contacting GovInfo…' : page
        ? <span className="break-all">{page.results.entries.length} shown on this page · {page.results.total} GovInfo matches for “{page.phrase}” · Newest first</span>
        : 'Choose an example or enter a phrase, then select Search.'}
      {page && <div className="flex items-center gap-2">
        <Button className={small} variant="outline" disabled={busy || page.cursors.length === 1} onClick={() => search(page.phrase, page.cursors.slice(0,-1), related)}>Previous</Button>
        Page {page.cursors.length}
        <Button className={small} variant="outline" disabled={busy || !next || page.cursors.length * 10 >= page.results.total} onClick={() => next && search(page.phrase, [...page.cursors,next], related)}>Next</Button>
      </div>}
    </div>
    {page && <div key={page.phrase + ':' + page.cursors.length} className="min-h-48 flex-1 space-y-2 overflow-y-auto pr-1">
      {related && <section className="space-y-2 rounded-lg border bg-muted p-3 text-sm">
        <h2 className="font-semibold">Publication history for FR Doc. {related.source.id} · RIN {page.phrase}</h2>
        <p>Possible connections only. Flags reflect title wording. Check each official document for amendments and effective dates.</p>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => {
          setPage(related.origin)
          setQuery(related.origin.phrase)
          setRelated(undefined)
          setError('')
        }}>Back to Results</Button>
      </section>}
      {page.results.omitted > 0 && <p className="text-xs">{page.results.omitted} {page.results.omitted === 1 ? 'entry omitted' : 'entries omitted'} on this page because document metadata could not be verified.</p>}
      {!page.results.total && <p className="p-6 text-center text-sm">No matches. Try a shorter phrase.</p>}
      {page.results.entries.map(entry => <article key={entry.date + entry.id} className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
        <div className="min-w-44 flex-1 text-sm [overflow-wrap:anywhere]">
          <p className="text-xs text-muted-foreground">{entry.date} · FR Doc. {entry.id}</p>
          <h3 className="mt-1 font-medium">{entry.title}</h3>
          {related && <div className="mt-2 flex flex-wrap gap-1">
            <Badge variant="outline">{entry.id === related.source.id ? 'Starting document'
              : entry.date > related.source.date ? 'Published later'
              : entry.date < related.source.date ? 'Published earlier' : 'Same publication date'}</Badge>
            {reviewSignals(entry.title).map(signal => <Badge key={signal} variant="secondary">{signal}</Badge>)}
          </div>}
        </div>
        <Button variant="success" size="sm" className={small} disabled={busy} aria-label={'Preview ' + entry.id} onClick={() => inspect(entry)}>Preview</Button>
      </article>)}
    </div>}
    <p className="text-xs text-muted-foreground">A keyword match does not establish legal applicability. Publication and effective dates can differ. Only confirmed imports create records.</p>
    <Dialog open={!!selected} onOpenChange={open => { if (!open && !saving) select(undefined) }}>
      <DialogContent className="max-h-[90dvh] grid-cols-1 gap-3 overflow-y-auto bg-card p-4 [overflow-wrap:anywhere] sm:max-w-xl dark:bg-card">
        <DialogHeader className="gap-2 border-b pb-3 pr-7 text-left">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
            <FileText className="size-4" aria-hidden="true" />
            Federal Register
            {citation && <Badge variant="secondary">{citation.documentClass}</Badge>}
          </div>
          <DialogTitle className="text-lg leading-snug">{citation?.title ?? selected?.title}</DialogTitle>
          <DialogDescription className="text-xs">FR Doc. {selected?.id} &middot; Published {selected?.date}</DialogDescription>
        </DialogHeader>
        {busy && <p role="status">Loading citation&hellip;</p>}
        {detailError && <p role="alert">{detailError}</p>}
        {citation && !reviewing && !saved && <dl className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/40 p-3 text-sm [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:text-muted-foreground">
          <div className="col-span-2">
            <dt className="flex items-center gap-1"><Landmark className="size-4" aria-hidden="true" /> Issuing agency</dt>
            <dd className="font-medium">{issuer?.name ?? citation.issuer}</dd>
          </div>
          <div><dt>Issue</dt><dd>{citation.packageId}</dd></div>
          <div><dt>Regulation ID (RIN)</dt><dd>{citation.rin ?? 'Unavailable'}</dd></div>
        </dl>}
        {selected && <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <a className="inline-flex items-center gap-1 font-medium underline underline-offset-4" target="_blank" rel="noreferrer"
            href={citation?.sourceUrl ?? 'https://www.govinfo.gov/app/details/FR-' + selected.date + '/' + selected.id}>
            Open on GovInfo <ExternalLink className="size-3.5" />
          </a>
          {citation && <span className="text-muted-foreground">Retrieved {citation.retrievedAt.slice(0, 16).replace('T', ' ')} UTC</span>}
        </div>}
        {identity && !saved && !reviewing && <p className="border-t pt-3 text-sm">Check the official document, then review the proposed Standard and draft Edition. Nothing is saved during review.</p>}
        {identity && !saved && !reviewing && <Button variant="success" onClick={() => setReviewing(true)}>Review Import</Button>}
        {citation?.rin && selected && page && !related && !reviewing && !saved && <Button variant="outline" className="border-emerald-700 text-emerald-800 hover:text-emerald-900 dark:border-emerald-500 dark:text-emerald-300 dark:hover:text-emerald-200" disabled={busy || saving} onClick={() => {
          if (!citation.rin) return
          select(undefined)
          void search(citation.rin, ['*'], {
            origin: page,
            source: selected,
          })
        }}>Find Related Documents</Button>}
        {citation && !identity && <p className="rounded-md bg-muted p-3 text-sm">
          Preview only. {citation.documentClass !== 'RULE'
            ? 'Only documents classified as RULE are eligible.'
            : 'The issuing agency has no exact match in the federal directory.'}
        </p>}
        {identity && reviewing && !saved && <section className="space-y-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <h3 className="font-semibold">Review Catalog Import</h3>
          <p>Create one Standard for {issuer?.name} using the title above and one link-only draft Edition. Only citation details will be saved. Nothing will be published.</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs [overflow-wrap:anywhere] [&_dt]:text-muted-foreground">
            <dt>Standard key</dt><dd>{identity.standardKey}</dd>
            <dt>Kind</dt><dd>{identity.kind}</dd>
            <dt>Edition</dt><dd>{identity.editionLabel}</dd>
            <dt>Published</dt><dd>{citation?.issuedOn}</dd>
            <dt>Source</dt><dd>{citation?.sourceUrl}</dd>
          </dl>
          <label className="flex items-start gap-2 border-t pt-3">
            <input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" disabled={saving} checked={confirmed} onChange={event => confirm(event.target.checked)} />
            I checked the official document, issuer and relevance to building standards.
          </label>
          {importError && <p role="alert" className="text-destructive">{importError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={saving} onClick={() => { setReviewing(false); confirm(false); setImportError('') }}>Back</Button>
            <Button variant="success" disabled={saving || !confirmed} onClick={save}>{saving ? 'Checking GovInfo…' : 'Import Draft'}</Button>
          </div>
        </section>}
        {saved && <div role="status" className="space-y-2 rounded-lg border border-emerald-600/40 bg-emerald-500/10 p-3 text-sm">
          <p>Created Standard #{saved.standardId} and draft Edition #{saved.editionId}. Nothing was published.</p>
          <Link className="underline" href="/admin/building-standards/editions">Open Editions</Link>
        </div>}
      </DialogContent>
    </Dialog>
  </div>
}
