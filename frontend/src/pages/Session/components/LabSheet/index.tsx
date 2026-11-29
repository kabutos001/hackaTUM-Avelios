import type { LabValue } from '../../../../types/api';
import { FINDING_STYLE } from '../../constants';
import { labFlag, referenceRange } from './utils';

/** The lab results as the laboratory prints them: value, unit, reference range. */
export default function LabSheet({ labs }: { labs: LabValue[] }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-vip-muted border-vip-line border-b text-xs">
          <tr>
            <th className="py-1.5 pr-3 font-bold">Parameter</th>
            <th className="py-1.5 pr-3 text-right font-bold">Result</th>
            <th className="w-4 py-1.5" />
            <th className="py-1.5 pr-3 font-bold">Unit</th>
            <th className="py-1.5 font-bold">Reference</th>
          </tr>
        </thead>
        <tbody>
          {labs.map((lab) => (
            <LabRow key={lab.name} lab={lab} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LabRow({ lab }: { lab: LabValue }) {
  const style = FINDING_STYLE[labFlag(lab)];
  return (
    <tr className="border-vip-line/50 border-b last:border-0">
      <td className="py-1.5 pr-3">{lab.name}</td>
      <td className={`py-1.5 pr-3 text-right font-mono ${style.text}`}>{lab.value}</td>
      <td className={`py-1.5 font-mono font-bold ${style.text}`}>{style.mark}</td>
      <td className="text-vip-muted py-1.5 pr-3">{lab.unit}</td>
      <td className="text-vip-muted py-1.5 font-mono whitespace-nowrap">{referenceRange(lab)}</td>
    </tr>
  );
}
