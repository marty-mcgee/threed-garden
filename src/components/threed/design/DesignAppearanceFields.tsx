'use client';

import { useState } from 'react';
import {
  defaultSurfaceFinish,
  designSurfaceFinishes,
  floorSurfaceLabel,
  planObjectColor,
  wallFaceLabels,
  type DesignAppearance,
  type DesignDocument,
  type PlanObject,
} from '@/libraries/services/threed/design/document';
import { DesignColorPicker } from './DesignColorPicker';
import { DesignFaceFinishes } from './DesignFaceFinishes';
import { DesignFieldHelp } from './DesignFieldHelp';
import { DesignMaterialPreview } from './DesignMaterialPreview';

export function designObjectType(object: PlanObject) {
  if ('start' in object) return object.railing ? 'Railing' : 'Wall';
  if ('pitch' in object) return 'Roof';
  if ('vertices' in object) return floorSurfaceLabel(object);
  if ('anchor' in object) return 'Stairs';
  if ('roofId' in object) return object.kind === 'skylight' ? 'Skylight' : 'Roof Cutout';
  return object.kind === 'wall-cutout' ? 'Wall Cutout' : object.kind === 'door' ? 'Door' : 'Window';
}

function sideLabels(doc: DesignDocument, object: PlanObject) {
  if ('start' in object && !object.railing) return wallFaceLabels(doc, object);
  if ('pitch' in object) return {
    front: 'Outside / roof top',
    back: 'Inside / ceiling',
  };
  if ('vertices' in object && !object.surface) return {
    front: 'Floor top',
    back: 'Ceiling below',
  };
}

/** The Project editor alone supplies a change callback. Admin inspects the saved snapshot. */
export function DesignAppearanceFields({ doc, namedObject, request, change: changeAppearance, userId, disabled = false }: {
  doc: DesignDocument;
  namedObject: PlanObject;
  request?: { side?: 'front' | 'back' };
  change?: (next?: DesignAppearance) => void;
  userId?: string;
  disabled?: boolean;
}) {
  const faceLabels = sideLabels(doc, namedObject);
  const finish = defaultSurfaceFinish(namedObject);
  const appearance = namedObject.appearance;
  const colorValue = appearance?.texture ? appearance.color ?? '#ffffff' : planObjectColor(namedObject);
  const [textures, setTextures] = useState<{ filePath: string; textureName: string }[]>([]);
  const [textureMessage, setTextureMessage] = useState('');
  async function loadTextures() {
    if (!changeAppearance || disabled) return;
    try {
      const response = await fetch('/api/threed/model-textures');
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (!Array.isArray(data)) throw new Error();
      setTextures(data);
      setTextureMessage(data.length ? '' : 'No saved Textures.');
    } catch {
      setTextureMessage('Textures could not be loaded. Choose again to retry.');
    }
  }
  return <fieldset className="min-w-0 space-y-2 rounded-md border border-border bg-muted/30 px-2 pb-2 text-xs">
    <legend className="flex items-center gap-1 px-1 font-semibold">
      Appearance
      <DesignFieldHelp label="Material previews">
        Samples show the unlit finish with a soft highlight for gloss. Plan defaults can differ from the 3D materials.
        Open the Scene to see lighting, transparency and the full surface.
      </DesignFieldHelp>
    </legend>
    {faceLabels && <DesignFaceFinishes doc={doc} labels={faceLabels} request={request}
      appearance={appearance} textures={textures} loadTextures={loadTextures} userId={userId}
      disabled={disabled} change={changeAppearance} />}
    {faceLabels && <p className="font-medium">Object finish</p>}
    <DesignMaterialPreview label="Object" planDefault={!appearance?.color && !appearance?.texture} finish={{
      color: colorValue,
      texture: appearance?.texture ?? finish,
    }} />
    {!changeAppearance ? <p>3D Scene transparency · {appearance?.transparency === undefined ? 'Scene Default' : appearance.transparency + '%'}</p>
      : <fieldset className="min-w-0 space-y-2" disabled={disabled}>
        <div className="flex items-center justify-between"><span>Color</span>
          <DesignColorPicker color={colorValue} document={doc} userId={userId}
            disabled={disabled} onApply={color => changeAppearance({
              ...appearance,
              color,
            })} />
        </div>
        <label className="flex items-center justify-between">Hex color
          <input key={namedObject.id + colorValue} defaultValue={colorValue} maxLength={7}
            className="h-8 w-24 rounded-md border border-input bg-background px-2" pattern="#[0-9a-fA-F]{6}"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
            onBlur={e => {
              const color = e.currentTarget.value.toLowerCase();
              if (/^#[0-9a-f]{6}$/.test(color)) {
                if (color !== colorValue) changeAppearance({
                  ...appearance,
                  color,
                });
              } else e.currentTarget.value = colorValue;
            }} />
        </label>
        <fieldset className="space-y-1">
          <legend>3D Scene transparency</legend>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={appearance?.transparency === undefined} onChange={e => {
              const next = { ...appearance };
              if (e.target.checked) delete next.transparency;
              else next.transparency = 0;
              changeAppearance(Object.keys(next).length ? next : undefined);
            }} />Scene Default
          </label>
          <label className="flex items-center justify-between">Transparency (%)
            <input type="number" min={0} max={100} step={1} required
              className="w-24 rounded border bg-background px-2 disabled:opacity-50"
              key={namedObject.id + ':' + appearance?.transparency}
              disabled={appearance?.transparency === undefined}
              defaultValue={appearance?.transparency ?? ''}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
              onBlur={e => {
                const input = e.currentTarget;
                if (!input.validity.valid) {
                  input.reportValidity();
                  input.value = String(appearance?.transparency ?? '');
                } else if (input.valueAsNumber !== appearance?.transparency) {
                  changeAppearance({
                    ...appearance,
                    transparency: input.valueAsNumber,
                  });
                }
              }} />
          </label>
        </fieldset>
        <label className="block">Texture<select className="block h-8 w-full rounded-md border border-input bg-background px-2" value={appearance?.texture ?? ''} onFocus={loadTextures} onChange={e => {
          const { texture, ...other } = appearance ?? {};
          if (e.target.value) changeAppearance({
            ...other,
            texture: e.target.value,
          });
          else changeAppearance(Object.keys(other).length ? other : undefined);
        }}>
          <option value="">{finish ? `Default · ${designSurfaceFinishes[finish]}` : 'None'}</option>
          {appearance?.texture && !textures.some(t => t.filePath === appearance?.texture) && <option value={appearance.texture}>Applied Texture</option>}
          {textures.map(t => <option key={t.filePath} value={t.filePath}>{t.textureName}</option>)}
        </select></label>
        {textureMessage && <p role="status">{textureMessage}</p>}
        <button type="button" disabled={!appearance} onClick={() => changeAppearance()} className="rounded-md border border-input px-2 py-1 hover:bg-muted disabled:opacity-50">Reset appearance</button>
      </fieldset>}
  </fieldset>;
}
