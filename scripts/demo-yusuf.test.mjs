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
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GLTF_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const GLTF_COMPONENT_BYTES = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const GLTF_COMPONENT_BYTE_LENGTHS = new Map([
  [5120, 1],
  [5121, 1],
  [5122, 2],
  [5123, 2],
  [5125, 4],
  [5126, 4],
]);
const LEG_BOUNDS = { hip: 0.92, knee: 0.5, ankle: 0.18 };
const SLEEVE_CHAINS = {
  L: [[0.285, 0, 1.44], [0.235, -0.17, 1.13], [0.11, -0.25, 1.065]],
  R: [[-0.285, 0, 1.44], [-0.335, -0.09, 1.21], [-0.262, -0.268, 1.286]],
};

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

function validateWebp(data, index) {
  const riffSize = data.readUInt32LE(4);
  if (riffSize + 8 !== data.length) throw new Error(`image ${index} WebP RIFF length does not match its data`);
  let offset = 12;
  let chunks = 0;
  let hasDimensions = false;
  while (offset < data.length) {
    if (offset + 8 > data.length) throw new Error(`image ${index} WebP chunk header extends past its data`);
    const fourCC = data.toString('ascii', offset, offset + 4);
    const size = data.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    const next = end + (size % 2);
    if (next > data.length) throw new Error(`image ${index} WebP chunk extends past its data`);
    switch (fourCC) {
      case 'VP8X': {
        if (size < 10) throw new Error(`image ${index} WebP VP8X header is too short`);
        const width = data.readUIntLE(start + 4, 3) + 1;
        const height = data.readUIntLE(start + 7, 3) + 1;
        if (width <= 0 || height <= 0) throw new Error(`image ${index} WebP VP8X has invalid dimensions`);
        hasDimensions = true;
        break;
      }
      case 'VP8 ': {
        if (size < 10) throw new Error(`image ${index} WebP VP8 frame is too short`);
        if ((data[start] & 1) !== 0) throw new Error(`image ${index} WebP VP8 frame is not a key frame`);
        if (data[start + 3] !== 0x9d || data[start + 4] !== 0x01 || data[start + 5] !== 0x2a) {
          throw new Error(`image ${index} WebP VP8 start code is damaged`);
        }
        const width = data.readUInt16LE(start + 6) & 16_383;
        const height = data.readUInt16LE(start + 8) & 16_383;
        if (width <= 0 || height <= 0) throw new Error(`image ${index} WebP VP8 has invalid dimensions`);
        hasDimensions = true;
        break;
      }
      case 'VP8L': {
        if (size < 5 || data[start] !== 0x2f) throw new Error(`image ${index} WebP VP8L signature is damaged`);
        const bits = data.readUInt32LE(start + 1);
        const width = (bits & 16_383) + 1;
        const height = ((bits >> 14) & 16_383) + 1;
        if (width <= 0 || height <= 0) throw new Error(`image ${index} WebP VP8L has invalid dimensions`);
        hasDimensions = true;
        break;
      }
      default: {
        break;
      }
    }
    chunks += 1;
    offset = next;
  }
  if (chunks === 0 || !hasDimensions) throw new Error(`image ${index} WebP has no image payload`);
}

function validatePng(data, index) {
  if (!data.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    throw new Error(`image ${index} PNG signature does not match its mimeType`);
  }
  let offset = PNG_SIGNATURE.length;
  let hasHeader = false;
  let hasEnd = false;
  while (offset < data.length) {
    if (offset + 8 > data.length) throw new Error(`image ${index} PNG chunk header extends past its data`);
    const length = data.readUInt32BE(offset);
    const type = data.toString('ascii', offset + 4, offset + 8);
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > data.length) throw new Error(`image ${index} PNG chunk extends past its data`);
    if (!hasHeader) {
      if (type !== 'IHDR' || length < 13) throw new Error(`image ${index} PNG does not start with IHDR`);
      const width = data.readUInt32BE(start);
      const height = data.readUInt32BE(start + 4);
      if (width <= 0 || height <= 0) throw new Error(`image ${index} PNG has invalid dimensions`);
      hasHeader = true;
    }
    offset = end + 4;
    if (type === 'IEND') {
      if (offset !== data.length) throw new Error(`image ${index} PNG has trailing data after IEND`);
      hasEnd = true;
      break;
    }
  }
  if (!hasHeader || !hasEnd) throw new Error(`image ${index} PNG is incomplete`);
}

