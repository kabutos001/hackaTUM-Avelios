import { useCallback, useEffect, useReducer } from 'react';

import { getExaminations, requestExamination } from '../../../api/training-sessions';
import type { ExaminationsState } from '../types';
import { examinationsReducer } from '../utils';

const INITIAL: ExaminationsState = { catalog: [], requested: [], pending: null, error: null };

/** The examination catalogue and what this session has requested, with findings. */
export function useExaminations(trainingSessionId: string | undefined) {
  const [state, dispatch] = useReducer(examinationsReducer, INITIAL);

  useEffect(() => {
    if (!trainingSessionId) return;
    getExaminations(trainingSessionId)
      .then(({ catalog, requested }) => dispatch({ type: 'LOADED', catalog, requested }))
      .catch((err: unknown) => console.warn('[examinations] Could not load:', err));
  }, [trainingSessionId]);

  const request = useCallback(
    /** Resolves true once the findings are in. */
    async (exam: string, request: string): Promise<boolean> => {
      if (!trainingSessionId) return false;
      dispatch({ type: 'REQUEST_START', exam });
      try {
        const examination = await requestExamination(trainingSessionId, exam, request);
        dispatch({ type: 'REQUEST_DONE', examination });
        return true;
      } catch (err) {
        dispatch({
          type: 'REQUEST_FAILED',
          error: err instanceof Error ? err.message : 'The examination failed.',
        });
        return false;
      }
    },
    [trainingSessionId]
  );

  return { ...state, request };
}
