import { describe, expect, it } from 'vitest';
import { buildId3, buildMp3Frames, concatBytes, mp3FrameLength, mp3Header } from './audio.test.fixture.js';
import { mp3DurationSeconds } from './mp3.js';

const encoder = new TextEncoder();
const MPEG_1_FRAME_SECONDS = 1152 / 44_100;

function withHeader(bytes: Uint8Array, offset: number, header: Uint8Array): Uint8Array {
  const copy = Uint8Array.from(bytes);
  copy.set(header, offset);
  return copy;
}

const VALID_BITS = { versionBits: 0b11, layerBits: 0b01, bitrateIndex: 9, sampleRateIndex: 0, padding: false };

describe('mp3DurationSeconds', () => {
  it('counts 1152 samples per MPEG-1 Layer III frame at 44.1 kHz', () => {
    const bytes = buildMp3Frames({ frames: 100 });
    expect(bytes.byteLength).toBe(100 * 417);
    expect(mp3DurationSeconds(bytes)).toBeCloseTo((100 * 1152) / 44_100, 9);
    expect(mp3DurationSeconds(bytes)).toBeCloseTo(2.612, 3);
  });

  it('walks padded frames one byte longer, each still 1152 samples', () => {
    expect(mp3FrameLength({ padding: true })).toBe(418);
    const bytes = concatBytes(buildMp3Frames({ frames: 3, padding: true }), buildMp3Frames({ frames: 2 }));
    expect(bytes.byteLength).toBe(3 * 418 + 2 * 417);
    expect(mp3DurationSeconds(bytes)).toBeCloseTo(5 * MPEG_1_FRAME_SECONDS, 9);
  });

  it('counts 576 samples per MPEG-2 Layer III frame at 22.05 kHz', () => {
    const bytes = buildMp3Frames({ frames: 10, version: 'mpeg2', bitrateKbps: 64, sampleRate: 22_050 });
    expect(mp3DurationSeconds(bytes)).toBeCloseTo((10 * 576) / 22_050, 9);
    expect(mp3DurationSeconds(bytes)).toBeCloseTo(0.261, 3);
  });

  it('counts 576 samples per MPEG-2.5 Layer III frame', () => {
    const bytes = buildMp3Frames({ frames: 4, version: 'mpeg2.5', bitrateKbps: 32, sampleRate: 8000 });
    expect(mp3DurationSeconds(bytes)).toBeCloseTo((4 * 576) / 8000, 9);
  });

  it('counts a final frame whose body is cut off', () => {
    const bytes = buildMp3Frames({ frames: 3 });
    expect(mp3DurationSeconds(bytes.subarray(0, 2 * 417 + 10))).toBeCloseTo(3 * MPEG_1_FRAME_SECONDS, 9);
  });

  it('does not count trailing ID3v1 TAG bytes', () => {
    const tag = concatBytes(encoder.encode('TAG'), new Uint8Array(125));
    const bytes = concatBytes(buildMp3Frames({ frames: 5 }), tag);
    expect(mp3DurationSeconds(bytes)).toBeCloseTo(5 * MPEG_1_FRAME_SECONDS, 9);
  });

  it('ends the walk at a frame with a different sample-rate index', () => {
    const bytes = concatBytes(buildMp3Frames({ frames: 2 }), buildMp3Frames({ frames: 2, sampleRate: 48_000 }));
    expect(mp3DurationSeconds(bytes)).toBeCloseTo(2 * MPEG_1_FRAME_SECONDS, 9);
  });

  it('skips a leading ID3v2 tag', () => {
    const bytes = concatBytes(buildId3({ bodyLength: 300 }), buildMp3Frames({ frames: 100 }));
    expect(mp3DurationSeconds(bytes)).toBeCloseTo(100 * MPEG_1_FRAME_SECONDS, 9);
  });

  it('skips a leading ID3v2 tag with its footer', () => {
    const bytes = concatBytes(buildId3({ bodyLength: 300, footer: true }), buildMp3Frames({ frames: 100 }));
    expect(mp3DurationSeconds(bytes)).toBeCloseTo(100 * MPEG_1_FRAME_SECONDS, 9);
  });

  it('reads a subarray of a larger buffer at a nonzero offset', () => {
    const frames = buildMp3Frames({ frames: 7 });
    const pooled = concatBytes(encoder.encode('junk'), frames, encoder.encode('more'));
    expect(mp3DurationSeconds(pooled.subarray(4, 4 + frames.byteLength))).toBeCloseTo(7 * MPEG_1_FRAME_SECONDS, 9);
  });

  it('rejects bytes with no frame sync', () => {
    expect(mp3DurationSeconds(new Uint8Array(2000))).toBeUndefined();
    expect(mp3DurationSeconds(new Uint8Array(0))).toBeUndefined();
  });

  it.each([
    ['a Layer I header', { layerBits: 0b11 }],
    ['a reserved version', { versionBits: 0b01 }],
    ['a free-format bitrate', { bitrateIndex: 0 }],
    ['a reserved bitrate', { bitrateIndex: 15 }],
    ['a reserved sample-rate index', { sampleRateIndex: 3 }],
  ])('rejects %s at the first frame', (_name, bits) => {
    const bytes = withHeader(buildMp3Frames({ frames: 3 }), 0, mp3Header({ ...VALID_BITS, ...bits }));
    expect(mp3DurationSeconds(bytes)).toBeUndefined();
  });

  it('rejects an ID3v2 size byte with its high bit set', () => {
    const tag = buildId3({ bodyLength: 300 });
    tag[8] |= 0x80;
    expect(mp3DurationSeconds(concatBytes(tag, buildMp3Frames({ frames: 3 })))).toBeUndefined();
  });

  it('rejects an ID3v2 tag running past the end of the bytes', () => {
    const tag = buildId3({ bodyLength: 5000 });
    expect(mp3DurationSeconds(concatBytes(tag, buildMp3Frames({ frames: 3 })).subarray(0, 1000))).toBeUndefined();
  });

  it('rejects junk between the ID3v2 tag and the first frame', () => {
    const bytes = concatBytes(buildId3({ bodyLength: 300 }), Uint8Array.of(0, 0), buildMp3Frames({ frames: 3 }));
    expect(mp3DurationSeconds(bytes)).toBeUndefined();
  });

  it('counts a leading Info-style frame as a frame', () => {
    const bytes = concatBytes(buildMp3Frames({ frames: 1, info: true }), buildMp3Frames({ frames: 99 }));
    expect(mp3DurationSeconds(bytes)).toBeCloseTo(100 * MPEG_1_FRAME_SECONDS, 9);
  });
});
