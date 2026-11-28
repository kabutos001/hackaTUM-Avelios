import { useEffect, useRef, useState } from 'react';

import {
  WAVE_BAR_COUNT,
  WAVE_BAR_MAX,
  WAVE_BAR_MIN,
  WAVE_BAR_PITCH,
  WAVE_BAR_WIDTH,
  WAVE_INTERVAL_MS,
  WAVE_LEVEL_GAIN,
} from '../constants';

interface VoiceWaveformProps {
  /** Sampling only while active; otherwise the bars settle flat. */
  active: boolean;
  /** The current level in 0..1, read every WAVE_INTERVAL_MS. */
  readLevel: () => number;
  className?: string;
}

/** One voice as rolling bars: the patient's on the stage, the student's in the composer. */
export default function VoiceWaveform({ active, readLevel, className }: VoiceWaveformProps) {
  const bars = useLevelBars(active, readLevel);

  return (
    <svg
      viewBox={`0 0 ${WAVE_BAR_COUNT * WAVE_BAR_PITCH} ${WAVE_BAR_MAX}`}
      className={className ?? 'h-11'}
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
function useLevelBars(active: boolean, readLevel: () => number): number[] {
  const [bars, setBars] = useState<number[]>(() =>
    Array.from({ length: WAVE_BAR_COUNT }, () => WAVE_BAR_MIN)
  );
  // Callers pass a fresh arrow each render; read the latest without restarting the timer.
  const readRef = useRef(readLevel);
  useEffect(() => {
    readRef.current = readLevel;
  }, [readLevel]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const level = active ? readRef.current() : 0;
      const height =
        WAVE_BAR_MIN + Math.min(1, level * WAVE_LEVEL_GAIN) * (WAVE_BAR_MAX - WAVE_BAR_MIN);
      setBars((prev) => [...prev.slice(1), height]);
    }, WAVE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [active]);

  return bars;
}
