import { useEffect, useState } from 'react';

import { getLiveProgress } from '../../../api/training-sessions';
import type { LiveProgress } from '../../../types/api';
import { mergeProgress } from '../utils';

/**
 * Checkmarks and unlocked examinations for the interview so far. Re-evaluated
 * whenever the number of patient replies changes (the first call, with no
 * replies yet, makes no model call and just unlocks the basic exams). Results
 * are merged, never replaced, so they also arrive safely out of order.
 */
export function useLiveProgress(trainingSessionId: string | undefined, replies: number) {
  const [progress, setProgress] = useState<LiveProgress | null>(null);

  useEffect(() => {
    if (!trainingSessionId) return;
    getLiveProgress(trainingSessionId)
      .then((next) => setProgress((prev) => mergeProgress(prev, next)))
      .catch((err: unknown) => console.warn('[progress] Could not update:', err));
  }, [trainingSessionId, replies]);

  return progress;
}
