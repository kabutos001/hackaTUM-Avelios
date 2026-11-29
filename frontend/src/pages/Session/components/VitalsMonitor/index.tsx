import type { VitalsReading } from '../../../../types/api';
import { VITAL_TILES, type VitalTileSpec } from './constants';

/** The vital signs as a bedside monitor shows them: numbers, no verdict.
 * Only what the doctor asked for was measured, so only that appears. */
export default function VitalsMonitor({ vitals }: { vitals: VitalsReading }) {
  const measured = VITAL_TILES.flatMap((spec) => {
    const value = spec.read(vitals);
    return value === null ? [] : [{ spec, value }];
  });

  return (
    <ul className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-black p-3 sm:grid-cols-3">
      {measured.map(({ spec, value }) => (
        <VitalTile key={spec.label} spec={spec} value={value} />
      ))}
    </ul>
  );
}

function VitalTile({ spec, value }: { spec: VitalTileSpec; value: string }) {
  return (
    <li className="rounded-lg border border-white/10 px-3 py-2">
      <div className={`flex items-baseline justify-between text-xs font-bold ${spec.color}`}>
        <span>{spec.label}</span>
        <span className="opacity-70">{spec.unit}</span>
      </div>
      <div className={`mt-1 font-mono text-3xl leading-none font-bold ${spec.color}`}>{value}</div>
    </li>
  );
}
