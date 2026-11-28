import type { FeedbackTally } from '../../../types/api';
import {
  EYEBROW,
  METER_DEFAULT_SEGMENTS,
  METER_MAX_SEGMENTS,
  PANEL,
  RATING_TEXT,
} from '../constants';
import { rate } from '../utils';

// Meter geometry in SVG units: the bar is 100 wide, segments are 2 apart.
const GAP = 2;

interface TallyCardProps {
  label: string;
  tally: FeedbackTally;
}

/** "3 / 4" with a segmented meter and a sentence of comment. */
export default function TallyCard({ label, tally }: TallyCardProps) {
  const { count, total, comment } = tally;
  const segments = total >= 1 && total <= METER_MAX_SEGMENTS ? total : METER_DEFAULT_SEGMENTS;
  const width = (100 - GAP * (segments - 1)) / segments;
  // How many segments are filled, fractions included.
  const filled = total ? (count / total) * segments : 0;

  return (
    <section className={PANEL}>
      <h2 className={EYEBROW}>{label}</h2>
      <p className="mt-3 text-5xl font-bold">
        {count}
        <span className="text-vip-muted text-2xl"> / {total}</span>
      </p>
      <svg
        viewBox="0 0 100 3"
        preserveAspectRatio="none"
        className={`mt-4 h-1.5 w-full ${RATING_TEXT[rate(count, total)]}`}
        aria-hidden="true"
      >
        {Array.from({ length: segments }, (_, i) => (
          <g key={i}>
            <rect x={i * (width + GAP)} width={width} height="3" className="fill-vip-line" />
            <rect
              x={i * (width + GAP)}
              width={width * Math.min(1, Math.max(0, filled - i))}
              height="3"
              fill="currentColor"
            />
          </g>
        ))}
      </svg>
      <p className="text-vip-muted mt-4 text-sm">{comment}</p>
    </section>
  );
}
