import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import type { LiveSession } from '../../api/roleplay';
import { createLiveSession } from '../../api/roleplay';
import { getTrainingSession, getTrainingSessionMessages } from '../../api/training-sessions';
import BackLink from '../../components/BackLink';
import TopBar from '../../components/TopBar';
import { firstName } from '../../lib/patient';
import type { PatientCard } from '../../types/api';
import type { ChatMessageData } from './components/ChatMessage';
import ChatMessage from './components/ChatMessage';
import Composer from './components/Composer';
import ConfirmDialog from './components/ConfirmDialog';
import InterviewClock from './components/InterviewClock';
import PatientStage from './components/PatientStage';
import WelcomeCard from './components/WelcomeCard';
import type { StopCapture, TurnData } from './types';
import {
  AudioQueue,
  initialState,
  persistedToTurn,
  sessionReducer,
  stageStatus,
  startStreamingCapture,
} from './utils';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeTurn(role: TurnData['role'], text: string): TurnData {
  return {
    id: crypto.randomUUID(),
    role,
    text,
    timestamp: new Date().toISOString(),
  };
}

// Mic RMS above this counts as the student making a sound (for the latency readout).
const VOICE_LEVEL = 0.02;

function micErrorMessage(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError')
      return 'Microphone access was denied. Allow microphone permissions in your browser settings and try again.';
    if (err.name === 'NotFoundError')
      return 'No microphone found. Please connect a microphone and try again.';
  }
  return `Could not access the microphone: ${err instanceof Error ? err.message : String(err)}`;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Session() {
  const navigate = useNavigate();
  const { trainingSessionId } = useParams<{ trainingSessionId: string }>();

  const [state, dispatch] = useReducer(sessionReducer, initialState);
  const [showWelcome, setShowWelcome] = useState(true);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [patient, setPatient] = useState<PatientCard | null>(null);
  // When the interview began (epoch ms): the welcome card's Start, or the
  // first saved turn when coming back to a session.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  // Hands-free: the mic stays open and the server detects turns, so the
  // student can talk over the patient. Push-to-talk is the loud-room fallback.
  const [handsFree, setHandsFree] = useState(false);
  // Seconds from the student's last sound to the patient's first audio.
  const [latency, setLatency] = useState<number | null>(null);

  const stopStreamRef = useRef<StopCapture | null>(null);
  // True while a tap on the microphone is still being handled. Opening the
  // microphone takes a moment, and a second tap in that moment would open it
  // twice, leaving one copy that nothing can close.
  const micBusyRef = useRef(false);
  const liveSessionRef = useRef<LiveSession | null>(null);
  const audioQueueRef = useRef<AudioQueue | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  // Mic-input level history for the stage waveform. Each element is an
  // RMS level in 0..1 emitted ~every 60 ms by `startStreamingCapture`.
  const levelsRef = useRef<number[]>([]);
  // Set while a typed turn is in flight. The backend seeds its input buffer
  // with the text we sent (so the turn persists and re-seeds the persona like
  // any other), which means turn_complete echoes it straight back. We already
  // rendered that bubble at submit time, so the echo has to be ignored or the
  // message shows up twice.
  const pendingTypedTurnRef = useRef(false);
  // Latency bookkeeping: when the student last made a sound (spoke, stopped a
  // recording or sent text), and whether the reply to it has started yet.
  const lastInputAtRef = useRef(0);
  const replyStartedRef = useRef(false);

  useEffect(() => {
    if (!trainingSessionId) return;
    getTrainingSession(trainingSessionId)
      .then((session) => setPatient(session.patient))
      .catch(() => {});
  }, [trainingSessionId]);

  // Rehydrate persisted conversation history once on mount. Resuming a
  // session shows the prior turns immediately; a fresh session returns an
  // empty list and nothing changes. Failures are non-fatal — the session
  // simply starts empty and the user can keep going.
  useEffect(() => {
    if (!trainingSessionId) return;
    let cancelled = false;
    getTrainingSessionMessages(trainingSessionId)
      .then((messages) => {
        if (cancelled || messages.length === 0) return;
        const turns = messages.map(persistedToTurn).filter((t): t is TurnData => t !== null);
        if (turns.length === 0) return;
        dispatch({ type: 'LOAD_PERSISTED_TURNS', turns });
        setShowWelcome(false);
        setStartedAt(new Date(turns[0].timestamp).getTime());
      })
      .catch((err: unknown) => {
        console.warn('[chat] Failed to load persisted messages:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [trainingSessionId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      void stopStreamRef.current?.();
      const session = liveSessionRef.current;
      liveSessionRef.current = null;
      session?.close();
      audioQueueRef.current?.close();
    };
  }, []);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.turns, state.liveTranscript, state.aiText]);

  // ── Handlers ────────────────────────────────────────────────────────────────

  /**
   * Open the WS session and audio queue on first use, and hand back the
   * session. Shared by both input modes — speaking and typing open the same
   * connection, they only differ in what they send over it.
   */
  const ensureLiveSession = useCallback(async (): Promise<LiveSession | null> => {
    if (!trainingSessionId) return null;

    // Before the first await, so this still counts as part of the tap that
    // got us here — iOS only unlocks audio inside a gesture.
    audioQueueRef.current ??= new AudioQueue();

    if (!liveSessionRef.current) {
      try {
        const session = await createLiveSession(state.sessionId, trainingSessionId, handsFree, {
          onLiveTranscript: (text) => dispatch({ type: 'SET_LIVE_TRANSCRIPT', text }),
          onAiTextChunk: (text) => dispatch({ type: 'SET_AI_TEXT', text }),
          onAudioChunk: (chunk) => {
            // `lastInputAtRef` is 0 until the student has made a sound.
            if (!replyStartedRef.current && lastInputAtRef.current) {
              replyStartedRef.current = true;
              setLatency((performance.now() - lastInputAtRef.current) / 1000);
            }
            audioQueueRef.current?.enqueue(chunk);
          },
          onInterrupted: () => audioQueueRef.current?.reset(),
          onTruncate: (seconds) => audioQueueRef.current?.truncate(seconds),
          onTurnComplete: (userTranscript, responseText) => {
            // A typed turn's bubble went up at submit time, and the transcript
            // here is just that same text coming back — skip it. Spoken turns
            // have no local bubble, so this is where theirs lands.
            const echoOfTypedTurn = pendingTypedTurnRef.current;
            pendingTypedTurnRef.current = false;
            audioQueueRef.current?.endReply();
            if (userTranscript && !echoOfTypedTurn) {
              dispatch({ type: 'ADD_TURN', turn: makeTurn('user', userTranscript) });
            }
            if (responseText) {
              dispatch({ type: 'ADD_TURN', turn: makeTurn('ai', responseText) });
            }
            dispatch({ type: 'SET_LIVE_TRANSCRIPT', text: '' });
            dispatch({ type: 'SET_AI_TEXT', text: '' });
            // In hands-free the mic is still open, so stay in 'recording'.
            dispatch({ type: 'SET_PHASE', phase: stopStreamRef.current ? 'recording' : 'idle' });
            replyStartedRef.current = false;
          },
          onStatus: (status) => {
            if (status === 'connected') dispatch({ type: 'SET_CONNECTED', value: true });
            // The recording held no speech, so there will be no reply to wait for.
            if (status === 'no_speech') dispatch({ type: 'NO_SPEECH' });
          },
          // The backend rejects a turn it can't accept (empty text, or one
          // arriving while another is still running). Surface it and hand the
          // composer back rather than leaving the user stuck on 'processing'.
          onError: (message) => {
            // The rejected turn will never produce a turn_complete, so drop
            // the echo flag with it.
            pendingTypedTurnRef.current = false;
            dispatch({ type: 'SET_ERROR', error: message });
            dispatch({ type: 'SET_PHASE', phase: stopStreamRef.current ? 'recording' : 'idle' });
          },
          onConnected: () => dispatch({ type: 'SET_CONNECTED', value: true }),
          onDisconnected: () => {
            // A deliberate close (leaving the page) clears the ref first, so
            // reaching here with it still set means the connection dropped.
            if (!liveSessionRef.current) return;
            liveSessionRef.current = null;
            // With an open mic nobody would notice a dead socket: close the
            // mic and say so. The next tap reconnects and the backend picks
            // the conversation up from what it saved.
            void stopStreamRef.current?.();
            stopStreamRef.current = null;
            dispatch({ type: 'SET_CONNECTED', value: false });
            dispatch({ type: 'SET_PHASE', phase: 'idle' });
            dispatch({
              type: 'SET_ERROR',
              error: 'Connection lost. Tap the microphone to reconnect.',
            });
          },
        });
        liveSessionRef.current = session;
      } catch (err) {
        // The socket never opened. Report it instead of returning a session
        // that would silently swallow everything sent through it.
        dispatch({
          type: 'SET_ERROR',
          error: err instanceof Error ? err.message : 'Could not connect to the session.',
        });
        liveSessionRef.current = null;
        return null;
      }
    }

    return liveSessionRef.current;
  }, [state.sessionId, trainingSessionId, handsFree]);

  /** Open the mic and stream it to the backend until `stopMic` is called. */
  const startMic = useCallback(async (): Promise<boolean> => {
    try {
      levelsRef.current = [];
      stopStreamRef.current = await startStreamingCapture(
        (chunk) => liveSessionRef.current?.sendAudio(chunk),
        {
          onLevel: (level) => {
            levelsRef.current.push(level);
            if (level > VOICE_LEVEL) lastInputAtRef.current = performance.now();
          },
        }
      );
      return true;
    } catch (err) {
      dispatch({ type: 'SET_ERROR', error: micErrorMessage(err) });
      return false;
    }
  }, []);

  /** Close the mic. With `flush`, resolves once its last audio has gone out. */
  const stopMic = useCallback(async (flush = false) => {
    const stop = stopStreamRef.current;
    stopStreamRef.current = null;
    await stop?.(flush);
  }, []);

  /**
   * The mic button. Hands-free: open or mute the mic. Push-to-talk: start a
   * recording, then send it.
   */
  const handleMicToggle = useCallback(async () => {
    if (micBusyRef.current) return;
    micBusyRef.current = true;
    try {
      if (state.phase === 'idle') {
        dispatch({ type: 'SET_ERROR', error: null });
        // Don't let the tail of the last reply play into the new recording.
        audioQueueRef.current?.reset();

        const session = await ensureLiveSession();
        if (!session) return;
        if (!(await startMic())) return;
        if (!handsFree) session.sendActivityStart();
        dispatch({ type: 'SET_PHASE', phase: 'recording' });
      } else if (state.phase === 'recording') {
        if (handsFree) {
          await stopMic();
          dispatch({ type: 'SET_PHASE', phase: 'idle' });
        } else {
          // The end of the recording has to arrive before the turn is closed.
          await stopMic(true);
          liveSessionRef.current?.sendActivityEnd();
          lastInputAtRef.current = performance.now();
          dispatch({ type: 'SET_PHASE', phase: 'processing' });
        }
      }
    } finally {
      micBusyRef.current = false;
    }
  }, [state.phase, handsFree, ensureLiveSession, startMic, stopMic]);

  /** Switch between hands-free and push-to-talk. Closes the mic either way. */
  const handleToggleHandsFree = useCallback(() => {
    void stopMic();
    audioQueueRef.current?.reset();
    pendingTypedTurnRef.current = false;
    liveSessionRef.current?.setHandsFree(!handsFree);
    setHandsFree(!handsFree);
    dispatch({ type: 'SET_LIVE_TRANSCRIPT', text: '' });
    dispatch({ type: 'SET_AI_TEXT', text: '' });
    dispatch({ type: 'SET_PHASE', phase: 'idle' });
  }, [handsFree, stopMic]);

  /**
   * Submit the composer's contents as a turn. The mirror of stopping a
   * recording: same session, same turn lifecycle, minus the audio.
   */
  const handleSendText = useCallback(async () => {
    const text = state.typedText.trim();
    // The composer disables Send in these states already; this is the guard
    // for the keyboard path, which can't be disabled the same way.
    if (!text || state.phase !== 'idle') return;

    dispatch({ type: 'SET_ERROR', error: null });

    const session = await ensureLiveSession();
    if (!session) return;

    session.sendText(text);
    lastInputAtRef.current = performance.now();
    pendingTypedTurnRef.current = true;
    dispatch({ type: 'SUBMIT_TEXT_TURN', turn: makeTurn('user', text) });
  }, [state.typedText, state.phase, ensureLiveSession]);

  const handleCancel = useCallback(() => {
    void stopMic();
    liveSessionRef.current?.sendCancel();
    audioQueueRef.current?.reset();
    pendingTypedTurnRef.current = false;
    dispatch({ type: 'SET_LIVE_TRANSCRIPT', text: '' });
    dispatch({ type: 'SET_AI_TEXT', text: '' });
    dispatch({ type: 'SET_PHASE', phase: 'idle' });
  }, [stopMic]);

  // ── Build message list ──────────────────────────────────────────────────────

  const messages: ChatMessageData[] = useMemo(() => {
    const list: ChatMessageData[] = state.turns.map((t) => ({
      id: t.id,
      type: t.role,
      text: t.text,
    }));

    // Ephemeral live transcript (user still speaking)
    if (state.liveTranscript) {
      list.push({ id: 'live-transcript', type: 'user', text: state.liveTranscript, live: true });
    }

    // Ephemeral AI text (streaming response)
    if (state.aiText) {
      list.push({ id: 'ai-text-chunk', type: 'ai', text: state.aiText, live: true });
    }

    return list;
  }, [state.turns, state.liveTranscript, state.aiText]);

  // ── Render ──────────────────────────────────────────────────────────────────

  const patientFirstName = patient ? firstName(patient.name) : 'Your patient';

  return (
    <>
      <TopBar
        left={<BackLink to="/">All patients</BackLink>}
        center={<>Interview{patient && <span className="text-vip-mint"> · {patient.name}</span>}</>}
        right={
          <>
            <InterviewClock startedAt={startedAt} />
            {latency !== null && (
              <span
                className="border-vip-line bg-vip-panel rounded-md border px-3 py-1.5 text-white tabular-nums"
                title="Time to the patient's first sound"
              >
                Response {latency.toFixed(1)} s
              </span>
            )}
          </>
        }
      />

      {showWelcome && (
        <WelcomeCard
          patient={patient}
          onStart={() => {
            setShowWelcome(false);
            setStartedAt(Date.now());
          }}
        />
      )}

      {confirmEnd && (
        <ConfirmDialog
          title="End interview?"
          description="You will be asked for your suspected diagnosis next."
          confirmLabel="End interview"
          // Unmounting closes the mic, the socket and the audio queue.
          onConfirm={() => navigate(`/session/${trainingSessionId}/diagnosis`)}
          onCancel={() => setConfirmEnd(false)}
        />
      )}

      <main className="flex min-h-0 flex-1 gap-6 p-6">
        <PatientStage
          patient={patient}
          status={stageStatus(state)}
          levelsRef={levelsRef}
          audioQueueRef={audioQueueRef}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="min-h-0 flex-1 overflow-y-auto px-2">
            <div className="flex flex-col gap-5 py-4">
              {startedAt !== null && (
                <p className="text-vip-muted text-center text-xs">
                  Interview started at{' '}
                  {new Date(startedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              )}
              {messages.length === 0 ? (
                <p className="text-vip-muted pt-16 text-center text-sm">
                  {patientFirstName} is waiting. Tap the microphone and start the conversation, or
                  type.
                </p>
              ) : (
                messages.map((msg) => (
                  <ChatMessage key={msg.id} message={msg} patientName={patientFirstName} />
                ))
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {state.error && (
            <div className="border-vip-coral/40 bg-vip-coral/10 text-vip-coral flex items-start gap-2 rounded-lg border px-4 py-2 text-sm">
              <span className="flex-1">{state.error}</span>
              <button
                onClick={() => dispatch({ type: 'SET_ERROR', error: null })}
                className="shrink-0 cursor-pointer hover:text-white"
                aria-label="Dismiss error"
              >
                &times;
              </button>
            </div>
          )}

          <Composer
            phase={state.phase}
            handsFree={handsFree}
            noSpeech={state.noSpeech}
            typedText={state.typedText}
            onTypedTextChange={(text) => dispatch({ type: 'SET_TYPED_TEXT', text })}
            onSendText={() => void handleSendText()}
            onMicToggle={() => void handleMicToggle()}
            onCancel={handleCancel}
            onToggleHandsFree={handleToggleHandsFree}
            onEnd={() => setConfirmEnd(true)}
          />
        </div>
      </main>
    </>
  );
}
