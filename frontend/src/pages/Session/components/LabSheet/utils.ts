import type { FindingFlag, LabValue } from '../../../../types/api';

/** H or L as the laboratory prints it next to a value out of range. */
export function labFlag(lab: LabValue): FindingFlag {
  if (lab.low !== null && lab.value < lab.low) return 'low';
  if (lab.high !== null && lab.value > lab.high) return 'high';
  return 'normal';
}

export function referenceRange(lab: LabValue): string {
  if (lab.low !== null && lab.high !== null) return `${lab.low} – ${lab.high}`;
  if (lab.high !== null) return `< ${lab.high}`;
  if (lab.low !== null) return `> ${lab.low}`;
  return '';
}
