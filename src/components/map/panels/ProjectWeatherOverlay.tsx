'use client';

import { CloudSun, RefreshCw, X } from 'lucide-react';
import { ProjectWeatherLocationPanel } from '@/components/project/ProjectWeatherLocationPanel';
import { Button } from '@/components/ui/button';
import { useProjectWeather } from '@/components/map/hooks/useProjectWeather';
import { useProjectOverlayPosition } from './ProjectOverlayLayout';
import { SceneOverlay } from './SceneOverlay';

export function ProjectWeatherOverlay({ projectId, canEdit = false, onClose }: { projectId: string; canEdit?: boolean; onClose: () => void }) {
  const overlay = useProjectOverlayPosition('weather');
  const { snapshot, busy, error, reload, update } = useProjectWeather(projectId);
  const latest = snapshot?.readings[0];
  const date = (value: string) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : 'Unknown observation time';
  const metric = (value: number | null | undefined, suffix: string) => value == null ? '—' : `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}${suffix}`;
  const temperature = (value: number | null) => value == null ? metric(value, '') : metric(value, ' °F') + ' | ' + metric((value - 32) * 5 / 9, ' °C');
  const rainfall = (value: number | null) => value == null ? metric(value, '') : metric(value, ' in') + ' | ' + metric(value * 25.4, ' mm');
  const wind = (value: number | null) => value == null ? metric(value, '') : metric(value, ' mph') + ' | ' + metric(value * 1.609344, ' km/h');
  const stale = latest && (!latest.recordedAt || Date.now() - Date.parse(latest.recordedAt) > 1_800_000);
  return (
    <SceneOverlay
      overlay={overlay}
      id="project-weather-overlay"
      role="region"
      aria-labelledby="project-weather-title"
      titleId="project-weather-title"
      label="Project Weather"
      moveLabel="Move Project Weather panel"
      icon={<CloudSun aria-hidden="true" className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />}
      close={<Button autoFocus type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Close Project Weather" onClick={onClose}><X className="h-3.5 w-3.5" /></Button>}
      className="threed-workspace-panel threed-scene-panel-surface project-setup-dialog project-appearance-card absolute right-2 top-[38px] z-[46] flex max-h-[calc(100%-46px)] w-80 max-w-[calc(100%-1rem)] flex-col overflow-hidden border shadow-xl backdrop-blur-md"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}
    >
      <div className="project-setup-body min-h-0 space-y-3 overflow-y-auto overscroll-contain p-3 text-xs" aria-busy={busy}>
        {busy && <p role="status">{latest ? 'Updating Weather…' : 'Loading Weather…'}</p>}
        {error && <p role="alert" className="project-setup-error">{error}</p>}
        {snapshot && <ProjectWeatherLocationPanel location={snapshot.location} locationSource={snapshot.locationSource}>
          {canEdit && <a className="inline-flex items-center font-medium text-violet-700 underline underline-offset-2 dark:text-violet-300"
            href={`/admin/projects/${projectId}#weather-settings`} target="_blank" rel="noreferrer">
            {snapshot.location ? 'Weather Settings' : 'Set location in Weather Settings'}
          </a>}
        </ProjectWeatherLocationPanel>}
        {canEdit && snapshot && !snapshot.providerConfigured && <p className="project-setup-warning">Weather provider is not configured. Stored readings remain available.</p>}
        {snapshot?.location && !latest && <p>No Weather readings for this Project and location yet.{canEdit && ' Choose Update Weather to request an observation.'}</p>}
        {latest && <>
          <fieldset className="project-setup-panel">
            <legend className="project-setup-legend">Observed</legend>
            <p className="text-muted-foreground">{date(latest.recordedAt)} · {latest.source}</p>
            {stale && <p role="status" className="project-setup-warning">This observation is over 30 minutes old.</p>}
            <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-2 gap-y-2 border-t pt-2 [&_dd]:text-right [&_dd]:font-medium [&_dd]:tabular-nums [&_dt]:text-muted-foreground">
              <dt>Temperature</dt><dd>{temperature(latest.temperature)}</dd>
              <dt>Humidity</dt><dd>{metric(latest.humidity, '%')}</dd>
              <dt>Rainfall (last hour)</dt><dd>{rainfall(latest.rainfallInches)}</dd>
              <dt>Wind speed</dt><dd>{wind(latest.windSpeed)}</dd>
            </dl>
          </fieldset>
          {(latest.frostWarning || latest.heatWarning || latest.droughtWarning) && <p className="project-setup-warning">{[latest.frostWarning && 'Frost warning', latest.heatWarning && 'Heat warning', latest.droughtWarning && 'Drought warning'].filter(Boolean).join(' · ')}</p>}
          {snapshot!.readings.length > 1 && <details className="rounded-xl border px-3 py-2">
            <summary className="cursor-pointer font-semibold">Recent observations ({snapshot!.readings.length})</summary>
            <ul className="mt-2 space-y-2">{snapshot!.readings.map(reading => <li key={reading.id} className="space-y-1 border-t pt-2">
              <time className="font-medium">{date(reading.recordedAt)}</time>
              <p className="text-muted-foreground">{temperature(reading.temperature)} · {metric(reading.humidity, '%')} · {rainfall(reading.rainfallInches)} · {wind(reading.windSpeed)}</p>
            </li>)}</ul>
          </details>}
        </>}
        <p className="leading-relaxed text-muted-foreground">Reload reads stored observations.{canEdit && ' Update Weather requests and saves an observation; updates within five minutes reuse the latest reading.'}</p>
      </div>
      <footer className="project-setup-actions flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="grow" disabled={busy} onClick={() => void reload()}><RefreshCw aria-hidden="true" className="size-4" />Reload</Button>
        {canEdit && <Button type="button" variant="success" className="grow" disabled={busy || !snapshot?.location || !snapshot.providerConfigured} onClick={() => void update()}>Update Weather</Button>}
      </footer>
    </SceneOverlay>
  );
}
