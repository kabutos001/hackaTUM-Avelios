import { useEffect, useRef } from 'react';

import FeatherIcon from '../../../components/FeatherIcon';
import Switch from '../../../components/Switch';
import { COMPOSER_PLACEHOLDER } from '../constants';
import type { Phase } from '../types';
import MicButton from './MicButton';
import VoiceWaveform from './VoiceWaveform';

interface ComposerProps {
  phase: Phase;
  /** Hands-free: the mic stays open while `phase` is 'recording', and the mic
   *  button mutes it instead of sending a turn. */
  handsFree: boolean;
  /** The last recording held no speech: say so where the eye already is. */
  noSpeech: boolean;
  /** Composer contents. Owned by the session reducer so that submitting a
   *  turn moves the draft, the message list, and the phase together. */
  typedText: string;
  onTypedTextChange: (text: string) => void;
  onSendText: () => void;
  onMicToggle: () => void;
  /** Push-to-talk: drop the recording in progress. */
  onCancel: () => void;
  onToggleHandsFree: () => void;
  onEnd: () => void;
  /** Mic level history; the last entry is the newest (see startStreamingCapture). */
  levelsRef: React.RefObject<number[]>;
}

export default function Composer({
  phase,
  handsFree,
  noSpeech,
  typedText,
  onTypedTextChange,
  onSendText,
  onMicToggle,
  onCancel,
  onToggleHandsFree,
  onEnd,
  levelsRef,
}: ComposerProps) {
  const isRecording = phase === 'recording';
  const isBusy = phase === 'processing';
  const canSend = Boolean(typedText.trim()) && !isRecording && !isBusy;

  const textareaRef = useAutoGrow(typedText);

  const placeholder = isBusy
    ? COMPOSER_PLACEHOLDER.processing
    : !isRecording
      ? noSpeech
        ? COMPOSER_PLACEHOLDER.noSpeech
        : COMPOSER_PLACEHOLDER.idle
      : handsFree
        ? COMPOSER_PLACEHOLDER.handsFree
        : COMPOSER_PLACEHOLDER.pushToTalk;

  return (
    <div className="border-vip-line bg-vip-panel flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border px-4 py-3 md:flex-nowrap md:px-5">
      {/* A row of its own on a phone; the controls go below it. */}
      <div className="flex min-w-0 flex-1 basis-full items-center gap-4 md:basis-0">
        {isRecording ? (
          // While the mic is open the keyboard is off, and the student sees their
          // own voice arrive. The draft is kept for when the mic closes.
          <div className="text-vip-lilac flex min-w-0 flex-1 items-center gap-3 py-1">
            <FeatherIcon name="mic" size={18} />
            <VoiceWaveform
              active
              readLevel={() => levelsRef.current.at(-1) ?? 0}
              className="h-9 min-w-0"
            />
            <span className="text-vip-muted truncate text-sm">{placeholder}</span>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            rows={1}
            placeholder={placeholder}
            value={typedText}
            disabled={isBusy}
            onChange={(e) => onTypedTextChange(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends, Shift+Enter makes a newline. Skipped mid-IME so
              // composing in a language that uses Enter to accept a candidate
              // doesn't fire the turn early.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSend) onSendText();
              }
            }}
            className="placeholder:text-vip-muted/70 max-h-40 min-w-0 flex-1 resize-none bg-transparent py-2 text-base outline-none disabled:opacity-60"
          />
        )}

        {canSend && (
          <button
            onClick={onSendText}
            aria-label="Send"
            className="text-vip-mint hover:bg-vip-mint/10 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors"
          >
            <FeatherIcon name="send" size={18} />
          </button>
        )}

        {isRecording && !handsFree && (
          <button
            onClick={onCancel}
            className="text-vip-muted shrink-0 cursor-pointer text-sm font-medium hover:text-white"
          >
            Cancel
          </button>
        )}
      </div>

      <Switch checked={handsFree} onChange={onToggleHandsFree} label="Hands-free" />
      <MicButton phase={phase} handsFree={handsFree} onClick={onMicToggle} />

      <button
        onClick={onEnd}
        aria-label="End interview"
        className="border-vip-coral text-vip-coral hover:bg-vip-coral/10 shrink-0 cursor-pointer rounded-lg border px-4 py-2.5 text-sm font-bold transition-colors"
      >
        End<span className="hidden md:inline"> interview</span>
      </button>
    </div>
  );
}

/**
 * Grows the composer with its contents, up to the max-height set in CSS (past
 * which it scrolls). Height is reset to `auto` before each measurement so the
 * textarea can shrink again when text is deleted, not just grow.
 */
function useAutoGrow(value: string): React.RefObject<HTMLTextAreaElement | null> {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return ref;
}
