import FeatherIcon from '../../../components/FeatherIcon';
import type { PatientCard } from '../../../types/api';
import type { StageCaption, StageStatus } from '../types';
import type { AudioQueue } from '../utils';
import StageAvatar from './StageAvatar';
import StageCaptionLine from './StageCaptionLine';
import StagePhoto from './StagePhoto';
import VoiceWaveform from './VoiceWaveform';

interface PatientStageProps {
  patient: PatientCard | null;
  status: StageStatus;
  caption: StageCaption | null;
  /** How the caption names the patient. */
  patientName: string;
  audioQueueRef: React.RefObject<AudioQueue | null>;
}

/** The patient in the room: who they are, what they are doing, how they sound. */
export default function PatientStage({
  patient,
  status,
  caption,
  patientName,
  audioQueueRef,
}: PatientStageProps) {
  const speaking = status === 'speaking';

  return (
    <section className="border-vip-line from-vip-panel to-vip-inset flex min-w-0 flex-[2] basis-0 flex-col items-center rounded-2xl border bg-linear-to-b p-5">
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

      <div className="mt-3 flex max-h-32 min-h-16 w-full max-w-3xl shrink-0 justify-center overflow-y-auto">
        <StageCaptionLine caption={caption} patientName={patientName} />
      </div>
    </section>
  );
}
