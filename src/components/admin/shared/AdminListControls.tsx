import type { Dispatch, SetStateAction } from 'react';
import { Button } from '@/components/ui/button';

// Keep the shared Button's sm padding for both text and icon actions.
export const adminListButtonClass = 'h-7 text-xs [@media(pointer:coarse)]:min-h-11';

const pageSizes = [
  25,
  50,
  100,
];

type AdminListPageControlsProps = {
  pageSizeLabel: string;
  pageSize: number;
  onPageSizeChange?: (size: number) => void;
  pageIndex: number;
  pages: number;
  setPage: Dispatch<SetStateAction<number>>;
  navigationDisabled?: boolean;
};

export function AdminListPageControls({
  pageSizeLabel,
  pageSize,
  onPageSizeChange,
  pageIndex,
  pages,
  setPage,
  navigationDisabled = false,
}: AdminListPageControlsProps) {
  const atStart = navigationDisabled || pageIndex === 0;
  const atEnd = navigationDisabled || pageIndex + 1 >= pages;
  return <div className="flex flex-wrap items-center gap-2 text-xs">
    {onPageSizeChange && <select aria-label={pageSizeLabel} className="h-7 rounded-md border bg-background px-2 [@media(pointer:coarse)]:min-h-11"
      value={pageSize} disabled={navigationDisabled} onChange={event => onPageSizeChange(Number(event.target.value))}>
      {pageSizes.map(size => <option key={size} value={size}>{size} per page</option>)}
    </select>}
    <Button type="button" variant="outline" size="sm" className={adminListButtonClass} disabled={atStart} onClick={() => setPage(0)}>First</Button>
    <Button type="button" variant="outline" size="sm" className={adminListButtonClass} disabled={atStart} onClick={() => setPage(value => value - 1)}>Previous</Button>
    <span>Page {pageIndex + 1} of {pages}</span>
    <Button type="button" variant="outline" size="sm" className={adminListButtonClass} disabled={atEnd} onClick={() => setPage(value => value + 1)}>Next</Button>
    <Button type="button" variant="outline" size="sm" className={adminListButtonClass} disabled={atEnd} onClick={() => setPage(pages - 1)}>Last</Button>
  </div>;
}
