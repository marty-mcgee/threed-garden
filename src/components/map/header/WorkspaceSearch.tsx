'use client';

import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { readPublicLearnPage } from '@/components/learn/learn-public-data';
import { usePublicLearn } from '@/components/learn/use-public-learn';
import { PROJECT_STARTS } from '@/libraries/services/project/project-templates';

type Entry = {
  label: string;
  run: () => void;
};

type SearchProps = {
  initialPurpose?: string | null;
  showChecklist?: boolean;
  disabled: boolean;
  projectId: string;
  onProject?: (id: string) => void;
  entries: () => Entry[];
};

export function WorkspaceSearch(props: SearchProps) {
  const [open, setOpen] = useState(false);
  const [checklist, setChecklist] = useState(false);
  const [purpose, setPurpose] = useState('');
  const [completed, setCompleted] = useState<number[]>([]);
  const start = PROJECT_STARTS.find(item => item.name === (purpose || props.initialPurpose)) ?? PROJECT_STARTS[0];
  const steps = [
    start.sampleBrief,
    start.view ? start.firstStep : 'Open Project setup and review the Modules you want for this Project.',
    'Choose Save Project and wait for confirmation. If saving fails, keep the workspace open and retry.',
    'Confirm the saved Project name so you can find it on the Dashboard. Reopen it there to check your work.',
  ];
  const previous = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (props.disabled) setOpen(false);
    if (props.disabled || open) return;
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.shiftKey ||
        !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      const target = document.activeElement;
      if (target instanceof HTMLElement && (target.isContentEditable ||
        target.closest('input,textarea,select,[role="textbox"],[role="combobox"]'))) return;
      if (document.querySelector('dialog[open],[role="dialog"],[role="alertdialog"],[role="menu"]')) return;
      event.preventDefault();
      previous.current = target instanceof HTMLElement && target !== document.body ? target : null;
      setChecklist(false);
      setOpen(true);
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [props.disabled, open]);

  return <Dialog open={open && !props.disabled} onOpenChange={next => {
      if (next) setChecklist(false);
      setOpen(next);
    }}>
    <DialogTrigger asChild>
      <button type="button" aria-label="Search workspace" aria-keyshortcuts="Control+k Meta+k"
        title="Search workspace (Ctrl+K or ⌘K)" disabled={props.disabled}
        className="grid size-9 place-items-center rounded-md hover:bg-muted disabled:opacity-50 pointer-coarse:size-11">
        <Search aria-hidden="true" className="size-4" />
      </button>
    </DialogTrigger>
    <DialogContent layerClassName="z-[1200]" className="max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}
      onCloseAutoFocus={event => {
        const target = previous.current;
        previous.current = null;
        if (target?.isConnected) {
          event.preventDefault();
          target.focus();
        }
      }}>
      <DialogTitle>{checklist ? 'First Project checklist' : 'Search workspace'}</DialogTitle>
      {open && !props.disabled && (checklist && props.showChecklist ? <div className="grid min-w-0 gap-3 text-sm">
        <label>Starting point
          <select className="block h-11 w-full rounded border bg-background px-2" value={start.name}
            onChange={event => {
              setPurpose(event.target.value);
              setCompleted([]);
            }}>
            {PROJECT_STARTS.map(item => <option key={item.name}>{item.name}</option>)}
          </select>
        </label>
        <p>Use the example or your own idea. Check off each step yourself. Progress lasts while this Project stays open.</p>
        <p role="status">{completed.length} of {steps.length} complete</p>
        {steps.map((step, index) => <label key={step} className="flex min-h-11 items-start gap-3">
          <input type="checkbox" className="mt-1 size-5 shrink-0" checked={completed.includes(index)}
            onChange={() => setCompleted(current => current.includes(index)
              ? current.filter(value => value !== index)
              : [...current, index])} />
          {step}
        </label>)}
        <div className="flex flex-wrap justify-between gap-2">
          <button type="button" className="min-h-11 underline" onClick={() => setCompleted([])}>Restart checklist</button>
          <button type="button" className="min-h-11 rounded border px-3" onClick={() => setOpen(false)}>Return to Project</button>
        </div>
      </div> : <Results {...props} close={() => setOpen(false)} />)}
      {props.showChecklist && <button type="button" className="min-h-11 justify-self-start text-sm underline"
        onClick={() => setChecklist(!checklist)}>{checklist ? 'Back to search' : 'First Project checklist'}</button>}
    </DialogContent>
  </Dialog>;
}

