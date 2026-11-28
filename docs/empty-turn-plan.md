# Plan: a push-to-talk turn with no speech gets no reply

Status: implemented for OpenAI on 2026-11-28, with three changes to the steps below (see
"What was built"). Scope is OpenAI Realtime, the provider for the demo.

## The problem

In push-to-talk, tapping the microphone twice without saying anything makes the patient
speak. Tapping "send" always asks the model for a reply, whether or not it was given
anything to reply to.

What each provider does with such a turn, measured against the live models with the app's
own session config (patient Margaret, one exchange of history):

| What was recorded       | OpenAI Realtime                                    | Gemini Live                                                       |
| ----------------------- | -------------------------------------------------- | ----------------------------------------------------------------- |
| Nothing (0 bytes)       | Commit fails, reply starts anyway: 13 s unprompted | The session is killed (`1007`), we reconnect, "Connection hiccup" |
| Silence, 0.3 s or 1.5 s | Unprompted reply, 14 to 17 s                       | Invents a student question, answers it, and it is saved           |
| Room noise              | Unprompted reply, 14 s                             | Same                                                              |
| A click                 | Unprompted reply, 13 s                             | Same ("¿Qué es el amor?")                                         |
| Typing                  | "Sorry, I didn't catch that"                       | Unprompted reply                                                  |

The length of the recording does not matter: 1.5 s of silence draws the same reply as
0.3 s. So the rule has to be "no speech", not "short and no speech". A length rule alone
would also swallow a quick "No.".

Zero bytes is the common double-tap case, because the browser only sends audio in whole
256 ms chunks (see step 3).

## What was compared

Each candidate judged the same clips: 13 without speech (silence, room and loud noise, one
and two clicks, typing, a mic bump, mains hum) and 18 with speech (seven one-word turns
such as "No.", "Mhm.", "Why?", four more in other voices including German, and quiet and
noisy variants). Speech came from macOS `say`, the rest was synthesized. None of it went
through a real microphone or the browser's noise suppression.

| Judge                              | No-speech clips dropped | Speech clips kept | Cost                                          |
| ---------------------------------- | ----------------------- | ----------------- | --------------------------------------------- |
| Loudness, RMS over 0.01 for 100 ms | 8 of 13                 | 17 of 18          | A few lines, no dependency                    |
| Loudness, RMS over 0.02 for 100 ms | 9 of 13                 | 15 of 18          | Same                                          |
| WebRTC VAD                         | No usable cut           |                   | Clicks and typing score like short words      |
| Silero VAD                         | 13 of 13                | 18 of 18          | `onnxruntime` and a model file in the backend |
| OpenAI's own server VAD            | 13 of 13                | 18 of 18          | A session setting                             |

Loudness lets steady noise, hum and a mic bump through, and loses quiet speech. Losing
speech is the worse mistake: the student says something and nothing happens.

## Recommendation: let OpenAI's VAD say whether there was speech

Realtime's `server_vad` can run with `create_response: false`. It then reports
`speech_started` and `speech_stopped` but never starts a reply itself. The tap still ends
the turn; the VAD only answers "did anyone speak?". Letting a VAD decide where a turn ends
is what the sister project (batch25-siemens-energy) moved away from, and this does not
bring it back.

Run through the full push-to-talk flow against the live model:

- "No." with the tap at the very end of the word: speech was reported 0.11 s before the
  tap. In no case did the report arrive after the tap.
- A turn with a 1.4 s pause in the middle: both halves transcribed, one reply to both.
- Quiet speech in room noise: kept, answered correctly.
- Silence, a double click, loud noise: dropped. A real turn right after, in the same
  connection, was answered normally.
- Tap to first audio: 1.1 to 1.6 s with the VAD, 1.2 to 1.7 s without. No slowdown, though
  that is five turns each, not a benchmark.

## Steps

1. **Backend, `roleplay/openai_live.py`.**
   - Push-to-talk sessions get `server_vad` with `create_response: false` and
     `interrupt_response: false`. Hands-free stays as it is.
   - Remember whether `speech_started` arrived since the turn opened, and whether speech
     is still running.
   - On `activity_end`: if no speech was reported, wait up to 0.5 s for a late report. If
     there is still none, clear the audio buffer, do not ask for a reply, save nothing,
     and send the client a `turn_complete` with both texts empty. Otherwise reply as now.
   - The VAD commits each stretch of speech itself when the student pauses. So at
     `activity_end`, commit only if speech is still running, and join the transcripts of
     several stretches with a space.
   - `speech_started` must only count as an interruption in hands-free.
   - The 0.5 s wait is only paid by turns that end up dropped.
2. **Frontend: nothing required.** An empty `turn_complete` already returns the composer
   to idle and adds no bubbles. Open question for whoever owns the look: say nothing, or
   show a quiet "Didn't catch that" hint.
3. **Frontend, two neighbouring defects found on the way** (read from the code, not
   reproduced in a browser):
   - `public/pcm-processor.js` posts audio only in full 4096-sample chunks and discards
     the rest when the mic closes. Up to 255 ms at the end of every recording is never
     sent, and a recording shorter than that sends nothing. Shrinking the chunk to 1024
     samples caps the loss at 63 ms.
   - `handleMicToggle` in `pages/Session/index.tsx` can run twice if the second tap lands
     while the microphone is still starting. The first capture's stop handle is then
     overwritten and that microphone keeps streaming. A guard ref fixes it.
4. **Checks.** Unit tests in `tests/test_openai_roleplay.py` (no speech reported: no
   commit, no reply, an empty `turn_complete`; speech reported: reply as before). A
   `ws_check` case: a silent push-to-talk turn gets no audio back and the next turn works.
   By ear, in the browser: a real microphone, a quiet voice, a noisy room.
5. **Docs.** Update the push-to-talk and OpenAI sections of `ARCHITECTURE.md`.

## What was built

The steps above, except:

- **The backend closes each recording with 0.7 s of silence** instead of committing it
  itself. Testing several turns on one connection showed why: after a turn sent on its
  last word, the detection stays "in speech" and reports nothing for the next turn, so a
  quick "No." was dropped. Given silence, it closes the turn itself 0.2 to 0.3 s after
  the tap and starts the next one fresh. Tap to first audio stayed at 1.1 to 1.5 s.
- **A dropped turn is reported as status `no_speech`**, not as an empty `turn_complete`,
  so the frontend can tell it from a turn that merely has no text. The composer then
  reads "Didn't catch that. Tap the microphone to try again, or type…".
- **The capture keeps its 256 ms chunks and hands over the rest on "send"**, instead of
  shrinking the chunk. Nothing at the end of a recording is lost.

Checked with `uv run python -m scripts.ws_check --provider openai`: `empty_turn` (new),
`push_to_talk`, `cancel`, `mode_switch`, `garbage`, `spoken_turn` and `barge_in` pass.
Not checked: anything in a browser with a real microphone.

## Not doing

- **Gemini.** Out of scope while it is not the demo provider. Its failure is the worse one
  (an invented student line reaches the transcript and the feedback). It has no "detect
  but do not reply" mode, so it would need a judge in our own code: the loudness gate
  first, Silero if that is not enough.
- **Silero in the backend or the browser.** As accurate as OpenAI's VAD on these clips,
  but it adds a runtime and a model to ship, for a result the provider already gives us.
- **Waiting for the transcript and dropping the turn if it is empty.** It works, but it
  puts the transcription delay in front of every reply.

## Risks

- The clips are synthetic. The thresholds 0.5 and 0.7 behaved identically on them; a real
  microphone in a loud room may not.
- A dropped turn that did contain speech is silent to the student unless step 2 adds a
  hint.
