import { useMemo } from 'react';

import type { EcgTrace } from '../../../../types/api';
import {
  BASELINE_MM,
  CAL_MM,
  DURATION_S,
  GRID_ROWS,
  HEIGHT_MM,
  RHYTHM_LEAD,
  ROW_MM,
  SEGMENT_S,
  WIDTH_MM,
} from './constants';
import EcgLeadTrace from './EcgLeadTrace';
import { beatOnsets, calibrationPath } from './utils';

/** A 12-lead resting ECG drawn from its parameters, on standard paper. */
export default function EcgChart({ trace }: { trace: EcgTrace }) {
  const onsets = useMemo(() => beatOnsets(trace), [trace]);
  const rows = [...GRID_ROWS, [RHYTHM_LEAD]];

  return (
    <div className="mt-4 overflow-x-auto rounded-xl">
      <svg
        viewBox={`0 0 ${WIDTH_MM} ${HEIGHT_MM}`}
        role="img"
        aria-label="12-lead ECG"
        className="block w-full min-w-[40rem] bg-[#fff6f3]"
      >
        <defs>
          <pattern id="ecg-small" width={1} height={1} patternUnits="userSpaceOnUse">
            <path d="M1 0 L0 0 L0 1" className="fill-none stroke-[#f7d4cc]" strokeWidth={0.08} />
          </pattern>
          <pattern id="ecg-large" width={5} height={5} patternUnits="userSpaceOnUse">
            <rect width={5} height={5} fill="url(#ecg-small)" />
            <path d="M5 0 L0 0 L0 5" className="fill-none stroke-[#eda99b]" strokeWidth={0.18} />
          </pattern>
        </defs>
        <rect width={WIDTH_MM} height={HEIGHT_MM} fill="url(#ecg-large)" />
        {rows.map((leads, row) => {
          const y0 = row * ROW_MM + BASELINE_MM;
          const segment = leads.length === 1 ? DURATION_S : SEGMENT_S;
          return (
            <g key={row}>
              <path
                d={calibrationPath(0.5, y0)}
                className="fill-none stroke-[#1b1b1b]"
                strokeWidth={0.28}
              />
              {leads.map((lead, column) => (
                <EcgLeadTrace
                  key={lead}
                  trace={trace}
                  lead={lead}
                  onsets={onsets}
                  startS={column * segment}
                  endS={(column + 1) * segment}
                  x0={CAL_MM}
                  y0={y0}
                />
              ))}
            </g>
          );
        })}
      </svg>
      <p className="text-vip-muted mt-1.5 text-[0.7rem]">25 mm/s · 10 mm/mV</p>
    </div>
  );
}
