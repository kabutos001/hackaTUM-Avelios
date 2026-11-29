import type { EcgLead, EcgTrace } from '../../../../types/api';
import {
  AF_SEED,
  DEFAULT_PR_S,
  DURATION_S,
  LIMB_ANGLE,
  MM_PER_MV,
  MM_PER_S,
  PRECORDIAL,
  SAMPLE_S,
  SEPTAL_Q,
} from './constants';

/** Amplitudes (mV) and widths of one lead's waves. */
interface LeadShape {
  p: number;
  q: number;
  qWidth: number;
  r: number;
  s: number;
  t: number;
  st: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const gauss = (u: number, centre: number, width: number) =>
  Math.exp(-(((u - centre) / width) ** 2));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** A small deterministic PRNG, so the irregular rhythm is the same on every render. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** When each beat starts, over the whole strip and a little before it. */
export function beatOnsets(trace: EcgTrace): number[] {
  const rr = 60 / Math.max(20, Math.min(220, trace.heart_rate));
  const random = mulberry32(AF_SEED);
  const onsets: number[] = [];
  for (let t = -rr * 0.6; t < DURATION_S; ) {
    onsets.push(t);
    t += trace.rhythm === 'atrial_fibrillation' ? rr * (0.65 + 0.7 * random()) : rr;
  }
  return onsets;
}

export function leadShape(trace: EcgTrace, lead: EcgLead): LeadShape {
  const stMm = trace.st_shift.find((s) => s.lead === lead)?.mm ?? 0;
  const pathologicQ = trace.q_waves.includes(lead);
  const inverted = trace.t_inverted.includes(lead);
  const angle = LIMB_ANGLE[lead];

  let base: { r: number; s: number; t: number; p: number };
  if (angle !== undefined) {
    const projection = Math.cos(rad(trace.axis_deg - angle));
    base = {
      r: 0.15 + Math.max(projection, 0) * 1.0,
      s: 0.1 + Math.max(-projection, 0) * 0.9,
      t: 0.3 * projection,
      p: 0.12 * Math.cos(rad(60 - angle)),
    };
  } else {
    base = PRECORDIAL[lead] ?? { r: 0.5, s: 0.5, t: 0.2, p: 0.1 };
  }

  return {
    p: trace.rhythm === 'sinus' ? base.p : 0,
    q: pathologicQ ? 0.35 : SEPTAL_Q.includes(lead) ? 0.08 : 0,
    qWidth: pathologicQ ? 0.018 : 0.008,
    r: pathologicQ ? base.r * 0.5 : base.r,
    s: base.s,
    t: inverted ? -Math.max(Math.abs(base.t), 0.2) : base.t,
    st: stMm / MM_PER_MV,
  };
}

/** The voltage (mV) of one beat, ``u`` seconds after its onset. */
function beatVoltage(u: number, trace: EcgTrace, shape: LeadShape): number {
  const pr = trace.rhythm === 'sinus' && trace.pr_ms > 0 ? trace.pr_ms / 1000 : DEFAULT_PR_S;
  const qrs = Math.max(0.06, trace.qrs_ms / 1000);
  const qt = Math.max(0.28, trace.qt_ms / 1000);
  const j = pr + qrs * 0.9;
  const tPeak = pr + qt - 0.1;

  return (
    shape.p * gauss(u, pr - 0.07, 0.022) -
    shape.q * gauss(u, pr + 0.012, shape.qWidth) +
    shape.r * gauss(u, pr + qrs * 0.45, qrs * 0.16) -
    shape.s * gauss(u, pr + qrs * 0.78, qrs * 0.13) +
    shape.st * sigmoid((u - j) / 0.006) * sigmoid(-(u - (tPeak + 0.03)) / 0.025) +
    shape.t * gauss(u, tPeak, qt * 0.11)
  );
}

/** Fibrillation waves on the baseline, a little different in every lead. */
function fibrillation(t: number, lead: EcgLead): number {
  const phase = lead.charCodeAt(lead.length - 1);
  return 0.035 * Math.sin(2 * Math.PI * 6.3 * t + phase) + 0.02 * Math.sin(2 * Math.PI * 8.7 * t);
}

/** The SVG path of ``lead`` from ``startS`` to ``endS``, its baseline at (x0, y0). */
export function tracePath(
  trace: EcgTrace,
  lead: EcgLead,
  onsets: number[],
  startS: number,
  endS: number,
  x0: number,
  y0: number
): string {
  const shape = leadShape(trace, lead);
  const af = trace.rhythm === 'atrial_fibrillation';
  const points: string[] = [];
  for (let t = startS; t <= endS + 1e-9; t += SAMPLE_S) {
    let mv = af ? fibrillation(t, lead) : 0;
    for (const onset of onsets) {
      const u = t - onset;
      if (u > -0.1 && u < 1) mv += beatVoltage(u, trace, shape);
    }
    const x = x0 + (t - startS) * MM_PER_S;
    const y = y0 - mv * MM_PER_MV;
    points.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M${points.join(' L')}`;
}

/** The 1 mV calibration pulse at the start of a row: 10 mm high, 5 mm wide. */
export function calibrationPath(x0: number, y0: number): string {
  const top = y0 - MM_PER_MV;
  return `M${x0} ${y0} L${x0 + 1} ${y0} L${x0 + 1} ${top} L${x0 + 4} ${top} L${x0 + 4} ${y0} L${x0 + 5} ${y0}`;
}
