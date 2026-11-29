// ── Patients ──────────────────────────────────────────────────────────────────

export type Difficulty = 'easy' | 'medium' | 'hard';

/** What the student may see of a patient before talking to them. */
export interface PatientCard {
  id: string;
  name: string;
  age: number;
  occupation: string;
  summary: string;
  /** A line in the patient's own words, for the picker card. */
  quote: string | null;
  /** Personality tag, e.g. "Downplays everything". */
  trait: string | null;
  difficulty: Difficulty | null;
  /** A picture of the patient in the consulting room, e.g. "/patients/maya.jpg". */
  image: string | null;
  /** A few lines from the practice record, e.g. "Last visit two years ago." */
  history: string[];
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
  /** Missed facts: how it slipped past, e.g. "Never asked." */
  note?: string;
  /** Missed facts: a question that would have brought it out. */
  tryQuestion?: string;
}

/** A count out of a total, with one sentence of comment. */
export interface FeedbackTally {
  count: number;
  total: number;
  comment: string;
}

export type CoverageStatus = 'covered' | 'partly' | 'missed';

export interface FeedbackChecklistItem {
  label: string;
  status: CoverageStatus;
  note: string;
}

export type FeedbackTone = 'neutral' | 'good' | 'warn';

/** A stretch of the conversation. Seconds count from the first turn. */
export interface FeedbackTimelinePhase {
  label: string;
  note?: string;
  startSeconds: number;
  endSeconds: number;
  tone: FeedbackTone;
}

export interface FeedbackTimelineMarker {
  atSeconds: number;
  kind: 'good' | 'missed';
  label: string;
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

  // Left out by the backend when there is nothing to show (and absent from
  // reports stored before 2026-11-28). A block shows only when its field is present.
  openQuestions?: FeedbackTally;
  cuesFollowedUp?: FeedbackTally;
  /** A structured scheme the history is checked against, e.g. SOCRATES. */
  checklist?: { title: string; items: FeedbackChecklistItem[] };
  bestMoment?: { atSeconds: number; text: string };
  timeline?: {
    phases: FeedbackTimelinePhase[];
    markers: FeedbackTimelineMarker[];
    comment: string;
  };
}

// ── Live progress (during the interview) ──────────────────────────────────────

/** An examination the doctor has explicitly asked for in the conversation. */
export interface UnlockedExam {
  exam: string;
  /** What exactly they asked for, e.g. "blood pressure". The findings cover only this. */
  request: string;
}

export interface LiveProgress {
  unlockedExams: UnlockedExam[];
}

// ── Examinations (requested during the interview) ─────────────────────────────

export interface ExaminationCatalogItem {
  id: string;
  label: string;
}

export type FindingFlag = 'normal' | 'high' | 'low' | 'abnormal';

export interface ExaminationFinding {
  label: string;
  value: string;
  flag: FindingFlag;
}

export type EcgLead =
  | 'I'
  | 'II'
  | 'III'
  | 'aVR'
  | 'aVL'
  | 'aVF'
  | 'V1'
  | 'V2'
  | 'V3'
  | 'V4'
  | 'V5'
  | 'V6';

/** The parameters of a 12-lead ECG; the browser draws the trace from them. */
export interface EcgTrace {
  rhythm: 'sinus' | 'atrial_fibrillation';
  heart_rate: number;
  pr_ms: number;
  qrs_ms: number;
  qt_ms: number;
  axis_deg: number;
  /** ST deviation in mm; positive is elevation. */
  st_shift: { lead: EcgLead; mm: number }[];
  t_inverted: EcgLead[];
  q_waves: EcgLead[];
}

/** Only what the doctor asked for is filled in. */
export interface VitalsReading {
  systolic: number | null;
  diastolic: number | null;
  heart_rate: number | null;
  respiratory_rate: number | null;
  spo2: number | null;
  temperature: number | null;
}

export interface LabValue {
  name: string;
  value: number;
  unit: string;
  low: number | null;
  high: number | null;
}

/** What the instrument shows, for the student to read themselves. */
export type ExaminationRaw =
  | { kind: 'ecg'; trace: EcgTrace }
  | { kind: 'vitals'; vitals: VitalsReading }
  | { kind: 'labs'; labs: LabValue[] };

/** A real image (X-ray, ultrasound, CT) the student reads themselves. */
export interface ExaminationImage {
  /** Served by the frontend, e.g. "/exams/ct-appendicitis.jpg". */
  url: string;
  author: string;
  license: string;
  /** The page the image comes from, for the credit line. */
  source: string;
}

export interface Examination {
  /** The catalogue id, e.g. "ecg". */
  exam: string;
  label: string;
  /** What the doctor asked for; the findings cover only this. */
  request: string;
  findings: ExaminationFinding[];
  /** The ECG trace, vitals monitor or lab sheet; null for exams in words only. */
  raw: ExaminationRaw | null;
  image: ExaminationImage | null;
  createdAt: string;
}

export interface Examinations {
  catalog: ExaminationCatalogItem[];
  requested: Examination[];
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
