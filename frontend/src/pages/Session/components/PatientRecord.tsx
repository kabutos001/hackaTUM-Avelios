import type { PatientCard } from '../../../types/api';

/** Who the patient is, in one line, and what the practice record says. */
export default function PatientRecord({ patient }: { patient: PatientCard }) {
  return (
    <div className="w-full max-w-3xl">
      <p className="text-sm">{patient.summary}</p>
      {patient.history.length > 0 && (
        <ul className="text-vip-muted mt-2 flex flex-col gap-0.5 text-xs">
          {patient.history.map((line) => (
            <HistoryLine key={line} line={line} />
          ))}
        </ul>
      )}
    </div>
  );
}

function HistoryLine({ line }: { line: string }) {
  return (
    <li className="flex gap-2">
      <span aria-hidden="true">·</span>
      {line}
    </li>
  );
}
