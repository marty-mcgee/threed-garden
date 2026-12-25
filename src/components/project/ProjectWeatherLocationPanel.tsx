import type { ReactNode } from 'react';
import type { ProjectWeatherSnapshot } from '@/libraries/services/threed/project-weather-core';

type LocationProps = Pick<ProjectWeatherSnapshot, 'location' | 'locationSource'> & {
  children?: ReactNode;
};

const sourceLabels = {
  weather: 'Project override',
  project: 'Project origin',
  module: 'ThreeD Weather',
} satisfies Record<NonNullable<LocationProps['locationSource']>, string>;

/** Show the resolved location. The host owns draft coordinates and editor actions. */
export function ProjectWeatherLocationPanel({ location, locationSource, children }: LocationProps) {
  return <fieldset className="project-setup-panel text-xs">
    <legend className="project-setup-legend">Current Weather Location</legend>
    {location ? (
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-2">
          <dt className="text-muted-foreground">Source</dt>
          <dd className="rounded-md bg-muted px-2 py-1 font-medium">{locationSource ? sourceLabels[locationSource] : 'Unavailable'}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Latitude</dt>
          <dd className="font-medium tabular-nums">{location.latitude.toFixed(4)}°</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Longitude</dt>
          <dd className="font-medium tabular-nums">{location.longitude.toFixed(4)}°</dd>
        </div>
      </dl>
    ) : <p className="project-setup-warning">No Weather location is configured for this Project.</p>}
    {children && <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">{children}</div>}
  </fieldset>;
}