function validateJpeg(data, index) {
  let offset = 2;
  let hasFrame = false;
  while (offset < data.length) {
    if (data[offset] !== 0xff) throw new Error(`image ${index} JPEG marker is damaged`);
    while (offset < data.length && data[offset] === 0xff) offset += 1;
    if (offset >= data.length) throw new Error(`image ${index} JPEG ends inside a marker`);
    const marker = data[offset];
    offset += 1;
    if (marker === 0xd9) {
      if (offset !== data.length || !hasFrame) throw new Error(`image ${index} JPEG end marker is invalid`);
      return;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > data.length) throw new Error(`image ${index} JPEG segment is truncated`);
    const length = data.readUInt16BE(offset);
    if (length < 2 || offset + length > data.length) throw new Error(`image ${index} JPEG segment extends past its data`);
    if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
      if (length < 7) throw new Error(`image ${index} JPEG frame header is too short`);
      const height = data.readUInt16BE(offset + 3);
      const width = data.readUInt16BE(offset + 5);
      if (width <= 0 || height <= 0) throw new Error(`image ${index} JPEG has invalid dimensions`);
      hasFrame = true;
    }
    offset += length;
    if (marker === 0xda) {
      if (!hasFrame) throw new Error(`image ${index} JPEG scan has no frame header`);
      if (data.at(-2) !== 0xff || data.at(-1) !== 0xd9) {
        throw new Error(`image ${index} JPEG end marker is damaged`);
      }
      return;
    }
  }
  throw new Error(`image ${index} JPEG is incomplete`);
}

function validateImageData(data, index) {
  if (data.length === 0) throw new Error(`image ${index} has empty data`);
  const isPng = data.length >= PNG_SIGNATURE.length && data.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE);
  const isJpeg = data.length >= 4 && data[0] === 0xff && data[1] === 0xd8;
  const isWebp = data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP';
  if (isPng) validatePng(data, index);
  else if (isJpeg) validateJpeg(data, index);
  else if (isWebp) validateWebp(data, index);
  else throw new Error(`image ${index} has unrecognized embedded data`);
  return isPng ? 'image/png' : isJpeg ? 'image/jpeg' : 'image/webp';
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
    if (!Number.isSafeInteger(stored.byteLength) || stored.byteLength < 0) {
      throw new Error('buffer has invalid byteLength');
    }
    if (stored.byteLength > payloadLength) throw new Error('buffer extends past the BIN chunk');
  }
  const bufferViews = json.bufferViews ?? [];
  for (const view of bufferViews) {
    const start = view.byteOffset ?? 0;
    if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(view.byteLength) || view.byteLength < 0) {
      throw new Error('bufferView has invalid bounds');
    }
    if (!Number.isSafeInteger(view.buffer) || buffers[view.buffer] === undefined) {
      throw new Error('bufferView references a missing buffer');
    }
    if (start + view.byteLength > buffers[view.buffer].byteLength) {
      throw new Error('bufferView extends past its buffer');
    }
    if (start + view.byteLength > payloadLength) throw new Error('bufferView extends past the BIN chunk');
  }
  const accessors = json.accessors ?? [];
  for (const accessor of accessors) {
    if (!Number.isSafeInteger(accessor.count) || accessor.count < 0) {
      throw new Error('accessor has invalid count');
    }
    const componentBytes = GLTF_COMPONENT_BYTE_LENGTHS.get(accessor.componentType);
    if (componentBytes === undefined) throw new Error('accessor has unknown componentType');
    if (accessor.bufferView === undefined) continue;
    const view = bufferViews[accessor.bufferView];
    if (view === undefined) throw new Error('accessor references a missing bufferView');
    const offsetBytes = accessor.byteOffset ?? 0;
    const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }[accessor.type] ?? 0;
    const elementBytes = components * componentBytes;
    const stride = view.byteStride ?? elementBytes;
    const last = accessor.count === 0 ? 0 : (accessor.count - 1) * stride + elementBytes;
    if (offsetBytes + last > view.byteLength) throw new Error('accessor extends past its bufferView');
  }
  const images = json.images ?? [];
  for (const [index, image] of images.entries()) {
    if (image.uri !== undefined) throw new Error('image uses an external uri');
    if (!Number.isSafeInteger(image.bufferView)) throw new Error('image has no bufferView');
    const view = bufferViews[image.bufferView];
    if (view === undefined) throw new Error('image references a missing bufferView');
    if (view.buffer !== 0) throw new Error('image data is not in the binary buffer');
    if (binary === undefined) throw new Error('image data has no BIN chunk');
    const start = view.byteOffset ?? 0;
    const end = start + view.byteLength;
    if (end > payloadLength || end > buffers[view.buffer].byteLength) {
      throw new Error('image data extends past the binary payload');
    }
    const data = buffer.subarray(binary.start + start, binary.start + end);
    const detectedMime = validateImageData(data, index);
    if (image.mimeType === undefined) throw new Error(`image ${index} has no mimeType`);
    if (image.mimeType !== detectedMime) {
      throw new Error(`image ${index} mimeType does not match its embedded data`);
    }
  }
  return json;
}

function binChunkOffset(buffer) {
  const jsonLength = buffer.readUInt32LE(12);
  return 20 + jsonLength;
}

