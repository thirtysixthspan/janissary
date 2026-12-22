import { describe, expect, it } from 'vitest';
import { buildWav, concatBytes } from './audio.test.fixture.js';
import { wavDurationSeconds } from './wav.js';

const encoder = new TextEncoder();

describe('wavDurationSeconds', () => {
  it('divides the data length by the byte rate for 24 kHz mono 16-bit audio', () => {
    expect(wavDurationSeconds(buildWav({ byteRate: 48_000, dataLength: 48_000 }))).toBe(1);
    expect(wavDurationSeconds(buildWav({ byteRate: 48_000, dataLength: 24_000 }))).toBe(0.5);
  });

  it('reads a subarray of a larger buffer at a nonzero offset', () => {
    const wav = buildWav({ byteRate: 48_000, dataLength: 72_000 });
    const pooled = concatBytes(encoder.encode('leading junk!'), wav, encoder.encode('trailing'));
    const view = pooled.subarray(13, 13 + wav.byteLength);
    expect(view.byteOffset).toBe(13);
    expect(wavDurationSeconds(view)).toBe(1.5);
  });

  it('finds a fmt chunk placed after the data chunk', () => {
    expect(wavDurationSeconds(buildWav({ dataLength: 96_000, chunks: ['data', 'fmt'] }))).toBe(2);
  });

  it('skips an unknown LIST chunk', () => {
    const list = { id: 'LIST', body: encoder.encode('INFOISFT') };
    expect(wavDurationSeconds(buildWav({ chunks: ['fmt', list, 'data'] }))).toBe(1);
  });

  it('honors the pad byte after an odd-sized chunk', () => {
    const list = { id: 'LIST', body: encoder.encode('odd') };
    expect(wavDurationSeconds(buildWav({ chunks: [list, 'fmt', 'data'] }))).toBe(1);
  });

  it('keeps the first data chunk when a second one follows', () => {
    const second = { id: 'data', body: new Uint8Array(1000) };
    expect(wavDurationSeconds(buildWav({ chunks: ['fmt', 'data', second] }))).toBe(1);
  });

  it.each([0, 0xFF_FF_FF_FF])('uses the bytes present when the declared data size is %i', (declared) => {
    expect(wavDurationSeconds(buildWav({ dataLength: 24_000, declaredDataSize: declared }))).toBe(0.5);
  });

  it('gives zero for a zero-length data chunk', () => {
    expect(wavDurationSeconds(buildWav({ dataLength: 0 }))).toBe(0);
  });

  it('rejects bytes that do not start with RIFF', () => {
    const wav = buildWav();
    wav.set(encoder.encode('RIFX'), 0);
    expect(wavDurationSeconds(wav)).toBeUndefined();
  });

  it('rejects a RIFF file that is not WAVE', () => {
    const wav = buildWav();
    wav.set(encoder.encode('AVI '), 8);
    expect(wavDurationSeconds(wav)).toBeUndefined();
  });

  it('rejects a missing fmt chunk', () => {
    expect(wavDurationSeconds(buildWav({ chunks: ['data'] }))).toBeUndefined();
  });

  it('rejects a missing data chunk', () => {
    expect(wavDurationSeconds(buildWav({ chunks: ['fmt'] }))).toBeUndefined();
  });

  it('rejects a 14-byte fmt chunk', () => {
    expect(wavDurationSeconds(buildWav({ fmtSize: 14 }))).toBeUndefined();
  });

  it('rejects a zero byte rate', () => {
    expect(wavDurationSeconds(buildWav({ byteRate: 0 }))).toBeUndefined();
  });

  it('rejects a real declared data size larger than the bytes present', () => {
    expect(wavDurationSeconds(buildWav({ dataLength: 1000, declaredDataSize: 2000 }))).toBeUndefined();
  });

  it('rejects a header cut off mid-chunk', () => {
    const wav = buildWav();
    expect(wavDurationSeconds(wav.subarray(0, 12 + 8 + 10))).toBeUndefined();
    expect(wavDurationSeconds(wav.subarray(0, 6))).toBeUndefined();
  });
});
