import type { LiveProgress, TrainingSessionMessage } from '../../types/api';
import { FLUSH_TIMEOUT_MS, INPUT_SAMPLE_RATE, MODEL_SAMPLE_RATE } from './constants';
import type {
  ExaminationsAction,
  ExaminationsState,
  ExamTileState,
  SessionAction,
  SessionState,
  StageStatus,
  StopCapture,
  TurnData,
} from './types';

// Convert a persisted message row into the in-memory turn shape. System
// messages are dropped — none are written today, and the chat UI has no place
// to show them yet.
export function persistedToTurn(m: TrainingSessionMessage): TurnData | null {
  if (m.role === 'system') return null;
  return {
    id: m.id,
    role: m.role === 'user' ? 'user' : 'ai',
    text: m.text,
    timestamp: m.createdAt,
  };
}

/** What the stage shows. A reply in progress wins: in hands-free the mic stays
 *  open (`recording`) while the patient speaks. */
export function stageStatus(state: SessionState): StageStatus {
  if (state.aiText) return 'speaking';
  if (state.phase === 'processing') return 'thinking';
  if (state.phase === 'recording') return 'listening';
  return 'ready';
}

// ── Live progress ──────────────────────────────────────────────────────────────

/**
 * Fold a fresh evaluation into what is already shown. Each evaluation is a new
 * model call over the whole transcript and can miss something an earlier one
 * saw, so unlocked exams only ever grow: nothing locks again. The newest
 * wording of a request wins, since each call reads the whole conversation.
 */
export function mergeProgress(prev: LiveProgress | null, next: LiveProgress): LiveProgress {
  if (!prev) return next;
  const fresh = new Map(next.unlockedExams.map((u) => [u.exam, u]));
  const kept = prev.unlockedExams.map((u) => fresh.get(u.exam) ?? u);
  const keptIds = new Set(kept.map((u) => u.exam));
  return { unlockedExams: [...kept, ...next.unlockedExams.filter((u) => !keptIds.has(u.exam))] };
}

export function examinationsReducer(
  state: ExaminationsState,
  action: ExaminationsAction
): ExaminationsState {
  switch (action.type) {
    case 'LOADED':
      return { ...state, catalog: action.catalog, requested: action.requested };
    case 'REQUEST_START':
      return { ...state, pending: action.exam, error: null };
    case 'REQUEST_DONE':
      return {
        ...state,
        requested: [
          ...state.requested.filter((e) => e.exam !== action.examination.exam),
          action.examination,
        ],
        pending: null,
      };
    case 'REQUEST_FAILED':
      return { ...state, pending: null, error: action.error };
    default:
      return state;
  }
}

// ── Reducer ────────────────────────────────────────────────────────────────────

export const initialState: SessionState = {
  phase: 'idle',
  sessionId: crypto.randomUUID(),
  turns: [],
  liveTranscript: '',
  aiText: '',
  typedText: '',
  error: null,
  connected: false,
  noSpeech: false,
};

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'SET_PHASE':
      // The "didn't catch that" hint lasts until the student tries again.
      return {
        ...state,
        phase: action.phase,
        noSpeech: state.noSpeech && action.phase === 'idle',
      };
    case 'NO_SPEECH':
      return { ...state, phase: 'idle', noSpeech: true };
    case 'SET_CONNECTED':
      return { ...state, connected: action.value };
    case 'SET_LIVE_TRANSCRIPT':
      return { ...state, liveTranscript: action.text };
    case 'SET_AI_TEXT':
      return { ...state, aiText: action.text };
    case 'ADD_TURN':
      return { ...state, turns: [...state.turns, action.turn] };
    case 'LOAD_PERSISTED_TURNS':
      // One-shot rehydration on session resume. Keeps any turns that already
      // accumulated locally (rare — only if the user started speaking before
      // the fetch resolved) and prepends history so order stays correct.
      return { ...state, turns: [...action.turns, ...state.turns] };
    case 'SET_TYPED_TEXT':
      return { ...state, typedText: action.text };
    case 'SUBMIT_TEXT_TURN':
      // A spoken turn gets its user bubble from the Live API's transcript on
      // the way back; a typed one has no such echo, so it's added here.
      return {
        ...state,
        turns: [...state.turns, action.turn],
        typedText: '',
        phase: 'processing',
        noSpeech: false,
      };
    case 'SET_ERROR':
      return { ...state, error: action.error };
    default:
      return state;
  }
}

