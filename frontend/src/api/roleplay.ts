import { API_URL } from '../lib/api-base';
import { stripAudioTags } from '../lib/stripAudioTags';

// API_URL may be relative ("/api"), so resolve it against the page first.
const WS_URL = new URL(API_URL, window.location.href).href.replace(/^http/, 'ws');

// ── Live (WebSocket) ───────────────────────────────────────────────────────────

export interface LiveSession {
  sendAudio: (chunk: ArrayBuffer) => void;
  sendActivityStart: () => void;
  sendActivityEnd: () => void;
  /** Submit a typed turn. The backend treats it as a spoken turn whose
   *  transcript is already known, so the reply still comes back as audio. */
  sendText: (text: string) => void;
  sendCancel: () => void;
  /** Switch between hands-free (the server detects turns) and push-to-talk. */
  setHandsFree: (handsFree: boolean) => void;
  close: () => void;
}

export interface LiveCallbacks {
  onLiveTranscript: (text: string) => void;
  onAiTextChunk: (text: string) => void;
  onAudioChunk: (chunk: ArrayBuffer) => void;
  onTurnComplete: (userTranscript: string, responseText: string) => void;
  /** The user talked over the patient: stop playing queued audio now. */
  onInterrupted: () => void;
  /** The backend cut the reply short: play only its first `audioSeconds`. */
  onTruncate: (audioSeconds: number) => void;
  onStatus: (status: string, detail: string) => void;
  /** Backend-sent error frame (e.g. a rejected turn). Optional — callers that
   *  don't pass one simply ignore these. */
  onError?: (message: string) => void;
  onConnected: () => void;
  onDisconnected: () => void;
}

export async function createLiveSession(
  sessionId: string,
  trainingSessionId: string,
  handsFree: boolean,
  callbacks: LiveCallbacks
): Promise<LiveSession> {
  const ws = new WebSocket(`${WS_URL}/roleplay/ws`);
  ws.binaryType = 'arraybuffer';

  // Resolves once the socket is open and the init frame has gone out. Callers
  // await this before returning, so anything they send afterwards can't land
  // while readyState is still CONNECTING — which would be dropped silently by
  // the send guards below.
  let failIfUnopened = () => {};
  const opened = new Promise<void>((resolve, reject) => {
    let settled = false;
    failIfUnopened = () => {
      if (settled) return;
      settled = true;
      reject(new Error('Could not connect to the session.'));
    };
    ws.onopen = () => {
      settled = true;
      ws.send(
        JSON.stringify({
          session_id: sessionId,
          training_session_id: trainingSessionId,
          hands_free: handsFree,
        })
      );
      callbacks.onConnected();
      resolve();
    };
  });

  ws.onmessage = (event) => {
    if (event.data instanceof ArrayBuffer) {
      callbacks.onAudioChunk(event.data);
      return;
    }
    try {
      const data = JSON.parse(event.data as string) as Record<string, unknown>;
      if ('live_transcript' in data) {
        callbacks.onLiveTranscript(data.live_transcript as string);
      } else if ('ai_text_chunk' in data) {
        callbacks.onAiTextChunk(stripAudioTags(data.ai_text_chunk as string));
      } else if (data.type === 'turn_complete') {
        callbacks.onTurnComplete(
          (data.user_transcript as string) ?? '',
          stripAudioTags((data.response_text as string) ?? '')
        );
      } else if (data.type === 'interrupted') {
        callbacks.onInterrupted();
      } else if (data.type === 'truncate') {
        callbacks.onTruncate(data.audio_seconds as number);
      } else if ('error' in data) {
        callbacks.onError?.(data.error as string);
      } else if ('status' in data) {
        callbacks.onStatus(data.status as string, (data.detail as string) ?? '');
      }
    } catch {
      // ignore malformed frames
    }
  };

  ws.onclose = () => {
    // A close before the handshake completes rejects `opened` — otherwise a
    // caller awaiting it would hang forever on a socket that never opened.
    failIfUnopened();
    callbacks.onDisconnected();
  };
  ws.onerror = () => {
    failIfUnopened();
    callbacks.onDisconnected();
  };

  // Don't hand back a session until it can actually carry a message.
  await opened;

  return {
    sendAudio(chunk: ArrayBuffer) {
      if (ws.readyState === WebSocket.OPEN) ws.send(chunk);
    },
    sendActivityStart() {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ activity_start: true }));
    },
    sendActivityEnd() {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ activity_end: true }));
    },
    sendText(text: string) {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ text }));
    },
    sendCancel() {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ cancel: true }));
    },
    setHandsFree(value: boolean) {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ hands_free: value }));
    },
    close() {
      ws.close();
    },
  };
}

// ── Dictation (HTTP side-call) ────────────────────────────────────────────────

/**
 * Transcribe one finished recording to text.
 *
 * `pcm` is the raw mono 16-bit/16 kHz buffer `startPcmCapture().stop()` returns,
 * posted as-is — the backend wraps it in a WAV header itself, so there is no
 * encoding step on this side. Returns '' when the clip held no speech.
 */
export async function transcribeRecording(pcm: ArrayBuffer): Promise<string> {
  const response = await fetch(`${API_URL}/roleplay/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: pcm,
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? 'Transcription failed');
  }

  const data = (await response.json()) as { data: { text: string } };
  return data.data.text;
}

// ── Speak verbatim (dev tool) ─────────────────────────────────────────────────

/** `text` exactly as typed, audio tags included, in the patient's ElevenLabs voice. */
export async function speakVerbatim(text: string, patientId: string): Promise<Blob> {
  const response = await fetch(`${API_URL}/roleplay/speak`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, patientId }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? 'Speech failed');
  }
  return response.blob();
}
