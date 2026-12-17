'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  fetchThreeDProjectSession,
  type ThreeDProjectSessionData,
} from '@/libraries/services/map/threed-project-session-core';

export type ThreeDProjectSessionLoadOutcome =
  | { status: 'default' }
  | { status: 'loaded'; session: ThreeDProjectSessionData }
  | { status: 'unavailable' }
  | { status: 'api-error'; error: string }
  | { status: 'network-error'; error: unknown }
  | { status: 'cancelled' };

export function useThreeDProjectSessionLoader(supportSessionId?: string) {
  const loadSequenceRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);

  const beginProjectTransition = useCallback(() => {
    loadSequenceRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(true);
  }, []);

  const loadProjectSession = useCallback(async (
    projectId: string | null,
    onOutcome: (outcome: ThreeDProjectSessionLoadOutcome) => void | Promise<void>,
  ): Promise<void> => {
    const loadSequence = loadSequenceRef.current + 1;
    loadSequenceRef.current = loadSequence;
    abortRef.current?.abort();
    const abortController = new AbortController();
    abortRef.current = abortController;
    setLoading(true);

    try {
      let outcome: ThreeDProjectSessionLoadOutcome = { status: 'default' };
      if (projectId) {
        try {
          const result = await fetchThreeDProjectSession(projectId, abortController.signal, supportSessionId);
          outcome = result.success
            ? { status: 'loaded', session: result.session }
            : result.unavailable ? { status: 'unavailable' } : { status: 'api-error', error: result.error };
        } catch (error) {
          outcome = abortController.signal.aborted || loadSequenceRef.current !== loadSequence
            ? { status: 'cancelled' }
            : { status: 'network-error', error };
        }
      }

      if (loadSequenceRef.current !== loadSequence || outcome.status === 'cancelled') return;
      await onOutcome(outcome);
    } finally {
      if (loadSequenceRef.current === loadSequence) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }, [supportSessionId]);

  useEffect(() => () => {
    loadSequenceRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  return {
    loading,
    beginProjectTransition,
    loadProjectSession,
  };
}
