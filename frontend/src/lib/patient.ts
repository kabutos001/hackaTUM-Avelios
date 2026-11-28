/** "a city bus driver" → "City bus driver". Patient files phrase it to finish "You are …". */
export function occupationLabel(occupation: string): string {
  const bare = occupation.replace(/^(an?|the)\s+/i, '');
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}

export function firstName(name: string): string {
  return name.split(' ')[0];
}
