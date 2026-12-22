const RIFF_HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;
const FMT_MIN_BYTES = 16;
const BYTE_RATE_OFFSET = 8;
const STREAMED_SIZE = 0xFF_FF_FF_FF;

type ChunkWalk = { byteRate?: number; dataLength?: number };

function hasCode(bytes: Uint8Array, offset: number, code: string): boolean {
  if (offset + code.length > bytes.byteLength) return false;
  for (let index = 0; index < code.length; index += 1) {
    if (bytes[offset + index] !== code.codePointAt(index)) return false;
  }
  return true;
}

function chunkId(bytes: Uint8Array, offset: number): string {
  return String.fromCodePoint(...bytes.subarray(offset, offset + 4));
}

function walkChunks(bytes: Uint8Array, view: DataView): ChunkWalk | undefined {
  const found: ChunkWalk = {};
  let offset = RIFF_HEADER_BYTES;
  while (bytes.byteLength - offset >= CHUNK_HEADER_BYTES) {
    const id = chunkId(bytes, offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + CHUNK_HEADER_BYTES;
    if (id === 'data' && found.dataLength === undefined && (size === 0 || size === STREAMED_SIZE)) {
      found.dataLength = bytes.byteLength - body;
      return found;
    }
    if (body + size > bytes.byteLength) return;
    if (id === 'fmt ' && found.byteRate === undefined) {
      if (size < FMT_MIN_BYTES) return;
      found.byteRate = view.getUint32(body + BYTE_RATE_OFFSET, true);
    } else if (id === 'data' && found.dataLength === undefined) {
      found.dataLength = size;
    }
    offset = body + size + (size % 2);
  }
  return found;
}

export function wavDurationSeconds(bytes: Uint8Array): number | undefined {
  if (!hasCode(bytes, 0, 'RIFF') || !hasCode(bytes, 8, 'WAVE')) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = walkChunks(bytes, view);
  if (found?.byteRate === undefined || found.dataLength === undefined) return;
  if (found.byteRate === 0) return;
  return found.dataLength / found.byteRate;
}
