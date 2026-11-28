import type { StageCaption } from '../types';

interface StageCaptionLineProps {
  caption: StageCaption | null;
  patientName: string;
}

/** What is being said right now, under the patient. Replaces the transcript. */
export default function StageCaptionLine({ caption, patientName }: StageCaptionLineProps) {
  if (!caption) {
    return (
      <p className="text-vip-muted text-center text-sm">
        {patientName} is waiting. Tap the microphone and start the conversation, or type.
      </p>
    );
  }

  const isPatient = caption.speaker === 'patient';
  return (
    <p className={`text-center text-base leading-relaxed ${caption.live ? '' : 'opacity-60'}`}>
      <span
        className={`mr-2 text-xs font-bold uppercase ${isPatient ? 'text-vip-mint' : 'text-vip-lilac'}`}
      >
        {isPatient ? patientName : 'You'}
      </span>
      {caption.text}
    </p>
  );
}
