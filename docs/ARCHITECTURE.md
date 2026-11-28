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

During the conversation the live voice model runs, plus one quick text-model call after
each patient reply that unlocks examinations
([session-layout.md](session-layout.md)). The feedback is two text-model
calls, run side by side, after the conversation. There is no login; sessions have no owner.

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
│   │   ├── prompts/feedback_*.md # Instructions for the two feedback calls
│   │   ├── roleplay/patients.py  # Loads patients, builds the system prompt
│   │   ├── roleplay/live.py      # One WebSocket ↔ one Gemini Live session
│   │   ├── roleplay/openai_live.py # The same over OpenAI Realtime
│   │   ├── roleplay/feedback.py  # The feedback calls and the report built from them
│   │   ├── roleplay/store.py     # Messages and feedback rows
│   │   ├── routers/              # HTTP and WebSocket endpoints only
│   │   └── genai_utils.py        # Text-model helpers (schema-constrained JSON)
│   └── scripts/
│       ├── interview.py          # Interview a patient from the terminal
│       ├── ws_check.py           # Edge-case checks for the WebSocket
│       └── boilerplate_check.py  # How often the model steps out of the role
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

| Method | Path                                       | Purpose                                                                                 |
| ------ | ------------------------------------------ | --------------------------------------------------------------------------------------- |
| GET    | `/api/health`                              | Liveness                                                                                |
| GET    | `/api/patients/`                           | Patient cards (name, age, quote, trait; no facts)                                       |
| POST   | `/api/training-sessions/`                  | Create a session for `{patientId, provider?}`                                           |
| GET    | `/api/training-sessions/`                  | List sessions, newest first                                                             |
| GET    | `/api/training-sessions/{id}`              | One session, with its patient card                                                      |
| PATCH  | `/api/training-sessions/{id}`              | Rename or change status                                                                 |
| GET    | `/api/training-sessions/{id}/messages`     | The saved transcript                                                                    |
| POST   | `/api/training-sessions/{id}/feedback`     | Store `{suspectedDiagnosis}` and generate feedback                                      |
| GET    | `/api/training-sessions/{id}/report`       | The stored feedback, or `null`                                                          |
| GET    | `/api/training-sessions/{id}/examinations` | Exam catalogue, and the requested exams with findings                                   |
| POST   | `/api/training-sessions/{id}/examinations` | Request `{exam, request}`; findings for just that, generated and stored (once per exam) |
| POST   | `/api/training-sessions/{id}/progress`     | Exams the doctor has asked for so far, and what exactly (model call)                    |
| WS     | `/api/roleplay/ws`                         | The live conversation                                                                   |
| POST   | `/api/roleplay/transcribe`                 | Dictation: raw PCM in, text out (no screen uses it)                                     |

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

| Frame                                                           | Meaning                                                                                      |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| binary                                                          | Patient speech, 16-bit mono PCM at 24 kHz                                                    |
| `{"live_transcript"}`                                           | What the student has said so far                                                             |
| `{"ai_text_chunk"}`                                             | What the patient has said so far                                                             |
| `{"type": "interrupted"}`                                       | The student talked over the patient: stop playback                                           |
| `{"type": "truncate", "audio_seconds"}`                         | Play only that much of the current reply (see below)                                         |
| `{"type": "turn_complete", "user_transcript", "response_text"}` | The turn is finished and saved                                                               |
| `{"status", "detail"}`                                          | `connecting`, `connected`, `listening`, `cancelled`, `no_speech` (the recording was dropped) |
| `{"error"}`                                                     | A rejected turn or a setup failure                                                           |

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
- **A push-to-talk recording with no speech** (a double tap, a tap by mistake) gets no
  reply on OpenAI: nothing is saved, the client gets `no_speech` and shows "Didn't catch
  that". On Gemini it is still answered (see [empty-turn-plan.md](empty-turn-plan.md)).
- **A typed turn while another turn is running** is refused with an `error` frame.

`turn_complete` arrives when the reply would have finished playing, not when it finished
generating.

The provider is isolated on both sides: `live.py` and `openai_live.py` are the only
backend modules that talk to a voice API, and `AudioQueue` in `pages/Session/utils.ts`
is the only place the frontend plays patient audio (its `level()` feeds the waveform on
the stage). The frontend does not know which provider it is talking to.

### The model stepping out of the role

