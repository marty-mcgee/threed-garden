'use client';

import { useState } from 'react';
import { ConfirmAction } from '@/components/threed/shared/FormControls';

export function TerrainRemovalAction({ disabled, onRemove, className }: {
  disabled: boolean;
  onRemove: () => void;
  className: string;
}) {
  const [confirm, setConfirm] = useState(false);
  return <>
    <button type="button" className={className} disabled={disabled} onClick={() => setConfirm(true)}>Remove Terrain</button>
    {confirm && <ConfirmAction title="Remove Terrain from the Scene?" confirmLabel="Remove Terrain"
      busy={disabled} onCancel={() => setConfirm(false)} onConfirm={() => {
        setConfirm(false);
        onRemove();
      }}>
      This clears the Terrain from the Project draft. Save Project to keep the change. The Admin Terrain and its revisions stay available.
    </ConfirmAction>}
  </>;
}
