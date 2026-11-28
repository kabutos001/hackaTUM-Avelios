# VIP — Virtual Interview Patient: plan

Source brief: `Avelios_VIP_Challenge_Slides.md`. The decided feature list (in scope,
optional, cut) is in [vip-ideas.md](vip-ideas.md). The code as it stands is described in
[ARCHITECTURE.md](ARCHITECTURE.md).

**Focus: voice-first realism and a good patient engine, supported by embodiment.** A
focused, polished solution beats a broad, shaky one.

Last updated 2026-11-28.

## 1. Decisions so far

| Decision                                    | Detail                                                                                                                                        |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Narrow scope                                | One convincing, stable patient interaction. This replaces the earlier aim of treating every "nice to have" as baseline.                       |
| One user journey                            | Pick a patient → history-taking conversation → suspected diagnosis → feedback                                                                 |
| One patient per conversation                | No relatives, no second speaker, no phone-call mode                                                                                           |
| Personality through prompts                 | No trust scores, thresholds or state management. Test first how well the model reacts to empathy and conversation style on its own.           |
| Nothing scripted                            | Fixed symptoms and history, free wording and reactions. No timed or triggered events.                                                         |
| At least two patients with the same disease | Different personalities and individual symptom patterns                                                                                       |
| Simple feedback                             | What was found, what was missed, how the conversation was conducted                                                                           |
| Testing over features                       | A reliable live demo matters more than any extra feature                                                                                      |
| Team of four                                | Work is split into four lanes (§7)                                                                                                            |
| Avatar is owned separately                  | One teammate builds it. This plan only keeps the door open for it (§4).                                                                       |
| Demo cases are owned separately             | Teammates are writing them: cases an audience can follow, where a good history leads to a reasoned diagnosis.                                 |
| Mobile is deferred                          | Decided 2026-11-28 with the frontend overhaul: the screens are built for a desktop browser first. §5 stays as the list of what a phone needs. |
| ElevenLabs, Simli or similar may be added   | Still being tested and procured. **Not available yet.** Nothing may depend on them; voice and avatar stay swappable (§4).                     |
| Stay on Gemini Live for now                 | It works today and is the measured baseline                                                                                                   |

## 2. Status

**Built and working end to end:**

- The four-screen journey: pick a patient, conversation, suspected diagnosis, feedback.
- Patients as data files, each with their own voice. Two sample patients with the same
  disease ([patients.md](patients.md) explains the format).
- Hands-free conversation with interruptions, with push-to-talk and typing as fallbacks.
- The interview report after the conversation, from two feedback calls.
- The app is reachable from a phone through a single HTTPS tunnel.
- A terminal interview tool and a WebSocket edge-case suite for testing.

**Measured:**

| What                                             | Result                                        |
| ------------------------------------------------ | --------------------------------------------- |
| Typed or push-to-talk turn → first audio         | 0.5–0.9 s, steady over a 20-turn conversation |
| Hands-free: student stops speaking → first audio | about 1.05 s                                  |
| Feedback after the conversation                  | about 6 s (two calls side by side)            |

**Not done yet:**

- The phone layouts, and testing on a real phone (audio unlock, echo). The desktop look is
  built ([frontend-overhaul.md](frontend-overhaul.md)).
- The model calls behind the extra report blocks (same document).
- Prompt polish and the real demo cases.
- The avatar.
- Emotional voice has to come from the prompt: the model rejects the dedicated setting.

## 3. Core architecture

**During the conversation, only the live voice model runs.** Nothing else sits between
the student finishing a sentence and the patient starting to answer.

- Push-to-talk is the default (decided 2026-11-28). Automatic voice detection
  ("hands-free") is a switch next to the microphone and gives natural interruptions: when
  the student interrupts, the client flushes queued audio. Typing is the fallback.
- The patient is defined by a **prompt built from data**: a list of fixed medical facts
  and a personality description. The facts are the only medical truth the patient may
  state. How the patient words them, what they play down, and how they react to the
  student are left to the model, guided by the personality.
- Selective disclosure and reactions to empathy are prompt instructions, not code.

**After the conversation, the feedback.** Two calls, one on the case and one on the
conduct ([ARCHITECTURE.md](ARCHITECTURE.md)). It gets the patient's facts, the
transcript and the student's suspected diagnosis, and returns what the student found
out, what they missed and how the conversation was conducted.

There is no per-turn analysis running alongside the conversation. Whether one is needed
to catch invented symptoms is an open question that testing should answer (§10).

## 4. Seams for voice and avatar providers

No abstraction layer is built until a second provider is actually in hand. Until then
the seams are kept by discipline: provider code stays in one file per side.

