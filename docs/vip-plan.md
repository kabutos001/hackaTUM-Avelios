# VIP: scope and what is open

Brief: `Avelios_VIP_Challenge_Slides.md`. The code as built: [ARCHITECTURE.md](ARCHITECTURE.md).

**Focus: voice-first realism and a good patient engine.** One convincing, stable patient
interaction beats a broad, shaky one. The journey is pick a patient → conversation →
suspected diagnosis → report, and all of it is built for the desktop browser.

## Open

- Phone layouts, and testing on a real phone (iOS only starts audio from a tap; the mute
  switch can silence web audio; speaker output feeds back into the mic). The iOS app
  wrapper is in progress, see `docs/ios.md`.
- A push-to-talk recording with no speech is still answered on Gemini.
- Report prompts on OpenAI: "(turn 2)" leaks into sentences, and not every missed fact
  gets a "Try" question.
- Findings and the student's notes are not in the report; nor is whether the right exams
  were ordered.
- A checklist per case, once a case is not about pain (it is always SOCRATES).
- The avatar (owned separately). It can rely on 24 kHz PCM in order, `turn_complete` and
  `interrupted`; `AudioQueue` is the only audio sink.
- Prompt polish, the real demo cases, a backup recording.

## Decided

- One patient per conversation. No relatives, no phone-call mode.
- Personality and selective disclosure come from the prompt: no trust scores, no state
  machine, nothing scripted or timed.
- A patient is data: fixed facts plus a personality. Two patients may share a disease.
- Push-to-talk is the default; hands-free is a switch.
- No specialty on the picker: it would give the diagnosis away.
- The report may be a dashboard; nothing else visualises internals.
- Testing over features.

## Cut

Trust scores and patient state · the patient's inner voice · scripted case events · a
third person in the room · difficulty dials · live examiner view · replay with "retry from
here" · follow-up visits · cohort view for teachers · phone-call mode · camera tracking ·
login · languages other than English.

Parked, raise it if you want one back: audible clinical signs · the patient asking back ·
objective communication metrics from audio timing · feedback from the patient in
character · exam station mode · practice aimed at weak spots · case linter by self-play ·
build a case by talking · document round trip · structured history extraction · per-turn
consistency check.
