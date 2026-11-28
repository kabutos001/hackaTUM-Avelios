import type { Difficulty, Provider } from '../../types/api';

export const PROVIDERS: { id: Provider; label: string }[] = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'openai', label: 'OpenAI' },
];

export const DIFFICULTY_STEPS = 3;

export const DIFFICULTY: Record<
  Difficulty,
  { label: string; steps: number; text: string; bar: string }
> = {
  easy: { label: 'Easy', steps: 1, text: 'text-vip-mint', bar: 'bg-vip-mint' },
  medium: { label: 'Medium', steps: 2, text: 'text-vip-amber', bar: 'bg-vip-amber' },
  hard: { label: 'Hard', steps: 3, text: 'text-vip-coral', bar: 'bg-vip-coral' },
};
