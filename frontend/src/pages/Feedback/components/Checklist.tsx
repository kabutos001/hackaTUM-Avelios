import type { CoverageStatus, Feedback, FeedbackChecklistItem } from '../../../types/api';
import { COVERAGE, PANEL } from '../constants';

const LEGEND: CoverageStatus[] = ['covered', 'partly', 'missed'];

/** A structured scheme (e.g. SOCRATES), one tile per item. */
export default function Checklist({
  checklist,
}: {
  checklist: NonNullable<Feedback['checklist']>;
}) {
  return (
    <section className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-xl font-bold">{checklist.title}</h2>
        <p className="text-vip-muted flex gap-4 text-xs">
          {LEGEND.map((status) => (
            <span key={status}>
              <span className={COVERAGE[status].text}>{COVERAGE[status].icon}</span>{' '}
              {COVERAGE[status].label}
            </span>
          ))}
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-2">
        {checklist.items.map((item) => (
          <ChecklistTile key={item.label} item={item} />
        ))}
      </ul>
    </section>
  );
}

function ChecklistTile({ item }: { item: FeedbackChecklistItem }) {
  const tone = COVERAGE[item.status];
  return (
    <li className={`bg-vip-inset rounded-md border-t-2 px-3 py-2.5 ${tone.border}`}>
      <p className="text-sm font-bold">
        <span className={tone.text}>{tone.icon}</span> {item.label}
      </p>
      <p className="text-vip-muted mt-0.5 text-xs">{item.note}</p>
    </li>
  );
}
