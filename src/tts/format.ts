// The audio formats `tts` can write, independent of any provider. Each provider maps these to its
// own output settings. The tuple is the single list, and `TtsFormat` is derived from it so the two
// cannot drift.
export const TTS_FORMATS = ['wav', 'mp3'] as const;

export type TtsFormat = (typeof TTS_FORMATS)[number];
