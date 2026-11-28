import { useEffect, useState } from 'react';

import {
  WAVE_BAR_COUNT,
  WAVE_BAR_MAX,
  WAVE_BAR_MIN,
  WAVE_BAR_PITCH,
  WAVE_BAR_WIDTH,
  WAVE_INTERVAL_MS,
  WAVE_LEVEL_GAIN,
} from '../constants';
import type { StageStatus } from '../types';
import type { AudioQueue } from '../utils';

interface StageWaveformProps {
  status: StageStatus;
  /** Mic level history; the last entry is the newest (see startStreamingCapture). */
  levelsRef: React.RefObject<number[]>;
  audioQueueRef: React.RefObject<AudioQueue | null>;
}

/** Whoever is talking: the patient's voice while speaking, the mic while listening. */
export default function StageWaveform({ status, levelsRef, audioQueueRef }: StageWaveformProps) {
  const bars = useLevelBars(status, levelsRef, audioQueueRef);

  return (
    <svg
      viewBox={`0 0 ${WAVE_BAR_COUNT * WAVE_BAR_PITCH} ${WAVE_BAR_MAX}`}
      className="h-11"
      aria-hidden="true"
    >
      {bars.map((height, i) => (
        <rect
          key={i}
          x={i * WAVE_BAR_PITCH}
          y={(WAVE_BAR_MAX - height) / 2}
          width={WAVE_BAR_WIDTH}
          height={height}
          rx={WAVE_BAR_WIDTH / 2}
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

/** A rolling window of bar heights, one new bar every WAVE_INTERVAL_MS. */
function useLevelBars(
  status: StageStatus,
  levelsRef: React.RefObject<number[]>,
  audioQueueRef: React.RefObject<AudioQueue | null>
): number[] {
  const [bars, setBars] = useState<number[]>(() =>
    Array.from({ length: WAVE_BAR_COUNT }, () => WAVE_BAR_MIN)
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      const mic = levelsRef.current;
      const level =
        status === 'speaking'
          ? (audioQueueRef.current?.level() ?? 0)
          : status === 'listening'
            ? (mic[mic.length - 1] ?? 0)
            : 0;
      const height =
        WAVE_BAR_MIN + Math.min(1, level * WAVE_LEVEL_GAIN) * (WAVE_BAR_MAX - WAVE_BAR_MIN);
      setBars((prev) => [...prev.slice(1), height]);
    }, WAVE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [status, levelsRef, audioQueueRef]);

  return bars;
}
