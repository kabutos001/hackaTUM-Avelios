import type { Feedback } from '../../types/api';

export const VERDICT_LABEL: Record<Feedback['diagnosisVerdict'], string> = {
  correct: 'Correct',
  partly: 'Partly right',
  incorrect: 'Not quite',
};

export const VERDICT_CLASSES: Record<Feedback['diagnosisVerdict'], string> = {
  correct: 'bg-green-50 text-green-700',
  partly: 'bg-amber-50 text-amber-700',
  incorrect: 'bg-red-50 text-red-700',
};
