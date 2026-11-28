import { clock } from '../../../lib/clock';
import type { Feedback, FeedbackTimelineMarker, FeedbackTimelinePhase } from '../../../types/api';
import { MARKER_FILL, PANEL, PHASE_TONE } from '../constants';
import { useWidth } from '../hooks/useWidth';
import { placeLabels } from '../utils';

// Vertical layout of the drawing, in px: rows of marker labels, then the bar.
const ROW_HEIGHT = 18;
const FIRST_ROW_Y = 13;
const BAR_GAP = 6;
const BAR_HEIGHT = 12;

interface TimelineProps {
  timeline: NonNullable<Feedback['timeline']>;
  className: string;
}

/** The conversation as a bar of phases, with moments marked above it. */
export default function Timeline({ timeline, className }: TimelineProps) {
  const end = Math.max(1, ...timeline.phases.map((phase) => phase.endSeconds));
  const percent = (seconds: number) => `${(seconds / end) * 100}%`;
  const [ref, width] = useWidth<SVGSVGElement>();
  const markers = [...timeline.markers].sort((a, b) => a.atSeconds - b.atSeconds);
  const placed = placeLabels(
    markers.map(markerText),
    markers.map((marker) => (marker.atSeconds / end) * width),
    width
  );
  const rows = Math.max(1, ...placed.map((label) => label.row + 1));
  const barY = FIRST_ROW_Y + (rows - 1) * ROW_HEIGHT + BAR_GAP;

  return (
    <section className={`${PANEL} ${className}`}>
      <h2 className="text-xl font-bold">How the conversation went</h2>
      <svg
        ref={ref}
        height={barY + BAR_HEIGHT}
        className="mt-4 w-full"
        role="img"
        aria-label="Timeline of the conversation"
      >
        {width > 0 &&
          markers.map((marker, i) => (
            <MarkerLabel
              key={i}
              marker={marker}
              x={placed[i].x}
              y={FIRST_ROW_Y + placed[i].row * ROW_HEIGHT}
              flip={placed[i].flip}
            />
          ))}
        {timeline.phases.map((phase, i) => (
          <rect
            key={i}
            x={percent(phase.startSeconds)}
            y={barY}
            width={percent(phase.endSeconds - phase.startSeconds)}
            height={BAR_HEIGHT}
            rx="2"
            // The panel-coloured outline reads as a gap between phases.
            className={`stroke-vip-panel stroke-2 ${PHASE_TONE[phase.tone].fill}`}
          />
        ))}
      </svg>
      <ul className="text-vip-muted mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {timeline.phases.map((phase, i) => (
          <PhaseLegend key={i} phase={phase} />
        ))}
      </ul>
      <p className="mt-5 text-sm leading-relaxed">{timeline.comment}</p>
    </section>
  );
}

interface MarkerLabelProps {
  marker: FeedbackTimelineMarker;
  x: number;
  y: number;
  flip: boolean;
}

function markerText(marker: FeedbackTimelineMarker): string {
  return `▼ ${marker.label} ${clock(marker.atSeconds)}`;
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