function Results({ projectId, onProject, entries, close }: SearchProps & { close: () => void }) {
  const [learn, setLearn] = useState(false);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
  const [before, setBefore] = useState<number | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('loading');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const enabled = Boolean(onProject) && !learn;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setStatus('loading');
    void fetch('/api/map/projects?fields=names' + (before ? '&before=' + before : ''), {
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      const data = await response.json();
      if (!response.ok || !Array.isArray(data?.projects) || data.projects.length > 100) throw new Error();
      let previous = before ?? Infinity;
      const rows = data.projects.map((row: { id: number; name: string }) => {
        if (!Number.isSafeInteger(row.id) || row.id <= 0 || row.id >= previous || typeof row.name !== 'string') throw new Error();
        previous = row.id;
        return {
          id: row.id,
          name: row.name,
        };
      });
      if (data.next !== null && (!rows.length || data.next !== previous)) throw new Error();
      if (controller.signal.aborted) return;
      setProjects(current => before ? [...current, ...rows] : rows);
      setNext(data.next);
      setStatus('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('failed');
    });
    return () => controller.abort();
  }, [enabled, before, attempt]);
  useEffect(() => {
    if (!learn) return;
    const timer = window.setTimeout(() => setSearch(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [learn, query]);
  const guides = usePublicLearn(learn && search === query.trim()
    ? '/api/learn/public/guides?limit=20&offset=' + offset + '&search=' + encodeURIComponent(search)
    : null, readPublicLearnPage);
  function refreshProjects() {
    setProjects([]);
    setBefore(null);
    setNext(null);
    setAttempt(value => value + 1);
  }
  useEffect(() => {
    function refresh() {
      if (learn) guides.retry();
      else if (enabled) refreshProjects();
    }
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [learn, enabled, guides.retry]);
  const results = learn ? (guides.data?.data ?? []).map(guide => ({
    label: guide.title + ' ↗',
    run: () => window.open('/learn/guides/' + guide.slug, '_blank', 'noopener,noreferrer'),
  })) : [
    ...entries(),
    ...(onProject ? projects.filter(project => String(project.id) !== projectId).map(project => ({
      label: 'Project · ' + project.name,
      run: () => onProject(String(project.id)),
    })) : []),
  ].filter(entry => entry.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));

  return <div className="grid min-w-0 gap-2" onKeyDown={event => {
    if (event.nativeEvent.isComposing) return;
    const buttons = Array.from(list.current?.querySelectorAll('button') ?? []);
    if (event.target === input.current && event.key === 'Enter') {
      event.preventDefault();
      buttons[0]?.click();
    }
    if (!buttons.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const next = event.key === 'ArrowDown' ? index + 1 : index <= 0 ? buttons.length - 1 : index - 1;
    buttons[next % buttons.length].focus();
  }}>
    <input ref={input} type="search" maxLength={200} value={query}
      aria-label={learn ? 'Search Learn Guides' : enabled ? 'Search commands, Projects and assets' : 'Search commands'}
      placeholder={learn ? 'Search Learn Guides' : enabled ? 'Commands, Projects and assets' : 'Search commands'}
      className="h-11 min-w-0 rounded border bg-background px-3"
      onChange={event => {
        setQuery(event.target.value);
        setOffset(0);
      }} />
    <button type="button" className="justify-self-start text-sm underline" onClick={() => {
      setQuery('');
      setSearch('');
      setOffset(0);
      setLearn(!learn);
      refreshProjects();
      input.current?.focus();
    }}>{learn ? 'Back to workspace' : 'Search Learn Guides'}</button>
    {enabled && status === 'loading' && <p role="status">Loading Projects…</p>}
    {enabled && status === 'failed' && <button type="button" className="min-h-11 underline"
      onClick={() => {
        setAttempt(value => value + 1);
        input.current?.focus();
      }}>Projects unavailable · Retry</button>}
    {learn && <p className="text-xs">Guides open in a new tab.</p>}
    <div ref={list} className="max-h-[45dvh] overflow-auto">
      {results.map((entry, index) => <button type="button" key={index + entry.label}
        className="block min-h-11 w-full break-words rounded px-3 text-left hover:bg-muted focus:bg-muted focus:outline-offset-[-2px]"
        onClick={() => {
          close();
          entry.run();
        }}>{entry.label}</button>)}
      {!results.length && (!enabled || status === 'ready') && <p role="status">{learn && !guides.data
        ? guides.status === 'error' || guides.status === 'missing' ? 'Guides unavailable' : 'Searching…'
        : enabled && next ? 'No matches in loaded results' : 'No matches'}</p>}
    </div>
    {enabled && status === 'ready' && next !== null && <button type="button" className="min-h-11 underline"
      onClick={() => {
        setBefore(next);
        input.current?.focus();
      }}>Search more Projects</button>}
    {learn && guides.data && <div className="flex justify-between">
      {offset > 0 && <button type="button" onClick={() => setOffset(offset - 20)}>Previous Guides</button>}
      {offset + 20 < guides.data.pagination.total && <button type="button" onClick={() => setOffset(offset + 20)}>More Guides</button>}
    </div>}
  </div>;
}
