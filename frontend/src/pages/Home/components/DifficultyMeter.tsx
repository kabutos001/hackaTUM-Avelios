import type { Difficulty } from '../../../types/api';
import { DIFFICULTY, DIFFICULTY_STEPS } from '../constants';

export default function DifficultyMeter({ difficulty }: { difficulty: Difficulty }) {
  const { label, steps, text, bar } = DIFFICULTY[difficulty];
  return (
    <div>
      <p className="text-vip-muted text-xs font-bold tracking-widest uppercase">
        Difficulty · <span className={text}>{label}</span>
      </p>
      <div className="mt-2 flex gap-1">
        {Array.from({ length: DIFFICULTY_STEPS }, (_, i) => (
          <span key={i} className={`h-1.5 w-6 rounded-sm ${i < steps ? bar : 'bg-vip-line'}`} />
        ))}
      </div>
    </div>
  );
}