function encodeGlb(json, binary) {
  const jsonText = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonChunk = Buffer.alloc(Math.ceil(jsonText.length / 4) * 4, 0x20);
  jsonText.copy(jsonChunk);
  const binChunk = Buffer.alloc(Math.ceil(binary.length / 4) * 4);
  binary.copy(binChunk);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(CHUNK_JSON, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.length, 0);
  binHeader.writeUInt32LE(CHUNK_BIN, 4);
  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]);
}

function minimalWebp() {
  const data = Buffer.alloc(30);
  data.write('RIFF', 0, 'ascii');
  data.writeUInt32LE(22, 4);
  data.write('WEBP', 8, 'ascii');
  data.write('VP8X', 12, 'ascii');
  data.writeUInt32LE(10, 16);
  return data;
}

function buildImageGlb(image, payload) {
  return encodeGlb({
    asset: { version: '2.0' },
    buffers: [{ byteLength: payload.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: payload.length }],
    images: [image],
  }, payload);
}

function buildMinimalGlb(accessors, { buffers = [{ byteLength: 4 }], viewLength = 4, bufferIndex = 0, payloadLength = 4 } = {}) {
  const json = {
    asset: { version: '2.0' },
    buffers,
    bufferViews: [{ buffer: bufferIndex, byteOffset: 0, byteLength: viewLength }],
    accessors,
  };
  return encodeGlb(json, Buffer.alloc(payloadLength));
}

function writeScratchGlb(name, buffer) {
  mkdirSync('temp', { recursive: true });
  if (fixture === undefined) fixture = mkdtempSync(path.resolve('temp/demo-yusuf-'));
  const scratchPath = path.join(fixture, name);
  writeFileSync(scratchPath, buffer);
  return scratchPath;
}

function expectEmbeddedImageError(name, payload, mimeType, pattern) {
  const scratchPath = writeScratchGlb(name, buildImageGlb({ bufferView: 0, mimeType }, payload));
  expect(() => validateGlb(readFileSync(scratchPath))).toThrow(pattern);
}

function expectEmbeddedImageAccepted(name, payload, mimeType) {
  const scratchPath = writeScratchGlb(name, buildImageGlb({ bufferView: 0, mimeType }, payload));
  expect(() => validateGlb(readFileSync(scratchPath))).not.toThrow();
}

function pngChunk(type, data) {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 'ascii');
  data.copy(chunk, 8);
  return chunk;
}

function pngHeader({ width = 1, height = 1 } = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return header;
}

function minimalPng({ width = 1, height = 1 } = {}) {
  return Buffer.concat([PNG_SIGNATURE, pngChunk('IHDR', pngHeader({ width, height })), pngChunk('IEND', Buffer.alloc(0))]);
}

function minimalJpeg({ width = 1, height = 1 } = {}) {
  const data = Buffer.alloc(17);
  data.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x07, 0x08], 0);
  data.writeUInt16BE(height, 7);
  data.writeUInt16BE(width, 9);
  data.set([0xff, 0xda, 0x00, 0x02, 0xff, 0xd9], 11);
  return data;
}

function webpChunk(fourCC, payload) {
  const chunk = Buffer.alloc(8 + payload.length + (payload.length % 2));
  chunk.write(fourCC, 0, 'ascii');
  chunk.writeUInt32LE(payload.length, 4);
  payload.copy(chunk, 8);
  return chunk;
}

function webpFile(...chunks) {
  const body = Buffer.concat([Buffer.from('WEBP', 'ascii'), ...chunks]);
  const data = Buffer.alloc(8 + body.length);
  data.write('RIFF', 0, 'ascii');
  data.writeUInt32LE(body.length, 4);
  body.copy(data, 8);
  return data;
}

function vp8Payload({ width = 1, height = 1, keyframe = true, startCode = [0x9d, 0x01, 0x2a] } = {}) {
  const payload = Buffer.alloc(10);
  payload[0] = keyframe ? 0 : 1;
  payload.set(startCode, 3);
  payload.writeUInt16LE(width, 6);
  payload.writeUInt16LE(height, 8);
  return payload;
}

function vp8lPayload({ width = 1, height = 1, signature = 0x2f } = {}) {
  const payload = Buffer.alloc(5);
  payload[0] = signature;
  payload.writeUInt32LE((width - 1) | ((height - 1) << 14), 1);
  return payload;
}

function vp8xPayload({ width = 1, height = 1 } = {}) {
  const payload = Buffer.alloc(10);
  payload.writeUIntLE(width - 1, 4, 3);
  payload.writeUIntLE(height - 1, 7, 3);
  return payload;
}

function decodeGlb(buffer) {
  const json = validateGlb(buffer);
  const chunkOffset = binChunkOffset(buffer);
  const length = buffer.readUInt32LE(chunkOffset);
  const start = chunkOffset + 8;
  return { json, binary: buffer.subarray(start, start + length) };
}

