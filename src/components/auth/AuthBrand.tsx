import { Carrot } from 'lucide-react';

export function AuthBrand() {
  return (
    <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
      <Carrot aria-hidden="true" className="size-3.5 text-orange-700 dark:text-orange-400" />
      ThreeD Design
    </span>
  );
}
