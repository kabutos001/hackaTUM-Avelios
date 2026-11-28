# VIP — feature list after team feedback

This list replaces the earlier ideas menu. It records what the team decided: what is in
scope for the live demo, what is optional, and what is cut. Numbers like "#9" refer to
the earlier menu so the decisions can be traced. The build plan is in
[vip-plan.md](vip-plan.md).

Last updated 2026-11-28. The "In scope" items that are software are built; see the
status section of the plan.

## Focus

**Voice-first realism and a good patient engine, supported by embodiment.**

The jury says a focused, polished solution beats a broad, shaky one. Until the demo,
the goal is one thing: a patient interaction that is convincing and stable. The value
of the product should show in the conversation itself, not in extra screens that
visualise how it works inside.

## The user journey

The product has to be obvious to the user and to an audience watching.

1. Pick a patient.
2. Hold a natural history-taking conversation.
3. State a suspected diagnosis.
4. Get feedback.

## In scope for the demo

| Item                                            | What it means                                                                                                                                                                                                         | Was           |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| One patient per conversation                    | A single patient in the room. No relatives, no second speaker.                                                                                                                                                        | —             |
| Strongly different personalities                | Patients differ in voice, speaking speed, humour, emotionality, talkativeness and how they deal with their complaints. Personality and naturalness are explicit judging criteria.                                     | new           |
| Two or more patients with the same disease      | Different personalities **and** individual symptom patterns. "Two patients with the same disease feel different" is an explicit jury criterion.                                                                       | plan          |
| Medically consistent, not scripted              | Symptoms and history are fixed. Wording and reactions are free. The aim is to prevent medical hallucination without making the patient sound scripted.                                                                | plan          |
| Reactions to empathy and trust, through prompts | The patient responds to how the student talks: more open with an empathic student, more guarded with a brusque one. Done with well-written prompts only. First test how realistically the model does this on its own. | #1, reduced   |
| Suspected diagnosis                             | After the conversation the student names what they think it is.                                                                                                                                                       | new           |
| Simple feedback after the conversation          | Three questions: what did the student find out, what did they miss, and how was the conversation conducted? No dashboards.                                                                                            | plan, reduced |
| Cases an audience can follow                    | Cases where a good history leads to a reasoned suspected diagnosis, so the audience can think along and share the "aha" moment. Owned by the teammates writing the cases.                                             | —             |
| Embodiment                                      | The avatar. Owned separately.                                                                                                                                                                                         | plan          |
| More time for testing                           | Different conversation paths, unexpected questions, interruptions, response speed, medical consistency. A reliable live demo matters more than any extra feature.                                                     | plan, raised  |

## Optional — only once the conversation works reliably

| Item         | What it means                                                                                                                                                                   | Was          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Examinations | The student asks for an examination by voice. A short, generic, pre-produced video clip plays and a fixed finding is shown. Adds immersion without a new interaction mechanism. | #10, reduced |

## Cut for now

| #   | Idea                                                                                | Why it is cut                                                                                                 |
| --- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1   | Trust scores, thresholds and state management behind the patient                    | Solve it with prompts first (see "In scope"). Add machinery only if testing shows the prompts are not enough. |
| 2   | The patient's inner voice                                                           | Visualises internals. The conversation should carry the value.                                                |
| 5   | Scripted case events (timed deterioration, timed disclosure, the "doorknob moment") | The conversation should develop organically and not feel like a scripted computer game.                       |
| 6   | A third person in the room (spouse, parent, relative)                               | A separate use case. Adds technical complexity without improving the core interaction.                        |
| 7   | Difficulty dials                                                                    | Interesting later; no direct value for the live demo.                                                         |
| 9   | Second screen: live examiner view                                                   | Visualises internals.                                                                                         |
| 13  | Replay timeline with "retry from here"                                              | Interesting later; no direct value for the live demo.                                                         |
| 15  | Follow-up visits                                                                    | Interesting later; no direct value for the live demo.                                                         |
| 20  | Cohort view for teachers                                                            | Interesting later; no direct value for the live demo.                                                         |
| 21  | Phone-call mode                                                                     | A separate use case.                                                                                          |
| 22  | Camera tracking of the student                                                      | Interesting later; no direct value for the live demo.                                                         |

## Not addressed by the feedback

The feedback did not mention these. Under "fewer features" they are parked by default.
Anyone who wants one back should raise it.

| #   | Idea                                                                   | Note                                                                                                               |
| --- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 3   | Audible clinical signs (breathlessness, cough, pain in the voice)      | Close to the focus on voice realism, but depends on what the voice model can act.                                  |
| 4   | The patient talks back (asks questions, reacts to jargon and silence)  | Asking questions back can come from the prompt. The silence timer is extra machinery.                              |
| 8   | The student's own note, checked against the conversation               |                                                                                                                    |
| 11  | Objective communication metrics from audio timing                      |                                                                                                                    |
| 12  | Feedback from the patient, in character                                |                                                                                                                    |
| 14  | Exam station mode (timed, with a mark sheet)                           |                                                                                                                    |
| 16  | Practice aimed at the student's weak spots                             |                                                                                                                    |
| 17  | Case linter by self-play                                               | Not a feature for the demo. Scripted text conversations may still be useful internally for the testing item above. |
| 18  | Build a case by talking                                                |                                                                                                                    |
| 19  | Document round trip (letter → patient → interview → extracted history) |                                                                                                                    |

## What this means for the architecture

The earlier menu needed a session event stream for several devices, stored events,
patient state on the server and sessions that can be forked. With the cuts above, none
of that is needed for the demo. What still holds:

| Requirement                                                                 | Why                                                                                                       |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| A patient is data: fixed medical facts plus a personality, never free prose | Keeps patients medically consistent and makes "same disease, different patient" a matter of swapping data |
| Voice and avatar stay swappable (see the plan, §4)                          | Different voices per patient, and the embodiment work                                                     |
| The same patient prompt can be run in text, without audio                   | Fast, cheap testing of many conversation paths                                                            |
