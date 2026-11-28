import { SAMPLE_ID } from './constants';
import type { ReportData } from './types';

// ponytail: a fixture, so the whole report can be looked at without doing an
// interview first (/session/sample/feedback). Delete once the look is settled.

const START = Date.parse('2026-11-28T14:08:00Z');
const at = (seconds: number) => new Date(START + seconds * 1000).toISOString();

const TURNS: [number, 'user' | 'ai', string][] = [
  [0, 'user', 'What brings you in today?'],
  [34, 'ai', 'Honestly, it’s probably nothing. My wife made me come.'],
  [72, 'user', 'What does “nothing” feel like?'],
  [80, 'ai', 'A tightness in my chest. Mostly on the stairs at the depot.'],
  [150, 'user', 'Does it spread anywhere?'],
  [158, 'ai', 'Sometimes into my left arm. I blame the steering wheel.'],
  [470, 'user', 'Do you smoke?'],
  [684, 'ai', 'Twenty a day, for thirty years. I’m very good at it.'],
];

export const SAMPLE_REPORT: ReportData = {
  session: {
    id: SAMPLE_ID,
    name: null,
    patient: {
      id: SAMPLE_ID,
      name: 'Werner Brandt',
      age: 58,
      occupation: 'a bus depot mechanic',
      summary: '58-year-old mechanic. His wife made him come.',
      quote: 'It’s probably nothing. My chest gets tight on the stairs.',
      trait: 'Downplays everything',
      difficulty: 'medium',
      image: null,
      history: [],
    },
    suspectedDiagnosis: 'Angina',
    status: 'completed',
    provider: 'gemini',
    createdAt: at(0),
    updatedAt: at(684),
  },
  messages: TURNS.map(([seconds, role, text], i) => ({
    id: `sample-${i}`,
    role,
    messageType: null,
    text,
    turnIndex: i,
    parentMessageId: null,
    createdAt: at(seconds),
  })),
  feedback: {
    suspectedDiagnosis: 'Angina',
    actualDiagnosis: 'Stable angina pectoris (coronary artery disease)',
    diagnosisVerdict: 'correct',
    diagnosisComment:
      'Tightness on exertion that spreads into the left arm, in a heavy smoker, points to angina. His father’s heart attack would have made the case stronger.',
    found: [
      { topic: 'Main complaint', fact: 'Chest tightness on exertion, since Tuesday.', key: true },
      { topic: 'Radiation', fact: 'Spreads into the left arm.', key: true },
      { topic: 'Smoking', fact: 'Twenty a day for thirty years.', key: true },
      { topic: 'Work', fact: 'Mechanic at the bus depot.', key: false },
      { topic: 'Alcohol', fact: 'A beer or two at weekends.', key: false },
      { topic: 'Why he came', fact: 'His wife pushed him to come.', key: false },
    ],
    missed: [
      {
        topic: 'Medication',
        fact: 'Blood-pressure tablets, often forgotten.',
        key: false,
        note: 'He said “nothing special”, and you moved on.',
        tryQuestion: 'Any tablets at all, even ones you sometimes forget?',
      },
      {
        topic: 'Family history',
        fact: 'Father had a heart attack at 61.',
        key: true,
        note: 'Never asked.',
        tryQuestion: 'Has anyone in your family had heart problems?',
      },
      {
        topic: 'Associated symptoms',
        fact: 'Short of breath and sweaty with the pain.',
        key: true,
        note: 'Werner won’t volunteer this.',
        tryQuestion: 'When it happens, do you notice anything else?',
      },
      {
        topic: 'His real concern',
        fact: 'Afraid of losing his driving licence.',
        key: false,
        note: 'Hinted at 00:34 and 07:50.',
        tryQuestion: 'Is anything worrying you about this?',
      },
    ],
    wentWell: ['You opened with an open question and let him answer in his own time.'],
    toImprove: [
      'Follow the cue. “My wife made me come” is an invitation. Ask what she’s worried about.',
      '“Nothing special” isn’t “nothing”. Ask a second time, in other words.',
      'Close with his view. Ask what he thinks is going on and what worries him most.',
    ],
    openQuestions: {
      count: 6,
      total: 14,
      comment: 'Good start, then mostly yes/no questions. Werner opens up when you ask openly.',
    },
    cuesFollowedUp: {
      count: 1,
      total: 3,
      comment: 'He hinted twice at a worry he never said out loud.',
    },
    checklist: {
      title: 'Pain history · SOCRATES',
      items: [
        { label: 'Site', status: 'covered', note: 'Centre of chest' },
        { label: 'Onset', status: 'covered', note: 'Since Tuesday' },
        { label: 'Character', status: 'covered', note: '“Tightness”' },
        { label: 'Radiation', status: 'covered', note: 'Left arm' },
        { label: 'Associated', status: 'missed', note: 'Not asked' },
        { label: 'Time course', status: 'partly', note: 'Duration unclear' },
        { label: 'Exacerbating', status: 'partly', note: 'Stairs yes, relief no' },
        { label: 'Severity', status: 'missed', note: 'Not asked' },
      ],
    },
    bestMoment: {
      atSeconds: 72,
      text: '“What does ‘nothing’ feel like?” turned his downplaying into a real symptom. Keep doing this.',
    },
    timeline: {
      phases: [
        { label: 'Opening', startSeconds: 0, endSeconds: 55, tone: 'neutral' },
        { label: 'Presenting complaint', startSeconds: 55, endSeconds: 260, tone: 'good' },
        {
          label: 'Risk factors',
          note: '9 yes/no questions in a row',
          startSeconds: 260,
          endSeconds: 535,
          tone: 'warn',
        },
        { label: 'Closing', startSeconds: 535, endSeconds: 684, tone: 'neutral' },
      ],
      markers: [
        { atSeconds: 34, kind: 'missed', label: 'Missed cue' },
        { atSeconds: 72, kind: 'good', label: 'Open question' },
        { atSeconds: 470, kind: 'missed', label: 'Missed cue' },
      ],
      comment:
        'You covered the topics in a sensible order. The middle stretch turned into a checklist, and Werner’s answers got shorter.',
    },
  },
};
