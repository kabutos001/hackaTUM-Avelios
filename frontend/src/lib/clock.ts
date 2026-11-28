/** Seconds as "06:42". */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(whole / 60)).padStart(2, '0');
  return `${mm}:${String(whole % 60).padStart(2, '0')}`;
}
