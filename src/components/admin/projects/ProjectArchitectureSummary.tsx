'use client';

import { useMemo, useState } from 'react';
import { DesignAppearanceFields, designObjectType } from '@/components/threed/design/DesignAppearanceFields';
import { entityLevelId } from '@/libraries/services/threed/design/document';
import { readProjectArchitecture } from '@/libraries/services/threed/design/project-architecture';

export function SavedDesignAppearance({ config }: { config: unknown }) {
  const [selection, setSelection] = useState('');
  const doc = useMemo(() => {
    try {
      return readProjectArchitecture(config)?.document;
    } catch {
      return null;
    }
  }, [config]);
  if (doc === null) return <p role="alert">Saved architecture could not be read.</p>;
  if (!doc) return <p>No architecture saved for this Project.</p>;

  const objects = [
    ...doc.walls,
    ...doc.floors,
    ...doc.roofs,
    ...doc.openings,
    ...doc.roofOpenings,
    ...(doc.stairs ?? []),
  ];
  const selected = objects.find(item => item.id === selection) ?? objects[0];
  if (!selected) return <p>No architectural objects saved.</p>;
  const levels = new Map(doc.levels.map(level => [level.id, level.name]));
  return <>
    <label className="block min-w-0">Architectural object
      <select className="project-setup-field mt-1 block"
        value={selected.id} onChange={event => setSelection(event.target.value)}>
        {objects.map(object => {
          const level = 'levelId' in object ? object.levelId : entityLevelId(doc, object.id);
          return <option key={object.id} value={object.id}>
            {levels.get(level ?? '')} · {designObjectType(object)} · {object.name ?? object.id}
          </option>;
        })}
      </select>
    </label>
    <p className="break-all text-muted-foreground">ID {selected.id}</p>
    <DesignAppearanceFields key={selected.id} namedObject={selected} doc={doc} />
  </>;
}

/** Defer parsing and loading material samples until the owner opens the inspector. */
export function ProjectArchitectureSummary({ config, projectId }: {
  config: unknown;
  projectId: number;
}) {
  const [expanded, setExpanded] = useState(false);
  return <details className="min-w-0 space-y-2 rounded-lg border p-3 text-xs"
    onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Architectural appearance</summary>
    {expanded && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground">Saved finishes · Read only</span>
        <a className="underline" href={`/dashboard/scene?projectId=${projectId}&view=design`}
          target="_blank" rel="noopener noreferrer">Open Design in new tab</a>
      </div>
      <SavedDesignAppearance config={config} />
    </>}
  </details>;
}
