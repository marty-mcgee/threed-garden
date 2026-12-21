'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Box, CheckCircle2, ExternalLink, Focus, Map, Sparkles, User, X } from 'lucide-react';
import { useProjectOverlayPosition } from './ProjectOverlayLayout';
import { STARTER_GROUND_MAPS, type StarterGroundMap } from '@/libraries/services/threed/ground-maps/project-ground-map-core';
import { Button } from '@/components/ui/button';
import {
  createProjectTourState,
  type ProjectTourStepKey,
  type ProjectTourSceneReadiness,
} from '@/libraries/services/project/project-tour-core';

export function ProjectSetupPanel({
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
  if (!isOpen) return null;
  const tour = createProjectTourState({ hasEnvironment, hasSceneModel, hasCharacter, sceneReadiness });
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
    <section ref={overlay.ref} style={overlay.style}
      className={`threed-workspace-panel threed-toolbar-dropdown-surface absolute right-3 top-10 z-30 w-[min(28rem,calc(100%_-_2rem))] max-h-[calc(100%_-_4rem)] overflow-y-auto overscroll-contain rounded-xl border border-white/10 shadow-2xl backdrop-blur-md transition-opacity opacity-100`}
      aria-labelledby="project-setup-title"
    >
      <div className="h-1 bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-500" />
      <div className="p-3">
        <div {...overlay.handle} className={`${overlay.handle.className} flex items-start justify-between gap-3`}>
          <div className="flex min-w-0 gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 ring-1 ring-cyan-400/30">
              <Sparkles className="h-4 w-4 text-cyan-500" aria-hidden="true" />
            </div>
            <div>
              <h2 id="project-setup-title" className="text-base font-semibold">
                Project Tour
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {!hasThreeDModule
                  ? 'Connect the ThreeD module before adding Scene assets.'
                  : tour.isComplete
                    ? 'Continue exploring or revisit any step.'
                    : 'Build a Scene with an Environment, a Model, and a Character.'}
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={onClose}>
            <X className="h-3.5 w-3.5" />
            <span className="sr-only">Close Project Tour</span>
          </Button>
        </div>
        {!hasThreeDModule && (
          <div className="mt-3 rounded-lg border border-cyan-400/25 bg-cyan-500/10 p-3">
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

        {hasThreeDModule && (
          <div className="mt-3 space-y-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-medium text-muted-foreground">
                <span>Project Foundation</span>
                <span>{tour.completedStepCount} / {tour.totalStepCount}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Project Tour progress" aria-valuemin={0} aria-valuemax={tour.totalStepCount} aria-valuenow={tour.completedStepCount}>
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-[width] duration-300" style={{ width: `${(tour.completedStepCount / tour.totalStepCount) * 100}%` }} />
              </div>
            </div>

            {!tour.isComplete && tour.currentStep && (() => {
              const CurrentIcon = stepIcons[tour.currentStep.key];
              return (
                <div className="rounded-lg border border-cyan-400/30 bg-cyan-500/10 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
                    Recommended Next · Step {tour.currentStep.number}
                  </div>
                  <div className="mt-2 flex items-start gap-2">
                    <CurrentIcon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-medium">{tour.currentStep.label}</div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{tour.currentStep.description}</p>
                    </div>
                  </div>
                  {(tour.currentStep.key === 'model' || tour.currentStep.key === 'character') && (
                    <Button type="button" className="mt-2 h-auto min-h-8 w-full whitespace-normal py-1.5 bg-cyan-600 text-xs text-white hover:bg-cyan-500" onClick={stepActions[tour.currentStep.key]}>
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
                      <Button type="button" size="sm" variant="outline" disabled={controlsBusy} onClick={onFrameScene}>Frame Scene</Button>
                    </div>
                  )}
                </div>
              );
            })()}

            {(tour.currentStep?.key === 'environment' || showEnvironmentChoices) && (
              <div className="space-y-2" aria-label="Environment choices">
                {canChooseStarterGround && <div className="grid grid-cols-2 gap-2">
                  {(['grass', 'soil'] as const).map(surface => (
                    <button key={surface} type="button" onClick={() => {
                      onChooseStarterGround(surface);
                      setShowEnvironmentChoices(false);
                    }} className="rounded-md border bg-muted/30 px-3 py-2 text-left hover:border-cyan-500">
                      <span className="block text-xs font-medium">{STARTER_GROUND_MAPS[surface].name}</span>
                      <span className="mt-1 block text-[11px] text-muted-foreground">{STARTER_GROUND_MAPS[surface].description}</span>
                    </button>
                  ))}
                </div>}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={onChooseTerrain}>Choose Terrain</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={onAddEnvironment}>Browse Environment Models</Button>
                </div>
              </div>
            )}

            {tour.isComplete && (
              <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3">
                <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Ready to Review and Save
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Frame the Scene to check the ground and both assets, then save your Project.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={controlsBusy} onClick={onFrameScene}>Frame Scene</Button>
                  <Button type="button" size="sm" className="bg-emerald-600 text-xs text-white hover:bg-emerald-500" disabled={controlsBusy} onClick={onSaveProject}>Save Project</Button>
                </div>
                <p role="status" className={`mt-2 text-xs ${saveFailed ? 'text-destructive' : 'text-muted-foreground'}`}>
                  {saveMessage}
                </p>
                <div className="mt-3 border-t border-emerald-400/20 pt-2">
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
                    className={`rounded-md border p-2 text-left transition-colors ${step.complete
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

            <div className="flex justify-end">
              <Button type="button" variant="ghost" size="sm" className="h-auto min-h-7 max-w-full whitespace-normal py-1 text-[10px] text-muted-foreground" onClick={onOpenProjectSettings}>
                <ExternalLink className="h-3 w-3" /> Project Settings &amp; Coordinates
              </Button>
            </div>
          </div>
        )}

      </div>
    </section>
  );
}
