# Frontend overhaul

Status: **built for the desktop browser.** Two things are open: the model calls behind the
extra report blocks, and the phone layouts.

The look follows the three-screen mockup (`VIP – Virtual Interview Patient mockups.pdf`):
a dark navy app with a mint accent, a patient picker, an interview screen with the patient
on a stage next to the transcript, and an interview report.

Last updated 2026-11-28.

## Decisions

| Decision                                | Detail                                                                                                            |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| No specialty on the picker              | A specialty tag or filter would answer the diagnosis question before the interview.                               |
| Three optional card fields per patient  | `quote`, `trait`, `difficulty` ([patients.md](patients.md)). Drafted for the five patients; authors correct them. |
| No login badge; model switch in the bar | The Gemini / OpenAI switch sits top right on the picker.                                                          |
| Desktop first, phone deferred           | No phone layouts yet. What a phone needs is listed in [vip-plan.md](vip-plan.md) §5.                              |
| The report may be a dashboard           | The "no dashboards" rule in [vip-ideas.md](vip-ideas.md) does not apply to the report: the mockup asks for one.   |
| Report latency matters less             | The report call may take longer than the 4 s it takes today. The live conversation must not get slower.           |
| Push-to-talk is the default             | Hands-free is a switch next to the microphone.                                                                    |
| Both dialogs stay                       | The welcome card before the interview and the "End interview?" confirmation.                                      |
| The diagnosis step stays                | The mockup goes from the interview straight to the report; ours asks for a suspected diagnosis in between.        |

## What was built

Nothing behind the screens changed: the WebSocket protocol, the session reducer, the mic
capture and the REST API are as before. Two small exceptions are noted below.

**Shared.** Colours and the font are tokens in `frontend/src/index.css` (`vip-bg`,
`vip-panel`, `vip-inset`, `vip-line`, `vip-mint`, `vip-coral`, `vip-amber`, `vip-lilac`,
`vip-blue`). The variable font file replaces the regular-only one, so headings are truly
bold. `TopBar` (left, centre, right) is rendered by each page and replaces `NavBar` and
its portal.

**Avatar slot.** `components/PatientAvatar` shows initials on a coloured disc. It is used
on the picker, the welcome card, the stage and the diagnosis screen, so the avatar lane
has one component to replace. On the stage it sits inside the halo in `PatientStage`.

**Picker** (`pages/Home`). Cards with the avatar, name, "age · occupation", the quote (or
the summary when there is none), the trait tag, the difficulty meter and "Start
interview".

**Interview** (`pages/Session`). The stage on the left shows a status (_Ready_,
_Listening_, _Thinking_, _Speaking_), the avatar slot and one waveform: the microphone
while listening, the patient's voice while speaking. The transcript is on the right, with
the reply in progress outlined in mint. The composer holds the text field, the hands-free
switch, the microphone and "End interview". The top bar shows a clock and the response
time.

- Exception 1: `AudioQueue` gained a `level()` method (an analyser on its output) for the
  waveform.
- Exception 2: the response time was never measured for the first reply of a session. It
  is now.

**Diagnosis** (`pages/Diagnosis`). One card: the question, the text field, "Get my
report".

**Report** (`pages/Feedback`). See the next section.

## The report and its data

Blocks filled from what the feedback call returns today:

| Block                  | From                                                      |
| ---------------------- | --------------------------------------------------------- |
| Headline               | Share of facts found                                      |
| Diagnosis              | `actualDiagnosis`, `suspectedDiagnosis`, verdict, comment |
| History coverage gauge | `found` and `missed`                                      |
| Key facts found        | The `key` flag on `found` and `missed`                    |
| What you uncovered     | `found`, with "What went well" (`wentWell`) under it      |
| What you missed        | `missed`, key facts first                                 |
| Things for next time   | `toImprove`                                               |
| Duration and date      | First and last saved message                              |
| Download transcript    | Saved messages, built into a text file in the browser     |
| Interview again        | A new session with the same patient and provider          |

Blocks that are built and wired but have no data yet. Each is an optional field of
`Feedback` in `frontend/src/types/api.ts`, and the block appears as soon as the field is
in the stored payload:

| Block                              | Field                                         |
| ---------------------------------- | --------------------------------------------- |
| Open questions, e.g. 6 / 14        | `openQuestions` (`count`, `total`, `comment`) |
| Cues followed up, e.g. 1 / 3       | `cuesFollowedUp` (same shape)                 |
| Checklist strip, e.g. SOCRATES     | `checklist` (`title`, `items` with a status)  |
| "Try: …" question per missed fact  | `missed[].note`, `missed[].tryQuestion`       |
| Best moment                        | `bestMoment` (`atSeconds`, `text`)            |
| Conversation timeline with markers | `timeline` (`phases`, `markers`, `comment`)   |

To see all of them filled, open `/session/sample/feedback`. It renders the fixture in
`pages/Feedback/sample.ts` (Werner from the mockup) and calls no API. Delete the fixture
once the backend returns the fields.

## Next

1. **Decide how the report calls are structured**, then fill the fields above. Open
   points:
   - one larger call or several in parallel;
   - the timeline, the best moment and "hinted at 00:34" need timestamps, and the
     transcript handed to the feedback model has none today (the messages table does);
   - whether the checklist is always SOCRATES or depends on the case.
2. **Phone layouts** for the four screens.
