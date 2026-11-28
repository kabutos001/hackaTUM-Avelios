import { useEffect, useRef, useState } from 'react';

import type { Phase } from '../types';
import FeatherIcon from './FeatherIcon';

// Number of bars in the recording waveform. With ~60ms per RMS sample (see
// startStreamingCapture) this covers ~3.6 s of audio before the timeline
// starts scrolling.
const WAVEFORM_BAR_COUNT = 60;
const BAR_MIN_PX = 4;
const BAR_MAX_PX = 36;
// RMS levels rarely exceed ~0.3 in practice; gain-up so a normal voice fills
// most of the bar height.
const LEVEL_GAIN = 4;

interface ChatBottomBarProps {
  phase: Phase;
  /** Hands-free: the mic stays open while `phase` is 'recording', and the mic
   *  button mutes it instead of sending a turn. */
  handsFree: boolean;
  liveTranscript: string;
  /** Composer contents. Owned by ChatWindow's reducer so that submitting a
   *  turn moves the draft, the message list, and the phase together. */
  typedText: string;
  onTypedTextChange: (text: string) => void;
  onSendText: () => void;
  onMicToggle: () => void;
  onCancel: () => void;
  /** Live mic-input RMS history (newest pushed to the end). */
  levelsRef: React.RefObject<number[]>;
}

export default function ChatBottomBar({
  phase,
  handsFree,
  liveTranscript,
  typedText,
  onTypedTextChange,
  onSendText,
  onMicToggle,
  onCancel,
  levelsRef,
}: ChatBottomBarProps) {
  const isRecording = phase === 'recording';
  const isBusy = phase === 'processing';
  const canSend = Boolean(typedText.trim()) && !isRecording && !isBusy;

  const textareaRef = useAutoGrow(typedText);

  return (
    <div className="shrink-0 border-t border-gray-200 bg-white px-4 py-4 sm:px-6">
      {isRecording && (
        <RecordingStrip handsFree={handsFree} onCancel={onCancel} levelsRef={levelsRef} />
      )}

      {/* Input row */}
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          rows={1}
          placeholder={isRecording ? '' : 'Type your response, or use the microphone...'}
          // While recording the same slot shows the live transcript, so the
          // draft stays untouched and is still there when recording ends.
          value={isRecording ? liveTranscript : typedText}
          readOnly={isRecording}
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
          className="max-h-40 flex-1 resize-none rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 disabled:opacity-60"
        />

        {/* Mic button */}
        <div className="relative flex items-center justify-center">
          {isRecording && (
            <>
              <span className="pointer-events-none absolute inline-flex h-16 w-16 animate-ping rounded-full bg-red-400 opacity-20" />
              <span className="pointer-events-none absolute inline-flex h-12 w-12 animate-ping rounded-full bg-red-400 opacity-30 [animation-delay:0.3s]" />
            </>
          )}
          <button
            onClick={onMicToggle}
            disabled={isBusy}
            aria-label={
              isRecording ? (handsFree ? 'Mute microphone' : 'Send recording') : 'Start microphone'
            }
            className={[
              'relative z-10 flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200',
              isBusy ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:brightness-95',
              isRecording ? 'bg-red-600' : 'bg-gray-100',
            ].join(' ')}
          >
            {isBusy ? (
              <FeatherIcon
                name="loader"
                size={16}
                className={`animate-spin ${isRecording ? 'text-white' : 'text-gray-600'}`}
              />
            ) : (
              <FeatherIcon
                name="mic"
                size={16}
                className={isRecording ? 'text-white' : 'text-gray-600'}
              />
            )}
          </button>
        </div>

        {/* Send button — submits the composer as a typed turn. */}
        <button
          onClick={onSendText}
          disabled={!canSend}
          aria-label="Send"
          className="bg-vip-purple flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-all duration-200 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FeatherIcon name="send" size={16} className="text-white" />
        </button>
      </div>
    </div>
  );
}

// ── Recording strip ───────────────────────────────────────────────────────────

interface RecordingStripProps {
  handsFree: boolean;
  onCancel: () => void;
  levelsRef: React.RefObject<number[]>;
}

function RecordingStrip({ handsFree, onCancel, levelsRef }: RecordingStripProps) {
  const bars = useWaveformBars(levelsRef);
  const elapsed = useElapsedTime();

  return (
    <div className="mb-3 flex items-center gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
      {/* Pulsing red dot */}
      <div className="pointer-events-none relative flex h-10 w-10 shrink-0 items-center justify-center">
        <span className="absolute h-10 w-10 animate-ping rounded-full bg-red-300 opacity-30" />
        <span className="relative h-4 w-4 rounded-full bg-red-500" />
      </div>

      <div className="flex flex-col">
        <span className="text-sm font-semibold text-red-600">
          {handsFree ? 'Listening' : 'Recording'}
        </span>
        <span className="text-xs text-red-400">{elapsed}</span>
      </div>

      {/* Live waveform — bars fill left-to-right as the user speaks. Each bar
          maps to one RMS sample (~60 ms of audio) from the mic stream. */}
      <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden">
        {bars.map((h, i) => (
          <div
            key={i}
            className="bg-vip-purple w-1 rounded-full transition-[height] duration-75"
            style={{ height: `${h}px` }}
          />
        ))}
      </div>

      {!handsFree && (
        <button
          onClick={onCancel}
          className="ml-auto cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          Cancel
        </button>
      )}
    </div>
  );
}

// ── Hooks ──────────────────────────────────────────────────────────────────────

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

/**
 * Reads the rolling RMS history from `levelsRef` on every animation frame and
 * returns a stable-length array of bar heights in px.
 *
 * The bar at index 0 (leftmost) is the oldest level still in the window; the
 * bar at the right end is the newest. Until the buffer fills, the right side
 * stays at the minimum height — visually that paints the timeline from left
 * to right as the user speaks.
 */
function useWaveformBars(levelsRef: React.RefObject<number[]>): number[] {
  const [bars, setBars] = useState<number[]>(() =>
    Array.from({ length: WAVEFORM_BAR_COUNT }, () => BAR_MIN_PX)
  );

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const history = levelsRef.current ?? [];
      const next: number[] = new Array(WAVEFORM_BAR_COUNT);
      if (history.length < WAVEFORM_BAR_COUNT) {
        for (let i = 0; i < WAVEFORM_BAR_COUNT; i++) {
          next[i] = i < history.length ? levelToHeight(history[i]) : BAR_MIN_PX;
        }
      } else {
        const start = history.length - WAVEFORM_BAR_COUNT;
        for (let i = 0; i < WAVEFORM_BAR_COUNT; i++) {
          next[i] = levelToHeight(history[start + i]);
        }
      }
      setBars(next);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [levelsRef]);

  return bars;
}

function useElapsedTime(): string {
  const startRef = useRef(0);
  const [text, setText] = useState('00:00');
  useEffect(() => {
    startRef.current = performance.now();
    const id = window.setInterval(() => {
      const seconds = Math.floor((performance.now() - startRef.current) / 1000);
      const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
      const ss = String(seconds % 60).padStart(2, '0');
      setText(`${mm}:${ss}`);
    }, 500);
    return () => window.clearInterval(id);
  }, []);
  return text;
}

function levelToHeight(level: number): number {
  const scaled = Math.min(1, level * LEVEL_GAIN);
  return BAR_MIN_PX + scaled * (BAR_MAX_PX - BAR_MIN_PX);
}
