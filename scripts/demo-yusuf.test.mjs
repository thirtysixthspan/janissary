import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const MEGABYTE = 1_048_576;
const MODEL_MAX_BYTES = 12 * MEGABYTE;
const SOURCE_MAX_BYTES = 10 * MEGABYTE;
const GLB_MAGIC = 0x46_54_6c_67;
const CHUNK_JSON = 0x4e_4f_53_4a;
const CHUNK_BIN = 0x00_4e_49_42;
const MODEL_PATH = path.resolve('demo/yusuf/yusuf.glb');
const SOURCE_DIR = path.resolve('demo/yusuf/source');

let fixture;

afterEach(() => {
  if (fixture !== undefined) rmSync(fixture, { recursive: true, force: true });
  fixture = undefined;
});

function directoryBytes(directory) {
  let total = 0;
  const entries = readdirSync(directory, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) total += directoryBytes(full);
    if (entry.isFile()) total += statSync(full).size;
  }
  return total;
}

function validateGlb(buffer) {
  if (buffer.length < 12) throw new Error('GLB is shorter than its 12-byte header');
  if (buffer.readUInt32LE(0) !== GLB_MAGIC) throw new Error('GLB magic is not glTF');
  if (buffer.readUInt32LE(4) !== 2) throw new Error('GLB container version is not 2');
  const declared = buffer.readUInt32LE(8);
  if (declared !== buffer.length) throw new Error(`declared length ${declared} differs from file length ${buffer.length}`);
  if (declared % 4 !== 0) throw new Error('declared length is not 4-byte aligned');
  const chunks = [];
  let offset = 12;
  while (offset < declared) {
    if (offset % 4 !== 0) throw new Error(`chunk at offset ${offset} is not 4-byte aligned`);
    if (offset + 8 > declared) throw new Error('chunk header runs past the declared length');
    const length = buffer.readUInt32LE(offset);
    if (length % 4 !== 0) throw new Error('chunk length is not 4-byte aligned');
    const type = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + length;
    if (end > declared) throw new Error('chunk length runs past the declared file length');
    chunks.push({ type, start, end, length });
    offset = end;
  }
  if (chunks.length === 0) throw new Error('GLB has no JSON chunk');
  if (chunks[0].type !== CHUNK_JSON) throw new Error('first chunk is not JSON');
  if (chunks.length > 1 && chunks[1].type !== CHUNK_BIN) throw new Error('second chunk is not BIN');
  if (chunks.length > 2) throw new Error('GLB has unexpected extra chunks');
  const json = JSON.parse(buffer.subarray(chunks[0].start, chunks[0].end).toString('utf8'));
  if (json.asset?.version !== '2.0') throw new Error('asset.version is not 2.0');
  const binary = chunks[1];
  const payloadLength = binary === undefined ? 0 : binary.length;
  const buffers = json.buffers ?? [];
  for (const stored of buffers) {
    if (stored.uri !== undefined) throw new Error('buffer uses an external uri');
    if (stored.byteLength > payloadLength) throw new Error('buffer extends past the BIN chunk');
  }
  const bufferViews = json.bufferViews ?? [];
  for (const view of bufferViews) {
    const start = view.byteOffset ?? 0;
    if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(view.byteLength) || view.byteLength < 0) {
      throw new Error('bufferView has invalid bounds');
    }
    if (start + view.byteLength > payloadLength) throw new Error('bufferView extends past the BIN chunk');
  }
  const accessors = json.accessors ?? [];
  for (const accessor of accessors) {
    if (accessor.bufferView === undefined) continue;
    const view = bufferViews[accessor.bufferView];
    if (view === undefined) throw new Error('accessor references a missing bufferView');
    const offsetBytes = accessor.byteOffset ?? 0;
    const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }[accessor.type] ?? 0;
    const elementBytes = components * (accessor.componentType === 5126 ? 4 : accessor.componentType === 5123 ? 2 : 1);
    const stride = view.byteStride ?? elementBytes;
    const last = accessor.count === 0 ? 0 : (accessor.count - 1) * stride + elementBytes;
    if (offsetBytes + last > view.byteLength) throw new Error('accessor extends past its bufferView');
  }
  const images = json.images ?? [];
  for (const image of images) {
    if (image.uri !== undefined) throw new Error('image uses an external uri');
    if (!Number.isSafeInteger(image.bufferView)) throw new Error('image has no bufferView');
    if (bufferViews[image.bufferView] === undefined) throw new Error('image references a missing bufferView');
  }
  return json;
}

function binChunkOffset(buffer) {
  const jsonLength = buffer.readUInt32LE(12);
  return 20 + jsonLength;
}

describe('Yusuf demo model deliverable', () => {
  it('ships one GLB within the model budget and a source tree within its budget', () => {
    const topLevelGlbs = readdirSync(path.dirname(MODEL_PATH), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.glb'))
      .map((entry) => entry.name);
    expect(topLevelGlbs).toEqual(['yusuf.glb']);
    const modelSize = statSync(MODEL_PATH).size;
    expect(modelSize).toBeLessThanOrEqual(MODEL_MAX_BYTES);
    expect(directoryBytes(SOURCE_DIR)).toBeLessThanOrEqual(SOURCE_MAX_BYTES);
  });

  it('ships a valid glTF 2.0 binary with embedded resources', () => {
    const json = validateGlb(readFileSync(MODEL_PATH));
    expect(json.asset.version).toBe('2.0');
    expect(json.skins?.length).toBeGreaterThanOrEqual(1);
    expect(json.materials?.length).toBeGreaterThanOrEqual(1);
    const images = json.images ?? [];
    for (const image of images) {
      expect(image.uri).toBeUndefined();
      expect(json.bufferViews[image.bufferView]).toBeDefined();
    }
  });

  it('rejects a scratch copy whose BIN chunk length runs past the declared length', () => {
    mkdirSync('temp', { recursive: true });
    fixture = mkdtempSync(path.resolve('temp/demo-yusuf-'));
    const original = readFileSync(MODEL_PATH);
    const scratchPath = path.join(fixture, 'malformed-bin.glb');
    const copy = Buffer.from(original);
    const binOffset = binChunkOffset(copy);
    copy.writeUInt32LE(copy.readUInt32LE(8), binOffset);
    writeFileSync(scratchPath, copy);
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/runs past the declared file length/);
    expect(() => validateGlb(original)).not.toThrow();
  });
});
