'use client'

import { lazy, Suspense, useRef, useState } from 'react'
import { researchHistoryUrl, useResearchNavigation } from '../building-standards/useResearchNavigation'
import { BookOpen, ChevronDown, ChevronUp, Library, Ruler } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

const Research = lazy(() => import('./SceneResearch'))

export function BuildingStandardsMenu({ projectId, disabled, onOpen }: {
  projectId: number
  disabled: boolean
  onOpen: () => void
}) {
  const [menu, setMenu] = useState(false)
  const [view, setView] = useState<'research' | 'inspection' | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const blocked = useRef(false)
  const access = useResearchNavigation(true, projectId)
  // Keep an open dialog mounted so a failed save never discards the draft.
  if (access === 'none' && !view) return null
  function close() {
    if (!blocked.current) setView(null)
  }
  return <>
    <DropdownMenu modal={false} open={menu} onOpenChange={open => {
      if (open) onOpen()
      setMenu(open)
    }}>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} type="button" size="sm" disabled={disabled} aria-label="Building Standards"
          title="Building Standards" className="h-7 gap-1 px-2 text-xs" variant={menu ? 'secondary' : 'outline'}>
          <BookOpen className="size-3.5" aria-hidden />
          <span className="hidden xl:inline">Building Standards</span>
          {menu ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={event => { if (view) event.preventDefault() }}
        className="threed-workspace-panel threed-toolbar-dropdown-surface z-[2000] w-56 space-y-0.5 rounded-lg border-foreground/10 p-1.5 text-foreground shadow-xl backdrop-blur-sm">
        {access === 'read' && <>
          <DropdownMenuItem asChild className="threed-toolbar-menu-item">
            <a href={researchHistoryUrl} target="_blank" rel="noopener noreferrer">
              <Library aria-hidden className="text-sky-700 dark:text-sky-300" /> My Research (Read-only)
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="threed-toolbar-menu-item">
            <a href="/plans" target="_blank" rel="noopener noreferrer">
              Manage Subscription<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </DropdownMenuItem>
        </>}
        {access === 'full' && <>
          <DropdownMenuItem className="threed-toolbar-menu-item" onSelect={() => setView('research')}>
            <Library aria-hidden /> My Research
          </DropdownMenuItem>
          <DropdownMenuItem className="threed-toolbar-menu-item" onSelect={() => setView('inspection')}>
            <Ruler aria-hidden /> Saved Design Measurements
          </DropdownMenuItem>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={!!view} onOpenChange={open => { if (!open) close() }}>
      <DialogContent layerClassName="z-[2100]" className="max-h-[90dvh] overflow-y-auto overscroll-contain bg-card p-4 dark:bg-card sm:max-w-xl"
        onCloseAutoFocus={event => {
          event.preventDefault()
          trigger.current?.focus()
        }}
        onKeyDown={event => event.stopPropagation()}>
        {view && <Suspense fallback={<>
          <DialogTitle>Building Standards</DialogTitle>
          <DialogDescription>Loading…</DialogDescription>
        </>}>
          <Research projectId={projectId} view={view} blocked={blocked} close={close} />
        </Suspense>}
      </DialogContent>
    </Dialog>
  </>
}
