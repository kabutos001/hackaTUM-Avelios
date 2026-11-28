import PatientAvatar from '../../../components/PatientAvatar';
import { occupationLabel } from '../../../lib/patient';
import type { PatientCard } from '../../../types/api';
import { STAGE_STATUS } from '../constants';
import type { StageStatus } from '../types';
import type { AudioQueue } from '../utils';
import StageWaveform from './StageWaveform';

interface PatientStageProps {
  patient: PatientCard | null;
  status: StageStatus;
  levelsRef: React.RefObject<number[]>;
  audioQueueRef: React.RefObject<AudioQueue | null>;
}

/** The patient in the room: who they are, what they are doing, how they sound. */
export default function PatientStage({
  patient,
  status,
  levelsRef,
  audioQueueRef,
}: PatientStageProps) {
  const tone = STAGE_STATUS[status];
  const halo = status === 'speaking' ? 'bg-vip-mint/10' : 'bg-white/5';

  return (
    <section className="border-vip-line from-vip-panel to-vip-inset flex w-2/5 max-w-xl shrink-0 flex-col items-center rounded-2xl border bg-linear-to-b p-8">
      <p
        className={`flex items-center gap-2 self-start text-xs font-bold tracking-widest uppercase ${tone.text}`}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${tone.dot}`} />
        {tone.label}
      </p>

      {/* The avatar lane's space: PatientAvatar is the placeholder. */}
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className={`rounded-full p-7 transition-colors duration-300 ${halo}`}>
          <div className={`rounded-full p-7 transition-colors duration-300 ${halo}`}>
            {patient && <PatientAvatar name={patient.name} size="xl" />}
          </div>
        </div>
      </div>

      <div className={tone.text}>
        <StageWaveform status={status} levelsRef={levelsRef} audioQueueRef={audioQueueRef} />
      </div>

      {patient && (
        <div className="mt-6 text-center">
          <h2 className="text-2xl font-bold">
            {patient.name}, {patient.age}
          </h2>
          <p className="text-vip-muted mt-1 text-sm">{occupationLabel(patient.occupation)}</p>
        </div>
      )}
    </section>
  );
}
