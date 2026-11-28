# VIP – Virtual Interview Patient — HackaTUM Challenge by Avelios (16 slides)

Text transcription of the slide deck, one section per slide. Text in [brackets] describes visual elements that are not text on the slide.

---

## Slide 1

**VIP – Virtual Interview Patient**

Give every future doctor a patient to practise on

HackaTUM · Challenge by Avelios · November 2026

---

## Slide 2

**Building the AI-native OS for hospitals**

TEAM

- 3 Founders — with complementary expertise
- 300+ Employees — in Munich
- > 50% Developers & Doctors

[Row of institution logos under the team figures]

PARTNERS

- Product & Tech [partner logos]
- Implementation [partner logos]
- Stability [partner logos]

[Group photo of the team, with a badge: "Owned by its founders since 2020 · Supported by strong partners"]

---

## Slide 3

**Simulated-patient actors are the bottleneck in medical training.**

[Diagram: many dots → one actor icon labelled "Bottleneck" → a calendar with three slots]

- **Many students** — Each must practise history-taking and breaking bad news
- **One trained actor** — Paid by the hour and hard to schedule
- **A handful of slots** — Each one counts, so students arrive nervous

Calendar slots shown: Tue 10:00 · 20 min / Thu 14:00 · 20 min / Fully booked

Missing: practice on demand, as often as you want, at 11 pm, with no one watching.

---

## Slide 4

**Build a virtual patient that students can actually talk to.**

Example data [chat mock-up]:

- Student: What brings you in today?
- Patient: Honestly, it's probably nothing. My chest has felt tight since Tuesday.
- Student: Can you tell me more about the tightness?
- Patient: It comes when I climb the stairs. My wife made me come, to be honest.
- [Live voice waveform indicator]

1. **A medical background story** — Symptoms, past illnesses, medication and a life story
2. **A distinct personality** — Anxious, chatty, or someone who downplays everything
3. **A conversation that flows** — It feels like talking to a person, not filling in a form

---

## Slide 5

**A patient reveals the real story only when asked.**

Example interaction — Patients rarely say everything up front

| Student asks              | Patient says               | What's really going on                      |
| ------------------------- | -------------------------- | ------------------------------------------- |
| What brings you in today? | "Just a bit tired lately." | Chest tightness on the stairs since Tuesday |
| Any medication?           | "Nothing special."         | Blood-pressure tablets, often forgotten     |
| Do you smoke?             | "Now and then."            | 20 a day for 30 years                       |

**Examples to inspire you** — They show how an interaction might look. No dialogue dataset is provided.

**Mentors on site** — Our medically-informed technical team answers questions all weekend

---

## Slide 6

**Your patient might sound like this.**

Example interaction:

- Student: What brings you in today?
- Patient: Honestly, it's probably nothing. My wife made me come.
- Student: What does "nothing" feel like?
- Patient: A tightness in my chest. Mostly on the stairs at the depot.
- Student: Does it spread anywhere?
- Patient: Sometimes into my left arm. I blame the steering wheel.
- Student: Do you smoke?
- Patient: Twenty a day, for thirty years. I'm very good at it.

- **Lay language** — "Tightness on the stairs", not "exertional angina"
- **Personality** — Dry humour and downplaying, never stated outright
- **Facts on request** — Smoking comes up only when the student asks
- **What you build** — Your own patients and cases, designed by your team

Illustrative excerpt of how an interaction might look.

---

## Slide 7

**There's more than one way to win this challenge.**

- **01 Voice-first realism** — Speech in and out, low latency, handles interruptions and pauses
- **02 Patient engine** — A consistent persona that only reveals facts when asked the right questions
- **03 Feedback coach** — After the talk, shows what the student covered, missed, and how they communicated
- **04 Embodiment** — An avatar, facial expressions, emotion in the voice
- **05 Case creator** — A tool for teachers to build new patients quickly: home of the Patient Constructor

These are starting points, not rules. Your own idea is welcome, including ML engineering such as patient-history extraction.

---

## Slide 8

**Surprise us.**

Build something that actually helps students practise

Be inspired and creative: the best idea may be one we have not thought of!

---

## Slide 9

**The hard part is keeping the patient real while the student steers.**

1. **Latency** — Every stage adds delay, and a long pause breaks the illusion of a person
2. **Selective disclosure** — The patient knows the whole case but reveals facts only when asked, in lay language
3. **Consistency** — No invented symptoms and no contradictions, even 15 minutes into the conversation
4. **Turn-taking** — Students interrupt, pause, think aloud and change topic mid-sentence
5. **Evaluation** — You need a way to show your patient behaves correctly, beyond one lucky demo run

---

## Slide 10

**Early choices decide whether your demo works.**

- **Speak like a patient** — Patients say "my chest feels tight", not "angina".
- **Keep the story straight** — Fix the patient's facts up front and never contradict them.
- **Measure latency** — Time each turn end to end, starting with your first prototype.
- **Watch API costs** — Keys are capped: test cheaply and cache what you can.
- **Plan for a loud room** — Use a headset mic, record a backup video and keep a text fallback.
- **Cut scope early** — Decide on day one what you will not build.

---

## Slide 11

**We want a working patient, not a polished deck.**

Must have

- A believable medical background story
- In English: the patient speaks and understands English
- A distinct personality, with emotion in the voice
- A flowing conversation that reveals facts only when asked
- A working demo: a recording, or live at your table

Nice to have

- Structured patient-history extraction from the talk
- Feedback for the student after the talk
- A tool for teachers to create new patients
- An avatar or facial expressions

Not needed

- Login, user management or a polished UI
- Coverage of every medical speciality
- A business plan or pitch slides

---

## Slide 12

**We judge on how real the conversation feels.**

- **Naturalness** — Fast responses, and the patient stays in character
- **Medical consistency** — No invented or contradictory facts
- **Personality** — Two patients with the same disease feel different
- **A demo that works** — Show someone talking to your patient, in a recording or live at your table

---

## Slide 13

**Every member of the top two teams wins a prize.**

1st place

- iPad (11-inch) A16 — For every member of the winning team
- Bon Bon restaurant voucher — €50 for every member of the winning team

2nd place

- Garmin CIRQA Smart Band — For every member of the second-place team
- Bon Bon restaurant voucher — €50 for every member of the second-place team

---

## Slide 14

**Everything you need to start is in your hands.**

**Need more resources? Get an API key** — If your team needs additional resources, we can provide an OpenAI API key with capped usage.

**To get it, message us on Discord**

- Team name
- All team members
- One contact person with their contact details

---

## Slide 15

**Come talk to us and let's build the patient everyone can practise with.**

Thousands of students. Never enough actors.

One patient who is always ready to talk.

[Graphic marked "Live": Student ↔ Virtual patient, with a voice waveform]

A real conversation, in real time

---

## Slide 16

**Questions and answers**

Ask us anything about the challenge, the data or the tools

The Avelios team is on site all weekend
