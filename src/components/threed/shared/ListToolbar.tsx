'use client';

import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function ListToolbar({ label, value, onChange, placeholder, disabled, maxLength, children }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
    <div className="relative min-w-0 flex-[1_1_9rem]">
      <Search aria-hidden="true" className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" aria-label={label} value={value} disabled={disabled} maxLength={maxLength} placeholder={placeholder ?? label}
        className="h-7 w-full min-w-0 pl-7 pr-7 text-xs md:text-xs [&::-webkit-search-cancel-button]:hidden"
        onChange={event => onChange(event.target.value)} />
      {value && <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 size-7"
        aria-label={`Clear ${label.toLowerCase()}`} disabled={disabled} onClick={event => {
          event.currentTarget.parentElement?.querySelector('input')?.focus();
          onChange('');
        }}><X aria-hidden="true" className="size-3" /></Button>}
    </div>
    {children}
  </div>;
}

export function ListFilter({ label, value, onChange, options, disabled }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
}) {
  return <select aria-label={label} className="h-7 min-w-0 max-w-full flex-[1_1_7rem] rounded-md border bg-background px-1.5 text-xs"
    disabled={disabled} value={value} onChange={event => onChange(event.target.value)}>
    {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>;
}
