import type { FeedbackFact, TrainingSessionMessage } from '../../types/api';
import type { Rating } from './types';

/** "most of", as in "You found most of Werner's story". */
export function storyShare(found: number, total: number): string {
  const share = total ? found / total : 0;
  if (share === 1) return 'all of';
  if (share >= 0.6) return 'most of';
  if (share >= 0.3) return 'some of';
  return 'little of';
}

export function rate(count: number, total: number): Rating {
  const share = total ? count / total : 0;
  if (share >= 0.75) return 'good';
  if (share >= 0.4) return 'warn';
  return 'bad';
}

/** Facts that matter for the diagnosis first; otherwise the case's own order. */
export function keyFirst(facts: FeedbackFact[]): FeedbackFact[] {
  return [...facts].sort((a, b) => Number(b.key) - Number(a.key));
}

/** "11 min 24 s · 28 Nov, 14:08": from the session's start to the last saved turn,
 *  the same span the report's timeline covers. */
export function interviewSpan(
  startedAt: string,
  messages: TrainingSessionMessage[]
): string | null {
  if (messages.length === 0) return null;
  const start = new Date(startedAt);
  const end = new Date(messages[messages.length - 1].createdAt);
  const seconds = Math.round((end.getTime() - start.getTime()) / 1000);
  const day = start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const time = start.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s · ${day}, ${time}`;
}

/** Split off the first sentence, so it can be set in bold. */
export function splitLead(text: string): [string, string] {
  const end = text.search(/[.!?]\s/);
  return end === -1 ? ['', text] : [text.slice(0, end + 1), text.slice(end + 1)];
}

export function transcriptText(messages: TrainingSessionMessage[], patientName: string): string {
  return messages
    .filter((m) => m.role !== 'system')
    .map((m) => `${m.role === 'user' ? 'Student' : patientName}: ${m.text}`)
    .join('\n\n');
}

/** Hand the browser a text file to save. */
export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

// Rough width of one character of a `text-xs` label, and the space kept between labels.
const LABEL_CHAR_PX = 6.6;
const LABEL_GAP_PX = 10;

export interface PlacedLabel {
  x: number;
  row: number;
  /** Set to the left of its marker, because it would run off the right edge. */
  flip: boolean;
}

/** Spread timeline labels over as few rows as possible without letting any two overlap.
 *  `texts` and `positions` (in px) are in the same order, sorted by time. */
export function placeLabels(texts: string[], positions: number[], width: number): PlacedLabel[] {
  const rowEnds: number[] = [];
  return texts.map((text, i) => {
    const x = positions[i];
    const labelWidth = text.length * LABEL_CHAR_PX;
    const flip = x + labelWidth > width && x - labelWidth >= 0;
    const left = flip ? x - labelWidth : x;
    let row = rowEnds.findIndex((end) => end + LABEL_GAP_PX <= left);
    if (row === -1) row = rowEnds.push(0) - 1;
    rowEnds[row] = left + labelWidth;
    return { x, row, flip };
  });
}
