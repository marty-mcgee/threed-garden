'use client'

import { useState, type ReactNode } from 'react'
import { CircleHelp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

export function AccountHelp({ label, children }: { label: string, children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={`${label} help`}
            className="size-7 shrink-0 text-muted-foreground" onClick={event => {
              event.preventDefault()
              setOpen(true)
            }}>
            <CircleHelp aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent collisionPadding={12} className="max-w-[min(20rem,calc(100vw-2rem))] leading-relaxed">
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
