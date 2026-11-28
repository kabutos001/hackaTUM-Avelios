import PatientAvatar from '../../../components/PatientAvatar';
import { occupationLabel } from '../../../lib/patient';
import type { PatientCard } from '../../../types/api';
import DifficultyMeter from './DifficultyMeter';

interface PatientTileProps {
  patient: PatientCard;
  /** This tile's session is being created. */
  starting: boolean;
  /** Some tile's session is being created. */
  disabled: boolean;
  onStart: () => void;
}

export default function PatientTile({ patient, starting, disabled, onStart }: PatientTileProps) {
  return (
    <article className="border-vip-line bg-vip-panel has-[:enabled]:hover:border-vip-mint relative flex flex-col gap-5 rounded-xl border p-6 transition-colors">
      <div className="flex items-center gap-4">
        <PatientAvatar name={patient.name} />
        <div>
          <h2 className="text-lg font-bold">
            {patient.name}, {patient.age}
          </h2>
          <p className="text-vip-muted text-sm">{occupationLabel(patient.occupation)}</p>
        </div>
      </div>

      <p className="text-lg leading-snug font-semibold">
        {patient.quote ? `“${patient.quote}”` : patient.summary}
      </p>

      <div className="mt-auto flex items-end justify-between gap-4 pt-6">
        {patient.difficulty ? <DifficultyMeter difficulty={patient.difficulty} /> : <span />}
        <button
          onClick={onStart}
          disabled={disabled}
          className="border-vip-mint text-vip-mint hover:bg-vip-mint hover:text-vip-ink shrink-0 cursor-pointer rounded-lg border px-5 py-2.5 text-sm font-bold transition-colors after:absolute after:inset-0 after:rounded-xl disabled:cursor-not-allowed disabled:opacity-50"
        >
          {starting ? 'Starting…' : 'Start interview'}
        </button>
      </div>
    </article>
  );
}
