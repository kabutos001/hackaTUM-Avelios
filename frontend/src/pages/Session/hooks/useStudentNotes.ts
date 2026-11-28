import { useEffect, useState } from 'react';

import { NOTES_STORAGE_PREFIX } from '../constants';

/** The student's free-text notes, kept in localStorage per session. */
export function useStudentNotes(trainingSessionId: string | undefined) {
  const key = NOTES_STORAGE_PREFIX + (trainingSessionId ?? '');
  const [notes, setNotes] = useState(() => {
    try {
      return localStorage.getItem(key) ?? '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, notes);
    } catch {
      // Storage full or blocked: the notes still last for this page load.
    }
  }, [key, notes]);

  return [notes, setNotes] as const;
}
