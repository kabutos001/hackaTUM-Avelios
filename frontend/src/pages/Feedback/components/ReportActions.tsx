import { Link } from 'react-router';

interface ReportActionsProps {
  patientFirstName: string;
  onDownload: () => void;
  /** Start a new interview with the same patient. Absent for the sample report. */
  onAgain?: () => void;
  starting: boolean;
}

const OUTLINE = 'cursor-pointer rounded-lg border px-5 py-2.5 text-sm font-bold transition-colors';

export default function ReportActions({
  patientFirstName,
  onDownload,
  onAgain,
  starting,
}: ReportActionsProps) {
  return (
    <div className="flex flex-wrap justify-end gap-3">
      <button onClick={onDownload} className={`border-vip-line hover:bg-vip-line ${OUTLINE}`}>
        Download transcript
      </button>
      <Link to="/" className={`border-vip-mint text-vip-mint hover:bg-vip-mint/10 ${OUTLINE}`}>
        Choose another patient
      </Link>
      {onAgain && (
        <button
          onClick={onAgain}
          disabled={starting}
          className="bg-vip-mint text-vip-ink cursor-pointer rounded-lg px-5 py-2.5 text-sm font-bold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {starting ? 'Starting…' : `Interview ${patientFirstName} again`}
        </button>
      )}
    </div>
  );
}
