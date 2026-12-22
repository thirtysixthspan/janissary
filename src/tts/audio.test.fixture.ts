export function concatBytes(...parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (character) => character.codePointAt(0) ?? 0);
}

function uint32le(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value, true);
  return out;
}

export type WavChunk = { id: string; body: Uint8Array; declaredSize?: number };

export type WavPart = 'fmt' | 'data' | WavChunk;

export type WavOptions = {
  byteRate?: number;
  dataLength?: number;
  declaredDataSize?: number;
  fmtSize?: number;
  chunks?: readonly WavPart[];
};

function wavChunk({ id, body, declaredSize }: WavChunk): Uint8Array {
  const pad = body.byteLength % 2 === 1 ? new Uint8Array(1) : new Uint8Array(0);
  return concatBytes(ascii(id), uint32le(declaredSize ?? body.byteLength), body, pad);
}

function fmtBody(byteRate: number, size: number): Uint8Array {
  const body = new Uint8Array(size);
  const view = new DataView(body.buffer);
  if (size >= 16) {
    view.setUint16(0, 1, true);
    view.setUint16(2, 1, true);
    view.setUint32(4, byteRate / 2, true);
    view.setUint32(8, byteRate, true);
    view.setUint16(12, 2, true);
    view.setUint16(14, 16, true);
  }
  return body;
}

export function buildWav(options: WavOptions = {}): Uint8Array {
  const byteRate = options.byteRate ?? 48_000;
  const dataLength = options.dataLength ?? 48_000;
  const parts = (options.chunks ?? ['fmt', 'data']).map((part) => {
    if (part === 'fmt') return wavChunk({ id: 'fmt ', body: fmtBody(byteRate, options.fmtSize ?? 16) });
    if (part === 'data') {
      return wavChunk({ id: 'data', body: new Uint8Array(dataLength), declaredSize: options.declaredDataSize });
    }
    return wavChunk(part);
  });
  const body = concatBytes(ascii('WAVE'), ...parts);
  return concatBytes(ascii('RIFF'), uint32le(body.byteLength), body);
}

export type Mp3Version = 'mpeg1' | 'mpeg2' | 'mpeg2.5';

const VERSION_BITS: Record<Mp3Version, number> = { mpeg1: 0b11, mpeg2: 0b10, 'mpeg2.5': 0b00 };

const BITRATES_KBPS: Record<Mp3Version, readonly number[]> = {
  mpeg1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  mpeg2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  'mpeg2.5': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};

const SAMPLE_RATES: Record<Mp3Version, readonly number[]> = {
  mpeg1: [44_100, 48_000, 32_000],
  mpeg2: [22_050, 24_000, 16_000],
  'mpeg2.5': [11_025, 12_000, 8000],
};

export type Mp3HeaderBits = {
  versionBits: number;
  layerBits: number;
  bitrateIndex: number;
  sampleRateIndex: number;
  padding: boolean;
};

export function mp3Header(bits: Mp3HeaderBits): Uint8Array {
  return Uint8Array.of(
    0xFF,
    0xE0 | (bits.versionBits << 3) | (bits.layerBits << 1) | 1,
    (bits.bitrateIndex << 4) | (bits.sampleRateIndex << 2) | (bits.padding ? 0b10 : 0),
    0xC4,
  );
}

export type Mp3Options = {
  frames?: number;
  version?: Mp3Version;
  bitrateKbps?: number;
  sampleRate?: number;
  padding?: boolean;
  info?: boolean;
};

export function mp3FrameLength(options: Mp3Options = {}): number {
  const version = options.version ?? 'mpeg1';
  const coefficient = version === 'mpeg1' ? 144 : 72;
  const bitrate = (options.bitrateKbps ?? 128) * 1000;
  const sampleRate = options.sampleRate ?? SAMPLE_RATES[version][0];
  return Math.trunc((coefficient * bitrate) / sampleRate) + (options.padding ? 1 : 0);
}

export function buildMp3Frames(options: Mp3Options = {}): Uint8Array {
  const version = options.version ?? 'mpeg1';
  const header = mp3Header({
    versionBits: VERSION_BITS[version],
    layerBits: 0b01,
    bitrateIndex: BITRATES_KBPS[version].indexOf(options.bitrateKbps ?? 128),
    sampleRateIndex: SAMPLE_RATES[version].indexOf(options.sampleRate ?? SAMPLE_RATES[version][0]),
    padding: options.padding ?? false,
  });
  const frame = new Uint8Array(mp3FrameLength(options));
  frame.set(header, 0);
  if (options.info) frame.set(ascii('Info'), 21);
  const frames = Array.from({ length: options.frames ?? 1 }, () => frame);
  return concatBytes(...frames);
}

export type Id3Options = { bodyLength: number; footer?: boolean };

export function buildId3(options: Id3Options): Uint8Array {
  const size = options.bodyLength;
  const syncsafe = [21, 14, 7, 0].map((shift) => (size >>> shift) & 0x7F);
  const flags = options.footer ? 0x10 : 0;
  const header = concatBytes(ascii('ID3'), Uint8Array.of(4, 0, flags, ...syncsafe));
  const footer = options.footer ? concatBytes(ascii('3DI'), Uint8Array.of(4, 0, flags, ...syncsafe)) : new Uint8Array(0);
  return concatBytes(header, new Uint8Array(size), footer);
}
