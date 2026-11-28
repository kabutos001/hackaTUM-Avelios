import { clock } from '../../../lib/clock';
import type { Feedback, FeedbackTimelineMarker, FeedbackTimelinePhase } from '../../../types/api';
import { MARKER_FILL, PANEL, PHASE_TONE } from '../constants';

// Vertical layout of the drawing, in px: two rows of marker labels, then the bar.
const MARKER_ROWS = [14, 34];
const BAR_Y = 46;
const BAR_HEIGHT = 12;
// Past this share of the width a label is set to the left of its marker.
const FLIP_AT = 0.7;

interface TimelineProps {
  timeline: NonNullable<Feedback['timeline']>;
  className: string;
}

/** The conversation as a bar of phases, with moments marked above it. */
export default function Timeline({ timeline, className }: TimelineProps) {
  const end = Math.max(1, ...timeline.phases.map((phase) => phase.endSeconds));
  const percent = (seconds: number) => `${(seconds / end) * 100}%`;

  return (
    <section className={`${PANEL} ${className}`}>
      <h2 className="text-xl font-bold">How the conversation went</h2>
      <svg className="mt-4 h-16 w-full" role="img" aria-label="Timeline of the conversation">
        {timeline.markers.map((marker, i) => (
          <MarkerLabel
            key={marker.atSeconds}
            marker={marker}
            x={percent(marker.atSeconds)}
            y={MARKER_ROWS[i % MARKER_ROWS.length]}
            flip={marker.atSeconds / end > FLIP_AT}
          />
        ))}
        {timeline.phases.map((phase) => (
          <rect
            key={phase.label}
            x={percent(phase.startSeconds)}
            y={BAR_Y}
            width={percent(phase.endSeconds - phase.startSeconds)}
            height={BAR_HEIGHT}
            rx="2"
            // The panel-coloured outline reads as a gap between phases.
            className={`stroke-vip-panel stroke-2 ${PHASE_TONE[phase.tone].fill}`}
          />
        ))}
      </svg>
      <ul className="text-vip-muted mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {timeline.phases.map((phase) => (
          <PhaseLegend key={phase.label} phase={phase} />
        ))}
      </ul>
      <p className="mt-5 text-sm leading-relaxed">{timeline.comment}</p>
    </section>
  );
}

interface MarkerLabelProps {
  marker: FeedbackTimelineMarker;
  x: string;
  y: number;
  flip: boolean;
}

function MarkerLabel({ marker, x, y, flip }: MarkerLabelProps) {
  const text = `${marker.label} ${clock(marker.atSeconds)}`;
  return (
    <text
      x={x}
      y={y}
      textAnchor={flip ? 'end' : 'start'}
      className={`text-xs font-medium ${MARKER_FILL[marker.kind]}`}
    >
      {flip ? `${text} ▼` : `▼ ${text}`}
    </text>
  );
}

function PhaseLegend({ phase }: { phase: FeedbackTimelinePhase }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`h-2 w-2 rounded-sm ${PHASE_TONE[phase.tone].dot}`} />
      {phase.label}
      {phase.note && ` · ${phase.note}`}
    </li>
  );
}
