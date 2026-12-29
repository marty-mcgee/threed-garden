'use client';

import type { ProjectTourPreferences } from '@/libraries/services/threed/markers/project-view-state-core';

import { ProjectTourHints, sceneHints } from '@/components/threed/tours/ProjectTourHints';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Box, CheckCircle2, ExternalLink, Focus, Map, Sparkles, User, X } from 'lucide-react';
import { useProjectOverlayPosition } from './ProjectOverlayLayout';
import { SceneOverlay } from './SceneOverlay';
import { STARTER_GROUND_MAPS, type StarterGroundMap } from '@/libraries/services/threed/ground-maps/project-ground-map-core';
import { Button } from '@/components/ui/button';
import {
  createProjectTourState,
  type ProjectTourStepKey,
  type ProjectTourSceneReadiness,
} from '@/libraries/services/project/project-tour-core';

import { walkthroughs, type TourEvidence } from '@/components/threed/tours/walkthroughs';
import { WalkthroughsCRUD } from '@/components/threed/tours/WalkthroughsCRUD';
import { WalkthroughLibrary } from '@/components/threed/tours/WalkthroughLibrary';
import type { WalkthroughId, TourProgress } from '@/libraries/services/threed/markers/project-view-state-core';

export function ProjectSetupPanel({
  projectId,
  evidence,
  onFrameDesign,
  preferences,
  onPreferencesChange,
  isOpen,
  hasThreeDModule,
  hasEnvironment,
  canChooseStarterGround,
  onChooseStarterGround,
  onChooseTerrain,
  hasCharacter,
  hasSceneModel,
  sceneReadiness,
  saveMessage,
  saveFailed,
  controlsBusy,
  onFrameScene,
  onFrameModel,
  onSaveProject,
  onClose,
  onAddEnvironment,
  onAddCharacter,
  onOpenModelLibrary,
  onOpenProjectSettings,
}: {
  projectId?: number;
  evidence?: TourEvidence;
  onFrameDesign?: () => void;
  preferences: ProjectTourPreferences;
  onPreferencesChange: (value: ProjectTourPreferences) => void;
  isOpen: boolean;
  hasThreeDModule: boolean;
  hasEnvironment: boolean;
  canChooseStarterGround: boolean;
  onChooseStarterGround: (surface: StarterGroundMap) => void;
  onChooseTerrain: () => void;
  hasCharacter: boolean;
  hasSceneModel: boolean;
  sceneReadiness?: ProjectTourSceneReadiness;
  saveMessage: string;
  saveFailed: boolean;
  controlsBusy: boolean;
  onFrameScene: () => void;
  onFrameModel: () => void;
  onSaveProject: () => void;
  onClose: () => void;
  onAddEnvironment: () => void;
  onAddCharacter: () => void;
  onOpenModelLibrary: () => void;
  onOpenProjectSettings: () => void;
}) {
  const overlay = useProjectOverlayPosition('tour');
  const [showEnvironmentChoices, setShowEnvironmentChoices] = useState(false);
  const [custom, setCustom] = useState(false);
  const [library, setLibrary] = useState(false);
  const { design, designing, assets, assigned, priced, saved, savedDesign } = evidence ?? {};
  const catalog = useMemo(() => walkthroughs(isOpen && design ? {
    design,
    designing: !!designing,
    assets: !!assets,
    assigned: !!assigned,
    priced: !!priced,
    saved: !!saved,
    savedDesign: !!savedDesign,
  } : undefined, hasSceneModel, hasEnvironment),
  [isOpen, design, designing, assets, assigned, priced, saved, savedDesign, hasSceneModel, hasEnvironment]);
  if (!isOpen) return null;
  const tour = createProjectTourState({ hasEnvironment, hasSceneModel, hasCharacter, sceneReadiness });
  const { showPointers } = preferences;
  const oldConnected = !preferences.progress && preferences.stepIndex >= 4;
  const guide = oldConnected && preferences.guide === 'home' ? 'connected' : preferences.guide;
  const progress: TourProgress = preferences.progress ?? {
    [oldConnected ? 'connected' : 'home']: {
      stepIndex: preferences.stepIndex % 4,
      completed: [],
    },
  };
  const ids = Object.keys(catalog) as WalkthroughId[];
  const active = catalog[guide];
  const stepIndex = progress[guide]?.stepIndex ?? 0;
  const completed = progress[guide]?.completed ?? [];
  const change = (id: WalkthroughId, index = progress[id]?.stepIndex ?? 0, checks = progress[id]?.completed ?? []) => {
    setLibrary(false);
    setShowEnvironmentChoices(false);
    onPreferencesChange({
      guide: id,
      stepIndex: index,
      showPointers,
      progress: {
        ...progress,
        [id]: {
          stepIndex: index,
          completed: checks,
        },
      },
    });
  };
  const done = (id: WalkthroughId, i: number) => {
    const item = catalog[id].steps[i];
    return item.detected !== false && (!item.confirm || progress[id]?.completed.includes(i));
  };
  const count = (id: WalkthroughId) => id === 'scene' ? tour.completedStepCount
    : catalog[id].steps.filter((_, i) => done(id, i)).length;
  const total = (id: WalkthroughId) => id === 'scene' ? tour.totalStepCount : catalog[id].steps.length;
  const next = ids[(ids.indexOf(guide) + 1) % ids.length];
  const step = active.steps[stepIndex];
  const home = hasThreeDModule && !library && guide !== 'scene';
  const hints = home ? step.hints : sceneHints[tour.currentStep?.key ?? 'review'];
  const toggleHints = (
    <Button type="button" variant="outline" aria-pressed={showPointers}
      className="tour-pointer-toggle h-8 px-2 py-1 text-xs"
      onClick={() => onPreferencesChange({ ...preferences, showPointers: !showPointers })}>
      {showPointers ? 'Hide Pointers' : 'Show Pointers'}
    </Button>
  );
  const stepActions: Record<ProjectTourStepKey, () => void> = {
    environment: () => setShowEnvironmentChoices(open => !open),
    model: onOpenModelLibrary,
    character: onAddCharacter,
    review: onFrameScene,
  };
  const stepIcons = {
    environment: Map,
    model: Box,
    character: User,
    review: Focus,
  } satisfies Record<ProjectTourStepKey, typeof Box>;

  return (
    <SceneOverlay
      overlay={overlay}
      label="Project Tour"
      moveLabel="Move Project Tour panel"
      titleId="project-setup-title"
      aria-labelledby="project-setup-title"
      icon={<Sparkles className="h-4 w-4 text-cyan-500" aria-hidden="true" />}
      close={
        <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
          <span className="sr-only">Close Project Tour</span>
        </Button>
      }
      className="threed-workspace-panel threed-toolbar-dropdown-surface absolute right-3 top-10 z-[46] flex w-[min(28rem,calc(100%_-_2rem))] max-h-[calc(100%_-_4rem)] flex-col overflow-hidden rounded-xl border border-white/10 shadow-2xl backdrop-blur-md transition-opacity opacity-100"
    >
      <div className="min-h-0 overflow-y-auto overscroll-contain p-1.5">
        {hasThreeDModule && (
          <div className="mb-1.5 space-y-1 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <Button type="button" variant="outline" aria-expanded={library} className="h-8 px-2 text-xs"
                onClick={() => { setLibrary(!library); setCustom(false); }}>{library ? 'Back to tour' : 'Walkthrough Library'}</Button>
              <a href="/learn" target="_blank" rel="noopener noreferrer" className="underline">Learn</a>
              <a href="/learn/first-project" target="_blank" rel="noopener noreferrer" className="underline">Guide</a>
              <a href={guide === 'landscape' ? '/learn/videos/inglenook-exterior.mp4' : '/learn/videos/inglenook-design-to-3d.mp4'}
                target="_blank" rel="noopener noreferrer" className="underline">Demo</a>
            </div>
            {library ? (
              <>
                {projectId ? <Button type="button" variant="outline" className="h-8 w-full text-xs"
                  onClick={() => setCustom(!custom)}>{custom ? 'Built-in Walkthroughs' : 'Custom Walkthroughs'}</Button> : null}
                {custom ? <WalkthroughsCRUD projectId={projectId} pointers={showPointers} toggle={toggleHints} /> :
                  <WalkthroughLibrary catalog={catalog} guide={guide} progress={progress}
                    count={count} total={total} change={change} />}
              </>
            ) : count(guide) === total(guide) && (
              <div role="status" className="rounded-lg border border-emerald-500/50 px-2 py-1.5">
                <strong>{active.name} complete</strong>
                <p>{guide === 'scene' ? tour.steps.map(item => item.label).join(' / ') : active.steps.map(item => item.title).join(' / ')}</p>
                <button type="button" className="underline" onClick={() => change(next)}>Next: {catalog[next].name}</button>
              </div>
            )}
          </div>
        )}
        {home && (
          <div className="space-y-1.5 text-xs">
            <div aria-live="polite" aria-atomic="true" className="space-y-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-1.5">
              <p className="text-muted-foreground">{active.name} &middot; Step {stepIndex + 1} of {active.steps.length} &middot; {count(guide)} complete</p>
              <h3 className="text-sm font-semibold">{step.title}</h3>
              <ProjectTourHints key={guide + stepIndex} hints={hints} showPointers={showPointers} />
              {hints.some(([name]) => name === 'Model Library' || name === 'Terrain') && (
                <div className="pl-9">
                  {hints[0][0] === 'Terrain'
                    ? <Button type="button" className="h-8 text-xs" data-tour-action="terrain" onClick={onChooseTerrain}>Choose Terrain</Button>
                    : <Button type="button" className="h-8 text-xs" data-tour-action="model" onClick={onOpenModelLibrary}>Open Model Library</Button>}
                </div>
              )}
              {step.detected === false && step.confirm && (
                <p role="status" className="text-muted-foreground">Complete the action above to unlock this check.</p>
              )}
              {step.confirm ? (
                <label className="flex min-h-8 items-center gap-2">
                  <input type="checkbox" disabled={step.detected === false}
                    checked={!!done(guide, stepIndex)}
                    onChange={event => change(guide, stepIndex, event.target.checked
                      ? [...completed, stepIndex] : completed.filter(i => i !== stepIndex))} />
                  {step.confirm}
                </label>
              ) : <p role="status">{step.detected ? 'Step complete' : 'Waiting for Project changes'}</p>}
              {onFrameDesign && (guide === 'home' || guide === 'connected') && (
                <Button type="button" variant="outline" className="h-8 px-2 py-1 text-xs" onClick={onFrameDesign}>
                  Frame Design
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 [&_button]:px-2 [&_button]:text-xs">
              {toggleHints}
              <Button type="button" variant="outline" disabled={!stepIndex} className="h-8 px-2 py-1 text-xs"
                onClick={() => change(guide, stepIndex - 1)}>Back</Button>
              <Button type="button" className="h-8 px-2 py-1 text-xs" onClick={() => change(guide, (stepIndex + 1) % active.steps.length)}>
                {stepIndex === active.steps.length - 1 ? 'Restart Guide' : 'Next Step'}
              </Button>
            </div>

          </div>
        )}

        {!hasThreeDModule && (
          <div className="mt-1.5 rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2 py-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
              Step 1 · Project Foundation
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Add or assign an active ThreeD module in Project Settings. The Environment, Character, and Model libraries will become available here afterward.
            </p>
            <Button
              type="button"
              className="mt-2 h-auto min-h-8 w-full justify-start whitespace-normal py-1.5 text-left bg-cyan-600 text-xs text-white hover:bg-cyan-500"
              onClick={onOpenProjectSettings}
            >
              <ExternalLink className="h-4 w-4" />
              Add ThreeD Module in Project Settings
            </Button>
          </div>
        )}

        {hasThreeDModule && !library && !home && (
          <div className="space-y-1.5" data-tour-pointers={showPointers}>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-medium text-muted-foreground">
                <span>Project Foundation</span>
                <span>{tour.completedStepCount} / {tour.totalStepCount}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Project Tour progress" aria-valuemin={0} aria-valuemax={tour.totalStepCount} aria-valuenow={tour.completedStepCount}>
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-[width] duration-300" style={{ width: `${(tour.completedStepCount / tour.totalStepCount) * 100}%` }} />
              </div>
            </div>

            <ProjectTourHints key={tour.currentStep?.key} hints={hints} showPointers={showPointers} />
            {!tour.isComplete && tour.currentStep && (() => {
              const CurrentIcon = stepIcons[tour.currentStep.key];
              return (
                <div className="rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2 py-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
                    Recommended Next · Step {tour.currentStep.number}
                  </div>
                  <div className="mt-1 flex items-start gap-1.5">
                    <CurrentIcon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-medium">{tour.currentStep.label}</div>

                    </div>
                  </div>
                  {(tour.currentStep.key === 'model' || tour.currentStep.key === 'character') && (
                    <Button type="button" className="mt-2 h-auto min-h-8 w-full whitespace-normal py-1.5 bg-cyan-600 text-xs text-white hover:bg-cyan-500" data-tour-action={tour.currentStep.key} onClick={stepActions[tour.currentStep.key]}>
                      Open {tour.currentStep.key === 'character' ? 'Character Library' : 'Model Library'}
                    </Button>
                  )}
                  {tour.currentStep.key === 'character' && hasSceneModel && (
                    <Button type="button" size="sm" variant="outline" className="mt-2 text-xs" disabled={controlsBusy} onClick={onFrameModel}>
                      <Focus aria-hidden="true" className="size-3.5" />
                      Frame Placed Model
                    </Button>
                  )}
                  {tour.currentStep.key === 'review' && (
                    <div className="mt-2 space-y-2">
                      <p role="status" className="text-xs text-muted-foreground">
                        {sceneReadiness
                          ? `Waiting for ${[
                            !sceneReadiness.hasGround && 'ground',
                            !sceneReadiness.hasModel && 'a Model',
                            !sceneReadiness.hasCharacter && 'a Character',
                          ].filter(Boolean).join(', ')}. Use Frame Scene to check the view, or check asset visibility and load status.`
                          : 'Waiting for the Scene to report its ground and assets.'}
                      </p>
                      <Button type="button" size="sm" variant="outline" disabled={controlsBusy} data-tour-action="frame" onClick={onFrameScene}>Frame Scene</Button>
                    </div>
                  )}
                </div>
              );
            })()}

            {(tour.currentStep?.key === 'environment' || showEnvironmentChoices) && (
              <div className="space-y-2" aria-label="Environment choices">
                {canChooseStarterGround && <div className="grid grid-cols-2 gap-2">
                  {(['grass', 'soil'] as const).map(surface => (
                    <button key={surface} data-tour-action="ground" type="button" onClick={() => {
                      onChooseStarterGround(surface);
                      setShowEnvironmentChoices(false);
                    }} className="rounded-md border bg-muted/30 px-2 py-1 text-left hover:border-cyan-500">
                      <span className="block text-xs font-medium">{STARTER_GROUND_MAPS[surface].name}</span>
                      <span className="mt-1 block text-[11px] text-muted-foreground">{STARTER_GROUND_MAPS[surface].description}</span>
                    </button>
                  ))}
                </div>}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" data-tour-action="terrain" onClick={onChooseTerrain}>Choose Terrain</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={onAddEnvironment}>Browse Environment Models</Button>
                </div>
              </div>
            )}

            {tour.isComplete && (
              <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2 py-1.5">
                <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Ready to Review and Save
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Frame the Scene to check the ground and both assets, then save your Project.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={controlsBusy} data-tour-action="frame" onClick={onFrameScene}>Frame Scene</Button>
                  <Button type="button" size="sm" className="bg-emerald-600 text-xs text-white hover:bg-emerald-500" disabled={controlsBusy} onClick={onSaveProject}>Save Project</Button>
                </div>
                <p role="status" className={`mt-2 text-xs ${saveFailed ? 'text-destructive' : 'text-muted-foreground'}`}>
                  {saveMessage}
                </p>
                <div className="mt-1.5 border-t border-emerald-400/20 pt-2">
                  <p className="text-xs text-muted-foreground">See the Inglenook floor plan in 3D and watch a Soccer Scenario run.</p>
                  <Link
                    href="/learn/guides/project-video-walkthroughs"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-emerald-700 underline underline-offset-2 dark:text-emerald-300"
                  >
                    Watch Project Walkthroughs
                    <ExternalLink className="size-3" aria-hidden="true" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </Link>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" aria-label="Project setup steps">
              {tour.steps.map((step) => {
                const StepIcon = stepIcons[step.key];
                return (
                  <button
                    key={step.key}
                    type="button"
                    className={`rounded-md border px-2 py-1 text-left transition-colors ${step.complete
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : step.current
                        ? 'border-cyan-400/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                        : 'border-border/70 bg-muted/20 text-muted-foreground hover:border-cyan-400/30'}`}
                    aria-label={`Step ${step.number}: ${step.label}${step.complete ? ' (Complete)' : ''}`}
                    aria-current={step.current ? 'step' : undefined}
                    disabled={step.key === 'review' && (controlsBusy || (!step.current && !step.complete))}
                    onClick={stepActions[step.key]}
                  >
                    <span className="flex items-center gap-1 text-[10px] font-medium">
                      {step.complete ? <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" /> : <StepIcon className="h-3 w-3 shrink-0" aria-hidden="true" />}
                      Step {step.number}
                    </span>
                    <span className="mt-1 block break-words text-[10px] [overflow-wrap:anywhere]">{step.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1">
              {toggleHints}
              <Button type="button" variant="ghost" size="sm" className="h-auto min-h-7 max-w-full whitespace-normal py-1 text-[10px] text-muted-foreground" onClick={onOpenProjectSettings}>
                <ExternalLink className="h-3 w-3" /> Project Settings &amp; Coordinates
              </Button>
            </div>
          </div>
        )}

      </div>
    </SceneOverlay>
  );
}