// ── PCM capture — one buffered recording (dictation) ──────────────────────────

export interface PcmCapture {
  stop(): ArrayBuffer;
  cancel(): void;
}

export async function startPcmCapture(): Promise<PcmCapture> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      sampleRate: INPUT_SAMPLE_RATE,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
    },
  });

  const ctx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
  await ctx.audioWorklet.addModule('/pcm-processor.js');

  const source = ctx.createMediaStreamSource(stream);
  const worklet = new AudioWorkletNode(ctx, 'pcm-processor');
  const chunks: ArrayBuffer[] = [];

  worklet.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
    chunks.push(e.data);
  };

  source.connect(worklet);

  function cleanup() {
    worklet.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  }

  return {
    stop(): ArrayBuffer {
      cleanup();
      const total = chunks.reduce((sum, b) => sum + b.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(new Uint8Array(chunk), offset);
        offset += chunk.byteLength;
      }
      return merged.buffer;
    },
    cancel(): void {
      cleanup();
    },
  };
}

// ── PCM capture — streaming (live mode) ───────────────────────────────────────

/**
 * RMS over an int16 PCM chunk, normalised to 0..1.
 *
 * Used to drive the live recording waveform — we don't need a perfectly
 * calibrated meter, just a smooth proxy for "how loud right now".
 */
function rmsLevel(pcmBytes: ArrayBuffer): number {
  const samples = new Int16Array(pcmBytes);
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] / 0x8000;
    sumSquares += v * v;
  }
  return Math.sqrt(sumSquares / samples.length);
}

export interface StreamingCaptureOptions {
  /**
   * Called periodically (~every 60 ms) with the average RMS over recent
   * chunks, normalised 0..1. Used to drive the live waveform meter.
   */
  onLevel?: (level: number) => void;
}

export async function startStreamingCapture(
  onChunk: (chunk: ArrayBuffer) => void,
  options: StreamingCaptureOptions = {}
): Promise<StopCapture> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      sampleRate: INPUT_SAMPLE_RATE,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
    },
  });

  const ctx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
  await ctx.audioWorklet.addModule('/pcm-processor.js');

  const source = ctx.createMediaStreamSource(stream);
  const worklet = new AudioWorkletNode(ctx, 'pcm-processor');

  // Aggregate RMS across the chunks that fall inside a ~60 ms window so the
  // visual update rate is bounded regardless of how fast the worklet emits.
  const LEVEL_INTERVAL_MS = 60;
  let levelAcc = 0;
  let levelCount = 0;
  let lastLevelEmit = performance.now();
  let flushed = () => {};

  worklet.port.onmessage = (e: MessageEvent<ArrayBuffer | 'flushed'>) => {
    if (e.data === 'flushed') {
      flushed();
      return;
    }
    onChunk(e.data);
    if (options.onLevel) {
      levelAcc += rmsLevel(e.data);
      levelCount += 1;
      const now = performance.now();
      if (now - lastLevelEmit >= LEVEL_INTERVAL_MS) {
        options.onLevel(levelAcc / levelCount);
        levelAcc = 0;
        levelCount = 0;
        lastLevelEmit = now;
      }
    }
  };

  source.connect(worklet);

  return async (flush = false) => {
    if (flush) {
      // The worklet posts whole 256 ms chunks. Ask for the rest, which arrives
      // through `onChunk` like any other, so the last word is not cut off.
      await new Promise<void>((resolve) => {
        flushed = resolve;
        worklet.port.postMessage('flush');
        // A worklet that never answers must not hold up the turn.
        setTimeout(resolve, FLUSH_TIMEOUT_MS);
      });
    }
    worklet.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
}

