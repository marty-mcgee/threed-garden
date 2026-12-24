'use client';

import { useState } from 'react';
import { BookmarkCheck, BookmarkPlus, Check, ChevronDown, Palette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DesignColorSpectrum } from '../design/DesignColorSpectrum';
import { readSavedPalette, setColorSaved } from '../design/design-color-palette';

export interface ColorCollection {
  userId?: string;
  label: string;
  colors: string[];
}

const hexColor = /^#?[0-9a-f]{6}$/i;

interface PickerProps {
  color: string;
  collection: ColorCollection;
  label: string;
  compact?: boolean;
  disabled: boolean;
  onApply: (color: string) => void;
}

function Swatches({ label, colors, draft, onChoose }: {
  label: string;
  colors: string[];
  draft: string;
  onChoose: (color: string) => void;
}) {
  return <div role="group" aria-label={label} className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto p-1">
    {colors.map(color => <button key={color} type="button" aria-label={color} title={color}
      aria-pressed={color === draft} onClick={() => onChoose(color)}
      className="grid size-8 place-items-center rounded-md border border-foreground/25 outline-offset-2 hover:outline hover:outline-muted-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:ring-2 aria-pressed:ring-ring"
      style={{ backgroundColor: color }}>
      {color === draft && <Check aria-hidden="true" className="size-4 rounded-full bg-black/70 p-0.5 text-white" />}
    </button>)}
  </div>;
}

function ColorChoices({ color, collection, label, onApply, onClose }: Omit<PickerProps, 'disabled'> & { onClose: () => void }) {
  const { userId } = collection;
  const current = color.toLowerCase();
  const [draft, setDraft] = useState(current);
  const [hex, setHex] = useState(current);
  const [saved, setSaved] = useState(() => readSavedPalette(userId));
  const used = [...new Set(collection.colors.map(value => value.toLowerCase()))];
  const valid = hexColor.test(hex);
  const isSaved = saved.colors.includes(draft);

  function choose(value: string) {
    setDraft(value);
    setHex(value);
  }

  function apply() {
    if (!valid) return;
    if (draft !== current) onApply(draft);
    onClose();
  }

  return <>
    <DialogHeader>
      <DialogTitle className="flex items-center gap-2"><Palette aria-hidden="true" className="size-5 text-cyan-600 dark:text-cyan-300" />{label}</DialogTitle>
    </DialogHeader>
    <DesignColorSpectrum color={draft} onChange={choose} />
    <div className="flex flex-wrap items-end gap-4">
      <label className="min-w-28 flex-1 space-y-1 text-xs font-medium">Hex color
        <Input aria-label="Hex color" value={hex} spellCheck={false} autoComplete="off" maxLength={7}
          aria-invalid={!valid} className="h-8 font-mono" onChange={event => {
            const value = event.target.value;
            setHex(value);
            if (hexColor.test(value)) setDraft('#' + value.replace(/^#/, '').toLowerCase());
          }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); apply(); } }} />
      </label>
      <div className="text-xs text-muted-foreground">
        <div className="mb-1 flex justify-between gap-3"><span>Current</span><span>New</span></div>
        <div className="flex h-8 overflow-hidden rounded-md border border-border" aria-hidden="true">
          <span className="w-12" style={{ backgroundColor: current }} /><span className="w-12" style={{ backgroundColor: draft }} />
        </div>
      </div>
    </div>
    {!valid && <p role="status" className="text-xs text-destructive">Enter six hex digits, for example #694932.</p>}
    <section className="space-y-1 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-sm font-semibold">Saved colors</h3>
        <Button type="button" variant="outline" size="xs" disabled={!valid} onClick={() => setSaved(setColorSaved(userId, draft, !isSaved))}>
          {isSaved ? <BookmarkCheck aria-hidden="true" /> : <BookmarkPlus aria-hidden="true" />}{isSaved ? 'Remove saved color' : 'Save color'}
        </Button>
      </div>
      <Swatches label="Saved colors" colors={saved.colors} draft={draft} onChoose={choose} />
      <p className="text-xs text-muted-foreground">{saved.persistent ? 'Available across Projects in this browser.' : 'Available for this session.'}</p>
    </section>
    <section className="space-y-1">
      <h3 className="text-sm font-semibold">{collection.label}</h3>
      <Swatches label={collection.label} colors={used} draft={draft} onChoose={choose} />
    </section>
    <DialogFooter className="flex-row justify-end border-t pt-3">
      <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
      <Button type="button" size="sm" disabled={!valid} onClick={apply}>Apply color</Button>
    </DialogFooter>
  </>;
}

export function ThreeDColorPicker({ color, collection, label, compact, disabled, onApply }: PickerProps) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open && !disabled} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" size="sm" disabled={disabled} aria-label={label} title={label + ' ' + color} className={compact ? 'h-7 w-10 p-1' : 'gap-2 px-2'}>
        <span aria-hidden="true" className={(compact ? 'size-full' : 'h-4 w-10') + ' rounded-sm border border-foreground/25'} style={{ backgroundColor: color }} />
        {!compact && <ChevronDown aria-hidden="true" className="size-3" />}
      </Button>
    </DialogTrigger>
    {open && !disabled && <DialogContent aria-describedby={undefined} layerClassName="z-[4800]"
      className="max-h-[calc(100dvh-1rem)] gap-3 overflow-y-auto overscroll-contain p-4 sm:max-w-md sm:p-5"
      onKeyDown={event => event.stopPropagation()}>
      <ColorChoices key={collection.userId} label={label} color={color} collection={collection} onApply={onApply} onClose={() => setOpen(false)} />
    </DialogContent>}
  </Dialog>;
}