The Gemini voice model has a built-in rule to add a note such as "this is not medical
advice, please see a healthcare professional" to anything about health, and it speaks
that note in the patient's voice. In the deployed conversations of 2026-11-28 that was 4
of 49 patient replies, and each cost the student a turn or two of arguing with it. On
OpenAI it has not been seen (0 of 30 replies to the questions that draw it most).

Two layers deal with it:

1. **The prompt.** The last paragraph of the patient prompt (`_NOT_HEALTH_ADVICE` in
   `roleplay/patients.py`) names the note and says why it does not apply. On the
   questions that draw it most this took it from 16 in 90 replies to 7 in 120: fewer,
   not none.
2. **The guard** (`roleplay/guard.py`, used by `live.py`). The model sends audio about
   three times faster than it is spoken, and each piece of text arrives just before its
   audio. So when the note shows up in the text, the browser has not played it yet. The
   backend then drops the rest of the reply, sends `truncate` with the point in the audio
   where the patient's own words end, and ends the turn when that much has played instead
   of waiting for the model. The browser's `AudioQueue` discards everything queued past
   that point. The note is not heard, shown or saved. In a run against the live model it
   was caught 3.9 s into a reply, seven seconds before it would have been spoken.

The guard matches the construction of the note ("is not medical advice", "see a
healthcare professional"), not the words: "no medical professionals in the family" and
"I never got any medical advice" are things a patient says and are left alone. Against
about 370 real replies it cut all 29 notes and nothing else. A note in entirely new
wording can still get through; that is the price of not cutting real answers. Every cut
is logged with the dropped text (`Cut model boilerplate`), so a wrong cut can be found
in the backend log.

`scripts/boilerplate_check.py` measures the rate against the live model and prints what
the guard would cut and what it would not but a person should read. Run it after
changing the patient prompt.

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
- Realtime's voice detection also runs in push-to-talk, set to report speech without
  replying. The tap still ends the turn; the detection only says whether anyone spoke.
  On "send" the backend feeds it 0.7 s of silence, so that it closes the recording and
  is ready for the next one: left open after a turn sent on its last word, it reports
  nothing for the turn after. If it reported no speech, the turn is dropped. A pause in
  a recording splits it into several pieces; their transcripts are joined in order.

The browser sends microphone audio in chunks of 256 ms. On "send" in push-to-talk the
capture hands over what is left of the last chunk before the turn is closed, so the end
of the recording is not lost.

Every OpenAI call (each reply, each transcription, the feedback) logs an estimated cost
as a `[cost]` line in the backend output, and each conversation logs its total when it
ends. Prices are hard-coded in `app/costs.py`; the billing dashboard has the real figure. A running
total against the $30 budget is kept in `backend/openai_spend.json` (git-ignored; delete
it to reset) and shown on every line.

## Feedback

`roleplay/feedback.py` makes two text-model calls at the same time and builds the report
from them. The wait is the slower call, about 6 s.

| Call        | Prompt                        | Gets                                                                   | Decides                                                                                                                                  |
| ----------- | ----------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Case**    | `prompts/feedback_case.md`    | The facts, the diagnosis, the suspected diagnosis, the transcript      | Which facts came out; whether the diagnosis fits; for each missed fact how it slipped past and a question to try; the SOCRATES checklist |
| **Conduct** | `prompts/feedback_conduct.md` | The facts the patient holds back (to recognise a hint), the transcript | What went well and what to improve; each question open or closed; the cues and whether each was followed up; the best moment; the phases |

The models only judge. The transcript they get has numbered turns, and they point at a
moment by its number. Everything else is computed in code (`build_payload`), so the
report cannot contradict the case or itself:

- **Missed facts**: every fact of the patient file the case call did not mark as found.
- **Counts**: open questions out of all questions, and cues followed up out of all cues,
  are counted from the per-turn verdicts.
- **Times**: a turn's time is when it was saved, counted from the start of the session.
  An exchange is saved when the patient's reply ends, so a question and its answer share
  one time, and times are those of the end of an exchange. Phases are laid end to end
  from 0.

A block with nothing to show is left out of the payload, and the report screen draws a
block only when its field is present; reports stored before the second call existed
simply show fewer blocks. If either call fails twice, the endpoint returns an error and
nothing is stored. The result is stored in `training_session_reports`; `raw_response`
holds both raw outputs.

The checklist is always SOCRATES (`CHECKLIST` in `feedback.py`): every current case is a
pain case.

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
