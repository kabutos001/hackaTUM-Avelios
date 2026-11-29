# Architecture

The code as it is now. What is still open is in [vip-plan.md](vip-plan.md).

```
Browser (React)  ── HTTP ──▶  FastAPI  ──▶  PostgreSQL
      │                          │
      └──── WebSocket ───────────┴── Gemini Live API or OpenAI Realtime
```

Four screens: pick a patient (`/`), talk to them (`/session/:id`), name a suspected
diagnosis (`/session/:id/diagnosis`), read the report (`/session/:id/feedback`).
`/session/sample/feedback` renders a fixture (`pages/Feedback/sample.ts`) without any API
call. There is no login; sessions have no owner.

Each session runs on one provider (`gemini` or `openai`), picked on the patient picker and
stored in `training_sessions.provider`. It decides the live voice model and the text model.

## Where things are

```
frontend/
  public/pcm-processor.js     AudioWorklet: mic float32 → 16-bit PCM chunks
  src/api/                    roleplay.ts (WebSocket), training-sessions.ts (REST)
  src/pages/                  Home, Session, Diagnosis, Feedback
  capacitor.config.ts         iOS app (Capacitor) wrapping dist/; native project in ios/
backend/app/
  patients/*.json             One file per patient (patients.md)
  prompts/                    roleplay.md (rules for every patient), feedback_*.md
  roleplay/patients.py        Loads patients, builds the system prompt
  roleplay/live.py            One WebSocket ↔ one Gemini Live session
  roleplay/openai_live.py     The same over OpenAI Realtime
  roleplay/guard.py           Cuts the model's "not medical advice" note
  roleplay/examinations.py    Exam catalogue and generated findings
  roleplay/progress.py        Which exams the student has asked for
  roleplay/exam_images.py     Real images for X-ray, ultrasound, CT (exam_images.json)
  roleplay/raw_results.py     ECG trace, vitals and lab numbers the student reads
  roleplay/feedback.py        The two feedback calls and the report
  roleplay/store.py           Messages and feedback rows
  routers/                    HTTP and WebSocket endpoints only
backend/scripts/
  interview.py                Interview a patient from the terminal
  ws_check.py                 Edge-case checks for the WebSocket
  boilerplate_check.py        How often the model steps out of the role
```

## Patient prompt

`build_persona` in `roleplay/patients.py` joins the shared rules (`prompts/roleplay.md`),
who the patient is, and their facts grouped by how readily they share them. The diagnosis
is never in the prompt.

## API

| Method | Path                                       | Purpose                                             |
| ------ | ------------------------------------------ | --------------------------------------------------- |
| GET    | `/api/health`                              | Liveness                                            |
| GET    | `/api/patients/`                           | Patient cards (no facts)                            |
| POST   | `/api/training-sessions/`                  | Create a session for `{patientId, provider?}`       |
| GET    | `/api/training-sessions/`                  | List sessions, newest first                         |
| GET    | `/api/training-sessions/{id}`              | One session, with its patient card                  |
| PATCH  | `/api/training-sessions/{id}`              | Rename or change status                             |
| GET    | `/api/training-sessions/{id}/messages`     | The saved transcript                                |
| POST   | `/api/training-sessions/{id}/feedback`     | Store `{suspectedDiagnosis}` and generate feedback  |
| GET    | `/api/training-sessions/{id}/report`       | The stored feedback, or `null`                      |
| GET    | `/api/training-sessions/{id}/examinations` | Exam catalogue, and requested exams with findings   |
| POST   | `/api/training-sessions/{id}/examinations` | Request `{exam, request}`; findings stored once     |
| POST   | `/api/training-sessions/{id}/progress`     | Exams the student has asked for so far (model call) |
| WS     | `/api/roleplay/ws`                         | The live conversation                               |
| POST   | `/api/roleplay/transcribe`                 | Dictation: raw PCM in, text out (unused)            |

Success is `{ "data": ..., "message"?: ... }`; errors are `{ "error": ..., "message": ... }`.

## The live conversation

One `LiveRoleplay` per WebSocket, one provider session per conversation. Two modes,
switchable at any time: **push-to-talk** (default; tap to record, tap to send) and
**hands-free** (the provider detects speech; talking over the patient interrupts them).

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

| Frame                                                           | Meaning                                                          |
| --------------------------------------------------------------- | ---------------------------------------------------------------- |
| binary                                                          | Patient speech, 16-bit mono PCM at 24 kHz                        |
| `{"live_transcript"}`                                           | What the student has said so far                                 |
| `{"ai_text_chunk"}`                                             | What the patient has said so far                                 |
| `{"type": "interrupted"}`                                       | The student talked over the patient: stop playback               |
| `{"type": "truncate", "audio_seconds"}`                         | Play only that much of the current reply (the guard)             |
| `{"type": "turn_complete", "user_transcript", "response_text"}` | The turn is finished and saved                                   |
| `{"status", "detail"}`                                          | `connecting`, `connected`, `listening`, `cancelled`, `no_speech` |
| `{"error"}`                                                     | A rejected turn or a setup failure                               |

Edge behaviour (covered by `scripts/ws_check.py` or the unit tests):

- **Interruption.** The half-spoken reply is saved as its own turn; the saved text can run
  a sentence past what was heard.
- **Leaving mid-reply.** The backend waits two seconds, then saves what was said.
- **Coming back.** The saved transcript is re-sent to the model.
- **Gemini drops, mode switch, cancel.** The backend reconnects with the transcript; audio
  sent during the reconnect is lost.
