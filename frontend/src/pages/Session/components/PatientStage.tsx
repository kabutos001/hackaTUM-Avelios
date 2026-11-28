import FeatherIcon from '../../../components/FeatherIcon';
import type { PatientCard } from '../../../types/api';
import type { StageStatus } from '../types';
import type { AudioQueue } from '../utils';
import PatientRecord from './PatientRecord';
import StageAvatar from './StageAvatar';
import StagePhoto from './StagePhoto';
import VoiceWaveform from './VoiceWaveform';

interface PatientStageProps {
  patient: PatientCard | null;
  status: StageStatus;
  audioQueueRef: React.RefObject<AudioQueue | null>;
}

/** The patient in the room: who they are, what they are doing, how they sound. */
export default function PatientStage({ patient, status, audioQueueRef }: PatientStageProps) {
  const speaking = status === 'speaking';

  return (
    <section className="border-vip-line from-vip-panel to-vip-inset flex w-[88%] min-w-0 shrink-0 snap-center flex-col items-center rounded-2xl border bg-linear-to-b p-3 md:flex-[2] md:basis-0 md:p-5">
      {patient?.image ? (
        <StagePhoto patient={{ ...patient, image: patient.image }} status={status} />
      ) : (
        <StageAvatar patient={patient} status={status} />
      )}

      {/* The patient's voice, and only theirs: the student's is in the composer. */}
      <div
        className={`mt-4 flex shrink-0 items-center gap-3 ${speaking ? 'text-vip-mint' : 'text-vip-muted/50'}`}
      >
        <FeatherIcon name="volume-2" size={18} />
        <VoiceWaveform
          active={speaking}
          readLevel={() => audioQueueRef.current?.level() ?? 0}
          className="h-9"
        />
      </div>

      {/* What is said is heard, not shown: the student has to listen. */}
      {patient && (
        <div className="mt-3 flex w-full shrink-0 justify-center">
          <PatientRecord patient={patient} />
        </div>
      )}
    </section>
  );
}
