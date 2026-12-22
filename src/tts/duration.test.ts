import { describe, expect, it } from 'vitest';
import { buildMp3Frames, buildWav } from './audio.test.fixture.js';
import { audioDurationSeconds } from './duration.js';

describe('audioDurationSeconds', () => {
  it('returns the WAV reader duration for wav', () => {
    expect(audioDurationSeconds('wav', buildWav({ byteRate: 48_000, dataLength: 48_000 }))).toBe(1);
  });

  it('returns the MP3 reader duration for mp3', () => {
    expect(audioDurationSeconds('mp3', buildMp3Frames({ frames: 100 }))).toBeCloseTo((100 * 1152) / 44_100, 9);
  });

  it('rejects WAV bytes passed as mp3', () => {
    expect(audioDurationSeconds('mp3', buildWav())).toBeUndefined();
  });

  it('rejects MP3 bytes passed as wav', () => {
    expect(audioDurationSeconds('wav', buildMp3Frames({ frames: 100 }))).toBeUndefined();
  });
});
