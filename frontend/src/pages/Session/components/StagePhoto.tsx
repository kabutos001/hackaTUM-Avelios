import { occupationLabel } from '../../../lib/patient';
import type { PatientCard } from '../../../types/api';
import { STAGE_STATUS } from '../constants';
import type { StageStatus } from '../types';

interface StagePhotoProps {
  patient: PatientCard & { image: string };
  status: StageStatus;
}

/** The patient in the consulting room, with what they are doing laid over it. */
export default function StagePhoto({ patient, status }: StagePhotoProps) {
  const tone = STAGE_STATUS[status];
  const ring = status === 'speaking' ? 'ring-vip-mint' : 'ring-transparent';

  return (
    <div
      className={`relative min-h-0 w-full flex-1 overflow-hidden rounded-xl ring-4 transition-colors duration-300 ${ring}`}
    >
      <img
        src={patient.image}
        alt={`${patient.name} in the consulting room`}
        className="absolute inset-0 h-full w-full object-cover object-[50%_25%]"
      />
      <p
        className={`bg-vip-bg/75 absolute top-4 left-4 flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold tracking-widest uppercase backdrop-blur-sm ${tone.text}`}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${tone.dot}`} />
        {tone.label}
      </p>
      <div className="from-vip-bg/90 absolute inset-x-0 bottom-0 bg-linear-to-t to-transparent px-5 pt-12 pb-4">
        <h2 className="text-2xl font-bold">
          {patient.name}, {patient.age}
        </h2>
        <p className="text-vip-muted text-sm">{occupationLabel(patient.occupation)}</p>
      </div>
    </div>
  );
}
