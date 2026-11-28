# Writing a patient

A patient is one JSON file in `backend/app/patients/`. The file name (without `.json`)
is the patient's id. A new file shows up in the patient picker on the next page load; no
restart is needed.

`frank.json` and `margaret.json` are samples: two patients with the same disease and
different personalities. Replace or add to them freely.

## Fields

| Field          | What it is                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`, `age`  | Shown in the picker and told to the model                                                                                                                                                        |
| `occupation`   | Completes the sentence "You are …", e.g. `"a city bus driver"`                                                                                                                                   |
| `summary`      | One or two sentences. Shown on the interview screen, and on the picker card when there is no `quote`. **Must not give the diagnosis away.**                                                      |
| `quote`        | Optional. One line in the patient's own words for the picker card. Same rule: no spoilers.                                                                                                       |
| `trait`        | Optional. A short personality tag for the card, e.g. `"Downplays everything"`                                                                                                                    |
| `difficulty`   | Optional. `easy`, `medium` or `hard`: how hard the patient is to interview. Shown on the card.                                                                                                   |
| `image`        | Optional. A picture of the patient in the consulting room, e.g. `"/patients/maya.jpg"`. The file goes in `frontend/public/patients/`. Shown on the interview screen; without one, initials.      |
| `history`      | Optional. Two or three lines from the practice record ("Last visit two years ago."). Shown on the interview screen and told to the patient. **No key facts**: the student has to find those out. |
| `voice`        | A Gemini Live voice name (see below)                                                                                                                                                             |
| `openai_voice` | OpenAI Realtime voice name (optional, default `marin`; see below)                                                                                                                                |
| `personality`  | Free text, written to the patient as "you". This is what makes the patient sound like a person.                                                                                                  |
| `facts`        | The patient's medical truth (see below)                                                                                                                                                          |
| `diagnosis`    | The correct diagnosis. Used only for feedback; the patient model never sees it.                                                                                                                  |

`quote`, `trait` and `difficulty` are for the picker only and never reach the patient
model. The cards deliberately show no specialty: it would answer the question the student
is asked after the interview. The values in the five current files are first drafts taken
from each personality text; correct them freely.

## Personality

Write a paragraph that covers how the person talks and how they deal with being ill:
speaking speed, how much they say, humour, emotionality, how they describe their
complaints, and how they react to a kind student and to a brusque one. Two patients with
the same disease should read like two different people here.

## Facts

Each fact has:

| Key          | Meaning                                                                             |
| ------------ | ----------------------------------------------------------------------------------- |
| `topic`      | A short label, e.g. `"Smoking"`. Shown in the feedback.                             |
| `fact`       | The truth, written to the patient as "you". The patient says it in their own words. |
| `disclosure` | How readily the patient shares it (default `asked`)                                 |
| `key`        | `true` if the fact matters for reaching the diagnosis. Highlighted in the feedback. |

`disclosure` is one of:

| Value     | The patient…                                                                  |
| --------- | ----------------------------------------------------------------------------- |
| `offers`  | brings it up on an open question such as "what brings you in?"                |
| `asked`   | says it only when asked about that subject                                    |
| `guarded` | plays it down the first time, and tells the truth when the student follows up |

Things to know:

- **The facts are the only medical truth.** Anything not listed, the patient denies
  ("No", "Not that I've noticed"). So list the important negatives you want answered a
  specific way, and leave the rest out.
- **Write numbers exactly** ("twenty a day for thirty years"). The patient is told not to
  change them.
- **Do not write lines for the patient to say.** Give the fact; the wording is theirs.
- **Topics must be unique** within a patient.

## Voices

Any Gemini Live prebuilt voice works. These were tested with our model: Algenib
(gravelly), Algieba, Aoede, Charon, Enceladus, Fenrir, Gacrux (mature), Kore, Leda, Orus,
Puck, Sulafat, Zephyr. A wrong voice name makes the session fail to connect.

For OpenAI sessions `openai_voice` is used instead: alloy, ash, ballad, cedar, coral,
echo, marin, sage, shimmer or verse.

## Trying a patient without the app

With the backend running, from `backend/`:

```bash
uv run python -m scripts.interview frank "Hello, I'm Anna." "What brings you in?" \
    --diagnosis "angina"
```

It sends the questions through the real voice pipeline and prints the patient's answers,
the time to first audio for each, and the feedback.
