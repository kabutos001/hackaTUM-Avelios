import type { EcgLead } from '../../../../types/api';

// Standard paper: 25 mm/s and 10 mm/mV. SVG units are millimetres.
export const MM_PER_S = 25;
export const MM_PER_MV = 10;
export const SAMPLE_S = 0.004;

// The usual print: three rows of four leads, 2.5 s each, then a 10 s rhythm strip.
export const SEGMENT_S = 2.5;
export const DURATION_S = 10;
export const GRID_ROWS: EcgLead[][] = [
  ['I', 'aVR', 'V1', 'V4'],
  ['II', 'aVL', 'V2', 'V5'],
  ['III', 'aVF', 'V3', 'V6'],
];
export const RHYTHM_LEAD: EcgLead = 'II';
export const ROW_MM = 25;
// Baseline of a row, from the row's top.
export const BASELINE_MM = 15;
// Room on the left for the 1 mV calibration pulse.
export const CAL_MM = 6;
export const WIDTH_MM = CAL_MM + DURATION_S * MM_PER_S + 2;
export const HEIGHT_MM = (GRID_ROWS.length + 1) * ROW_MM + 2;

// Hexaxial angles of the limb leads, in degrees.
export const LIMB_ANGLE: Partial<Record<EcgLead, number>> = {
  I: 0,
  II: 60,
  III: 120,
  aVR: -150,
  aVL: -30,
  aVF: 90,
};

// Typical precordial amplitudes in mV: R grows and S shrinks from V1 to V6.
export const PRECORDIAL: Partial<Record<EcgLead, { r: number; s: number; t: number; p: number }>> =
  {
    V1: { r: 0.2, s: 0.9, t: 0.08, p: 0.05 },
    V2: { r: 0.4, s: 1.2, t: 0.35, p: 0.08 },
    V3: { r: 0.7, s: 0.7, t: 0.4, p: 0.1 },
    V4: { r: 1.2, s: 0.4, t: 0.35, p: 0.1 },
    V5: { r: 1.3, s: 0.2, t: 0.3, p: 0.1 },
    V6: { r: 1.0, s: 0.1, t: 0.25, p: 0.1 },
  };

// Leads with a small normal septal q wave.
export const SEPTAL_Q: EcgLead[] = ['I', 'aVL', 'V5', 'V6'];

// PR used to place the QRS when there is no P wave (atrial fibrillation).
export const DEFAULT_PR_S = 0.16;

// Same irregular rhythm on every render of the same trace.
export const AF_SEED = 7;
