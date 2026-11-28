import PatientAvatar from '../../../components/PatientAvatar';
import { occupationLabel } from '../../../lib/patient';
import type { PatientCard } from '../../../types/api';
import { STAGE_STATUS } from '../constants';
import type { StageStatus } from '../types';

interface StageAvatarProps {
  patient: PatientCard | null;
  status: StageStatus;
}

/** A patient without a picture: initials in a halo. */
export default function StageAvatar({ patient, status }: StageAvatarProps) {
  const tone = STAGE_STATUS[status];
  const halo = status === 'speaking' ? 'bg-vip-mint/10' : 'bg-white/5';

  return (
    <div className="flex w-full flex-1 flex-col items-center">
      <p
        className={`flex items-center gap-2 self-start text-xs font-bold tracking-widest uppercase ${tone.text}`}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${tone.dot}`} />
        {tone.label}
      </p>
      <div className="flex flex-1 flex-col items-center justify-center">
        <div className={`rounded-full p-7 transition-colors duration-300 ${halo}`}>
          {patient && <PatientAvatar name={patient.name} size="xl" />}
        </div>
        {patient && (
          <div className="mt-4 text-center">
            <h2 className="text-2xl font-bold">
              {patient.name}, {patient.age}
            </h2>
            <p className="text-vip-muted mt-0.5 text-sm">{occupationLabel(patient.occupation)}</p>
          </div>
        )}
      </div>
    </div>
  );
}
