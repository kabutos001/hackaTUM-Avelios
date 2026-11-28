# Architecture

This describes the code as it is now. Where it is going is in [vip-plan.md](vip-plan.md).

## Overview

```
Browser (React)  ── HTTP ──▶  FastAPI  ──▶  PostgreSQL
      │                          │
      └──── WebSocket ───────────┴── Gemini Live API or OpenAI Realtime
                                                 (speech in, speech out)
```

Each session runs on one provider, picked on the patient picker and stored in
`training_sessions.provider` (`gemini` or `openai`). It decides both the live voice
model and the feedback model.

The user journey is four screens:

1. **Pick a patient** (`/`).
2. **Talk to the patient** (`/session/:id`). Voice in, voice out, with a typed fallback.
3. **Name a suspected diagnosis** (`/session/:id/diagnosis`).
4. **Read the feedback** (`/session/:id/feedback`).

The screens are described in [frontend-overhaul.md](frontend-overhaul.md): a dark,
desktop-first layout with the patient on a stage next to the transcript, and a report
screen. Each page renders the shared `TopBar` itself.

During the conversation only the live voice model runs. The feedback is one separate
model call after the conversation. There is no login; sessions have no owner.

## Repository structure

```
├── frontend/
│   ├── public/pcm-processor.js   # AudioWorklet: mic float32 → 16-bit PCM chunks
│   ├── vite.config.ts            # Dev server; forwards /api to the backend
│   └── src/
│       ├── api/                  # roleplay.ts (WebSocket), training-sessions.ts (REST)
│       └── pages/                # Home, Session, Diagnosis, Feedback
├── backend/
│   ├── app/
│   │   ├── patients/*.json       # One file per patient (see patients.md)
│   │   ├── prompts/roleplay.md   # Rules every patient follows
│   │   ├── prompts/feedback.md   # Instructions for the feedback call
│   │   ├── roleplay/patients.py  # Loads patients, builds the system prompt
│   │   ├── roleplay/live.py      # One WebSocket ↔ one Gemini Live session
│   │   ├── roleplay/openai_live.py # The same over OpenAI Realtime
│   │   ├── roleplay/feedback.py  # The feedback call
│   │   ├── roleplay/store.py     # Messages and feedback rows
│   │   ├── routers/              # HTTP and WebSocket endpoints only
│   │   └── genai_utils.py        # Text-model helpers (schema-constrained JSON)
│   └── scripts/
│       ├── interview.py          # Interview a patient from the terminal
│       └── ws_check.py           # Edge-case checks for the WebSocket
└── docs/
```

## Patients and the prompt

A patient is a JSON file: fixed medical facts, a personality and a voice. The format is
described in [patients.md](patients.md).

`build_persona` in `roleplay/patients.py` turns a patient into the system prompt:

- the shared rules from `prompts/roleplay.md` (how to speak, stay in character, never
  invent or contradict a fact, react to how the student treats you);
- who the patient is and their personality;
- the facts, grouped by how readily the patient shares them.

The diagnosis is never put in the prompt. A patient does not know it, and the model
cannot blurt out what it was never told.

## API

| Method | Path                                   | Purpose                                             |
| ------ | -------------------------------------- | --------------------------------------------------- |
| GET    | `/api/health`                          | Liveness                                            |
| GET    | `/api/patients/`                       | Patient cards (name, age, quote, trait; no facts)   |
| POST   | `/api/training-sessions/`              | Create a session for `{patientId, provider?}`       |
| GET    | `/api/training-sessions/`              | List sessions, newest first                         |
| GET    | `/api/training-sessions/{id}`          | One session, with its patient card                  |
| PATCH  | `/api/training-sessions/{id}`          | Rename or change status                             |
| GET    | `/api/training-sessions/{id}/messages` | The saved transcript                                |
| POST   | `/api/training-sessions/{id}/feedback` | Store `{suspectedDiagnosis}` and generate feedback  |
| GET    | `/api/training-sessions/{id}/report`   | The stored feedback, or `null`                      |
| WS     | `/api/roleplay/ws`                     | The live conversation                               |
| POST   | `/api/roleplay/transcribe`             | Dictation: raw PCM in, text out (no screen uses it) |

Success responses are `{ "data": ..., "message"?: ... }`; errors are
`{ "error": ..., "message": ... }`.

## The live conversation

`roleplay/live.py` holds one `LiveRoleplay` per WebSocket, and one Gemini Live session
for the whole conversation.

There are two ways of taking turns, switchable at any time:

- **Push-to-talk** (default). The client marks where each turn starts and ends: tap the
  microphone to record, tap again to send.
- **Hands-free.** The microphone stays open, the Live API detects when the student starts
  and stops speaking, and speaking over the patient interrupts them.

**Client → server**

