# Interview screen: patient, examinations and notes

Status: **built**, fourth version. Last updated 2026-11-28.

The interview screen follows a hand-drawn sketch, revised after three rounds of testing:

```
┌────────────────────────────┬────────────────────────────┐
│  Patient                   │  Examination tiles         │
│  🔈 voice                  │  (icon, name below)        │
│                            ├────────────────────────────┤
│  summary + short history   │  My notes (free text)      │
├────────────────────────────┴────────────────────────────┤
│  🎙 voice bars  or  keyboard                End interview│
└─────────────────────────────────────────────────────────┘
```

The patient takes two thirds of the width, examinations and notes one third. A patient with an `image` is shown as that photo, with status and name laid over it; one without gets initials. A finished examination opens its findings in a dialog;
clicking its tile opens them again.

## Decisions

| Decision                            | Detail                                                                                                                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nothing said is shown               | No transcript, no caption: the student has to listen. Under the patient are their `summary` and a short `history` from the practice record. The report still has the transcript. |
| Own notes                           | A free-text field under the tiles, kept in `localStorage` per session. Not sent to the server and not in the report (yet).                                                       |
| No points                           | Dropped after the second test.                                                                                                                                                   |
| One voice indicator per side        | The patient's waveform (speaker icon) is on the stage, the student's (mic icon) replaces the text field while the mic is open.                                                   |
| Nothing is open at the start        | Every exam starts locked, including vital signs and the physical exam.                                                                                                           |
| Only an explicit request unlocks    | An exam unlocks only when the doctor says they want to do it ("let me take your blood pressure"). Questions, suspicions and what the patient says do not count.                  |
| Only what was asked is examined     | The unlock call also returns what exactly was asked for; it is stored with the exam and the findings cover only that ("blood pressure" → just the blood pressure).               |
| The unlock call never sees the case | It gets the conversation and the exam list; not the facts, not the diagnosis.                                                                                                    |
| Findings are generated              | A text model writes them from the facts, the diagnosis, the conversation and earlier findings: values only, no interpretation.                                                   |
| Findings must not give it away      | Normal where the condition would not change them; abnormal only where it really would, so they make sense only with the history.                                                 |
| Findings are stored                 | `training_session_examinations`, one row per exam and session, so a result never changes on reload.                                                                              |

## Examinations

Defined in `backend/app/roleplay/examinations.py` (`CATALOG`); the tile
icons are in `frontend/src/pages/Session/constants.ts` (`EXAM_ICON`).

Vital signs (incl. blood pressure), physical examination, ECG, small blood count, large
blood count, ultrasound, chest X-ray, CT scan.

## Open

- Findings and own notes in the report, and whether the right exams were ordered.
- The server does not re-check that an exam was unlocked.
- The progress call runs after every patient reply; with long interviews the prompt grows.
- Phone layout.
