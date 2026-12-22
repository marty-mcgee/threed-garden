'use client';

import { useId } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ThreeDModelCategoryOption } from '@/libraries/services/threed/models/model-library-collections-core';

export interface ProjectAssetCategoryChoice {
  value: string;
  label: string;
  title?: string;
  depth?: number;
}

export function modelAssetCategoryChoices(
  categories: readonly ThreeDModelCategoryOption[],
  baseDepth = 0,
  showCounts = true,
): ProjectAssetCategoryChoice[] {
  return categories.map(category => ({
    value: category.slug,
    label: showCounts
      ? `${category.label ?? category.name} (${category.modelCount})`
      : category.label ?? category.name,
    title: category.path,
    depth: baseDepth + (category.depth ?? 0),
  }));
}

export function ProjectAssetCategorySelect({
  value,
  options,
  onValueChange,
  disabled,
  showLabel,
}: {
  value: string;
  options: readonly ProjectAssetCategoryChoice[];
  onValueChange: (value: string) => void;
  disabled?: boolean;
  showLabel?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      {showLabel && <label htmlFor={id} className="mb-1 block text-xs text-muted-foreground">Asset Category</label>}
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id={id} aria-label="Asset Category" className="threed-project-assets-filter w-full min-w-0 text-xs" size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start" collisionPadding={8} className="threed-asset-category-menu">
          {options.map(option => (
            <SelectItem
              key={option.value}
              value={option.value}
              title={option.title}
              style={option.depth ? { paddingInlineStart: `${0.5 + Math.min(option.depth, 5) * 0.75}rem` } : undefined}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
