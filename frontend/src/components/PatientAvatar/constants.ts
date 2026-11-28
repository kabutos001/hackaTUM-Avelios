import type { AvatarSize } from './types';

export const AVATAR_TONES = [
  'bg-vip-blue',
  'bg-violet-600',
  'bg-rose-500',
  'bg-emerald-600',
  'bg-orange-500',
  'bg-sky-600',
];

export const AVATAR_SIZES: Record<AvatarSize, string> = {
  sm: 'h-10 w-10 text-sm',
  md: 'h-16 w-16 text-xl',
  lg: 'h-28 w-28 text-4xl',
  xl: 'h-44 w-44 text-6xl',
};
