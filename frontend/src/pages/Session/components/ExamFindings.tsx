import type { ExaminationFinding } from '../../../types/api';
import { FINDING_STYLE } from '../constants';

/** The result of one examination, as the lab or the colleague reports it. */
export default function ExamFindings({ findings }: { findings: ExaminationFinding[] }) {
  return (
    <dl className="mt-4 flex flex-col gap-1.5">
      {findings.map((finding) => (
        <FindingRow key={finding.label} finding={finding} />
      ))}
    </dl>
  );
}

function FindingRow({ finding }: { finding: ExaminationFinding }) {
  const style = FINDING_STYLE[finding.flag];
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_1rem] gap-2">
      <dt className="text-vip-muted">{finding.label}</dt>
      <dd className={style.text}>{finding.value}</dd>
      <dd className={`text-right font-bold ${style.text}`}>{style.mark}</dd>
    </div>
  );
}
