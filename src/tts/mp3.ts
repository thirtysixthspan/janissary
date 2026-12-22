// Exact MP3 duration by walking MPEG audio frames header to header. The count includes encoder
// padding frames such as a leading LAME/Info frame, so the duration can exceed the audible length
// by up to about 50 ms; this is accepted. The upgrade path is reading the LAME/Info header's delay
// and padding fields and subtracting them.

const ID3_HEADER_BYTES = 10;
const ID3_FOOTER_BYTES = 10;
const ID3_FOOTER_FLAG = 0x10;
const FRAME_HEADER_BYTES = 4;
const SYNC_MASK = 0xFF_E0_00_00;
const LAYER_III = 0b01;
const MPEG_1 = 0b11;
const MPEG_2 = 0b10;
const MPEG_2_5 = 0b00;

const MPEG_1_BITRATES_KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const MPEG_2_BITRATES_KBPS = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

const SAMPLE_RATES: Partial<Record<number, readonly number[]>> = {
  [MPEG_1]: [44_100, 48_000, 32_000],
  [MPEG_2]: [22_050, 24_000, 16_000],
  [MPEG_2_5]: [11_025, 12_000, 8000],
};

type FrameHeader = {
  version: number;
  sampleRateIndex: number;
  sampleRate: number;
  samplesPerFrame: number;
  frameLength: number;
};

function parseFrameHeader(view: DataView, offset: number): FrameHeader | undefined {
  if (view.byteLength - offset < FRAME_HEADER_BYTES) return;
  const header = view.getUint32(offset);
  if ((header & SYNC_MASK) >>> 0 !== SYNC_MASK) return;
  const version = (header >>> 19) & 0b11;
  const layer = (header >>> 17) & 0b11;
  const bitrateIndex = (header >>> 12) & 0b1111;
  const sampleRateIndex = (header >>> 10) & 0b11;
  const padding = (header >>> 9) & 0b1;
  const sampleRates = SAMPLE_RATES[version];
  if (sampleRates === undefined || layer !== LAYER_III) return;
  if (bitrateIndex === 0 || bitrateIndex === 15 || sampleRateIndex === 3) return;
  const mpeg1 = version === MPEG_1;
  const bitrateKbps = (mpeg1 ? MPEG_1_BITRATES_KBPS : MPEG_2_BITRATES_KBPS)[bitrateIndex];
  const sampleRate = sampleRates[sampleRateIndex];
  const coefficient = mpeg1 ? 144 : 72;
  return {
    version,
    sampleRateIndex,
    sampleRate,
    samplesPerFrame: mpeg1 ? 1152 : 576,
    frameLength: Math.trunc((coefficient * bitrateKbps * 1000) / sampleRate) + padding,
  };
}

function firstFrameOffset(bytes: Uint8Array): number | undefined {
  const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  if (!isId3 || bytes.byteLength < ID3_HEADER_BYTES) return 0;
  let size = 0;
  for (let index = 6; index < ID3_HEADER_BYTES; index += 1) {
    const byte = bytes[index];
    if ((byte & 0x80) !== 0) return;
    size = size * 128 + byte;
  }
  const footer = (bytes[5] & ID3_FOOTER_FLAG) === 0 ? 0 : ID3_FOOTER_BYTES;
  const end = ID3_HEADER_BYTES + size + footer;
  if (end > bytes.byteLength) return;
  return end;
}

export function mp3DurationSeconds(bytes: Uint8Array): number | undefined {
  const start = firstFrameOffset(bytes);
  if (start === undefined) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const first = parseFrameHeader(view, start);
  if (first === undefined) return;
  let frames = 0;
  let offset = start;
  for (;;) {
    const frame = parseFrameHeader(view, offset);
    if (frame?.version !== first.version || frame.sampleRateIndex !== first.sampleRateIndex) break;
    frames += 1;
    offset += frame.frameLength;
  }
  return (frames * first.samplesPerFrame) / first.sampleRate;
}
