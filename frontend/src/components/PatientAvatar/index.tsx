import { AVATAR_SIZES, AVATAR_TONES } from './constants';
import type { AvatarSize } from './types';

interface PatientAvatarProps {
  name: string;
  size?: AvatarSize;
}

/**
 * The patient's face. Initials on a disc for now: this is the one place the
 * avatar lane has to change to put a real face on every screen.
 */
export default function PatientAvatar({ name, size = 'md' }: PatientAvatarProps) {
  const initials = name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  // The same name always gets the same colour.
  const tone =
    AVATAR_TONES[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AVATAR_TONES.length];

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${AVATAR_SIZES[size]} ${tone}`}
    >
      {initials}
    </div>
  );
}
