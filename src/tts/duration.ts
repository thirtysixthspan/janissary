import type { TtsFormat } from './format.js';
import { mp3DurationSeconds } from './mp3.js';
import { wavDurationSeconds } from './wav.js';

export function audioDurationSeconds(format: TtsFormat, bytes: Uint8Array): number | undefined {
  switch (format) {
    case 'wav': {
      return wavDurationSeconds(bytes);
    }
    case 'mp3': {
      return mp3DurationSeconds(bytes);
    }
    default: {
      const unhandled: never = format;
      return unhandled;
    }
  }
}
