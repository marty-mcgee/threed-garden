'use client';

import { useEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { DuplicateSavedObject } from '@/components/admin/threed/DuplicateSavedObject';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import type { RuntimeMarker } from '@/libraries/types/map';
import type { ScenarioStart } from '@/libraries/services/threed/scenario-core';
import { useProjectOverlayPosition } from './ProjectOverlayLayout';
import { GrowthPlantingPicker } from './GrowthPlantingPicker';
import { ScenarioGuidance, type ScenarioGoalTools } from './ScenarioGuidance';
import { ProjectScenarioLoadDialog, type LoadableScenario } from './ProjectScenarioLoadDialog';
import { emptyProjectScenarioPanelState, type ProjectScenarioGuideState, type ProjectScenarioSelection } from '@/libraries/services/threed/markers/project-view-state-core';

export function ProjectScenariosPanel({ growthMarkers, onOpenGrowth, isOpen, projectId, markers, selected, guide, startedScenarioName, onSelectedChange, onGuideChange, onClose, onStartScenario, goalTools }: {
  isOpen: boolean;
  projectId: string;
  markers: RuntimeMarker[];
  growthMarkers?: RuntimeMarker[];
  onOpenGrowth?: (marker: RuntimeMarker) => void;
  goalTools: ScenarioGoalTools;
  selected: ProjectScenarioSelection | null;
  guide: ProjectScenarioGuideState;
  startedScenarioName: string | null;
  onSelectedChange: (scenario: ProjectScenarioSelection | null) => void;
  onGuideChange: (guide: ProjectScenarioGuideState) => void;
  onClose: () => void;
  onStartScenario: (scenario: ScenarioStart) => void;
}) {
  const overlay = useProjectOverlayPosition('scenarios');
  const [loadOpen, setLoadOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState(false);
  const [draftGuide, setDraftGuide] = useState(() => emptyProjectScenarioPanelState().guide);
  const currentSelected = selected?.projectId === Number(projectId) ? selected : null;
  useEffect(() => { if (!isOpen) setLoadOpen(false); }, [isOpen]);
  if (!isOpen) return null;
  function openDraft() {
    setLoadOpen(false);
    setEditingDraft(true);
  }
  function loadScenario(scenario: LoadableScenario) {
    if (scenario.projectId !== Number(projectId)) return;
    setEditingDraft(false);
    const saved = scenario.setup;
    const setup = saved ? {
      version: saved.version,
      kind: saved.kind,
      environmentMarkerId: saved.environmentMarkerId,
      sensorGroupId: saved.sensorGroupId,
    } : null;
    onSelectedChange({ id: scenario.id, projectId: scenario.projectId, threedId: scenario.threedId, name: scenario.name, threedName: scenario.threedName, setup });
    onGuideChange({ kind: setup?.kind === 'farming' ? 'farming' : 'soccer', environmentId: setup?.environmentMarkerId ?? '', groupId: setup?.sensorGroupId ?? '', farmbotId: '' });
    setLoadOpen(false);
  }

  async function openCopy(id: number) {
    const response = await fetch(`/api/threed/scenarios?id=${id}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    const result = await response.json();
    if (!response.ok || !result.success || result.data?.id !== id || result.data.projectId !== Number(projectId)) {
      throw Error(result.error || 'Could not load the saved copy in this Project.');
    }
    loadScenario(result.data);
  }
  return (
    <section ref={overlay.ref} style={overlay.style} id="project-scenarios-panel" aria-labelledby="project-scenarios-title"
      className={`threed-workspace-panel threed-toolbar-dropdown-surface absolute left-1/2 top-10 z-30 w-[min(36rem,calc(100%_-_2rem))] -translate-x-1/2 max-h-[calc(100%_-_4rem)] overflow-y-auto overscroll-contain rounded-xl border border-foreground/10 p-3 text-foreground shadow-2xl backdrop-blur-md transition-opacity opacity-100`}>
      <div {...overlay.handle} className={`${overlay.handle.className} flex items-center justify-between gap-3`}>
        <div className="flex min-w-0 flex-wrap items-center gap-2"><h2 id="project-scenarios-title" className="flex items-center gap-2 text-sm font-semibold"><BookOpen aria-hidden="true" className="h-4 w-4 text-violet-700 dark:text-violet-300" /> Scenarios</h2><span data-overlay-control><ModelFieldHelp label="Scenarios">Run a saved Scenario or set up an unsaved sequence. Field and farm guides are optional.</ModelFieldHelp></span>{startedScenarioName && <span role="status" className="max-w-full truncate rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">Guide open: {startedScenarioName}</span>}</div>
        <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setLoadOpen(false); onClose(); }} aria-label="Close Scenarios"><X className="h-3.5 w-3.5" /></Button>
      </div>
      {onOpenGrowth && !editingDraft && (!currentSelected || currentSelected.setup?.kind === 'farming') && (
        <GrowthPlantingPicker markers={growthMarkers ?? []} onOpen={onOpenGrowth} disabled={goalTools.editingDisabled} />
      )}
      <ScenarioGuidance projectId={projectId} markers={markers} goalTools={goalTools} loadedScenario={editingDraft ? null : currentSelected}
        duplicateAction={!editingDraft && currentSelected && <DuplicateSavedObject key={currentSelected.id} kind="scenario"
          sourceId={currentSelected.id} sourceName={currentSelected.name} onOpenCopy={openCopy} />}
        editingDraft={editingDraft} guide={editingDraft ? draftGuide : guide} onGuideChange={editingDraft ? setDraftGuide : onGuideChange}
        onOpenDraft={openDraft} onChooseTemplate={() => setLoadOpen(true)}
        onClearLoaded={() => editingDraft ? setEditingDraft(false) : onSelectedChange(null)} onStartScenario={onStartScenario} />
      <ProjectScenarioLoadDialog open={loadOpen} projectId={projectId} onClose={() => setLoadOpen(false)} onOpenDraft={openDraft} onLoad={loadScenario} />
    </section>
  );
}