function readAccessor(json, binary, index) {
  const accessor = json.accessors[index];
  const view = json.bufferViews[accessor.bufferView];
  const components = GLTF_COMPONENTS[accessor.type];
  const bytes = GLTF_COMPONENT_BYTES[accessor.componentType];
  if (components === undefined || bytes === undefined) throw new Error('unsupported accessor layout');
  const stride = view.byteStride ?? components * bytes;
  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values = [];
  for (let i = 0; i < accessor.count; i += 1) {
    const element = [];
    for (let c = 0; c < components; c += 1) {
      const offset = base + i * stride + c * bytes;
      switch (accessor.componentType) {
        case 5126: {
          element.push(binary.readFloatLE(offset));
          break;
        }
        case 5123: {
          element.push(binary.readUInt16LE(offset));
          break;
        }
        case 5121: {
          element.push(binary.readUInt8(offset));
          break;
        }
        default: {
          element.push(binary.readUInt32LE(offset));
          break;
        }
      }
    }
    values.push(components === 1 ? element[0] : element);
  }
  return values;
}

function skinnedVertices(json, binary, nodeName) {
  const node = json.nodes.find((entry) => entry.name === nodeName);
  if (node === undefined || node.mesh === undefined || node.skin === undefined) {
    throw new Error(`missing skinned node ${nodeName}`);
  }
  const jointNames = json.skins[node.skin].joints.map((joint) => json.nodes[joint].name);
  const vertices = [];
  const primitives = json.meshes[node.mesh].primitives;
  for (const primitive of primitives) {
    const positions = readAccessor(json, binary, primitive.attributes.POSITION);
    const joints = readAccessor(json, binary, primitive.attributes.JOINTS_0);
    const weights = readAccessor(json, binary, primitive.attributes.WEIGHTS_0);
    for (const [index, position] of positions.entries()) {
      const boneWeights = new Map();
      const vertexJoints = joints[index];
      const vertexWeights = weights[index];
      for (const [slot, jointIndex] of vertexJoints.entries()) {
        const weight = vertexWeights[slot];
        if (weight <= 0) continue;
        const bone = jointNames[jointIndex];
        boneWeights.set(bone, (boneWeights.get(bone) ?? 0) + weight);
      }
      vertices.push({ position, boneWeights });
    }
  }
  return vertices;
}

function boneWeight(vertex, prefix) {
  let total = 0;
  for (const [bone, weight] of vertex.boneWeights) {
    if (bone.startsWith(prefix)) total += weight;
  }
  return total;
}

function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vectorLength(vector) {
  return Math.hypot(vector[0], vector[1], vector[2]);
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function modelPoint(position) {
  return [position[0], -position[2], position[1]];
}

function closestArcFraction(point, points) {
  const lengths = [];
  for (let i = 0; i < points.length - 1; i += 1) lengths.push(vectorLength(subtract(points[i + 1], points[i])));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let cumulative = 0;
  let bestDistance = Infinity;
  let bestArc = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const ab = subtract(b, a);
    const t = Math.max(0, Math.min(1, dot(subtract(point, a), ab) / (dot(ab, ab) || 1)));
    const closest = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
    const distance = vectorLength(subtract(point, closest));
    if (distance < bestDistance) {
      bestDistance = distance;
      bestArc = cumulative + t * lengths[i];
    }
    cumulative += lengths[i];
  }
  return bestArc / total;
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
    expect(images.length).toBeGreaterThan(0);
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

  it('rejects a scratch copy with damaged embedded image data', () => {
    const original = readFileSync(MODEL_PATH);
    const json = validateGlb(original);
    expect(json.images.length).toBeGreaterThan(0);
    const view = json.bufferViews[json.images[0].bufferView];
    const copy = Buffer.from(original);
    const dataStart = binChunkOffset(copy) + 8 + (view.byteOffset ?? 0);
    for (let offset = 0; offset < 4; offset += 1) copy[dataStart + offset] = 0;
    const scratchPath = writeScratchGlb('damaged-image.glb', copy);
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/image 0/);
    expect(() => validateGlb(original)).not.toThrow();
  });

  it('weights the trouser legs to the owning bone across the hip, knee, and ankle', () => {
    const { json, binary } = decodeGlb(readFileSync(MODEL_PATH));
    for (const side of ['L', 'R']) {
      const trousers = skinnedVertices(json, binary, `Costume_Trouser_${side}`);
      const aboveKnee = trousers.filter(({ position }) => position[1] > LEG_BOUNDS.knee && position[1] < LEG_BOUNDS.hip);
      expect(aboveKnee.length).toBeGreaterThan(0);
      for (const vertex of aboveKnee) {
        const thigh = boneWeight(vertex, `thigh.${side}`);
        const shin = boneWeight(vertex, `shin.${side}`);
        expect(thigh).toBeGreaterThan(0.5);
        expect(thigh).toBeGreaterThan(shin);
      }
      const belowKnee = trousers.filter(({ position }) => position[1] > LEG_BOUNDS.ankle && position[1] < LEG_BOUNDS.knee);
      expect(belowKnee.length).toBeGreaterThan(0);
      for (const vertex of belowKnee) {
        const shin = boneWeight(vertex, `shin.${side}`);
        expect(shin).toBeGreaterThan(0.5);
        expect(shin).toBeGreaterThan(boneWeight(vertex, `thigh.${side}`));
        expect(shin).toBeGreaterThan(boneWeight(vertex, `foot.${side}`));
      }
      const boots = skinnedVertices(json, binary, `Costume_Boot_${side}`);
      const belowAnkle = boots.filter(({ position }) => position[1] < LEG_BOUNDS.ankle);
      expect(belowAnkle.length).toBeGreaterThan(0);
      for (const vertex of belowAnkle) {
        expect(boneWeight(vertex, `foot.${side}`)).toBeGreaterThan(0.5);
      }
    }
  });

  it('centers each sleeve blend band on the elbow joint', () => {
    const { json, binary } = decodeGlb(readFileSync(MODEL_PATH));
    for (const side of ['L', 'R']) {
      const points = SLEEVE_CHAINS[side];
      const upperLength = vectorLength(subtract(points[1], points[0]));
      const elbowFraction = upperLength / (upperLength + vectorLength(subtract(points[2], points[1])));
      const sleeves = skinnedVertices(json, binary, `Costume_Sleeve_${side}`);
      let mixed = 0;
      let farFromElbow = 0;
      let misplaced = 0;
      for (const vertex of sleeves) {
        const upper = boneWeight(vertex, `upper_arm.${side}`);
        const forearm = boneWeight(vertex, `forearm.${side}`);
        expect(upper + forearm).toBeCloseTo(1, 5);
        const arc = closestArcFraction(modelPoint(vertex.position), points);
        if (upper > 0 && forearm > 0) {
          mixed += 1;
          farFromElbow = Math.max(farFromElbow, Math.abs(arc - elbowFraction));
        }
        if (arc < elbowFraction - 0.16 && upper < 0.999) misplaced += 1;
        if (arc > elbowFraction + 0.16 && forearm < 0.999) misplaced += 1;
      }
      expect(mixed).toBeGreaterThan(0);
      expect(farFromElbow).toBeLessThanOrEqual(0.16);
      expect(misplaced).toBe(0);
    }
  });
});

