import type { CoverageStatus, Feedback, FeedbackTone } from '../../types/api';
import type { Rating } from './types';

/** `/session/sample/feedback` shows the report filled from `sample.ts`. */
export const SAMPLE_ID = 'sample';

export const VERDICT_LABEL: Record<Feedback['diagnosisVerdict'], string> = {
  correct: 'Correct',
  partly: 'Partly right',
  incorrect: 'Not quite',
};

export const VERDICT_CLASSES: Record<Feedback['diagnosisVerdict'], string> = {
  correct: 'bg-vip-mint/15 text-vip-mint',
  partly: 'bg-vip-amber/15 text-vip-amber',
  incorrect: 'bg-vip-coral/15 text-vip-coral',
};

export const RATING_TEXT: Record<Rating, string> = {
  good: 'text-vip-mint',
  warn: 'text-vip-amber',
  bad: 'text-vip-coral',
};

export const COVERAGE: Record<
  CoverageStatus,
  { icon: string; label: string; text: string; border: string }
> = {
  covered: { icon: '✓', label: 'Covered', text: 'text-vip-mint', border: 'border-vip-mint' },
  partly: { icon: '◐', label: 'Partly', text: 'text-vip-amber', border: 'border-vip-amber' },
  missed: { icon: '✕', label: 'Missed', text: 'text-vip-coral', border: 'border-vip-coral' },
};

export const PHASE_TONE: Record<FeedbackTone, { fill: string; dot: string }> = {
  neutral: { fill: 'fill-vip-blue', dot: 'bg-vip-blue' },
  good: { fill: 'fill-vip-mint', dot: 'bg-vip-mint' },
  warn: { fill: 'fill-vip-amber', dot: 'bg-vip-amber' },
};

export const MARKER_FILL = { good: 'fill-vip-mint', missed: 'fill-vip-coral' };

// The report keeps praise short: the best moment plus this many points.
export const MAX_WENT_WELL = 2;

export const COUNT_WORD = ['', 'One thing', 'Two things', 'Three things'];

// A meter shows one segment per item up to this many, and four above it.
export const METER_MAX_SEGMENTS = 5;
export const METER_DEFAULT_SEGMENTS = 4;

export const PANEL = 'border-vip-line bg-vip-panel rounded-xl border p-6';
export const EYEBROW = 'text-vip-muted text-xs font-bold tracking-widest uppercase';
