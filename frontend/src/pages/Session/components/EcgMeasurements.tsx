import type { ExaminationFinding } from '../../../types/api';

/** The intervals the machine prints above the trace. Numbers only: reading
 * the ST segments and waves is left to the student. */
export default function EcgMeasurements({ findings }: { findings: ExaminationFinding[] }) {
  return (
    <ul className="text-vip-muted mt-4 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs">
      {findings.map((finding) => (
        <Measurement key={finding.label} finding={finding} />
      ))}
    </ul>
  );
}

function Measurement({ finding }: { finding: ExaminationFinding }) {
  return (
    <li>
      {finding.label} <span className="text-white">{finding.value}</span>
    </li>
  );
}