describe('Yusuf demo GLB validator', () => {
  it('accepts a minimal GLB with SHORT and UNSIGNED_INT accessors within their buffer view', () => {
    const scratchPath = writeScratchGlb('valid-short-uint.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 5122, count: 2, type: 'SCALAR' },
      { bufferView: 0, componentType: 5125, count: 1, type: 'SCALAR' },
    ], { buffers: [{ byteLength: 8 }], viewLength: 8, payloadLength: 8 }));
    expect(() => validateGlb(readFileSync(scratchPath))).not.toThrow();
  });

  it('rejects a minimal GLB whose UNSIGNED_INT accessor extends past its buffer view', () => {
    const scratchPath = writeScratchGlb('out-of-bounds-uint.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 5125, count: 2, type: 'SCALAR' },
    ]));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/accessor extends past its bufferView/);
  });

  it('rejects a minimal GLB whose SHORT accessor extends past its buffer view', () => {
    const scratchPath = writeScratchGlb('out-of-bounds-short.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 5122, count: 3, type: 'SCALAR' },
    ]));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/accessor extends past its bufferView/);
  });

  it('rejects a minimal GLB with an unknown accessor component type', () => {
    const scratchPath = writeScratchGlb('unknown-component.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 9999, count: 1, type: 'SCALAR' },
    ]));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/unknown componentType/);
  });

  it('rejects a minimal GLB whose bufferless accessor has an unknown component type', () => {
    const scratchPath = writeScratchGlb('unknown-bufferless-component.glb', buildMinimalGlb([
      { componentType: 9999, count: 1, type: 'SCALAR' },
    ]));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/unknown componentType/);
  });

  it('accepts a minimal GLB whose bufferless accessor has a valid component type', () => {
    const scratchPath = writeScratchGlb('valid-bufferless-component.glb', buildMinimalGlb([
      { componentType: 5126, count: 1, type: 'SCALAR' },
    ]));
    expect(() => validateGlb(readFileSync(scratchPath))).not.toThrow();
  });

  it('rejects a minimal GLB with an invalid accessor count', () => {
    for (const [name, count] of [['negative-count.glb', -1], ['fractional-count.glb', 1.5]]) {
      const scratchPath = writeScratchGlb(name, buildMinimalGlb([
        { bufferView: 0, componentType: 5126, count, type: 'SCALAR' },
      ]));
      expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/invalid count/);
    }
  });

  it('rejects a minimal GLB whose buffer view references a missing buffer', () => {
    const scratchPath = writeScratchGlb('missing-buffer.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 5126, count: 1, type: 'SCALAR' },
    ], { bufferIndex: 1 }));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/missing buffer/);
  });

  it('rejects a minimal GLB whose buffer view extends past its buffer length', () => {
    const scratchPath = writeScratchGlb('view-past-buffer.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 5126, count: 1, type: 'SCALAR' },
    ], { buffers: [{ byteLength: 2 }], payloadLength: 4 }));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/past its buffer/);
  });

  it('rejects a minimal GLB with an external image uri', () => {
    const json = {
      asset: { version: '2.0' },
      buffers: [{ byteLength: 4 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 4 }],
      images: [{ uri: 'texture.png' }],
    };
    const scratchPath = writeScratchGlb('external-image.glb', encodeGlb(json, Buffer.alloc(4)));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/external uri/);
  });

  it('rejects a minimal GLB whose image has no buffer view', () => {
    const json = {
      asset: { version: '2.0' },
      buffers: [{ byteLength: 4 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 4 }],
      images: [{ mimeType: 'image/webp' }],
    };
    const scratchPath = writeScratchGlb('image-without-view.glb', encodeGlb(json, Buffer.alloc(4)));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/no bufferView/);
  });

  it('rejects a minimal GLB whose image data is malformed', () => {
    const json = {
      asset: { version: '2.0' },
      buffers: [{ byteLength: 4 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 4 }],
      images: [{ bufferView: 0, mimeType: 'image/webp' }],
    };
    const scratchPath = writeScratchGlb('malformed-image.glb', encodeGlb(json, Buffer.alloc(4)));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/image 0/);
  });

  it('rejects a minimal GLB whose embedded image data extends past the binary payload', () => {
    const json = {
      asset: { version: '2.0' },
      buffers: [{ byteLength: 8 }],
      bufferViews: [{ buffer: 0, byteOffset: 4, byteLength: 4 }],
      images: [{ bufferView: 0, mimeType: 'image/webp' }],
    };
    const scratchPath = writeScratchGlb('image-past-payload.glb', encodeGlb(json, Buffer.alloc(4)));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/past the BIN chunk/);
  });

  it('rejects a minimal GLB whose embedded image omits its mimeType', () => {
    const payload = minimalWebp();
    const scratchPath = writeScratchGlb('image-without-mime-type.glb', buildImageGlb({ bufferView: 0 }, payload));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/image 0 has no mimeType/);
  });

  it('rejects a minimal GLB whose embedded image mimeType disagrees with its data', () => {
    const payload = minimalWebp();
    const scratchPath = writeScratchGlb('image-mismatched-mime-type.glb', buildImageGlb({ bufferView: 0, mimeType: 'image/png' }, payload));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/image 0 mimeType does not match its embedded data/);
  });

  it('accepts a minimal GLB whose embedded image declares its matching mimeType', () => {
    const payload = minimalWebp();
    const scratchPath = writeScratchGlb('image-matching-mime-type.glb', buildImageGlb({ bufferView: 0, mimeType: 'image/webp' }, payload));
    expect(() => validateGlb(readFileSync(scratchPath))).not.toThrow();
  });

  it('accepts a minimal GLB whose embedded PNG image is valid', () => {
    expectEmbeddedImageAccepted('valid-embedded-png.glb', minimalPng(), 'image/png');
  });

  it('rejects a minimal GLB whose embedded PNG signature is damaged', () => {
    const payload = minimalPng();
    payload[0] = 0x88;
    expectEmbeddedImageError('damaged-png-signature.glb', payload, 'image/png', /image 0 has unrecognized embedded data/);
  });

  it('rejects a minimal GLB whose embedded PNG does not start with IHDR', () => {
    const notHeader = minimalPng();
    notHeader.write('IDAT', 12, 'ascii');
    expectEmbeddedImageError('png-without-ihdr-first.glb', notHeader, 'image/png', /image 0 PNG does not start with IHDR/);
    const shortHeader = minimalPng();
    shortHeader.writeUInt32BE(12, 8);
    expectEmbeddedImageError('png-short-ihdr.glb', shortHeader, 'image/png', /image 0 PNG does not start with IHDR/);
  });

  it('rejects a minimal GLB whose embedded PNG has zero dimensions', () => {
    for (const [name, size] of [['png-zero-width.glb', { width: 0 }], ['png-zero-height.glb', { height: 0 }]]) {
      expectEmbeddedImageError(name, minimalPng(size), 'image/png', /image 0 PNG has invalid dimensions/);
    }
  });

  it('rejects a minimal GLB whose embedded PNG chunk header extends past its data', () => {
    const payload = Buffer.concat([PNG_SIGNATURE, Buffer.from([0, 0, 0])]);
    expectEmbeddedImageError('png-short-chunk-header.glb', payload, 'image/png', /image 0 PNG chunk header extends past its data/);
  });

  it('rejects a minimal GLB whose embedded PNG chunk extends past its data', () => {
    const payload = minimalPng();
    payload.writeUInt32BE(100, 8);
    expectEmbeddedImageError('png-chunk-past-data.glb', payload, 'image/png', /image 0 PNG chunk extends past its data/);
  });

  it('rejects a minimal GLB whose embedded PNG is missing IEND', () => {
    const payload = Buffer.concat([PNG_SIGNATURE, pngChunk('IHDR', pngHeader())]);
    expectEmbeddedImageError('png-without-iend.glb', payload, 'image/png', /image 0 PNG is incomplete/);
  });

  it('rejects a minimal GLB whose embedded PNG has trailing data after IEND', () => {
    const payload = Buffer.concat([minimalPng(), Buffer.from([0])]);
    expectEmbeddedImageError('png-trailing-after-iend.glb', payload, 'image/png', /image 0 PNG has trailing data after IEND/);
  });

  it('accepts a minimal GLB whose embedded JPEG image is valid', () => {
    expectEmbeddedImageAccepted('valid-embedded-jpeg.glb', minimalJpeg(), 'image/jpeg');
  });

  it('rejects a minimal GLB whose embedded JPEG marker is damaged', () => {
    expectEmbeddedImageError('damaged-jpeg-marker.glb', Buffer.from([0xff, 0xd8, 0x00, 0x00]), 'image/jpeg', /image 0 JPEG marker is damaged/);
  });

  it('rejects a minimal GLB whose embedded JPEG ends inside a marker', () => {
    expectEmbeddedImageError('jpeg-marker-eof.glb', Buffer.from([0xff, 0xd8, 0xff, 0xff]), 'image/jpeg', /image 0 JPEG ends inside a marker/);
  });

  it('rejects a minimal GLB whose embedded JPEG segment is truncated', () => {
    expectEmbeddedImageError('jpeg-segment-truncated.glb', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]), 'image/jpeg', /image 0 JPEG segment is truncated/);
  });

  it('rejects a minimal GLB whose embedded JPEG segment extends past its data', () => {
    expectEmbeddedImageError('jpeg-segment-past-data.glb', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x00, 0x00]), 'image/jpeg', /image 0 JPEG segment extends past its data/);
  });

  it('rejects a minimal GLB whose embedded JPEG frame header is too short', () => {
    expectEmbeddedImageError('jpeg-short-frame.glb', Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x02]), 'image/jpeg', /image 0 JPEG frame header is too short/);
  });

  it('rejects a minimal GLB whose embedded JPEG has zero frame dimensions', () => {
    for (const [name, size] of [['jpeg-zero-width.glb', { width: 0 }], ['jpeg-zero-height.glb', { height: 0 }]]) {
      expectEmbeddedImageError(name, minimalJpeg(size), 'image/jpeg', /image 0 JPEG has invalid dimensions/);
    }
  });

  it('rejects a minimal GLB whose embedded JPEG scan has no frame header', () => {
    expectEmbeddedImageError('jpeg-scan-before-frame.glb', Buffer.from([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9]), 'image/jpeg', /image 0 JPEG scan has no frame header/);
  });

  it('rejects a minimal GLB whose embedded JPEG is incomplete', () => {
    const payload = minimalJpeg().subarray(0, 11);
    expectEmbeddedImageError('jpeg-incomplete.glb', payload, 'image/jpeg', /image 0 JPEG is incomplete/);
  });

  it('rejects a minimal GLB whose embedded JPEG end marker is damaged', () => {
    const payload = minimalJpeg();
    payload[15] = 0x00;
    payload[16] = 0x00;
    expectEmbeddedImageError('jpeg-damaged-eoi.glb', payload, 'image/jpeg', /image 0 JPEG end marker is damaged/);
  });

  it('rejects a minimal GLB whose embedded JPEG EOI marker is invalid', () => {
    expectEmbeddedImageError('jpeg-eoi-without-frame.glb', Buffer.from([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg', /image 0 JPEG end marker is invalid/);
    const trailing = Buffer.concat([minimalJpeg().subarray(0, 11), Buffer.from([0xff, 0xd9, 0x00])]);
    expectEmbeddedImageError('jpeg-eoi-with-trailing-data.glb', trailing, 'image/jpeg', /image 0 JPEG end marker is invalid/);
  });

  it('accepts minimal GLBs whose embedded WebP VP8, VP8L, and VP8X images are valid', () => {
    const fixtures = [
      ['valid-embedded-vp8.glb', webpFile(webpChunk('VP8 ', vp8Payload({ width: 3, height: 5 })))],
      ['valid-embedded-vp8l.glb', webpFile(webpChunk('VP8L', vp8lPayload({ width: 3, height: 5 })))],
      ['valid-embedded-vp8x.glb', webpFile(webpChunk('VP8X', vp8xPayload({ width: 3, height: 5 })))],
    ];
    for (const [name, payload] of fixtures) expectEmbeddedImageAccepted(name, payload, 'image/webp');
  });

  it('rejects a minimal GLB whose embedded WebP RIFF length does not match its data', () => {
    const payload = minimalWebp();
    payload.writeUInt32LE(21, 4);
    expectEmbeddedImageError('webp-riff-length-mismatch.glb', payload, 'image/webp', /image 0 WebP RIFF length does not match its data/);
  });

  it('rejects a minimal GLB whose embedded WebP chunk header extends past its data', () => {
    const payload = Buffer.alloc(13);
    payload.write('RIFF', 0, 'ascii');
    payload.writeUInt32LE(5, 4);
    payload.write('WEBP', 8, 'ascii');
    expectEmbeddedImageError('webp-short-chunk-header.glb', payload, 'image/webp', /image 0 WebP chunk header extends past its data/);
  });

  it('rejects a minimal GLB whose embedded WebP chunk extends past its data', () => {
    const payload = minimalWebp();
    payload.writeUInt32LE(12, 16);
    expectEmbeddedImageError('webp-chunk-past-data.glb', payload, 'image/webp', /image 0 WebP chunk extends past its data/);
  });

  it('rejects a minimal GLB whose embedded WebP VP8X header is too short', () => {
    const payload = webpFile(webpChunk('VP8X', Buffer.alloc(9)));
    expectEmbeddedImageError('webp-short-vp8x.glb', payload, 'image/webp', /image 0 WebP VP8X header is too short/);
  });

  it('rejects a minimal GLB whose embedded WebP VP8 frame is too short', () => {
    const payload = webpFile(webpChunk('VP8 ', Buffer.alloc(9)));
    expectEmbeddedImageError('webp-short-vp8.glb', payload, 'image/webp', /image 0 WebP VP8 frame is too short/);
  });

  it('rejects a minimal GLB whose embedded WebP VP8 frame is not a key frame', () => {
    const payload = webpFile(webpChunk('VP8 ', vp8Payload({ keyframe: false })));
    expectEmbeddedImageError('webp-non-key-frame.glb', payload, 'image/webp', /image 0 WebP VP8 frame is not a key frame/);
  });

  it('rejects a minimal GLB whose embedded WebP VP8 start code is damaged', () => {
    const payload = webpFile(webpChunk('VP8 ', vp8Payload({ startCode: [0x9d, 0x00, 0x2a] })));
    expectEmbeddedImageError('webp-damaged-start-code.glb', payload, 'image/webp', /image 0 WebP VP8 start code is damaged/);
  });

  it('rejects a minimal GLB whose embedded WebP VP8 has zero dimensions', () => {
    for (const [name, size] of [['webp-zero-width.glb', { width: 0 }], ['webp-zero-height.glb', { height: 0 }]]) {
      const payload = webpFile(webpChunk('VP8 ', vp8Payload(size)));
      expectEmbeddedImageError(name, payload, 'image/webp', /image 0 WebP VP8 has invalid dimensions/);
    }
  });

  it('rejects a minimal GLB whose embedded WebP VP8L header is damaged', () => {
    const shortPayload = webpFile(webpChunk('VP8L', Buffer.from([0x2f, 0, 0, 0])));
    expectEmbeddedImageError('webp-short-vp8l.glb', shortPayload, 'image/webp', /image 0 WebP VP8L signature is damaged/);
    const badSignature = webpFile(webpChunk('VP8L', vp8lPayload({ signature: 0x2e })));
    expectEmbeddedImageError('webp-bad-vp8l-signature.glb', badSignature, 'image/webp', /image 0 WebP VP8L signature is damaged/);
  });

  it('rejects a minimal GLB whose embedded WebP has no image payload', () => {
    expectEmbeddedImageError('webp-empty.glb', webpFile(), 'image/webp', /image 0 WebP has no image payload/);
    const unknownChunk = webpFile(webpChunk('JUNK', Buffer.alloc(0)));
    expectEmbeddedImageError('webp-unknown-chunk.glb', unknownChunk, 'image/webp', /image 0 WebP has no image payload/);
  });

  it('rejects a minimal GLB whose embedded PNG or JPEG mimeType disagrees with its data', () => {
    expectEmbeddedImageError('png-mime-mismatch.glb', minimalPng(), 'image/jpeg', /image 0 mimeType does not match its embedded data/);
    expectEmbeddedImageError('jpeg-mime-mismatch.glb', minimalJpeg(), 'image/png', /image 0 mimeType does not match its embedded data/);
  });

  it('rejects a minimal GLB whose embedded image view uses a non-binary buffer', () => {
    const payload = minimalWebp();
    const json = {
      asset: { version: '2.0' },
      buffers: [{ byteLength: payload.length }, { byteLength: payload.length }],
      bufferViews: [{ buffer: 1, byteOffset: 0, byteLength: payload.length }],
      images: [{ bufferView: 0, mimeType: 'image/webp' }],
    };
    const scratchPath = writeScratchGlb('image-non-binary-buffer.glb', encodeGlb(json, payload));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/image data is not in the binary buffer/);
  });
});
