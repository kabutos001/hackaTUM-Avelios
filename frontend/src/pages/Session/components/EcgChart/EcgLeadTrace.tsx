import type { EcgLead, EcgTrace } from '../../../../types/api';
import { MM_PER_S } from './constants';
import { tracePath } from './utils';

interface EcgLeadTraceProps {
  trace: EcgTrace;
  lead: EcgLead;
  onsets: number[];
  startS: number;
  endS: number;
  x0: number;
  y0: number;
}

/** One lead's stretch of the print, with its name and a mark where it starts. */
export default function EcgLeadTrace({
  trace,
  lead,
  onsets,
  startS,
  endS,
  x0,
  y0,
}: EcgLeadTraceProps) {
  const x = x0 + startS * MM_PER_S;
  return (
    <g>
      <path
        d={tracePath(trace, lead, onsets, startS, endS, x, y0)}
        className="fill-none stroke-[#1b1b1b]"
        strokeWidth={0.28}
        strokeLinejoin="round"
      />
      {startS > 0 && (
        <line
          x1={x}
          x2={x}
          y1={y0 - 3}
          y2={y0 + 3}
          className="stroke-[#1b1b1b]"
          strokeWidth={0.3}
        />
      )}
      <text x={x + 1} y={y0 - 9} fontSize={3} className="fill-[#1b1b1b] font-bold">
        {lead}
      </text>
    </g>
  );
}
