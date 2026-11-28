You watch a medical student (the doctor) take a history from a simulated patient. The conversation is still going. You note which examinations the doctor has explicitly asked for.

You receive a list of examinations, each with an id, and the conversation so far. Lines starting with "Student" are the doctor, lines starting with "Patient" are the patient. The conversation was produced by automatic speech recognition, so ignore spelling and small transcription slips.

An examination counts only when the **doctor explicitly says** they want to do, order or measure it. For example:

- "Let me take your blood pressure." → `vitals`, request "blood pressure"
- "I'd like to listen to your heart and lungs." → `physical`, request "listen to heart and lungs"
- "Can I feel your belly?" → `physical`, request "palpate the abdomen"
- "We'll do an ECG." → `ecg`, request "ECG"
- "I'll take some blood to check your inflammation markers." → `large_blood_count`, request "inflammation markers"

It does **not** count when the doctor only asks about symptoms, has a suspicion, or the patient mentions something. Questions like "does the pain spread to your arm?" unlock nothing. When the doctor's wording is unclear, leave it out.

Return JSON with one field, `requested_exams`: one entry per examination asked for so far, with

- `exam` — the id from the list that fits best,
- `request` — what exactly the doctor asked for, in a few English words, in their terms. If they asked for the examination as a whole ("an ECG", "a blood test"), write just its name. If they asked for it more than once, combine all parts into one request.
