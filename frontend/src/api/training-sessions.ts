import { API_URL, handleResponse } from '../lib/api-base';
import { stripAudioTags } from '../lib/stripAudioTags';
import type {
  ApiResponse,
  CreateTrainingSessionRequest,
  Examination,
  Examinations,
  Feedback,
  LiveProgress,
  PatientCard,
  TrainingSession,
  TrainingSessionMessage,
  TrainingSessionReport,
  UpdateTrainingSessionRequest,
} from '../types/api';

export async function getTrainingSessions(): Promise<TrainingSession[]> {
  const response = await fetch(`${API_URL}/training-sessions/`);
  const result = await handleResponse<ApiResponse<TrainingSession[]>>(response);
  return result.data;
}

export async function createTrainingSession(
  data: CreateTrainingSessionRequest
): Promise<TrainingSession> {
  const response = await fetch(`${API_URL}/training-sessions/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await handleResponse<ApiResponse<TrainingSession>>(response);
  return result.data;
}

export async function updateTrainingSession(
  id: string,
  data: UpdateTrainingSessionRequest
): Promise<TrainingSession> {
  const response = await fetch(`${API_URL}/training-sessions/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await handleResponse<ApiResponse<TrainingSession>>(response);
  return result.data;
}

export async function getTrainingSession(id: string): Promise<TrainingSession> {
  const response = await fetch(`${API_URL}/training-sessions/${id}`);
  const result = await handleResponse<ApiResponse<TrainingSession>>(response);
  return result.data;
}

export async function getTrainingSessionMessages(
  sessionId: string
): Promise<TrainingSessionMessage[]> {
  const response = await fetch(`${API_URL}/training-sessions/${sessionId}/messages`);
  const result = await handleResponse<ApiResponse<TrainingSessionMessage[]>>(response);
  return result.data.map((m) => (m.role === 'ai' ? { ...m, text: stripAudioTags(m.text) } : m));
}

export async function getTrainingSessionReport(
  sessionId: string
): Promise<TrainingSessionReport | null> {
  const response = await fetch(`${API_URL}/training-sessions/${sessionId}/report`);
  const result = await handleResponse<ApiResponse<TrainingSessionReport | null>>(response);
  return result.data;
}

export async function getPatients(): Promise<PatientCard[]> {
  const response = await fetch(`${API_URL}/patients/`);
  const result = await handleResponse<ApiResponse<PatientCard[]>>(response);
  return result.data;
}

/** Store the suspected diagnosis and generate the feedback. Takes a few seconds. */
export async function submitDiagnosis(
  sessionId: string,
  suspectedDiagnosis: string
): Promise<Feedback> {
  const response = await fetch(`${API_URL}/training-sessions/${sessionId}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ suspectedDiagnosis }),
  });
  const result = await handleResponse<ApiResponse<Feedback>>(response);
  return result.data;
}

/** Notes and checklist for the conversation so far. Runs a quick model call. */
export async function getLiveProgress(sessionId: string): Promise<LiveProgress> {
  const response = await fetch(`${API_URL}/training-sessions/${sessionId}/progress`, {
    method: 'POST',
  });
  const result = await handleResponse<ApiResponse<LiveProgress>>(response);
  return result.data;
}

/** What can be requested, with costs, and what already was, with findings. */
export async function getExaminations(sessionId: string): Promise<Examinations> {
  const response = await fetch(`${API_URL}/training-sessions/${sessionId}/examinations`);
  const result = await handleResponse<ApiResponse<Examinations>>(response);
  return result.data;
}

/** Request one examination. The findings are generated, so this takes a few seconds. */
export async function requestExamination(
  sessionId: string,
  exam: string,
  request: string
): Promise<Examination> {
  const response = await fetch(`${API_URL}/training-sessions/${sessionId}/examinations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ exam, request }),
  });
  const result = await handleResponse<ApiResponse<Examination>>(response);
  return result.data;
}
