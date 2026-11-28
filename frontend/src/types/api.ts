// ── Patients ──────────────────────────────────────────────────────────────────

/** What the student may see of a patient before talking to them. */
export interface PatientCard {
  id: string;
  name: string;
  age: number;
  occupation: string;
  summary: string;
}

// ── Training sessions ─────────────────────────────────────────────────────────

export type TrainingSessionStatus = 'draft' | 'active' | 'completed';

/** Which models run the session: the voice conversation and the feedback. */
export type Provider = 'gemini' | 'openai';

export interface TrainingSession {
  id: string;
  name: string | null;
  patient: PatientCard | null;
  suspectedDiagnosis: string | null;
  status: TrainingSessionStatus;
  provider: Provider;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTrainingSessionRequest {
  patientId: string;
  name?: string;
  provider?: Provider;
}

export interface UpdateTrainingSessionRequest {
  name?: string;
  status?: TrainingSessionStatus;
}

// ── Feedback ──────────────────────────────────────────────────────────────────

export interface FeedbackFact {
  topic: string;
  fact: string;
  /** True when the fact matters for reaching the diagnosis. */
  key: boolean;
}

export interface Feedback {
  suspectedDiagnosis: string;
  actualDiagnosis: string;
  diagnosisVerdict: 'correct' | 'partly' | 'incorrect';
  diagnosisComment: string;
  found: FeedbackFact[];
  missed: FeedbackFact[];
  wentWell: string[];
  toImprove: string[];
}

export type TrainingSessionMessageRole = 'user' | 'ai' | 'system';

export interface TrainingSessionMessage {
  id: string;
  role: TrainingSessionMessageRole;
  messageType: string | null;
  text: string;
  turnIndex: number;
  parentMessageId: string | null;
  createdAt: string;
}

export interface TrainingSessionReport {
  id: string;
  payload: Feedback;
  generationVersion: number;
  generatedAt: string;
}

// ── Generic wrappers ───────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
}
