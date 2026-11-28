import type { LiveProgress, TrainingSessionMessage } from '../../types/api';
import { INPUT_SAMPLE_RATE, MODEL_SAMPLE_RATE } from './constants';
import type {
  ExaminationsAction,
  ExaminationsState,
  ExamTileState,
  SessionAction,
  SessionState,
  StageCaption,
  StageStatus,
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

/** The caption under the patient. Speech in progress wins; otherwise the last
 *  finished turn stays up, so a missed word can be read back. */
export function stageCaption(state: SessionState): StageCaption | null {
  if (state.aiText) return { speaker: 'patient', text: state.aiText, live: true };
  if (state.liveTranscript) {
    return { speaker: 'student', text: state.liveTranscript, live: true };
  }
  const last = state.turns.at(-1);
  if (!last) return null;
  return { speaker: last.role === 'ai' ? 'patient' : 'student', text: last.text, live: false };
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
};

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'SET_PHASE':
      return { ...state, phase: action.phase };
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
): Promise<() => void> {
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

  worklet.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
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

  return () => {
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
  private playing = new Set<AudioBufferSourceNode>();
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
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.analyser);
    const startAt = Math.max(this.ctx.currentTime, this.nextTime);
    source.start(startAt);
    this.nextTime = startAt + buffer.duration;
    this.playing.add(source);
    source.onended = () => this.playing.delete(source);
  }

  /** Stop everything queued, e.g. when the user talks over the patient. Keeps
   *  the context: a new one created outside a tap would stay silent on iOS. */
  reset(): void {
    for (const source of this.playing) source.stop();
    this.playing.clear();
    this.nextTime = 0;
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
