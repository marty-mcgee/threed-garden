'use client';

import { CloudSun } from 'lucide-react';
import { ProjectWeatherLocationPanel } from '@/components/project/ProjectWeatherLocationPanel';
import { Input } from '@/components/ui/input';
import { projectWeatherLocation } from '@/libraries/services/threed/project-weather-core';
import type { ProjectDraft, WeatherSettings } from './project-editor-draft';

export function ProjectWeatherSettings({ creating, saved, draft, disabled, onChange }: {
  creating: boolean;
  saved: WeatherSettings | null;
  draft: ProjectDraft['weather'];
  disabled: boolean;
  onChange: (value: ProjectDraft['weather']) => void;
}) {
  const empty = !draft.latitude.trim() && !draft.longitude.trim();
  const location = projectWeatherLocation(draft.latitude, draft.longitude);
  return <details id="weather-settings" className="scroll-mt-4 rounded-lg border">
    <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
      <CloudSun aria-hidden="true" className="mr-2 inline size-4 shrink-0 text-sky-600 dark:text-sky-400" />Weather Settings
    </summary>
    <div className="space-y-2 px-3 pb-3 [&_input]:h-8 [&_input]:text-xs">
      {saved && <ProjectWeatherLocationPanel location={saved.location} locationSource={saved.locationSource}>
        <span className="text-muted-foreground">OpenWeatherMap</span>
        <span className="font-medium">{saved.providerConfigured ? 'Configured' : 'Not configured'}</span>
      </ProjectWeatherLocationPanel>}
      {!creating && !saved ? <p role="alert" className="text-xs">Weather unavailable. Reload Project to try again.</p> : <>
        <p className="text-xs text-muted-foreground">
          {creating ? 'Leave both fields blank' : 'Clear both fields'} to use the Project origin or ThreeD Weather location.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-xs">Weather Latitude
            <Input aria-label="Weather Latitude" type="number" step="any" min="-90" max="90"
              disabled={disabled} value={draft.latitude} onChange={event => onChange({
                ...draft,
                latitude: event.target.value,
              })} />
          </label>
          <label className="space-y-1 text-xs">Weather Longitude
            <Input aria-label="Weather Longitude" type="number" step="any" min="-180" max="180"
              disabled={disabled} value={draft.longitude} onChange={event => onChange({
                ...draft,
                longitude: event.target.value,
              })} />
          </label>
        </div>
        {!empty && !location && <p role="alert" className="text-xs text-destructive">Enter latitude from −90 to 90 and longitude from −180 to 180.</p>}
      </>}
    </div>
  </details>;
}
