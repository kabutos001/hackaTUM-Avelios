export const INPUT_SAMPLE_RATE = 16000;
export const MODEL_SAMPLE_RATE = 24000; // Live API output rate

import type { StageStatus } from './types';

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
  pushToTalk: 'Recording. Tap the microphone again to send.',
  handsFree: 'Listening. Just speak.',
  processing: 'Waiting for the answer…',
};