| Seam                                       | Where it is today                                                                                                           | What a swap would touch                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Conversation engine (speech in, reply out) | `backend/app/roleplay/live.py` is the only module that talks to Gemini Live                                                 | That file. The WebSocket protocol to the browser stays the same.                                                     |
| Voice (text to speech)                     | Inside the Live model                                                                                                       | A separate TTS (e.g. ElevenLabs) would take the reply text and produce the audio frames the browser already expects. |
| Audio output / avatar                      | `AudioQueue` in `frontend/src/pages/Session/utils.ts` is the only place model audio is played (`enqueue`, `reset`, `close`) | An avatar that renders from audio (e.g. Simli) becomes a second sink with the same three methods.                    |

What the avatar lane can rely on from the backend, over the existing WebSocket:

- the patient's audio as 16-bit mono PCM at 24 kHz, in order;
- turn boundaries (`turn_complete`) and the running transcript;
- an `interrupted` frame when the student talks over the patient (flush now).

An emotion signal for the avatar is not planned yet: nothing analyses the conversation
turn by turn (§3). If the avatar needs one, that has to be decided together.

Open points to check once a vendor is chosen:

- A separate TTS adds a network hop. Adopt it only if first-audio latency stays
  acceptable against the 0.5 s baseline.
- Whether our Live model can return text instead of audio (needed to feed an external
  TTS), or whether that path needs a different model.
- The audio format an avatar vendor expects (sample rate may differ from 24 kHz).

## 5. Mobile

Deferred: the screens are desktop-first for now. Known constraints for when the phone
layouts are built:

| Constraint                                                   | Consequence                                                                                                       |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Browsers only allow the microphone on HTTPS (or `localhost`) | A phone on the LAN cannot use `http://<laptop-ip>`. Use a tunnel or a deployed URL, with `wss://` for the socket. |
| `CORS_ORIGIN` accepts one origin                             | Must be set to the tunnel/deployed origin                                                                         |
| iOS only starts audio from a tap                             | Create and resume the audio context inside the tap handler, not after an `await`                                  |
| iOS mute switch can silence web audio                        | Test on a real iPhone early                                                                                       |
| Speaker output feeds back into the mic                       | Rely on echo cancellation; recommend a headset; keep push-to-talk                                                 |
| Screen mirroring changes audio routing                       | Rehearse with the real mirroring setup, not just the phone                                                        |
| Sessions are addressed by URL (`/session/:id`)               | Already done. A session survives a reload and can be opened on the phone from a link or QR code.                  |

## 6. Domain model

- **Patient**: fixed medical facts plus a personality.
  - _Facts_: demographics, chief complaint, symptoms with this patient's individual
    pattern, past illnesses, medication, allergies, social and family history, and the
    diagnosis the case points to.
  - _Personality_: voice, speaking speed, humour, emotionality, talkativeness, and how
    this person deals with their complaints.
- Two patients can share a disease and still differ in both parts. That is the jury
  criterion "two patients with the same disease feel different".
- **Session**: patient + transcript + suspected diagnosis + feedback.

## 7. Lanes

| Lane                    | Scope                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| A. Patient engine       | Patient data → prompt; personalities that clearly differ; automatic voice detection and interruptions; latency display               |
| B. Feedback and testing | The feedback call (§3); testing many conversation paths, unexpected questions, interruptions, response speed and medical consistency |
| C. Mobile UI            | The four journey screens, phone-first: pick a patient, conversation, suspected diagnosis, feedback                                   |
| D. Avatar and providers | Avatar (owned separately); ElevenLabs/Simli trials against the seams in §4                                                           |

Demo cases feed lanes A and B as data.

## 8. Phases

0. ~~Strip the old domain.~~ Done.
1. ~~Verify the Live model's capabilities. One patient end to end. Phone reachable over
   HTTPS.~~ Done, except testing on a real phone.
2. ~~Second patient with the same disease.~~ Done with sample patients. Still to do: tune
   the personalities and swap in the real demo cases.
3. ~~Suspected diagnosis and feedback.~~ Done. Still to do: the look of the screens.
4. Testing on real devices, backup recording.
5. Optional, only if the conversation is reliable: examinations (voice-triggered,
   pre-produced clips, fixed findings).

## 9. Out of scope

Everything under "Cut for now" in [vip-ideas.md](vip-ideas.md). Also: login and user
management, languages other than English, coverage of every specialty, deployment
polish.

## 10. Open questions

- **Case creator for teachers.** It was in the earlier plan and is a "nice to have" in
  the brief. The feedback does not mention it and it is not part of the user journey.
  In or out?
- **Structured patient-history extraction.** Same situation. The simple feedback covers
  "found" and "missed" but does not produce a structured history.
- **Per-turn consistency check.** Only if testing shows the patient invents symptoms
  that the prompt alone cannot prevent.
- The ideas the feedback did not address (listed in [vip-ideas.md](vip-ideas.md)).
- Tunnel or deployment for the phone.
