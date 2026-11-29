// ElevenLabs v3 audio tags ("[sighs]") are performed, not said, so the transcript
// hides them. An unclosed "[inha" at the end is a tag still streaming in.
export function stripAudioTags(text: string): string {
  return text
    .replace(/\s*\[[^\]]*(\]|$)/g, '')
    .replace(/ {2,}/g, ' ')
    .trim();
}
