import { useEffect, useState } from 'react';
import { faceSurfaceFinishes, isFaceSurfaceTexture, type DesignAppearance, type DesignDocument, type FaceFinish } from '@/libraries/services/threed/design/document';
import { DesignColorPicker } from './DesignColorPicker';
import { DesignMaterialPreview } from './DesignMaterialPreview';

type Side = 'front' | 'back';
const button = 'rounded-md border border-input px-2 py-1 hover:bg-muted disabled:opacity-50';

export function DesignFaceFinishes({ doc, labels, request, appearance, textures, loadTextures, userId, disabled, change }: {
  doc: DesignDocument;
  labels: Record<Side, string>;
  request?: { side?: Side };
  appearance?: DesignAppearance;
  textures: { filePath: string; textureName: string }[];
  loadTextures: () => void;
  userId?: string;
  disabled: boolean;
  change?: (next?: DesignAppearance) => void;
}) {
  const [side, setSide] = useState<Side>(request?.side ?? 'front');
  useEffect(() => {
    if (request?.side) setSide(request.side);
  }, [request]);
  const other = side === 'front' ? 'back' : 'front';
  const face = appearance?.[side];
  const opposite = appearance?.[other];
  const texture = face?.texture;
  function apply(current?: FaceFinish, reverse: FaceFinish | null | undefined = opposite) {
    if (!change || disabled) return;
    const next = { ...appearance };
    if (current) next[side] = current;
    else delete next[side];
    if (reverse) next[other] = { ...reverse };
    else delete next[other];
    change(Object.keys(next).length ? next : undefined);
  }
  function numberInput(field: 'scale' | 'rotation' | 'roughness', label: string, min: number, max: number, step: number) {
    const value = face?.[field];
    return <label className="block">{label}
      <input type="number" key={side + field + value} min={min} max={max} step={step}
        className="block h-8 w-full rounded border bg-background px-1"
        placeholder={field === 'scale' ? '1' : field === 'rotation' ? '0' : 'Auto'}
        defaultValue={value ?? ''} onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }} onBlur={event => {
          const input = event.currentTarget;
          if (!input.validity.valid) {
            input.value = String(value ?? '');
            return;
          }
          const next = { ...face };
          if (!input.value) delete next[field];
          else next[field] = input.valueAsNumber;
          if (next[field] !== value) apply(next);
        }} />
    </label>;
  }
  return <fieldset className="min-w-0 space-y-2 border-b pb-3">
    <legend className="pb-1 font-medium">Side finishes</legend>
    <div className="grid grid-cols-2 gap-1">
      {(['front', 'back'] as const).map(key => {
        const item = appearance?.[key];
        const material = item?.texture;
        return <button type="button" key={key} aria-pressed={key === side} onClick={() => setSide(key)}
          className={button + ' text-left aria-pressed:border-primary aria-pressed:bg-primary/10'}>
          {labels[key]}
          <span className="block text-muted-foreground">
            {item && <span className="mr-1 inline-block size-3 rounded-sm border align-middle" style={{ backgroundColor: item.color ?? '#ffffff' }} />}
            {!item ? 'Object finish' : !material ? 'Paint' : isFaceSurfaceTexture(material) ? faceSurfaceFinishes[material] : 'Library texture'}
          </span>
        </button>;
      })}
    </div>
    {face && <DesignMaterialPreview label={labels[side]} finish={face} />}
    {change && <fieldset disabled={disabled} className="min-w-0 space-y-2">
      <select aria-label={labels[side] + ' finish'} className="block h-8 w-full rounded border bg-background"
        value={face ? texture ?? 'paint' : ''} onFocus={loadTextures}
        onChange={event => {
          const value = event.target.value;
          if (!value) return apply();
          if (value !== 'paint') return apply({
            ...face,
            texture: value,
          });
          apply({
            color: face?.color ?? appearance?.color ?? '#ffffff',
            ...(face?.roughness !== undefined && { roughness: face.roughness }),
          });
        }}>
        <option value="">Use object finish</option>
        <option value="paint">Paint</option>
        <optgroup label="Built-in materials">
          {Object.entries(faceSurfaceFinishes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </optgroup>
        {texture && !isFaceSurfaceTexture(texture) && !textures.some(t => t.filePath === texture) &&
          <option value={texture}>Applied Texture</option>}
        {!!textures.length && <optgroup label="Library">{textures.map(t =>
          <option key={t.filePath} value={t.filePath}>{t.textureName}</option>)}</optgroup>}
      </select>
      {face && <>
        <div className="flex items-center justify-between">
          <span>{texture ? 'Texture tint' : 'Paint color'}</span>
          <DesignColorPicker key={side} color={face.color ?? '#ffffff'} document={doc} userId={userId}
            disabled={disabled} onApply={color => apply({
              ...face,
              color,
            })} />
        </div>
        <div className="grid grid-cols-3 gap-1">
          {texture && numberInput('scale', 'Scale ×', .1, 10, .01)}
          {texture && numberInput('rotation', 'Angle °', -180, 180, .1)}
          {numberInput('roughness', 'Roughness', 0, 1, .01)}
        </div>
        <p className="text-muted-foreground">Roughness ranges from 0 (glossy) to 1 (matte).</p>
      </>}
      <div className="flex flex-wrap gap-1">
        <button type="button" className={button} disabled={!face} onClick={() => apply(face, face)}>Copy to other side</button>
        <button type="button" className={button} disabled={!face && !opposite} onClick={() => apply(opposite, face ?? null)}>Swap</button>
        <button type="button" className={button} disabled={!face} onClick={() => apply()}>Reset side</button>
      </div>
    </fieldset>}
    <p className="text-muted-foreground">Edges and sides without overrides use the object finish.</p>
  </fieldset>;
}
