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
    <article className="border-vip-line bg-vip-panel flex flex-col gap-5 rounded-xl border p-6">
      <div className="flex items-center gap-4">
        <PatientAvatar name={patient.name} />
        <div>
          <h2 className="text-lg font-bold">{patient.name}</h2>
          <p className="text-vip-muted text-sm">
            {patient.age} · {occupationLabel(patient.occupation)}
          </p>
        </div>
      </div>

      <p className="text-lg leading-snug font-semibold">
        {patient.quote ? `“${patient.quote}”` : patient.summary}
      </p>

      {patient.trait && (
        <span className="bg-vip-lilac/10 text-vip-lilac self-start rounded px-2.5 py-1 text-xs font-medium">
          {patient.trait}
        </span>
      )}

      <div className="mt-auto flex items-end justify-between gap-4 pt-6">
        {patient.difficulty ? <DifficultyMeter difficulty={patient.difficulty} /> : <span />}
        <button
          onClick={onStart}
          disabled={disabled}
          className="border-vip-mint text-vip-mint hover:bg-vip-mint hover:text-vip-ink cursor-pointer rounded-lg border px-5 py-2.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {starting ? 'Starting…' : 'Start interview'}
        </button>
      </div>
    </article>
  );
}
