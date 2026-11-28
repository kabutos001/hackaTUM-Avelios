import FeatherIcon from '../../../components/FeatherIcon';
import type { Phase } from '../types';

interface MicButtonProps {
  phase: Phase;
  handsFree: boolean;
  onClick: () => void;
}

/**
 * Push-to-talk: tap to record (coral), tap again to send. Hands-free: tap to
 * open the mic (it pulses while open), tap again to mute.
 */
export default function MicButton({ phase, handsFree, onClick }: MicButtonProps) {
  const isRecording = phase === 'recording';
  const isBusy = phase === 'processing';
  const recordingTurn = isRecording && !handsFree;
  const fill = isBusy
    ? 'bg-vip-line text-vip-muted cursor-not-allowed'
    : recordingTurn
      ? 'bg-vip-coral text-white cursor-pointer'
      : 'bg-vip-mint text-vip-ink cursor-pointer hover:brightness-110';

  return (
    <div className="relative flex shrink-0 items-center justify-center">
      {isRecording && (
        <span
          className={`pointer-events-none absolute h-14 w-14 animate-ping rounded-full opacity-40 ${recordingTurn ? 'bg-vip-coral' : 'bg-vip-mint'}`}
        />
      )}
      <button
        onClick={onClick}
        disabled={isBusy}
        aria-label={
          isRecording ? (handsFree ? 'Mute microphone' : 'Send recording') : 'Start microphone'
        }
        className={`ring-vip-mint/20 relative flex h-14 w-14 items-center justify-center rounded-full ring-4 transition-all duration-200 ${fill}`}
      >
        <FeatherIcon
          name={isBusy ? 'loader' : 'mic'}
          size={22}
          className={isBusy ? 'animate-spin' : undefined}
        />
      </button>
    </div>
  );
}
