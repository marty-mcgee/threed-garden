'use client';

import { PageHeadingText } from '@/components/layout/AppPageTitle';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FolderOpen, MapPin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NewProjectWeatherSettings } from '@/components/admin/projects/ProjectWeatherSettings';
import { projectWeatherLocation } from '@/libraries/services/threed/project-weather-core';
import { ProjectConfigurations } from '@/components/admin/projects/ProjectConfigurations';
import { ProjectModuleFields, ProjectDetailsCard, ProjectDetailsFields, type ProjectDetailsValues } from '@/components/admin/projects/ProjectDetailsFields';
import type { ProjectConfigurationRequest } from '@/libraries/services/project/configuration';
import { DEFAULT_THREED_METERS_PER_SCENE_UNIT } from '@/libraries/services/threed/markers/map-coordinate-core';
import { type ProjectTemplateModuleType } from '@/libraries/services/project/project-templates';

import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';

const defaultModules = (): ProjectTemplateModuleType[] => ['threed'];
const emptyDetails = (): ProjectDetailsValues => ({ name: '', featured_image: '', description: '', isPublic: false, isActive: true });

const calibrationKeys = ['localX', 'localZ', 'latitude', 'longitude'] as const;
const pointLabels = {
  localX: 'Local X',
  localZ: 'Local Z',
  latitude: 'Latitude',
  longitude: 'Longitude',
};
const emptyPoint = () => ({ localX: '', localZ: '', latitude: '', longitude: '' });
const emptyCalibration = () => ({ pointA: emptyPoint(), pointB: emptyPoint() });

export default function NewProjectPage() {
  const router = useRouter();
  const { showToast, ToastComponent } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState(emptyDetails);

  const [modules, setModules] = useState(defaultModules);
  const [weather, setWeather] = useState({ latitude: '', longitude: '' });
  const hasWeather = Boolean(weather.latitude.trim() || weather.longitude.trim());
  const [calibration, setCalibration] = useState(emptyCalibration);
  const hasCalibration = Object.values(calibration).some(point => Object.values(point).some(Boolean));

  const createProject = async (configuration: ProjectConfigurationRequest | undefined, signal: AbortSignal) => {
    if (!formData.name.trim()) throw new Error('Project name is required');
    const weatherLocation = projectWeatherLocation(weather.latitude, weather.longitude);
    if (hasWeather && !weatherLocation) throw new Error('Enter both Weather coordinates within their valid ranges.');
    setLoading(true);
    try {
      const response = await fetch('/api/project', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
        body: JSON.stringify({
          ...formData,
          configuration,
          modules,
          ...(hasWeather && weatherLocation ? { weatherLocation: { version: 1, ...weatherLocation } } : {}),
          ...(hasCalibration ? { coordinateCalibration: calibration } : {}),
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) throw new Error(result?.error || 'Failed to create Project. Your edits are retained.');
      if (signal.aborted) throw new Error('Project creation was interrupted.');
      if (!Number.isSafeInteger(result.data?.id) || result.data.id <= 0 || !('config' in result.data)) throw new Error('Project creation was not confirmed. Check All Projects before retrying.');
      showToast('Project created successfully', 'success');
      router.push(`/admin/projects/${result.data.id}`);
      return result.data.config as unknown;
    } catch (error) {
      if (!signal.aborted) showToast(error instanceof Error ? error.message : 'Failed to create Project', 'error');
      throw error;
    } finally { setLoading(false); }
  };

  return <div className="space-y-3">
    {ToastComponent}
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-bold"><PageHeadingText>New Project</PageHeadingText></h1><p className="mt-1 text-muted-foreground">Set up Project details, access, coordinates, workspace, appearance and meta tags. Choose which Modules to install when you create the Project.</p></div><Button variant="outline" asChild><Link href="/admin/projects"><FolderOpen aria-hidden="true" className="mr-2 h-4 w-4" />All Projects</Link></Button></div>
    <Tabs defaultValue="setup" className="gap-2">
      <TabsList><TabsTrigger value="setup">Setup</TabsTrigger><TabsTrigger value="modules" disabled>Modules and Assets</TabsTrigger></TabsList>
      <TabsContent value="setup" className="space-y-4">
        <ProjectConfigurations project={{ id: null, config: { measurementUnits: 'imperial' }, metersPerSceneUnit: String(DEFAULT_THREED_METERS_PER_SCENE_UNIT), headingDegrees: '0', originLatitude: null, originLongitude: null }}
          disabled={loading} detailsDirty={Boolean(modules.length !== 1 || !modules.includes('threed') || hasCalibration || hasWeather || formData.featured_image || formData.name || formData.description || formData.isPublic || !formData.isActive)}
          onSave={createProject} onReset={() => { setFormData(emptyDetails()); setModules(defaultModules()); setCalibration(emptyCalibration()); setWeather({ latitude: '', longitude: '' }); }} onSaved={() => {}}
          rightColumnFooter={<NewProjectWeatherSettings draft={weather} disabled={loading} onChange={setWeather} />}
          calibrationFields={<details open={hasCalibration || undefined} className="rounded-xl border bg-muted/20 p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              <MapPin aria-hidden="true" className="mr-2 inline size-4 text-amber-600 dark:text-amber-400" />
              Project Coordinate Calibration
              <span className="ml-2 text-xs font-normal text-muted-foreground">Advanced</span>
            </summary>
            <div className="mt-3 space-y-3">
              <p className="text-xs text-muted-foreground">Enter two matching local X/Z and GPS latitude/longitude points, or leave both points blank.</p>
              {(['pointA', 'pointB'] as const).map(point => (
                <div key={point} className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {calibrationKeys.map(key => (
                    <div key={key} className="space-y-1">
                      <Label htmlFor={`new-project-${point}-${key}`} className="text-xs">Point {point === 'pointA' ? 'A' : 'B'} {pointLabels[key]}</Label>
                      <Input id={`new-project-${point}-${key}`} type="number" step="any" required={hasCalibration} value={calibration[point][key]}
                        onChange={event => setCalibration(current => ({
                          ...current,
                          [point]: { ...current[point], [key]: event.target.value },
                        }))} disabled={loading} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </details>}
          details={<ProjectDetailsCard><ProjectDetailsFields value={formData} onChange={setFormData} disabled={loading} idPrefix="new-project">
          <ProjectModuleFields idPrefix="new-project" disabled={loading} isEnabled={type => modules.includes(type)}
            onChange={(type, checked) => setModules(current => checked ? [...new Set([...current, type])] : current.filter(item => item !== type))} />
          </ProjectDetailsFields></ProjectDetailsCard>} />
      </TabsContent>
    </Tabs>
  </div>;
}