| Frame                                                         | Meaning                                 |
| ------------------------------------------------------------- | --------------------------------------- |
| `{"session_id", "training_session_id", "hands_free"}` (first) | Which session, and the starting mode    |
| binary                                                        | Mic audio, 16-bit mono PCM at 16 kHz    |
| `{"hands_free": true/false}`                                  | Switch mode                             |
| `{"activity_start": true}` / `{"activity_end": true}`         | Push-to-talk: the turn starts / ends    |
| `{"text": "..."}`                                             | A typed turn                            |
| `{"cancel": true}`                                            | Push-to-talk: drop the turn in progress |

**Server → client**

| Frame                                                           | Meaning                                             |
| --------------------------------------------------------------- | --------------------------------------------------- |
| binary                                                          | Patient speech, 16-bit mono PCM at 24 kHz           |
| `{"live_transcript"}`                                           | What the student has said so far                    |
| `{"ai_text_chunk"}`                                             | What the patient has said so far                    |
| `{"type": "interrupted"}`                                       | The student talked over the patient: stop playback  |
| `{"type": "turn_complete", "user_transcript", "response_text"}` | The turn is finished and saved                      |
| `{"status", "detail"}`                                          | `connecting`, `connected`, `listening`, `cancelled` |
| `{"error"}`                                                     | A rejected turn or a setup failure                  |

How it behaves at the edges (all covered by `scripts/ws_check.py` or the unit tests):

- **Interruption.** The half-spoken reply is saved as its own turn, then the new question
  is answered. The saved text can run a sentence past what was actually heard, because
  the model generates faster than it speaks.
- **Leaving mid-reply.** The backend waits two seconds for the reply to finish, then
  saves whatever was said.
- **Coming back.** Opening the same session again re-sends the saved transcript to the
  model, so the patient remembers the conversation.
- **Gemini connection drops.** The backend saves a half-finished turn, reconnects with
  the transcript, and the conversation continues. Audio sent during the reconnect is
  lost.
- **Mode switch or cancel.** These also reconnect to Gemini, which takes about half a
  second.
- **Malformed frames** are ignored.
- **A typed turn while another turn is running** is refused with an `error` frame.

`turn_complete` arrives when the reply would have finished playing, not when it finished
generating.

The provider is isolated on both sides: `live.py` and `openai_live.py` are the only
backend modules that talk to a voice API, and `AudioQueue` in `pages/Session/utils.ts`
is the only place the frontend plays patient audio (its `level()` feeds the waveform on
the stage). The frontend does not know which provider it is talking to.

### OpenAI Realtime

`OpenAIRoleplay` subclasses `LiveRoleplay` and overrides only the provider hooks
(`_open_session`, `_send_audio`, `_activity_start`, `_begin_turn`, `_relay`). The socket
protocol and the turn bookkeeping are shared. Differences it papers over:

- Realtime only takes 24 kHz input, so the 16 kHz mic audio is resampled.
- Realtime streams the reply faster than it is spoken. The backend estimates when
  playback ends from the audio sent; `turn_complete` waits for that, and speech before
  then still interrupts the patient, as with Gemini.
- The student's transcript arrives separately and can lag the reply; the turn waits
  up to three seconds for it.

Every OpenAI call (each reply, each transcription, the feedback) logs an estimated cost
as a `[cost]` line in the backend output, and each conversation logs its total when it
ends. Prices are hard-coded in `app/costs.py`; the billing dashboard has the real figure. A running
total against the $30 budget is kept in `backend/openai_spend.json` (git-ignored; delete
it to reset) and shown on every line.

## Feedback

`roleplay/feedback.py` makes one text-model call with the patient's facts, the
transcript and the suspected diagnosis. The model decides which facts came out, whether
the diagnosis fits, and how the conversation was conducted. Which facts were missed is
computed in code from the patient file. The result is stored in
`training_session_reports`.

The report screen can show more than this call returns: open-question and cue counts, a
checklist such as SOCRATES, a "try this question" per missed fact, a best moment and a
timeline. Those are optional fields of `Feedback` in `frontend/src/types/api.ts`; a block
appears when its field is in the payload. Which calls produce them is not decided yet
([frontend-overhaul.md](frontend-overhaul.md)).

## Data model

| Table                       | Holds                                                                     |
| --------------------------- | ------------------------------------------------------------------------- |
| `training_sessions`         | `id` (`ses_…`), `patient_id`, `suspected_diagnosis`, `status`, `provider` |
| `training_session_messages` | One row per turn: `role` (user/ai), `text`, `turn_index`                  |
| `training_session_reports`  | The feedback as one JSON `payload` per session, plus the raw model output |

Patients are files, not rows.

## Reaching the app from a phone

Browsers only allow the microphone over HTTPS (or on `localhost`), so a phone cannot
use the laptop's LAN address. The frontend calls `/api` on its own origin and the Vite
dev server forwards that, WebSocket included, to the backend. One HTTPS tunnel to port
5173 is therefore enough; the README has the command.

## Local infrastructure

`docker-compose.yml` starts PostgreSQL, the backend (runs migrations, then uvicorn with
reload on port 3000) and the frontend (Vite dev server on port 5173).
