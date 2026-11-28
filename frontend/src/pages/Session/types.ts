import type { Examination, ExaminationCatalogItem } from '../../types/api';

export type Phase = 'idle' | 'recording' | 'processing';

/** What the patient on the stage is doing, as shown to the student. */
export type StageStatus = 'ready' | 'listening' | 'thinking' | 'speaking';

/**
 * Closes the microphone. With `flush`, the audio still buffered in the capture
 * (up to a quarter of a second) is delivered first; await it before telling
 * the backend that the turn is over.
 */
export type StopCapture = (flush?: boolean) => Promise<void>;

export interface TurnData {
  id: string;
  role: 'user' | 'ai';
  text: string;
  timestamp: string;
}

export interface SessionState {
  phase: Phase;
  /** Client-side id for this page load; tags the WebSocket in backend logs. */
  sessionId: string;
  turns: TurnData[];
  liveTranscript: string;
  aiText: string;
  /** Draft in the composer. Lives here rather than in the bottom bar so
   *  submitting a turn is one atomic transition (see SUBMIT_TEXT_TURN). */
  typedText: string;
  error: string | null;
  connected: boolean;
  /** The last recording held no speech and was dropped. Shown as a hint until
   *  the student does something else. */
  noSpeech: boolean;
}

export type SessionAction =
  | { type: 'SET_PHASE'; phase: Phase }
  | { type: 'SET_CONNECTED'; value: boolean }
  | { type: 'SET_LIVE_TRANSCRIPT'; text: string }
  | { type: 'SET_AI_TEXT'; text: string }
  | { type: 'ADD_TURN'; turn: TurnData }
  | { type: 'LOAD_PERSISTED_TURNS'; turns: TurnData[] }
  | { type: 'SET_TYPED_TEXT'; text: string }
  // Submitting a typed turn: append the user's own bubble (no transcript
  // comes back for text), clear the draft, and hand over to the AI — one
  // transition so the three can't drift apart.
  | { type: 'SUBMIT_TEXT_TURN'; turn: TurnData }
  | { type: 'SET_ERROR'; error: string | null }
  // The backend found no speech in the recording: back to idle, with a hint.
  | { type: 'NO_SPEECH' };

export interface ExaminationsState {
  catalog: ExaminationCatalogItem[];
  requested: Examination[];
  /** The exam whose findings are being generated, if any. */
  pending: string | null;
  error: string | null;
}

export type ExaminationsAction =
  | { type: 'LOADED'; catalog: ExaminationCatalogItem[]; requested: Examination[] }
  | { type: 'REQUEST_START'; exam: string }
  | { type: 'REQUEST_DONE'; examination: Examination }
  | { type: 'REQUEST_FAILED'; error: string };

/** How an examination tile looks and whether it can be clicked. `busy`:
 *  another exam is being examined, and findings are generated one at a time. */
export type ExamTileState = 'locked' | 'available' | 'pending' | 'busy' | 'done';
