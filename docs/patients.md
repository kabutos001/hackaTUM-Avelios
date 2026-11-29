# Writing a patient

A patient is one JSON file in `backend/app/patients/`; the file name is the id. A new
file shows up in the picker on the next page load. `frank.json` and `margaret.json` have
the same disease and different personalities.

## Fields

| Field              | What it is                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `name`, `age`      | Shown in the picker and told to the model                                                       |
| `occupation`       | Completes "You are …", e.g. `"a city bus driver"`                                               |
| `summary`          | One or two sentences, shown on the interview screen. **Must not give the diagnosis away.**      |
| `quote`            | Optional. One line in the patient's words for the card. No spoilers.                            |
| `trait`            | Optional. A short personality tag for the card, e.g. `"Downplays everything"`                   |
| `difficulty`       | Optional. `easy`, `medium` or `hard`                                                            |
| `image`            | Optional. e.g. `"/patients/maya.jpg"`, file in `frontend/public/patients/`. Otherwise initials. |
| `history`          | Optional. Two or three lines from the practice record. **No key facts.**                        |
| `voice`            | Gemini Live voice. A wrong name makes the session fail to connect.                              |
| `openai_voice`     | Optional, default `marin`                                                                       |
| `elevenlabs_voice` | Optional. An ElevenLabs voice ID, used on OpenAI sessions when `ELEVENLABS_API_KEY` is set.     |
| `personality`      | Free text, written to the patient as "you"                                                      |
| `facts`            | The patient's medical truth (below)                                                             |
| `diagnosis`        | Used only for feedback and findings; the patient model never sees it.                           |

`quote`, `trait` and `difficulty` never reach the patient model.

**Personality**: how the person talks and deals with being ill: speed, how much they say,
humour, emotionality, how they react to a kind student and to a brusque one.

**Voices.** Gemini, tested: Algenib, Algieba, Aoede, Charon, Enceladus, Fenrir, Gacrux,
Kore, Leda, Orus, Puck, Sulafat, Zephyr. OpenAI: alloy, ash, ballad, cedar, coral, echo,
marin, sage, shimmer, verse.

## Facts

| Key          | Meaning                                                                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `topic`      | A short label, unique within the patient. Shown in the feedback.                                                                                         |
| `fact`       | The truth, written as "you". The wording when spoken is theirs.                                                                                          |
| `disclosure` | `offers`: brings it up on an open question. `asked` (default): only when asked about it. `guarded`: plays it down first, tells the truth on a follow-up. |
| `key`        | `true` if it matters for the diagnosis                                                                                                                   |

- Anything not listed, the patient denies. List the negatives you want answered a
  specific way.
- Write numbers exactly ("twenty a day for thirty years").
- Give the fact, not a line to say.

## Examination images

X-ray, ultrasound and CT can show a real image instead of only a written result. The
images and which patient gets which are in `backend/app/exam_images.json`, not in the
patient file: the patient's prompt is built from the patient file, and a patient told
what their scan shows would say it.

To add one: put the file in `frontend/public/exams/`, add an entry under `images`
(`file`, a `description` of what it shows for the findings model, `author`, `license`,
`source`, `reviewed`), and map it under `patients` → patient id → exam id. Use openly
licensed images only (CC0 / CC BY / CC BY-SA); the credit line is shown under the image.
Set `reviewed: true` once someone with medical training has checked the image against
its description. An exam without an image keeps its written result.

## Trying a patient without the app

With the backend running, from `backend/`:

```bash
uv run python -m scripts.interview frank "Hello, I'm Anna." "What brings you in?" \
    --diagnosis "angina"
```

It prints the answers, the time to first audio for each, and the feedback.
