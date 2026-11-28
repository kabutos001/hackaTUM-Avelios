import type { FindingFlag } from '../../types/api';
import type { StageStatus } from './types';

export const INPUT_SAMPLE_RATE = 16000;
export const MODEL_SAMPLE_RATE = 24000; // Live API output rate
// How long "send" waits for the capture to hand over its last audio.
export const FLUSH_TIMEOUT_MS = 200;

export const STAGE_STATUS: Record<StageStatus, { label: string; text: string; dot: string }> = {
  ready: { label: 'Ready', text: 'text-vip-muted', dot: 'bg-vip-muted' },
  listening: { label: 'Listening', text: 'text-vip-lilac', dot: 'bg-vip-lilac' },
  thinking: { label: 'Thinking', text: 'text-vip-amber', dot: 'bg-vip-amber animate-pulse' },
  speaking: { label: 'Speaking', text: 'text-vip-mint', dot: 'bg-vip-mint' },
};

// The stage waveform: one bar per level sample, newest on the right. Sizes
// are in SVG units.
export const WAVE_BAR_COUNT = 27;
export const WAVE_BAR_WIDTH = 4;
export const WAVE_BAR_PITCH = 10;
export const WAVE_BAR_MIN = 4;
export const WAVE_BAR_MAX = 44;
export const WAVE_INTERVAL_MS = 60;
// Speech RMS rarely exceeds ~0.3; gain-up so a normal voice fills most of a bar.
export const WAVE_LEVEL_GAIN = 4;

export const COMPOSER_PLACEHOLDER = {
  idle: 'Tap the microphone to speak, or type a question…',
  noSpeech: "Didn't catch that. Tap the microphone to try again, or type…",
  pushToTalk: 'Recording. Tap the microphone again to send.',
  handsFree: 'Listening. Just speak.',
  processing: 'Waiting for the answer…',
};

export const FINDING_STYLE: Record<FindingFlag, { mark: string; text: string }> = {
  normal: { mark: '', text: '' },
  high: { mark: 'H', text: 'text-vip-amber' },
  low: { mark: 'L', text: 'text-vip-amber' },
  abnormal: { mark: '!', text: 'text-vip-amber' },
};

/** Feather icon per exam id; unknown exams get the clipboard. */
export const EXAM_ICON: Record<string, string> = {
  vitals: 'thermometer',
  physical: 'user-check',
  ecg: 'activity',
  small_blood_count: 'droplet',
  large_blood_count: 'layers',
  ultrasound: 'radio',
  chest_xray: 'image',
  ct: 'aperture',
};
export const DEFAULT_EXAM_ICON = 'clipboard';

export const NOTES_STORAGE_PREFIX = 'vip:notes:';
