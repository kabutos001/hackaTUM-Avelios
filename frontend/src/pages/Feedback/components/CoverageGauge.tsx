import { EYEBROW, PANEL } from '../constants';

// A half circle of radius 50, drawn left to right.
const ARC = 'M 12 64 A 50 50 0 0 1 112 64';

export default function CoverageGauge({ found, total }: { found: number; total: number }) {
  const percent = total ? Math.round((found / total) * 100) : 0;

  return (
    <section className={PANEL}>
      <h2 className={EYEBROW}>History coverage</h2>
      <div className="mt-2 flex flex-col items-center">
        <svg viewBox="0 0 124 72" className="w-48" role="img" aria-label={`${percent} percent`}>
          <path d={ARC} fill="none" strokeWidth="14" className="stroke-vip-line" />
          <path
            d={ARC}
            fill="none"
            strokeWidth="14"
            pathLength={100}
            strokeDasharray={`${percent} 100`}
            className="stroke-vip-mint"
          />
          <text x="62" y="62" textAnchor="middle" className="fill-white text-2xl font-bold">
            {percent}%
          </text>
        </svg>
        <p className="text-vip-muted mt-2 text-sm">
          {found} of {total} facts uncovered
        </p>
      </div>
    </section>
  );
}
