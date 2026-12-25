import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** A Simulation can occur more than once. Every control refers to this occurrence, not its ID. */
export function ScenarioStep({ index, count, name, parallel, current, status, target, controls }: {
  index: number;
  count: number;
  name: string;
  parallel?: boolean;
  current?: boolean;
  status?: ReactNode;
  target?: ReactNode;
  controls?: {
    disabled?: boolean;
    onMove: (offset: -1 | 1) => void;
    onRemove: () => void;
    onGroup?: (checked: boolean) => void;
  };
}) {
  return (
    <li aria-current={current ? 'step' : undefined}
      className="rounded-md border border-transparent px-1 text-xs [overflow-wrap:anywhere] aria-[current=step]:border-cyan-500">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={current ? 'mr-auto font-semibold' : 'mr-auto'}>{name}</span>
        {controls && <div className="flex shrink-0 gap-1">
          <Button type="button" variant="outline" size="icon" className="size-7" aria-label={`Move step ${index + 1} up`}
            disabled={controls.disabled || index === 0} onClick={() => controls.onMove(-1)}>
            <ArrowUp className="size-3.5" />
          </Button>
          <Button type="button" variant="outline" size="icon" className="size-7" aria-label={`Move step ${index + 1} down`}
            disabled={controls.disabled || index === count - 1} onClick={() => controls.onMove(1)}>
            <ArrowDown className="size-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Remove step ${index + 1}`}
            disabled={controls.disabled} onClick={controls.onRemove}>
            <X className="size-3.5" />
          </Button>
        </div>}
        {status}
      </div>
      {index > 0 && controls?.onGroup ? <label className="flex items-center gap-2 py-1">
        <input type="checkbox" checked={!!parallel} disabled={controls.disabled}
          onChange={event => controls.onGroup?.(event.target.checked)} />
        Run with previous Simulation
      </label> : parallel && <p className="text-muted-foreground">Runs with previous Simulation</p>}
      {target && <p className="text-muted-foreground">{target}</p>}
    </li>
  );
}