// ── AudioQueue — live mode playback ───────────────────────────────────────────

export class AudioQueue {
  private ctx: AudioContext;
  private nextTime = 0;
  // Each scheduled chunk: when it starts (context time) and how far into the
  // reply it is (seconds of reply audio before it).
  private playing = new Map<AudioBufferSourceNode, { startAt: number; offset: number }>();
  // Seconds of the current reply enqueued so far.
  private replySeconds = 0;
  // Set when the reply was cut short: nothing of it past this point is played.
  private cutAt: number | null = null;
  // Everything played passes through here, so `level()` can report it.
  private analyser: AnalyserNode;
  private samples: Float32Array<ArrayBuffer>;

  /** Construct inside a tap handler: iOS only lets audio start from a gesture. */
  constructor() {
    this.ctx = new AudioContext({ sampleRate: MODEL_SAMPLE_RATE });
    void this.ctx.resume();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.connect(this.ctx.destination);
    this.samples = new Float32Array(this.analyser.fftSize);
  }

  /** How loud the patient is right now (RMS, 0..1). Drives the stage waveform. */
  level(): number {
    this.analyser.getFloatTimeDomainData(this.samples);
    let sumSquares = 0;
    for (const v of this.samples) sumSquares += v * v;
    return Math.sqrt(sumSquares / this.samples.length);
  }

  enqueue(pcmBytes: ArrayBuffer): void {
    const int16 = new Int16Array(pcmBytes);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 0x8000;
    }
    const buffer = this.ctx.createBuffer(1, float32.length, MODEL_SAMPLE_RATE);
    buffer.copyToChannel(float32, 0);
    const offset = this.replySeconds;
    this.replySeconds += buffer.duration;
    if (this.cutAt !== null && offset >= this.cutAt) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.analyser);
    const startAt = Math.max(this.ctx.currentTime, this.nextTime);
    source.start(startAt);
    this.nextTime = startAt + buffer.duration;
    this.playing.set(source, { startAt, offset });
    source.onended = () => this.playing.delete(source);
  }

  /**
   * Stop the current reply `seconds` in. The model sends audio faster than it
   * is spoken, so most of a reply is still queued here: whatever lies past
   * that point is dropped before it is heard.
   */
  truncate(seconds: number): void {
    this.cutAt = seconds;
    let end = 0;
    for (const [source, { startAt, offset }] of this.playing) {
      // How much of this chunk lies before the cut.
      const keep = Math.min(seconds - offset, source.buffer?.duration ?? 0);
      if (keep <= 0) {
        source.stop();
        this.playing.delete(source);
        continue;
      }
      source.stop(startAt + keep);
      end = Math.max(end, startAt + keep);
    }
    // The next reply follows what was kept, not what was dropped.
    this.nextTime = end;
  }

  /** The reply is over: the next audio to arrive belongs to a new one. */
  endReply(): void {
    this.replySeconds = 0;
    this.cutAt = null;
  }

  /** Stop everything queued, e.g. when the user talks over the patient. Keeps
   *  the context: a new one created outside a tap would stay silent on iOS. */
  reset(): void {
    for (const source of this.playing.keys()) source.stop();
    this.playing.clear();
    this.nextTime = 0;
    this.endReply();
  }

  close(): void {
    void this.ctx.close();
  }
}

/** The tile state for one exam. */
export function examTileState(
  exam: string,
  examinations: ExaminationsState,
  progress: LiveProgress | null
): ExamTileState {
  if (examinations.requested.some((e) => e.exam === exam)) return 'done';
  if (examinations.pending === exam) return 'pending';
  if (!progress?.unlockedExams.some((u) => u.exam === exam)) return 'locked';
  if (examinations.pending) return 'busy';
  return 'available';
}
