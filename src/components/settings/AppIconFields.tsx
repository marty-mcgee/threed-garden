import { defaultAppIcon, type AppIconStyle } from '@/libraries/config/meta-tags';
import { moduleIconNames } from '@/libraries/config/module-appearance';
import { Button } from '@/components/ui/button';
import { AppIcon } from './AppIcon';

const control = 'min-h-8 min-w-0 rounded-md border bg-background px-2 text-xs [@media(pointer:coarse)]:min-h-11';

export function AppIconFields({ value, onChange }: {
  value?: AppIconStyle;
  onChange: (next?: AppIconStyle) => void;
}) {
  const style = value ?? defaultAppIcon;
  const update = (patch: Partial<AppIconStyle>) => onChange({
    ...style,
    ...patch,
  });
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-md border p-3">
      <legend className="px-1 font-semibold">App Header Icon</legend>
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Icon
          <select className={control} value={style.icon} onChange={event => update({ icon: event.target.value as AppIconStyle['icon'] })}>
            {moduleIconNames.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Icon Style
          <select className={control} value={style.shape} onChange={event => update({ shape: event.target.value as AppIconStyle['shape'] })}>
            <option value="plain">Transparent</option>
            <option value="rounded">Rounded Square</option>
            <option value="circle">Circle</option>
          </select>
        </label>
        {(['light', 'dark'] as const).map(theme => {
          const label = theme === 'light' ? 'Light' : 'Dark';
          const valid = /^#[a-f0-9]{6}$/i.test(style[theme]);
          const color = valid ? style[theme] : defaultAppIcon[theme];
          return (
            <div key={theme} className="grid min-w-0 gap-1">
              <label htmlFor={`app-icon-${theme}`}>{label} Theme Color</label>
              <div className="flex min-w-0 items-center gap-2">
                <div className={`shrink-0 rounded-md border p-1 ${theme === 'light' ? 'bg-white' : 'bg-slate-900'}`}>
                  <AppIcon value={{ ...style, [theme]: color }} preview={theme} />
                </div>
                <input type="color" aria-label={`Pick ${label} Theme Color`} className="size-9 shrink-0 cursor-pointer rounded border"
                  value={color} onChange={event => update({ [theme]: event.target.value })} />
                <input id={`app-icon-${theme}`} className={`${control} w-full font-mono`} maxLength={7}
                  aria-invalid={!valid} value={style[theme]} onChange={event => update({ [theme]: event.target.value })} />
              </div>
              {!valid && <p role="alert" className="text-destructive">Enter # and six hex digits.</p>}
            </div>
          );
        })}
      </div>
      <Button type="button" size="sm" variant="outline" className="justify-self-start" disabled={!value} onClick={() => onChange()}>
        Reset App Icon
      </Button>
    </fieldset>
  );
}