- **Push-to-talk recording with no speech.** On OpenAI: no reply, nothing saved, status
  `no_speech`. On Gemini it is still answered (not fixed).
- **A typed turn during another turn** is refused with an `error` frame. Malformed frames
  are ignored.
- `turn_complete` arrives when the reply would have finished playing, not generating.

Provider code is isolated: `live.py` and `openai_live.py` are the only backend modules
that talk to a voice API, and `AudioQueue` in `pages/Session/utils.ts` is the only place
the frontend plays patient audio. The frontend does not know the provider.

### The guard

Gemini's voice model appends "this is not medical advice…" to health talk, in the
patient's voice. The prompt (`_NOT_HEALTH_ADVICE` in `patients.py`) reduces it; the guard
(`roleplay/guard.py`) removes the rest: text arrives before its audio is played, so the
backend drops the rest of the reply and sends `truncate`. It matches the construction of
the note, not single words. Every cut is logged (`Cut model boilerplate`). After changing
the patient prompt, run `scripts/boilerplate_check.py`.

### OpenAI Realtime

`OpenAIRoleplay` subclasses `LiveRoleplay` and overrides only the provider hooks
(`_open_session`, `_send_audio`, `_activity_start`, `_begin_turn`, `_relay`).

- Mic audio is resampled from 16 to 24 kHz.
- Replies stream faster than they are spoken; the backend estimates when playback ends
  and holds `turn_complete` until then.
- The student's transcript can lag the reply; the turn waits up to three seconds for it.
- Voice detection also runs in push-to-talk, set to report speech without replying. On
  "send" the backend feeds it 0.7 s of silence so it closes the recording; if it reported
  no speech, the turn is dropped.
- **ElevenLabs.** If the patient has an `elevenlabs_voice` and `ELEVENLABS_API_KEY` is
  set, Realtime returns text only and `_speak` sends the finished reply to ElevenLabs
  (`eleven_v3`, 24 kHz PCM). If that fails, the reply still appears as text. For these
  sessions the prompt also gets `prompts/audio_tags.md`, so the patient writes v3 audio
  tags (`[sighs]`, `[inhales deeply]`) that ElevenLabs performs instead of reading out;
  the frontend hides them in the transcript (`lib/stripAudioTags.ts`).
- **Cost.** Every OpenAI call logs a `[cost]` line; prices are hard-coded in
  `app/costs.py`. The running total is in `backend/openai_spend.json` (git-ignored;
  delete it to reset).

The browser sends mic audio in 256 ms chunks and hands over the remainder on "send".

## Examinations

Every exam in `CATALOG` (`roleplay/examinations.py`) starts locked. After each patient
reply the `/progress` call, which sees the conversation but not the case, returns the
exams the student explicitly asked for and what exactly. Findings are generated for just
that from the facts, the diagnosis and earlier findings, and stored once per exam and
session. The server does not re-check that an exam was unlocked.

ECG, vital signs and blood counts come back raw (`raw` column): the model gives the ECG's
parameters (rhythm, rate, intervals, axis, ST shift per lead, T inversion, Q waves) and the
browser draws a 12-lead trace from them (`components/EcgChart`); vitals show on a monitor
and labs on a lab sheet. Only what the doctor asked for is filled in. For vitals and labs
the written findings are derived from the same numbers in `raw_results.py`; the output
format per kind is `prompts/examination_<kind>.md`.

Imaging exams can carry a real, openly licensed image (`app/exam_images.json`, files in
`frontend/public/exams/`). The findings model gets the image's description so the report
matches it; the student sees the image first and opens the written report on request.
The library is never read by the patient prompt, so the patient cannot give a result away.

The student's notes on the interview screen live in `localStorage` only.

## Feedback

`roleplay/feedback.py` runs two text-model calls side by side (about 6 s):

| Call        | Prompt                        | Decides                                                                                      |
| ----------- | ----------------------------- | -------------------------------------------------------------------------------------------- |
| **Case**    | `prompts/feedback_case.md`    | Facts found; whether the diagnosis fits; a question to try per missed fact; SOCRATES         |
| **Conduct** | `prompts/feedback_conduct.md` | What went well / to improve; open vs closed questions; cues followed up; best moment; phases |

The models only judge and point at turns by number. Missed facts, counts and times are
computed in code (`build_payload`). A block with nothing to show is left out of the
payload and not drawn. If either call fails twice, the endpoint errors and nothing is
stored.

## Data model

| Table                           | Holds                                                                     |
| ------------------------------- | ------------------------------------------------------------------------- |
| `training_sessions`             | `id` (`ses_…`), `patient_id`, `suspected_diagnosis`, `status`, `provider` |
| `training_session_messages`     | One row per turn: `role` (user/ai), `text`, `turn_index`                  |
| `training_session_reports`      | The feedback as one JSON `payload`, plus the raw model output             |
| `training_session_examinations` | One row per exam and session: what was asked, the findings                |

Patients are files, not rows.

## Running it

`docker-compose.yml` starts PostgreSQL, the backend (migrations, then uvicorn on 3000) and
the frontend (Vite on 5173). Vite forwards `/api`, WebSocket included, to the backend, so
one HTTPS tunnel to 5173 is enough for a phone (the microphone needs HTTPS). Hosting is in
[deployment.md](deployment.md).

The iOS app (Capacitor, [ios.md](ios.md)) bundles the built frontend and loads it from
`capacitor://localhost`. It has no Vite proxy, so it is built with an absolute
`VITE_API_URL`, and that origin must be in the backend's `CORS_ORIGIN`.
