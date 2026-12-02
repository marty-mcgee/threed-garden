'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import type { ProjectScenarioGuideState } from '@/libraries/services/threed/markers/project-view-state-core';

type Slot = { element: HTMLDivElement; projectId: number; scenarioId: number | null; guide?: ProjectScenarioGuideState };
const SlotContext = createContext<Slot | null>(null);
const RegisterContext = createContext<((slot: Slot | null) => void) | null>(null);

export function ScenarioRunSlotProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<Slot | null>(null);
  return <RegisterContext.Provider value={setSlot}><SlotContext.Provider value={slot}>{children}</SlotContext.Provider></RegisterContext.Provider>;
}

export function ScenarioRunSlot({ projectId, scenarioId, guide }: Omit<Slot, 'element'>) {
  const register = useContext(RegisterContext);
  const attach = useCallback((element: HTMLDivElement | null) => {
    register?.(element ? { element, projectId, scenarioId, guide } : null);
  }, [register, projectId, scenarioId, guide]);
  return <div ref={attach} />;
}

export function useScenarioRunSlot() {
  return useContext(SlotContext);
}
