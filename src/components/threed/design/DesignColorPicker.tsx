'use client';

import { useMemo } from 'react';
import type { DesignDocument } from '@/libraries/services/threed/design/document';
import { ThreeDColorPicker } from '../shared/ThreeDColorPicker';
import { usedDesignColors } from './design-color-palette';

interface PickerProps {
  color: string;
  document: DesignDocument;
  userId?: string;
  disabled: boolean;
  onApply: (color: string) => void;
}

export function DesignColorPicker({ document, userId, ...props }: PickerProps) {
  const collection = useMemo(() => ({
    label: 'Colors in this Design',
    colors: usedDesignColors(document),
    userId,
  }), [document, userId]);
  return <ThreeDColorPicker {...props} label="Choose color" collection={collection} />;
}
