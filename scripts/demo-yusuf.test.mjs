import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { parseCapture, requestedYaw } from '../demo/yusuf/capture.js';
import { createStatusController } from '../demo/yusuf/status.js';

const MEGABYTE = 1_048_576;
const MODEL_MAX_BYTES = 12 * MEGABYTE;
const PAGE_LOADABLE_MAX_BYTES = 15 * MEGABYTE;
const SOURCE_MAX_BYTES = 10 * MEGABYTE;
const GLB_MAGIC = 0x46_54_6c_67;
const CHUNK_JSON = 0x4e_4f_53_4a;
const CHUNK_BIN = 0x00_4e_49_42;
const REPO_ROOT = path.resolve('.');
const DEMO_DIR = path.join(REPO_ROOT, 'demo', 'yusuf');
const MODEL_PATH = path.join(DEMO_DIR, 'yusuf.glb');
const SOURCE_DIR = path.join(DEMO_DIR, 'source');
const THREE_PIN = {
  version: '0.187.0',
  revision: '187',
  integrity: 'sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==',
  shasum: 'face29ee2de9bcc31a1b573a76f224e35e0b2894',
  files: {
    LICENSE: '8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc',
    'build/three.module.js': '104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341',
    'build/three.core.js': '613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578',
    'examples/jsm/environments/RoomEnvironment.js': '55f466192cc84298755a424c5e040345006b2ee1455589b3b54126c2ea4123f4',
    'examples/jsm/loaders/GLTFLoader.js': '532ac726e120039acbcd6cf54328c57acbf7b438176afaa6951257126d11bff1',
    'examples/jsm/utils/BufferGeometryUtils.js': '7bda2a8ba836b2bcf67cb938d4b9e1bb5d1b1bc616817103ed858c0b58296ce7',
    'examples/jsm/utils/SkeletonUtils.js': 'b1632a703206c3d830de9fcbe515696770d04b71a15ee6b50afa6d2c3298c86f',
  },
};
const MESHOPT_DECODER_LOADER = {
  setter: 'setMeshoptDecoder',
  module: 'examples/jsm/libs/meshopt_decoder.module.js',
};
const MODEL_EXTENSION_LOADERS = new Map([
  [
    'KHR_draco_mesh_compression',
    {
      setter: 'setDRACOLoader',
      loaderClass: 'DRACOLoader',
      module: 'examples/jsm/loaders/DRACOLoader.js',
      pathSetter: 'setDecoderPath',
      decoderDir: 'examples/jsm/libs/draco',
      files: ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js'],
    },
  ],
  [
    'KHR_texture_basisu',
    {
      setter: 'setKTX2Loader',
      loaderClass: 'KTX2Loader',
      module: 'examples/jsm/loaders/KTX2Loader.js',
      pathSetter: 'setTranscoderPath',
      decoderDir: 'examples/jsm/libs/basis',
      files: ['basis_transcoder.js', 'basis_transcoder.wasm'],
    },
  ],
  ['KHR_meshopt_compression', MESHOPT_DECODER_LOADER],
  ['EXT_meshopt_compression', MESHOPT_DECODER_LOADER],
]);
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
    if (!Number.isSafeInteger(offsetBytes) || offsetBytes < 0) {
      throw new Error('accessor has invalid byteOffset');
    }
    if (view.byteStride !== undefined && (!Number.isSafeInteger(view.byteStride) || view.byteStride <= 0)) {
      throw new Error('bufferView has invalid byteStride');
    }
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
  for (const view of bufferViews) {
    const start = view.byteOffset ?? 0;
    if (start + view.byteLength > payloadLength) throw new Error('bufferView extends past the BIN chunk');
  }
  for (const stored of buffers) {
    if (stored.byteLength > payloadLength) throw new Error('buffer extends past the BIN chunk');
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

function buildMinimalGlb(accessors, { buffers = [{ byteLength: 4 }], viewLength = 4, bufferIndex = 0, payloadLength = 4, byteStride } = {}) {
  const bufferView = { buffer: bufferIndex, byteOffset: 0, byteLength: viewLength };
  if (byteStride !== undefined) bufferView.byteStride = byteStride;
  const json = {
    asset: { version: '2.0' },
    buffers,
    bufferViews: [bufferView],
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

function listRelativeFiles(directory) {
  const files = [];
  function visit(current, prefix) {
    const entries = readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) visit(full, relative);
      if (entry.isFile()) files.push(relative);
    }
  }
  visit(directory, '');
  return files.toSorted((a, b) => a.localeCompare(b));
}

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

function pageLoadableBytes(rootDir = REPO_ROOT) {
  const demoDir = path.join(rootDir, 'demo', 'yusuf');
  let total = 0;
  const entries = readdirSync(demoDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'reference' || entry.name === 'source') continue;
    const full = path.join(demoDir, entry.name);
    if (entry.isDirectory()) total += directoryBytes(full);
    if (entry.isFile()) total += statSync(full).size;
  }
  return total;
}

function copyStaticDemoToScratch() {
  mkdirSync('temp', { recursive: true });
  if (fixture === undefined) fixture = mkdtempSync(path.resolve('temp/demo-yusuf-'));
  const rootDir = mkdtempSync(path.join(fixture, 'copy-'));
  const source = path.join(REPO_ROOT, 'demo/yusuf');
  const destination = path.join(rootDir, 'demo/yusuf');
  cpSync(source, destination, {
    recursive: true,
    filter(entry) {
      const relative = path.relative(source, entry);
      if (relative === 'source' || relative.startsWith(`source${path.sep}`)) return false;
      if (relative === 'reference' || relative.startsWith(`reference${path.sep}`)) return false;
      return relative !== 'yusuf.glb';
    },
  });
  writeFileSync(path.join(destination, 'yusuf.glb'), Buffer.alloc(12));
  return rootDir;
}

function htmlAttribute(attributes, name) {
  const match = new RegExp(String.raw`\b${name}\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))`, 'i').exec(attributes);
  if (match === null) return null;
  return match[1] ?? match[2] ?? match[3];
}

function parseSrcsetUrls(srcset) {
  const whitespace = ' \t\n\f\r';
  const urls = [];
  let position = 0;
  while (position < srcset.length) {
    while (position < srcset.length && (whitespace.includes(srcset[position]) || srcset[position] === ',')) position += 1;
    if (position >= srcset.length) break;
    const start = position;
    while (position < srcset.length && !whitespace.includes(srcset[position])) position += 1;
    let url = srcset.slice(start, position);
    if (url.endsWith(',')) {
      url = url.replace(/,+$/, '');
      if (url !== '') urls.push(url);
      continue;
    }
    if (url !== '') urls.push(url);
    let depth = 0;
    while (position < srcset.length) {
      const character = srcset[position];
      if (character === '(') depth += 1;
      else if (character === ')') depth = Math.max(0, depth - 1);
      else if (character === ',' && depth === 0) break;
      position += 1;
    }
    if (position < srcset.length) position += 1;
  }
  return urls;
}

function rewriteScratchFile(scratch, relative, transform) {
  const file = path.join(scratch, 'demo/yusuf', relative);
  const original = readFileSync(file, 'utf8');
  const updated = transform(original);
  expect(updated).not.toBe(original);
  writeFileSync(file, updated);
  return file;
}

function rewriteImportMap(html, transform) {
  return html.replace(/(<script\b[^>]*\btype\s*=\s*["']importmap["'][^>]*>)([\s\S]*?)(<\/script>)/i, (_, open, content, close) => {
    const map = JSON.parse(content);
    transform(map);
    return `${open}\n${JSON.stringify(map, null, 2)}\n${close}`;
  });
}

const MESHOPT_VIEWER_FIXTURE = {
  module: 'examples/jsm/libs/meshopt_decoder.module.js',
  files: [],
  importLine: "import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';",
  constructorLine: null,
  pathLine: null,
  setterLine: 'loader.setMeshoptDecoder(MeshoptDecoder);',
};
const EXTENSION_VIEWER_FIXTURES = new Map([
  [
    'KHR_draco_mesh_compression',
    {
      module: 'examples/jsm/loaders/DRACOLoader.js',
      files: [
        'examples/jsm/libs/draco/draco_decoder.js',
        'examples/jsm/libs/draco/draco_decoder.wasm',
        'examples/jsm/libs/draco/draco_wasm_wrapper.js',
      ],
      importLine: "import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';",
      constructorLine: 'const dracoLoader = new DRACOLoader();',
      pathLine: "dracoLoader.setDecoderPath('./vendor/three/examples/jsm/libs/draco/');",
      setterLine: 'loader.setDRACOLoader(dracoLoader);',
    },
  ],
  [
    'KHR_texture_basisu',
    {
      module: 'examples/jsm/loaders/KTX2Loader.js',
      files: [
        'examples/jsm/libs/basis/basis_transcoder.js',
        'examples/jsm/libs/basis/basis_transcoder.wasm',
      ],
      importLine: "import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';",
      constructorLine: 'const ktx2Loader = new KTX2Loader();',
      pathLine: "ktx2Loader.setTranscoderPath('./vendor/three/examples/jsm/libs/basis/');",
      setterLine: 'loader.setKTX2Loader(ktx2Loader);',
    },
  ],
  ['KHR_meshopt_compression', MESHOPT_VIEWER_FIXTURE],
  ['EXT_meshopt_compression', MESHOPT_VIEWER_FIXTURE],
]);

function writeExtensionAssets(scratch, extension) {
  const config = EXTENSION_VIEWER_FIXTURES.get(extension);
  for (const relative of [config.module, ...config.files]) {
    const file = path.join(scratch, 'demo/yusuf/vendor/three', relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, relative.endsWith('.wasm') ? '' : 'export {};\n');
  }
  return config;
}

function createExtensionScratch(extension) {
  const scratch = copyStaticDemoToScratch();
  const config = writeExtensionAssets(scratch, extension);
  const setupLines = [config.constructorLine, config.pathLine, config.setterLine].filter((line) => line !== null);
  rewriteScratchFile(scratch, 'viewer.js', (source) => {
    const withImport = `${config.importLine}\n${source}`;
    return withImport.replace(
      '    const loader = new GLTFLoader(manager);\n',
      () => `    const loader = new GLTFLoader(manager);\n${setupLines.map((line) => `    ${line}`).join('\n')}\n`,
    );
  });
  return { scratch, config };
}

function validateVendor(rootDir = REPO_ROOT) {
  const directory = path.join(rootDir, 'demo', 'yusuf', 'vendor', 'three');
  const actualFiles = listRelativeFiles(directory);
  const expectedFiles = Object.keys(THREE_PIN.files).toSorted((a, b) => a.localeCompare(b));
  if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
    throw new Error(`vendored Three.js file set mismatch: expected ${expectedFiles.join(', ')}; found ${actualFiles.join(', ')}`);
  }
  for (const [relative, digest] of Object.entries(THREE_PIN.files)) {
    const data = readFileSync(path.join(directory, relative));
    if (sha256Hex(data) !== digest) throw new Error(`vendored Three.js digest mismatch for ${relative}`);
  }
  const license = readFileSync(path.join(directory, 'LICENSE'), 'utf8');
  if (!license.startsWith('The MIT License')) throw new Error('vendored Three.js LICENSE is not the upstream MIT license');
  return directory;
}

const REGEX_PREFIX_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'extends', 'default']);
const CONTEXTUAL_REGEX_PREFIX_KEYWORDS = new Set(['of', 'await', 'yield']);
const CONTROL_PAREN_KEYWORDS = new Set(['if', 'while', 'for', 'with', 'switch', 'catch']);
const STATEMENT_PREFIX_KEYWORDS = new Set(['else', 'do', 'try', 'finally', 'catch', 'export', 'default', 'static']);
const BLOCK_PREFIX_KEYWORDS = new Set(['else', 'do', 'try', 'finally', 'catch', 'static']);
const EXPRESSION_PREFIX_KEYWORDS = new Set([...REGEX_PREFIX_KEYWORDS, ...CONTEXTUAL_REGEX_PREFIX_KEYWORDS, 'const', 'let', 'var', 'import', 'export', 'function', 'class']);
const LINE_TERMINATORS = new Set(['\n', '\r', '\u{2028}', '\u{2029}']);

function tokenizeScriptSource(source, isModule = false) {
  const tokens = [];
  const length = source.length;
  let index = 0;

  function skipLineComment() {
    while (index < length && source[index] !== '\n') index += 1;
  }

  function skipBlockComment() {
    index += 2;
    let lineBreak = false;
    while (index < length && !(source[index] === '*' && source[index + 1] === '/')) {
      if (LINE_TERMINATORS.has(source[index])) lineBreak = true;
      index += 1;
    }
    index += 2;
    return lineBreak;
  }

  function readQuoted(quote) {
    const start = index + 1;
    index += 1;
    while (index < length) {
      if (source[index] === '\\') {
        index += 2;
        continue;
      }
      if (source[index] === quote) {
        const value = source.slice(start, index);
        index += 1;
        return value;
      }
      index += 1;
    }
    return source.slice(start, index);
  }

  function scanTemplate(enclosingScopes) {
    index += 1;
    while (index < length) {
      const ch = source[index];
      if (ch === '\\') {
        index += 2;
        continue;
      }
      if (ch === '`') {
        index += 1;
        break;
      }
      if (ch === '$' && source[index + 1] === '{') {
        index += 2;
        tokens.push({ type: 'punct', value: '{' });
        scanTokens(true, tokens.length - 1, enclosingScopes);
        continue;
      }
      index += 1;
    }
    tokens.push({ type: 'template' });
  }

  function skipRegex() {
    index += 1;
    let inClass = false;
    while (index < length) {
      const ch = source[index];
      if (ch === '\\') {
        index += 2;
        continue;
      }
      if (ch === '[') {
        inClass = true;
        index += 1;
        continue;
      }
      if (ch === ']') {
        inClass = false;
        index += 1;
        continue;
      }
      if (ch === '/' && !inClass) {
        index += 1;
        break;
      }
      if (ch === '\n') break;
      index += 1;
    }
    while (index < length && /[a-z]/i.test(source[index])) index += 1;
  }

  function scanTokens(stopAtClosingBrace, boundaryIndex, enclosingScopes = []) {
    const boundaryToken = boundaryIndex === undefined ? undefined : tokens[boundaryIndex];
    const contexts = [{ kind: stopAtClosingBrace ? 'template' : 'root', ternaryPending: 0 }];
    const functionHeaders = [];
    const classHeaders = [];
    const identifierStatementStart = new WeakMap();
    let regexAllowed = true;
    let statementStart = !stopAtClosingBrace;
    let lastColonKind = 'label';
    let pendingArrow = null;
    let lineBreakBefore = false;
    let currentLineBreakBefore = false;
    const functionScopes = [...enclosingScopes];
    const inheritedScopeCount = functionScopes.length;
    const plainAsyncTokens = new WeakSet();
    const tokenLineBreakBefore = new WeakMap();
    const closedParenInfo = new WeakMap();

    function currentContext() {
      return contexts.at(-1);
    }

    function isPropertyName() {
      const previous = tokens.at(-1);
      return previous?.type === 'punct' && (previous.value === '.' || previous.value === '?.');
    }

    function isPropertyKeyPosition() {
      const context = currentContext();
      return context?.kind === 'object' && !context.inObjectValue;
    }

    function endArrowExpressionScopes(minDepth) {
      while (functionScopes.length > inheritedScopeCount) {
        const scope = functionScopes.at(-1);
        if (scope.kind !== 'arrowExpression' || scope.depth < minDepth) break;
        functionScopes.pop();
      }
    }

    function lineStartsStatement() {
      const ch = source[index];
      if (/[A-Za-z_$]/.test(ch)) {
        let end = index;
        while (end < length && /[\w$]/.test(source[end])) end += 1;
        const word = source.slice(index, end);
        return word !== 'in' && word !== 'instanceof';
      }
      if (/[0-9"'!~]/.test(ch)) return true;
      return !['.', '(', '[', '`', '?', ':', ',', '+', '-', '*', '/', '%', '&', '|', '^', '<', '>', '=', ')', ']', '}'].includes(ch);
    }

    function controlParenKeyword() {
      const previous = tokens.at(-1);
      if (previous?.type !== 'identifier') return null;
      if (tokens.at(-2)?.type === 'punct' && tokens.at(-2).value === '.') return null;
      if (CONTROL_PAREN_KEYWORDS.has(previous.value)) return previous.value;
      if (previous.value !== 'await') return null;
      const beforeAwait = tokens.at(-2);
      if (beforeAwait?.type !== 'identifier' || beforeAwait.value !== 'for') return null;
      return tokens.at(-3)?.type === 'punct' && tokens.at(-3).value === '.' ? null : 'for';
    }

    function hasLineBreakBefore(token) {
      return tokenLineBreakBefore.get(token) === true;
    }

    function canEndClassField(token) {
      if (token === undefined) return false;
      if (['identifier', 'string', 'number', 'template', 'regex'].includes(token.type)) return true;
      return token.type === 'punct' && [')', ']', '}', '++', '--'].includes(token.value);
    }

    function detectMethodHeader() {
      const context = currentContext();
      const inObjectMember = context?.kind === 'object' && !context.inObjectValue;
      const inClassBody = context?.kind === 'block' && context.classBody === true;
      if (!inObjectMember && !inClassBody) return null;
      if (tokens.length === 0) return null;
      let nameStart = tokens.length - 1;
      const nameEnd = tokens[nameStart];
      let beforeName = nameStart - 1;
      if (nameEnd.type === 'identifier') {
        if (inClassBody && beforeName >= 0 && tokens[beforeName].type === 'punct' && tokens[beforeName].value === '#') {
          nameStart = beforeName;
          beforeName = nameStart - 1;
        }
      } else if (nameEnd.type !== 'string' && nameEnd.type !== 'number') {
        if (!(nameEnd.type === 'punct' && nameEnd.value === ']')) return null;
        let depth = 0;
        let opening = -1;
        for (let cursor = nameStart; cursor >= 0; cursor -= 1) {
          const token = tokens[cursor];
          if (token.type !== 'punct') continue;
          if (token.value === ']') depth += 1;
          else if (token.value === '[') {
            depth -= 1;
            if (depth === 0) {
              opening = cursor;
              break;
            }
          }
        }
        if (opening === -1) return null;
        nameStart = opening;
        beforeName = nameStart - 1;
      }

      let cursor = beforeName;
      let isAsync = false;
      let isGenerator = false;
      let headerStart = nameStart;
      const rightmost = tokens[cursor];
      if (rightmost?.type === 'punct' && rightmost.value === '*') {
        isGenerator = true;
        headerStart = cursor;
        cursor -= 1;
        const beforeStar = tokens[cursor];
        if (beforeStar?.type === 'identifier' && beforeStar.value === 'async' && !hasLineBreakBefore(rightmost)) {
          isAsync = true;
          headerStart = cursor;
          cursor -= 1;
          if (inClassBody && tokens[cursor]?.type === 'identifier' && tokens[cursor].value === 'static') {
            headerStart = cursor;
            cursor -= 1;
          }
        } else if (inClassBody && beforeStar?.type === 'identifier' && beforeStar.value === 'static') {
          headerStart = cursor;
          cursor -= 1;
        }
      } else if (rightmost?.type === 'identifier') {
        const modifier = rightmost.value;
        if (modifier === 'async') {
          if (!hasLineBreakBefore(tokens[nameStart])) {
            isAsync = true;
            headerStart = cursor;
            cursor -= 1;
            if (inClassBody && tokens[cursor]?.type === 'identifier' && tokens[cursor].value === 'static') {
              headerStart = cursor;
              cursor -= 1;
            }
          }
        } else if (modifier === 'get' || modifier === 'set') {
          headerStart = cursor;
          cursor -= 1;
          if (inClassBody && tokens[cursor]?.type === 'identifier' && tokens[cursor].value === 'static') {
            headerStart = cursor;
            cursor -= 1;
          }
        } else if (modifier === 'static' && inClassBody) {
          headerStart = cursor;
          cursor -= 1;
        }
      }

      const previous = tokens[cursor];
      if (previous !== undefined) {
        const explicitBoundary = previous.type === 'punct'
          && (inObjectMember
            ? ['{', ','].includes(previous.value)
            : ['{', ';', '}', ','].includes(previous.value));
        const classFieldBoundary = inClassBody
          && hasLineBreakBefore(tokens[headerStart])
          && canEndClassField(previous);
        if (!explicitBoundary && !classFieldBoundary) return null;
      }
      return { isAsync, isGenerator };
    }

    function isAsyncContext() {
      const scope = functionScopes.at(-1);
      return scope === undefined ? isModule : scope.isAsync === true;
    }

    function isGeneratorContext() {
      const scope = functionScopes.at(-1);
      return scope?.isGenerator === true;
    }

    function isForOfKeyword(regexAllowedBefore) {
      const context = currentContext();
      if (context?.kind !== 'paren' || context.forHeader !== true || regexAllowedBefore) return false;
      const previous = tokens.at(-1);
      return !(previous?.type === 'identifier' && ['const', 'let', 'var'].includes(previous.value));
    }

    function classifyOpeningBrace() {
      if (functionHeaders.length > 0 && functionHeaders.at(-1).depth === contexts.length) {
        const header = functionHeaders.pop();
        return {
          kind: 'block',
          closesExpression: header.isExpression,
          functionScope: { isAsync: header.isAsync, isGenerator: header.isGenerator },
        };
      }
      if (classHeaders.length > 0 && classHeaders.at(-1).depth === contexts.length) {
        return { kind: 'block', closesExpression: classHeaders.pop().isExpression, classBody: true };
      }
      const previous = tokens.at(-1);
      if (previous === boundaryToken) return { kind: 'object', closesExpression: true };
      if (previous === undefined) return { kind: 'block', closesExpression: false };
      if (previous.type === 'punct') {
        if (previous.value === ')') {
          const paren = closedParenInfo.get(previous);
          if (paren?.methodHeader) {
            return {
              kind: 'block',
              closesExpression: !statementStart,
              functionScope: { isAsync: paren.methodHeader.isAsync, isGenerator: paren.methodHeader.isGenerator },
            };
          }
          return { kind: 'block', closesExpression: !statementStart };
        }
        if (previous.value === ':') {
          return lastColonKind === 'label'
            ? { kind: 'block', closesExpression: false }
            : { kind: 'object', closesExpression: true };
        }
        if (previous.value === '=>') {
          const arrow = pendingArrow?.token === previous ? pendingArrow : null;
          if (arrow !== null) pendingArrow = null;
          return {
            kind: 'block',
            closesExpression: true,
            functionScope: { isAsync: arrow?.isAsync === true, isGenerator: false },
          };
        }
        if ([';', '}', ']', '++', '--', '{'].includes(previous.value)) {
          return { kind: 'block', closesExpression: false };
        }
        return { kind: 'object', closesExpression: true };
      }
      if (previous.type === 'identifier') {
        if (BLOCK_PREFIX_KEYWORDS.has(previous.value)) return { kind: 'block', closesExpression: false };
        if (EXPRESSION_PREFIX_KEYWORDS.has(previous.value)) return { kind: 'object', closesExpression: true };
        return { kind: 'block', closesExpression: false };
      }
      return { kind: 'block', closesExpression: false };
    }

    function updateIdentifier(value) {
      const propertyName = isPropertyName();
      const propertyKey = !propertyName && isPropertyKeyPosition();
      const statementStartBefore = statementStart;
      const regexAllowedBefore = regexAllowed;
      const previous = tokens.at(-1);
      const token = { type: 'identifier', value };
      if (propertyName || propertyKey) {
        regexAllowed = false;
        statementStart = false;
      } else if (value === 'function') {
        const previousIsAsync = previous?.type === 'identifier'
          && previous.value === 'async'
          && identifierStatementStart.get(previous) === true
          && !(tokens.at(-2)?.type === 'punct' && tokens.at(-2).value === '.');
        const previousIsAsyncModifier = previous?.type === 'identifier'
          && previous.value === 'async'
          && plainAsyncTokens.has(previous)
          && !currentLineBreakBefore
          && !(tokens.at(-2)?.type === 'punct' && tokens.at(-2).value === '.');
        functionHeaders.push({
          depth: contexts.length,
          isExpression: !(statementStartBefore || previousIsAsync),
          isAsync: previousIsAsyncModifier,
          isGenerator: false,
          keywordToken: token,
        });
        regexAllowed = false;
        statementStart = false;
      } else if (value === 'class') {
        classHeaders.push({ depth: contexts.length, isExpression: !statementStartBefore });
        regexAllowed = false;
        statementStart = false;
      } else if (
        (value === 'of' && isForOfKeyword(regexAllowedBefore))
        || (value === 'await' && isAsyncContext())
        || (value === 'yield' && isGeneratorContext())
      ) {
        regexAllowed = true;
        statementStart = false;
      } else if (REGEX_PREFIX_KEYWORDS.has(value)) {
        regexAllowed = true;
        statementStart = ['default', 'else', 'do'].includes(value);
      } else if (STATEMENT_PREFIX_KEYWORDS.has(value)) {
        regexAllowed = false;
        statementStart = true;
      } else {
        if (value === 'async') plainAsyncTokens.add(token);
        regexAllowed = false;
        statementStart = false;
      }
      identifierStatementStart.set(token, statementStartBefore);
      tokenLineBreakBefore.set(token, currentLineBreakBefore);
      tokens.push(token);
    }

    function updateSlash() {
      if (regexAllowed) {
        skipRegex();
        tokens.push({ type: 'regex' });
        regexAllowed = false;
      } else {
        tokens.push({ type: 'punct', value: '/' });
        index += 1;
        regexAllowed = true;
      }
      statementStart = false;
    }

    while (index < length) {
      const ch = source[index];
      if (/\s/.test(ch)) {
        if (LINE_TERMINATORS.has(ch)) lineBreakBefore = true;
        index += 1;
        continue;
      }
      if (ch === '/' && source[index + 1] === '/') {
        index += 2;
        skipLineComment();
        continue;
      }
      if (ch === '/' && source[index + 1] === '*') {
        if (skipBlockComment()) lineBreakBefore = true;
        continue;
      }
      const tokenLineBreak = lineBreakBefore;
      lineBreakBefore = false;
      currentLineBreakBefore = tokenLineBreak;
      let arrowBodyStarted = false;
      if (pendingArrow !== null && tokens.at(-1) === pendingArrow.token && ch !== '{') {
        const arrow = pendingArrow;
        pendingArrow = null;
        functionScopes.push({
          kind: 'arrowExpression',
          depth: arrow.depth,
          isAsync: arrow.isAsync,
          isGenerator: false,
          ternaryPendingAtCreation: arrow.ternaryPendingAtCreation,
        });
        arrowBodyStarted = true;
      }
      if (
        !arrowBodyStarted
        && currentLineBreakBefore
        && functionScopes.at(-1)?.kind === 'arrowExpression'
        && lineStartsStatement()
      ) {
        endArrowExpressionScopes(contexts.length);
      }
      if (ch === '"' || ch === "'") {
        const token = { type: 'string', value: readQuoted(ch) };
        tokenLineBreakBefore.set(token, currentLineBreakBefore);
        tokens.push(token);
        regexAllowed = false;
        statementStart = false;
        continue;
      }
      if (ch === '`') {
        scanTemplate(functionScopes);
        regexAllowed = false;
        statementStart = false;
        continue;
      }
      if (ch === '/') {
        updateSlash();
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        const start = index;
        while (index < length && /[\w$]/.test(source[index])) index += 1;
        updateIdentifier(source.slice(start, index));
        continue;
      }
      if (/[0-9]/.test(ch)) {
        const start = index;
        while (index < length && /[\w.]/.test(source[index])) index += 1;
        const token = { type: 'number', value: source.slice(start, index) };
        tokenLineBreakBefore.set(token, currentLineBreakBefore);
        tokens.push(token);
        regexAllowed = false;
        statementStart = false;
        continue;
      }
      if (ch === '+' && source[index + 1] === '+') {
        const postfix = !regexAllowed;
        tokens.push({ type: 'punct', value: '++' });
        index += 2;
        regexAllowed = !postfix;
        statementStart = false;
        continue;
      }
      if (ch === '-' && source[index + 1] === '-') {
        const postfix = !regexAllowed;
        tokens.push({ type: 'punct', value: '--' });
        index += 2;
        regexAllowed = !postfix;
        statementStart = false;
        continue;
      }
      if (ch === '=' && source[index + 1] === '>') {
        const previous = tokens.at(-1);
        let isAsync = false;
        if (previous?.type === 'identifier') {
          const before = tokens.at(-2);
          isAsync = before?.type === 'identifier'
            && plainAsyncTokens.has(before)
            && tokenLineBreakBefore.get(previous) !== true
            && !(tokens.at(-3)?.type === 'punct' && tokens.at(-3).value === '.');
        } else if (previous?.type === 'punct' && previous.value === ')') {
          isAsync = closedParenInfo.get(previous)?.asyncPrefix === true;
        }
        const token = { type: 'punct', value: '=>' };
        tokens.push(token);
        pendingArrow = {
          token,
          depth: contexts.length,
          isAsync,
          ternaryPendingAtCreation: currentContext()?.ternaryPending ?? 0,
        };
        index += 2;
        regexAllowed = true;
        statementStart = false;
        continue;
      }
      if (ch === '.' && source[index + 1] === '.' && source[index + 2] === '.') {
        tokens.push({ type: 'punct', value: '...' });
        index += 3;
        regexAllowed = true;
        statementStart = false;
        continue;
      }
      if (ch === '?' && source[index + 1] === '?') {
        tokens.push({ type: 'punct', value: '??' });
        index += 2;
        regexAllowed = true;
        statementStart = false;
        continue;
      }
      if (ch === '?' && source[index + 1] === '.') {
        tokens.push({ type: 'punct', value: '?' });
        index += 1;
        regexAllowed = false;
        statementStart = false;
        continue;
      }
      if (ch === '?') {
        const context = currentContext();
        if (context !== undefined) context.ternaryPending += 1;
        tokens.push({ type: 'punct', value: '?' });
        index += 1;
        regexAllowed = true;
        statementStart = false;
        continue;
      }
      if (ch === ':') {
        const context = currentContext();
        let colonKind = 'label';
        if (context !== undefined && context.ternaryPending > 0) {
          context.ternaryPending -= 1;
          colonKind = 'ternary';
        } else if (context?.kind === 'object' && !context.inObjectValue) {
          context.inObjectValue = true;
          colonKind = 'property';
        }
        if (colonKind === 'ternary' && context !== undefined) {
          while (functionScopes.length > inheritedScopeCount) {
            const scope = functionScopes.at(-1);
            if (
              scope.kind !== 'arrowExpression'
              || scope.depth !== contexts.length
              || scope.ternaryPendingAtCreation <= context.ternaryPending
            ) {
              break;
            }
            functionScopes.pop();
          }
        }
        lastColonKind = colonKind;
        tokens.push({ type: 'punct', value: ':' });
        index += 1;
        regexAllowed = true;
        statementStart = colonKind === 'label';
        continue;
      }
      if (ch === ',') {
        const context = currentContext();
        if (context?.kind === 'object') {
          context.inObjectValue = false;
          context.ternaryPending = 0;
        }
        endArrowExpressionScopes(contexts.length);
        tokens.push({ type: 'punct', value: ',' });
        index += 1;
        regexAllowed = true;
        statementStart = false;
        continue;
      }
      if (ch === ';') {
        const context = currentContext();
        if (context !== undefined) context.ternaryPending = 0;
        endArrowExpressionScopes(contexts.length);
        tokens.push({ type: 'punct', value: ';' });
        index += 1;
        regexAllowed = true;
        statementStart = true;
        continue;
      }
      if (ch === '(') {
        const controlKeyword = controlParenKeyword();
        const previous = tokens.at(-1);
        contexts.push({
          kind: 'paren',
          ternaryPending: 0,
          parenControl: controlKeyword !== null,
          forHeader: controlKeyword === 'for',
          asyncPrefix: previous?.type === 'identifier' && plainAsyncTokens.has(previous) && !currentLineBreakBefore,
          methodHeader: detectMethodHeader(),
        });
        tokens.push({ type: 'punct', value: '(' });
        index += 1;
        regexAllowed = true;
        statementStart = false;
        continue;
      }
      if (ch === ')') {
        const context = contexts.at(-1);
        const token = { type: 'punct', value: ')' };
        let control = false;
        if (context?.kind === 'paren') {
          contexts.pop();
          control = context.parenControl;
          closedParenInfo.set(token, context);
        }
        tokens.push(token);
        index += 1;
        regexAllowed = control;
        statementStart = control;
        endArrowExpressionScopes(contexts.length + 1);
        continue;
      }
      if (ch === '[') {
        contexts.push({ kind: 'bracket', ternaryPending: 0 });
        const token = { type: 'punct', value: '[' };
        tokenLineBreakBefore.set(token, currentLineBreakBefore);
        tokens.push(token);
        index += 1;
        regexAllowed = true;
        statementStart = false;
        continue;
      }
      if (ch === ']') {
        const context = contexts.at(-1);
        if (context?.kind === 'bracket') contexts.pop();
        tokens.push({ type: 'punct', value: ']' });
        index += 1;
        endArrowExpressionScopes(contexts.length + 1);
        regexAllowed = false;
        statementStart = false;
        continue;
      }
      if (ch === '{') {
        const brace = classifyOpeningBrace();
        if (brace.kind === 'object') {
          contexts.push({ kind: 'object', ternaryPending: 0, inObjectValue: false });
          statementStart = false;
        } else {
          const blockContext = { kind: 'block', ternaryPending: 0, closesExpression: brace.closesExpression };
          if (brace.classBody === true) blockContext.classBody = true;
          if (brace.functionScope !== undefined && brace.functionScope !== null) {
            blockContext.functionScope = {
              isAsync: brace.functionScope.isAsync === true,
              isGenerator: brace.functionScope.isGenerator === true,
            };
            functionScopes.push(blockContext.functionScope);
          }
          contexts.push(blockContext);
          statementStart = true;
        }
        tokens.push({ type: 'punct', value: '{' });
        index += 1;
        regexAllowed = true;
        continue;
      }
      if (ch === '}') {
        const context = currentContext();
        if (context?.kind === 'template') {
          contexts.pop();
          tokens.push({ type: 'punct', value: '}' });
          index += 1;
          return;
        }
        const closed = contexts.length > 1 ? contexts.pop() : undefined;
        tokens.push({ type: 'punct', value: '}' });
        index += 1;
        if (closed?.functionScope !== undefined) {
          const scopeIndex = functionScopes.lastIndexOf(closed.functionScope);
          if (scopeIndex >= inheritedScopeCount) functionScopes.splice(scopeIndex, 1);
        }
        endArrowExpressionScopes(contexts.length + 1);
        const endsExpression = closed?.kind === 'object' || (closed?.kind === 'block' && closed.closesExpression === true);
        regexAllowed = !endsExpression;
        statementStart = !endsExpression;
        continue;
      }
      if (ch === '.') {
        tokens.push({ type: 'punct', value: '.' });
        index += 1;
        regexAllowed = false;
        statementStart = false;
        continue;
      }
      if (ch === '*' && functionHeaders.length > 0 && functionHeaders.at(-1).keywordToken === tokens.at(-1)) {
        functionHeaders.at(-1).isGenerator = true;
      }
      const token = { type: 'punct', value: ch };
      tokenLineBreakBefore.set(token, currentLineBreakBefore);
      tokens.push(token);
      index += 1;
      regexAllowed = true;
      statementStart = false;
    }
  }

  scanTokens(false);
  return tokens;
}

function validateDelivery(rootDir = REPO_ROOT, moduleGraph) {
  const demoDir = path.join(rootDir, 'demo', 'yusuf');
  const indexFile = path.join(demoDir, 'index.html');
  const html = readFileSync(indexFile, 'utf8');
  const resources = new Set([indexFile]);
  const moduleQueue = [];
  const classicQueue = [];
  const cssQueue = [];
  const importMap = new Map();
  const imageExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp', '.svg']);

  function recordModuleImport(fromFile, specifier, target) {
    if (moduleGraph === undefined) return;
    let entries = moduleGraph.get(fromFile);
    if (entries === undefined) {
      entries = [];
      moduleGraph.set(fromFile, entries);
    }
    entries.push({ specifier, target });
  }

  function assertLocalTarget(specifier, label) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(specifier)) {
      throw new Error(`external runtime target ${specifier} in ${label}`);
    }
  }

  function resolveTarget(fromFile, specifier, label) {
    assertLocalTarget(specifier, label);
    const clean = specifier.split(/[?#]/, 1)[0];
    if (clean === '') throw new Error(`empty resource target in ${label}`);
    const target = clean.startsWith('/')
      ? path.resolve(demoDir, `.${clean}`)
      : path.resolve(path.dirname(fromFile), clean);
    const relative = path.relative(demoDir, target);
    if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error(`${label} resolves outside demo/yusuf/: ${specifier}`);
    }
    return target;
  }

  function assertLocalScope(scope, label) {
    assertLocalTarget(scope, label);
    const clean = scope.split(/[?#]/, 1)[0];
    if (clean === '') throw new Error(`empty resource target in ${label}`);
    const target = clean.startsWith('/')
      ? path.resolve(demoDir, `.${clean}`)
      : path.resolve(path.dirname(indexFile), clean);
    const relative = path.relative(demoDir, target);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error(`${label} resolves outside demo/yusuf/: ${scope}`);
    }
  }

  function enqueueModule(target) {
    const extension = path.extname(target).toLowerCase();
    if (extension !== '.js' && extension !== '.mjs') return;
    if (!moduleQueue.includes(target)) moduleQueue.push(target);
  }

  function enqueueClassic(target) {
    const extension = path.extname(target).toLowerCase();
    if (extension !== '.js' && extension !== '.mjs') return;
    if (!classicQueue.includes(target)) classicQueue.push(target);
  }

  function enqueueCss(target) {
    if (!cssQueue.includes(target)) cssQueue.push(target);
  }

  function addFile(target, label) {
    if (!existsSync(target) || !statSync(target).isFile()) {
      throw new Error(`${label} is missing: ${path.relative(rootDir, target)}`);
    }
    resources.add(target);
    if (path.extname(target).toLowerCase() === '.css') enqueueCss(target);
    return target;
  }

  function addMappedEntry(key, value, map, label) {
    if (typeof value !== 'string') throw new Error(`${label} must be a string`);
    assertLocalTarget(value, label);
    const target = resolveTarget(indexFile, value, label);
    if (value.endsWith('/')) {
      if (!existsSync(target) || !statSync(target).isDirectory()) {
        throw new Error(`${label} directory is missing: ${path.relative(rootDir, target)}`);
      }
    } else {
      enqueueModule(addFile(target, label));
    }
    map.set(key, value);
  }

  function resolveModuleSpecifier(fromFile, specifier) {
    assertLocalTarget(specifier, `import ${specifier}`);
    const connectModule = (target, label) => {
      const file = addFile(target, label);
      enqueueModule(file);
      recordModuleImport(fromFile, specifier, file);
      return file;
    };
    if (specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('/')) {
      return connectModule(resolveTarget(fromFile, specifier, `import ${specifier}`), `import ${specifier}`);
    }
    if (importMap.has(specifier)) {
      return connectModule(resolveTarget(indexFile, importMap.get(specifier), `import ${specifier}`), `import ${specifier}`);
    }
    let prefix = '';
    for (const key of importMap.keys()) {
      if (key.endsWith('/') && specifier.startsWith(key) && key.length > prefix.length) prefix = key;
    }
    if (prefix === '') {
      throw new Error(`unresolved module specifier ${specifier} in ${path.relative(rootDir, fromFile)}`);
    }
    const mapped = `${importMap.get(prefix)}${specifier.slice(prefix.length)}`;
    return connectModule(resolveTarget(indexFile, mapped, `import ${specifier}`), `import ${specifier}`);
  }

  function connectScriptSource(fromFile, source, isModule) {
    const relative = path.relative(rootDir, fromFile);
    const tokens = tokenizeScriptSource(source, isModule);
    const resolve = (specifier) => resolveModuleSpecifier(fromFile, specifier);
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index];
      if (token.type !== 'identifier') continue;
      const previous = tokens[index - 1];
      if (previous?.type === 'punct' && previous.value === '.') continue;
      if (token.value === 'import') {
        const next = tokens[index + 1];
        if (next === undefined) continue;
        if (next.type === 'punct' && next.value === '.') continue;
        if (next.type === 'punct' && next.value === '(') {
          const argument = tokens[index + 2];
          const closing = tokens[index + 3];
          if (argument?.type !== 'string' || closing?.type !== 'punct' || closing.value !== ')') {
            throw new Error(`unsupported dynamic import form in ${relative}`);
          }
          resolve(argument.value);
          index += 3;
          continue;
        }
        if (next.type === 'punct' && [':', '=', ',', '}', ')'].includes(next.value)) continue;
        if (!isModule) throw new Error(`static import is not supported in classic script ${relative}`);
        if (next.type === 'string') {
          resolve(next.value);
          index += 1;
          continue;
        }
        let cursor = index + 1;
        while (cursor < tokens.length) {
          const candidate = tokens[cursor];
          if (candidate.type === 'identifier' && candidate.value === 'from' && tokens[cursor + 1]?.type === 'string') {
            resolve(tokens[cursor + 1].value);
            index = cursor + 1;
            break;
          }
          if (candidate.type === 'punct') {
            if (!['{', '}', ',', '*'].includes(candidate.value)) break;
            cursor += 1;
            continue;
          }
          if (candidate.type === 'identifier' || candidate.type === 'string') {
            cursor += 1;
            continue;
          }
          break;
        }
        continue;
      }
      if (token.value !== 'export') continue;
      const next = tokens[index + 1];
      if (!isModule) {
        if (next?.type === 'punct' && [':', ',', '}', ')'].includes(next.value)) continue;
        throw new Error(`export is not supported in classic script ${relative}`);
      }
      if (next?.type === 'punct' && next.value === '*') {
        let cursor = index + 2;
        if (tokens[cursor]?.type === 'identifier' && tokens[cursor].value === 'as') cursor += 2;
        if (tokens[cursor]?.type === 'identifier' && tokens[cursor].value === 'from' && tokens[cursor + 1]?.type === 'string') {
          resolve(tokens[cursor + 1].value);
          index = cursor + 1;
        }
      } else if (next?.type === 'punct' && next.value === '{') {
        let cursor = index + 2;
        while (cursor < tokens.length && !(tokens[cursor].type === 'punct' && tokens[cursor].value === '}')) cursor += 1;
        cursor += 1;
        if (tokens[cursor]?.type === 'identifier' && tokens[cursor].value === 'from' && tokens[cursor + 1]?.type === 'string') {
          resolve(tokens[cursor + 1].value);
          index = cursor + 1;
        }
      }
    }
  }

  function connectCssSource(source, fromFile) {
    for (const match of source.matchAll(/@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^)\s;]+))/gi)) {
      const specifier = match[1] ?? match[2] ?? match[3];
      addFile(resolveTarget(fromFile, specifier, `CSS import ${specifier}`), `CSS import ${specifier}`);
    }
    for (const match of source.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi)) {
      const specifier = match[1] ?? match[2] ?? match[3];
      if (specifier === '' || specifier.startsWith('data:')) continue;
      addFile(resolveTarget(fromFile, specifier, `CSS url ${specifier}`), `CSS url ${specifier}`);
    }
  }

  const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const [, attributes, content] of scriptTags) {
    if ((htmlAttribute(attributes, 'type') ?? '').toLowerCase() !== 'importmap') continue;
    const parsed = JSON.parse(content);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('import map must be an object');
    }
    for (const key of Object.keys(parsed)) {
      if (key !== 'imports' && key !== 'scopes') throw new Error(`unsupported import map key ${key}`);
    }
    const imports = parsed.imports;
    if (imports === null || typeof imports !== 'object' || Array.isArray(imports)) {
      throw new Error('import map has no imports object');
    }
    for (const [key, value] of Object.entries(imports)) {
      addMappedEntry(key, value, importMap, `import map entry ${key}`);
    }
    if (parsed.scopes !== undefined) {
      const scopes = parsed.scopes;
      if (scopes === null || typeof scopes !== 'object' || Array.isArray(scopes)) {
        throw new Error('import map scopes must be an object');
      }
      for (const [scope, mappings] of Object.entries(scopes)) {
        const scopeLabel = `import map scope ${scope}`;
        assertLocalScope(scope, scopeLabel);
        if (mappings === null || typeof mappings !== 'object' || Array.isArray(mappings)) {
          throw new Error(`${scopeLabel} mappings must be an object`);
        }
        const scopeMap = new Map();
        for (const [key, value] of Object.entries(mappings)) {
          addMappedEntry(key, value, scopeMap, `${scopeLabel} entry ${key}`);
        }
      }
    }
  }
  if (importMap.get('three') !== './vendor/three/build/three.module.js') {
    throw new Error('import map must map three to the vendored Three.js module');
  }
  if (importMap.get('three/addons/') !== './vendor/three/examples/jsm/') {
    throw new Error('import map must map three/addons/ to the vendored Three.js addons');
  }
  const importMapIndex = html.search(/<script\b[^>]*\btype\s*=\s*["']importmap["']/i);
  const moduleScriptIndex = html.search(/<script\b[^>]*\btype\s*=\s*["']module["']/i);
  if (importMapIndex === -1 || moduleScriptIndex === -1 || importMapIndex > moduleScriptIndex) {
    throw new Error('import map must precede the module script');
  }

  for (const [, attributes, content] of scriptTags) {
    const type = (htmlAttribute(attributes, 'type') ?? '').toLowerCase();
    if (type === 'importmap') continue;
    const src = htmlAttribute(attributes, 'src');
    if (src !== null) {
      const label = `script src ${src}`;
      const target = addFile(resolveTarget(indexFile, src, label), label);
      if (type === 'module') enqueueModule(target);
      else enqueueClassic(target);
    } else if (type === 'module') {
      connectScriptSource(indexFile, content, true);
    } else if (content.trim() !== '') {
      connectScriptSource(indexFile, content, false);
    }
  }
  for (const match of html.matchAll(/<link\b([^>]*)>/gi)) {
    const href = htmlAttribute(match[1], 'href');
    if (href !== null) {
      const label = `link href ${href}`;
      addFile(resolveTarget(indexFile, href, label), label);
    }
  }
  for (const match of html.matchAll(/<(?:img|source|video|audio|iframe|embed)\b([^>]*)>/gi)) {
    const src = htmlAttribute(match[1], 'src');
    if (src !== null) {
      const label = `media src ${src}`;
      addFile(resolveTarget(indexFile, src, label), label);
    }
  }
  const markupTags = html
    .replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '<script></script>')
    .replaceAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '<style></style>');
  for (const match of markupTags.matchAll(/<[a-z][a-z0-9-]*\b([^>]*)>/gi)) {
    const attributes = match[1];
    const style = htmlAttribute(attributes, 'style');
    if (style !== null) connectCssSource(style, indexFile);
    const srcset = htmlAttribute(attributes, 'srcset');
    if (srcset !== null) {
      for (const url of parseSrcsetUrls(srcset)) {
        if (url === '' || url.startsWith('data:')) continue;
        const label = `srcset ${url}`;
        addFile(resolveTarget(indexFile, url, label), label);
      }
    }
  }
  for (const match of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    connectCssSource(match[1], indexFile);
  }

  while (cssQueue.length > 0) {
    const cssFile = cssQueue.shift();
    if (cssFile !== undefined) connectCssSource(readFileSync(cssFile, 'utf8'), cssFile);
  }
  while (moduleQueue.length > 0) {
    const moduleFile = moduleQueue.shift();
    if (moduleFile !== undefined) connectScriptSource(moduleFile, readFileSync(moduleFile, 'utf8'), true);
  }
  while (classicQueue.length > 0) {
    const classicFile = classicQueue.shift();
    if (classicFile !== undefined) connectScriptSource(classicFile, readFileSync(classicFile, 'utf8'), false);
  }

  const viewerFile = path.join(demoDir, 'viewer.js');
  const viewerSource = readFileSync(viewerFile, 'utf8');
  const declarations = [...viewerSource.matchAll(/\b(?:const|let)\s+MODEL_URL\s*=\s*(['"])([^'"]+)\1\s*;/g)];
  if (declarations.length !== 1) throw new Error('viewer.js must declare MODEL_URL exactly once');
  if (!/(?:\.load|\.loadAsync)\s*\(\s*MODEL_URL\b/.test(viewerSource)) {
    throw new Error('viewer.js must pass MODEL_URL to the model loader');
  }
  if (!/new\s+GLTFLoader\s*\(/.test(viewerSource)) throw new Error('viewer.js must construct GLTFLoader');
  const modelSpecifier = declarations[0][2];
  const modelTarget = resolveTarget(viewerFile, modelSpecifier, `model URL ${modelSpecifier}`);
  addFile(modelTarget, `model URL ${modelSpecifier}`);
  if (modelTarget !== path.join(demoDir, 'yusuf.glb')) {
    throw new Error(`model URL must resolve to demo/yusuf/yusuf.glb, got ${path.relative(rootDir, modelTarget)}`);
  }
  if (!resources.has(viewerFile)) throw new Error('viewer.js is not loaded by the page');

  for (const resource of resources) {
    if (imageExtensions.has(path.extname(resource).toLowerCase())) {
      throw new Error(`page loads image file directly: ${path.relative(rootDir, resource)}`);
    }
  }
  return resources;
}

function isPunctuation(token, value) {
  return token?.type === 'punct' && token.value === value;
}

function isPlainIdentifier(tokens, index) {
  if (tokens[index]?.type !== 'identifier') return false;
  return !isPunctuation(tokens[index - 1], '.');
}

function constructorCallBindings(tokens, className) {
  let called = false;
  const bindings = new Set();
  for (let index = 0; index < tokens.length - 2; index += 1) {
    if (
      !isPlainIdentifier(tokens, index)
      || tokens[index].value !== 'new'
      || tokens[index + 1].type !== 'identifier'
      || tokens[index + 1].value !== className
      || !isPunctuation(tokens[index + 2], '(')
    ) {
      continue;
    }
    called = true;
    if (isPunctuation(tokens[index - 1], '=') && isPlainIdentifier(tokens, index - 2)) {
      bindings.add(tokens[index - 2].value);
    }
  }
  return { called, bindings };
}

function methodCalls(tokens, methodName) {
  const calls = [];
  for (let index = 1; index < tokens.length - 2; index += 1) {
    if (
      !isPunctuation(tokens[index], '.')
      || tokens[index + 1].type !== 'identifier'
      || tokens[index + 1].value !== methodName
      || !isPunctuation(tokens[index + 2], '(')
    ) {
      continue;
    }
    const receiver = isPlainIdentifier(tokens, index - 1) ? tokens[index - 1].value : null;
    calls.push({ receiver, argument: tokens[index + 3], closing: tokens[index + 4] });
  }
  return calls;
}

function hasMethodCallWithStringArgument(tokens, receiver, methodName, argument) {
  return methodCalls(tokens, methodName).some((call) => (
    call.receiver === receiver
    && call.argument?.type === 'string'
    && call.argument.value === argument
    && isPunctuation(call.closing, ')')
  ));
}

function hasMethodCallWithIdentifierArgument(tokens, receivers, methodName, identifiers) {
  return methodCalls(tokens, methodName).some((call) => (
    call.receiver !== null
    && receivers.has(call.receiver)
    && call.argument?.type === 'identifier'
    && identifiers.has(call.argument.value)
    && isPunctuation(call.closing, ')')
  ));
}

function importedBindingFromClause(clauseTokens, importedName) {
  if (clauseTokens.length === 0) return null;
  if (clauseTokens[0].type === 'identifier') {
    return clauseTokens[0].value === importedName ? clauseTokens[0].value : null;
  }
  if (!isPunctuation(clauseTokens[0], '{')) return null;
  let cursor = 1;
  while (cursor < clauseTokens.length && !isPunctuation(clauseTokens[cursor], '}')) {
    if (clauseTokens[cursor].type !== 'identifier') {
      cursor += 1;
      continue;
    }
    const imported = clauseTokens[cursor].value;
    let local = imported;
    cursor += 1;
    if (clauseTokens[cursor]?.type === 'identifier' && clauseTokens[cursor].value === 'as') {
      local = clauseTokens[cursor + 1]?.type === 'identifier' ? clauseTokens[cursor + 1].value : null;
      cursor += 2;
    }
    if (imported === importedName && local !== null) return local;
    while (
      cursor < clauseTokens.length
      && !isPunctuation(clauseTokens[cursor], ',')
      && !isPunctuation(clauseTokens[cursor], '}')
    ) {
      cursor += 1;
    }
    if (isPunctuation(clauseTokens[cursor], ',')) cursor += 1;
  }
  return null;
}

function importedLocalBinding(tokens, specifier, importedName) {
  for (let index = 0; index < tokens.length; index += 1) {
    if (!isPlainIdentifier(tokens, index) || tokens[index].value !== 'import') continue;
    const next = tokens[index + 1];
    if (next === undefined || (next.type === 'punct' && ['(', '.'].includes(next.value))) continue;
    for (let cursor = index + 1; cursor < tokens.length - 1; cursor += 1) {
      if (isPunctuation(tokens[cursor], ';')) break;
      const token = tokens[cursor];
      if (token.type === 'identifier' && (token.value === 'import' || token.value === 'export')) break;
      if (token.type !== 'identifier' || token.value !== 'from') continue;
      const source = tokens[cursor + 1];
      if (source.type !== 'string') continue;
      if (source.value === specifier) {
        const binding = importedBindingFromClause(tokens.slice(index + 1, cursor), importedName);
        if (binding !== null) return binding;
      }
      index = cursor + 1;
      break;
    }
  }
  return null;
}

function resolveVendorAsset(vendorDir, relative) {
  const target = path.resolve(vendorDir, relative);
  const withinVendor = path.relative(vendorDir, target);
  if (withinVendor === '' || withinVendor.startsWith('..') || path.isAbsolute(withinVendor)) return null;
  return target;
}

function validateModelExtensions(json, rootDir = REPO_ROOT) {
  const required = json.extensionsRequired ?? [];
  if (!Array.isArray(required)) throw new Error('extensionsRequired must be an array');
  if (required.length === 0) return;
  const demoDir = path.join(rootDir, 'demo', 'yusuf');
  const vendorDir = path.join(demoDir, 'vendor', 'three');
  const viewerFile = path.join(demoDir, 'viewer.js');
  const loaderSource = readFileSync(path.join(vendorDir, 'examples/jsm/loaders/GLTFLoader.js'), 'utf8');
  const extensionBlock = /const EXTENSIONS = \{([\s\S]*?)\};/.exec(loaderSource);
  if (extensionBlock === null) throw new Error('cannot read GLTFLoader extension support list');
  const supported = new Set(
    [...extensionBlock[1].matchAll(/:\s*['"]((?:KHR|EXT)_[A-Za-z0-9_]+)['"]/g)].map((match) => match[1]),
  );
  let delivery;
  const resolveDelivery = () => {
    if (delivery === undefined) {
      const moduleGraph = new Map();
      const resources = validateDelivery(rootDir, moduleGraph);
      delivery = { moduleGraph, resources };
    }
    return delivery;
  };
  let viewerTokens;
  const resolveViewerTokens = () => {
    if (viewerTokens === undefined) viewerTokens = tokenizeScriptSource(readFileSync(viewerFile, 'utf8'), true);
    return viewerTokens;
  };
  const unconfigured = (extension, detail) => new Error(`model requires an unconfigured required extension ${extension}: ${detail}`);
  for (const extension of required) {
    if (!supported.has(extension)) {
      throw new Error(`model requires an unconfigured required extension ${extension}`);
    }
    const loader = MODEL_EXTENSION_LOADERS.get(extension);
    if (loader === undefined) continue;
    const { moduleGraph, resources } = resolveDelivery();
    const moduleFile = resolveVendorAsset(vendorDir, loader.module);
    if (moduleFile === null || !existsSync(moduleFile) || !statSync(moduleFile).isFile()) {
      throw unconfigured(extension, `vendored loader module ${loader.module} is missing`);
    }
    const importEdges = (moduleGraph.get(viewerFile) ?? []).filter(({ target }) => target === moduleFile);
    if (importEdges.length === 0 || !resources.has(moduleFile)) {
      throw unconfigured(extension, `viewer.js does not import vendored loader module ${loader.module}`);
    }
    const tokens = resolveViewerTokens();
    const modelLoaderBindings = constructorCallBindings(tokens, 'GLTFLoader').bindings;
    if (loader.loaderClass === undefined) {
      const decoderBinding = importEdges
        .map(({ specifier }) => importedLocalBinding(tokens, specifier, 'MeshoptDecoder'))
        .find((binding) => binding !== null);
      if (decoderBinding === undefined) {
        throw unconfigured(extension, `viewer.js does not import MeshoptDecoder from vendored loader module ${loader.module}`);
      }
      if (methodCalls(tokens, loader.setter).length === 0) {
        throw unconfigured(extension, `viewer.js does not call ${loader.setter}`);
      }
      const decoderBindings = new Set([decoderBinding]);
      if (!hasMethodCallWithIdentifierArgument(tokens, modelLoaderBindings, loader.setter, decoderBindings)) {
        throw unconfigured(extension, `viewer.js does not pass imported decoder ${decoderBinding} to ${loader.setter} on the model loader`);
      }
      continue;
    }
    const construction = constructorCallBindings(tokens, loader.loaderClass);
    if (!construction.called) {
      throw unconfigured(extension, `viewer.js does not construct ${loader.loaderClass}`);
    }
    if (construction.bindings.size === 0) {
      throw unconfigured(extension, `viewer.js does not bind constructed ${loader.loaderClass}`);
    }
    const expectedPath = `./vendor/three/${loader.decoderDir}/`;
    const configuredBindings = new Set(
      [...construction.bindings].filter((identifier) => (
        hasMethodCallWithStringArgument(tokens, identifier, loader.pathSetter, expectedPath)
      )),
    );
    if (configuredBindings.size === 0) {
      throw unconfigured(extension, `viewer.js does not set ${loader.pathSetter} to ${expectedPath}`);
    }
    if (methodCalls(tokens, loader.setter).length === 0) {
      throw unconfigured(extension, `viewer.js does not call ${loader.setter}`);
    }
    if (!hasMethodCallWithIdentifierArgument(tokens, modelLoaderBindings, loader.setter, configuredBindings)) {
      throw unconfigured(extension, `viewer.js does not call ${loader.setter} on the model loader with constructed ${loader.loaderClass}`);
    }
    for (const file of loader.files) {
      const decoderFile = resolveVendorAsset(vendorDir, path.posix.join(loader.decoderDir, file));
      if (decoderFile === null || !existsSync(decoderFile) || !statSync(decoderFile).isFile()) {
        throw new Error(`model requires local decoder asset ${file}`);
      }
    }
  }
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
  it('ships one GLB and keeps the model, page-loadable files, and source tree within budget', () => {
    const topLevelGlbs = readdirSync(path.dirname(MODEL_PATH), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.glb'))
      .map((entry) => entry.name);
    expect(topLevelGlbs).toEqual(['yusuf.glb']);
    const modelSize = statSync(MODEL_PATH).size;
    expect(modelSize).toBeLessThanOrEqual(MODEL_MAX_BYTES);
    expect(pageLoadableBytes()).toBeLessThanOrEqual(PAGE_LOADABLE_MAX_BYTES);
    expect(directoryBytes(SOURCE_DIR)).toBeLessThanOrEqual(SOURCE_MAX_BYTES);
  });

  it('configures the loader for every required extension in the committed model', () => {
    const json = validateGlb(readFileSync(MODEL_PATH));
    expect(() => validateModelExtensions(json)).not.toThrow();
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

  it('accepts a minimal GLB with all six accessor component sizes within their buffer view', () => {
    const scratchPath = writeScratchGlb('valid-all-component-sizes.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 5120, count: 4, type: 'SCALAR' },
      { bufferView: 0, componentType: 5121, count: 4, type: 'SCALAR' },
      { bufferView: 0, componentType: 5122, count: 2, type: 'SCALAR' },
      { bufferView: 0, componentType: 5123, count: 2, type: 'SCALAR' },
      { bufferView: 0, componentType: 5125, count: 1, type: 'SCALAR' },
      { bufferView: 0, componentType: 5126, count: 1, type: 'SCALAR' },
    ]));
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

  it('rejects minimal GLBs whose byte, short, and int accessors extend past their buffer view', () => {
    const fixtures = [
      ['out-of-bounds-byte.glb', 5120, 5],
      ['out-of-bounds-unsigned-byte.glb', 5121, 5],
      ['out-of-bounds-signed-short.glb', 5122, 3],
      ['out-of-bounds-unsigned-short.glb', 5123, 3],
      ['out-of-bounds-unsigned-int.glb', 5125, 2],
      ['out-of-bounds-float.glb', 5126, 2],
    ];
    for (const [name, componentType, count] of fixtures) {
      const scratchPath = writeScratchGlb(name, buildMinimalGlb([
        { bufferView: 0, componentType, count, type: 'SCALAR' },
      ]));
      expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/accessor extends past its bufferView/);
    }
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

  it('accepts a minimal GLB whose bufferless accessors use all six component types', () => {
    const scratchPath = writeScratchGlb('valid-bufferless-all-components.glb', buildMinimalGlb([
      { componentType: 5120, count: 1, type: 'SCALAR' },
      { componentType: 5121, count: 1, type: 'SCALAR' },
      { componentType: 5122, count: 1, type: 'SCALAR' },
      { componentType: 5123, count: 1, type: 'SCALAR' },
      { componentType: 5125, count: 1, type: 'SCALAR' },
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

  it('rejects a minimal GLB with an invalid accessor byte offset', () => {
    const fixtures = [
      ['negative-byte-offset.glb', { bufferView: 0, byteOffset: -4, componentType: 5126, count: 1, type: 'SCALAR' }, {}],
      ['fractional-byte-offset.glb', { bufferView: 0, byteOffset: 0.5, componentType: 5126, count: 1, type: 'SCALAR' }, { buffers: [{ byteLength: 8 }], viewLength: 8, payloadLength: 8 }],
      ['string-byte-offset.glb', { bufferView: 0, byteOffset: '0', componentType: 5126, count: 1, type: 'SCALAR' }, {}],
    ];
    for (const [name, accessor, options] of fixtures) {
      const scratchPath = writeScratchGlb(name, buildMinimalGlb([accessor], options));
      expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/accessor has invalid byteOffset/);
    }
  });

  it('rejects a minimal GLB with an invalid buffer view byte stride', () => {
    const fixtures = [
      ['fractional-byte-stride.glb', 0.5],
      ['zero-byte-stride.glb', 0],
      ['negative-byte-stride.glb', -4],
      ['string-byte-stride.glb', '4'],
    ];
    for (const [name, byteStride] of fixtures) {
      const scratchPath = writeScratchGlb(name, buildMinimalGlb([
        { bufferView: 0, componentType: 5126, count: 2, type: 'SCALAR' },
      ], { buffers: [{ byteLength: 8 }], viewLength: 8, payloadLength: 8, byteStride }));
      expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/bufferView has invalid byteStride/);
    }
  });

  it('accepts a minimal GLB with a valid accessor byte offset and byte stride', () => {
    const scratchPath = writeScratchGlb('valid-byte-offset-stride.glb', buildMinimalGlb([
      { bufferView: 0, byteOffset: 4, componentType: 5126, count: 2, type: 'SCALAR' },
    ], { buffers: [{ byteLength: 16 }], viewLength: 16, payloadLength: 16, byteStride: 8 }));
    expect(() => validateGlb(readFileSync(scratchPath))).not.toThrow();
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

  it('rejects a minimal GLB whose buffer view extends past the BIN payload', () => {
    const scratchPath = writeScratchGlb('view-past-payload.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 5126, count: 1, type: 'SCALAR' },
    ], { buffers: [{ byteLength: 8 }], viewLength: 8, payloadLength: 4 }));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/bufferView extends past the BIN chunk/);
  });

  it('rejects a minimal GLB whose declared buffer length extends past the BIN payload', () => {
    const scratchPath = writeScratchGlb('buffer-past-payload.glb', buildMinimalGlb([
      { bufferView: 0, componentType: 5126, count: 1, type: 'SCALAR' },
    ], { buffers: [{ byteLength: 8 }], viewLength: 4, payloadLength: 4 }));
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/buffer extends past the BIN chunk/);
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
    expect(() => validateGlb(readFileSync(scratchPath))).toThrow(/image data extends past the binary payload/);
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

describe('Yusuf demo static delivery', () => {
  it('loads only same-origin resources inside demo/yusuf and follows vendor helpers', () => {
    const resources = validateDelivery();
    expect(resources.has(path.join(DEMO_DIR, 'index.html'))).toBe(true);
    expect(resources.has(path.join(DEMO_DIR, 'styles.css'))).toBe(true);
    expect(resources.has(path.join(DEMO_DIR, 'main.js'))).toBe(true);
    expect(resources.has(path.join(DEMO_DIR, 'viewer.js'))).toBe(true);
    expect(resources.has(path.join(DEMO_DIR, 'vendor/three/build/three.module.js'))).toBe(true);
    expect(resources.has(path.join(DEMO_DIR, 'vendor/three/build/three.core.js'))).toBe(true);
    expect(resources.has(path.join(DEMO_DIR, 'vendor/three/examples/jsm/loaders/GLTFLoader.js'))).toBe(true);
    expect(resources.has(path.join(DEMO_DIR, 'vendor/three/examples/jsm/utils/BufferGeometryUtils.js'))).toBe(true);
    expect(resources.has(path.join(DEMO_DIR, 'vendor/three/examples/jsm/utils/SkeletonUtils.js'))).toBe(true);
    expect(resources.has(MODEL_PATH)).toBe(true);
  });

  it('fails delivery when an imported vendor helper is removed in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    rmSync(path.join(scratch, 'demo/yusuf/vendor/three/examples/jsm/utils/SkeletonUtils.js'));
    expect(() => validateDelivery(scratch)).toThrow(/missing/);
  });

  it('fails delivery when the viewer model URL is broken in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    const viewer = path.join(scratch, 'demo/yusuf/viewer.js');
    const original = readFileSync(viewer, 'utf8');
    const broken = original.replace("'./yusuf.glb'", "'./missing-model.glb'");
    expect(broken).not.toBe(original);
    writeFileSync(viewer, broken);
    expect(() => validateDelivery(scratch)).toThrow(/missing/);
  });

  it('fails delivery for an external runtime target in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    const viewer = path.join(scratch, 'demo/yusuf/viewer.js');
    const original = readFileSync(viewer, 'utf8');
    const broken = original.replace("'./yusuf.glb'", "'https://example.com/yusuf.glb'");
    expect(broken).not.toBe(original);
    writeFileSync(viewer, broken);
    expect(() => validateDelivery(scratch)).toThrow(/external runtime target/);
  });

  it('rejects remote scoped import-map targets and scope keys in scratch copies', () => {
    const remoteTarget = copyStaticDemoToScratch();
    rewriteScratchFile(remoteTarget, 'index.html', (html) => rewriteImportMap(html, (map) => {
      map.scopes = { './': { three: 'https://example.com/scoped.js' } };
    }));
    expect(() => validateDelivery(remoteTarget)).toThrow(/external runtime target https:\/\/example\.com\/scoped\.js in import map scope \.\/ entry three/);

    const remoteScope = copyStaticDemoToScratch();
    rewriteScratchFile(remoteScope, 'index.html', (html) => rewriteImportMap(html, (map) => {
      map.scopes = { 'https://example.com/': { three: './vendor/three/build/three.module.js' } };
    }));
    expect(() => validateDelivery(remoteScope)).toThrow(/external runtime target https:\/\/example\.com\/ in import map scope https:\/\/example\.com\//);
  });

  it('validates import-map scopes locally and rejects missing or non-string scope mappings in scratch copies', () => {
    const localScope = copyStaticDemoToScratch();
    rewriteScratchFile(localScope, 'index.html', (html) => rewriteImportMap(html, (map) => {
      map.scopes = { './': { three: './vendor/three/build/three.module.js' } };
    }));
    expect(() => validateDelivery(localScope)).not.toThrow();

    const missingScopeTarget = copyStaticDemoToScratch();
    rewriteScratchFile(missingScopeTarget, 'index.html', (html) => rewriteImportMap(html, (map) => {
      map.scopes = { './': { three: './vendor/three/build/missing.js' } };
    }));
    expect(() => validateDelivery(missingScopeTarget)).toThrow(/import map scope \.\/ entry three is missing: demo\/yusuf\/vendor\/three\/build\/missing\.js/);

    const nonStringScopeTarget = copyStaticDemoToScratch();
    rewriteScratchFile(nonStringScopeTarget, 'index.html', (html) => rewriteImportMap(html, (map) => {
      map.scopes = { './': { three: 42 } };
    }));
    expect(() => validateDelivery(nonStringScopeTarget)).toThrow(/import map scope \.\/ entry three must be a string/);
  });

  it('rejects unknown top-level import-map keys in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    rewriteScratchFile(scratch, 'index.html', (html) => rewriteImportMap(html, (map) => {
      map.unknownKey = {};
    }));
    expect(() => validateDelivery(scratch)).toThrow(/unsupported import map key unknownKey/);
  });

  it('rejects a static import after another statement on the same line in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    rewriteScratchFile(scratch, 'main.js', (source) => `globalThis.ready = true; import './missing-helper.js';\n${source}`);
    expect(() => validateDelivery(scratch)).toThrow(/import \.\/missing-helper\.js is missing: demo\/yusuf\/missing-helper\.js/);
  });

  it('rejects remote and missing re-export targets and same-line re-exports in scratch copies', () => {
    const remote = copyStaticDemoToScratch();
    rewriteScratchFile(remote, 'main.js', (source) => `export * from 'https://example.com/x.js';\n${source}`);
    expect(() => validateDelivery(remote)).toThrow(/external runtime target https:\/\/example\.com\/x\.js/);

    const missing = copyStaticDemoToScratch();
    rewriteScratchFile(missing, 'main.js', (source) => `export { x } from './missing.js';\n${source}`);
    expect(() => validateDelivery(missing)).toThrow(/import \.\/missing\.js is missing: demo\/yusuf\/missing\.js/);

    const sameLine = copyStaticDemoToScratch();
    rewriteScratchFile(sameLine, 'main.js', (source) => `globalThis.ready = true; export * from 'https://example.com/after.js';\n${source}`);
    expect(() => validateDelivery(sameLine)).toThrow(/external runtime target https:\/\/example\.com\/after\.js/);
  });

  it('rejects dynamic imports with options or non-literal specifiers in scratch copies', () => {
    const withOptions = copyStaticDemoToScratch();
    rewriteScratchFile(withOptions, 'main.js', (source) => `${source}\nfunction loadWithOptions() {\n  return import('./scene.js', { with: { type: 'javascript' } });\n}\n`);
    expect(() => validateDelivery(withOptions)).toThrow(/unsupported dynamic import form in demo\/yusuf\/main\.js/);

    const nonLiteral = copyStaticDemoToScratch();
    rewriteScratchFile(nonLiteral, 'main.js', (source) => `${source}\nconst dynamicTarget = './scene.js';\nfunction loadTarget() {\n  return import(dynamicTarget);\n}\n`);
    expect(() => validateDelivery(nonLiteral)).toThrow(/unsupported dynamic import form in demo\/yusuf\/main\.js/);
  });

  it('rejects external, missing, and unsupported imports inside template-literal expressions in scratch copies', () => {
    const remote = copyStaticDemoToScratch();
    const remoteCode = "const externalTemplate = `result ${import('https://example.com/x.js')}`;";
    rewriteScratchFile(remote, 'main.js', (source) => `${source}\n${remoteCode}\n`);
    expect(() => validateDelivery(remote)).toThrow(/external runtime target https:\/\/example\.com\/x\.js/);

    const missing = copyStaticDemoToScratch();
    const missingCode = "const missingTemplate = `result ${import('./missing.js')}`;";
    rewriteScratchFile(missing, 'main.js', (source) => `${source}\n${missingCode}\n`);
    expect(() => validateDelivery(missing)).toThrow(/import \.\/missing\.js is missing: demo\/yusuf\/missing\.js/);

    const withOptions = copyStaticDemoToScratch();
    const optionsCode = "const optionsTemplate = `result ${import('./scene.js', { with: {} })}`;";
    rewriteScratchFile(withOptions, 'main.js', (source) => `${source}\n${optionsCode}\n`);
    expect(() => validateDelivery(withOptions)).toThrow(/unsupported dynamic import form in demo\/yusuf\/main\.js/);

    const nonLiteral = copyStaticDemoToScratch();
    const nonLiteralCode = "const dynamicName = './scene.js';\nconst nonLiteralTemplate = `result ${import(dynamicName)}`;";
    rewriteScratchFile(nonLiteral, 'main.js', (source) => `${source}\n${nonLiteralCode}\n`);
    expect(() => validateDelivery(nonLiteral)).toThrow(/unsupported dynamic import form in demo\/yusuf\/main\.js/);
  });

  it('scans nested templates, nested braces, comments, and regex literals inside template expressions in scratch copies', () => {
    const nestedTemplate = copyStaticDemoToScratch();
    const nestedTemplateCode = "const nestedTemplate = `outer ${`inner ${import('./missing.js')}`}`;";
    rewriteScratchFile(nestedTemplate, 'main.js', (source) => `${source}\n${nestedTemplateCode}\n`);
    expect(() => validateDelivery(nestedTemplate)).toThrow(/import \.\/missing\.js is missing: demo\/yusuf\/missing\.js/);

    const nestedBraces = copyStaticDemoToScratch();
    const nestedBracesCode = "const bracedTemplate = `result ${(() => { return import('./missing.js'); })()}`;";
    rewriteScratchFile(nestedBraces, 'main.js', (source) => `${source}\n${nestedBracesCode}\n`);
    expect(() => validateDelivery(nestedBraces)).toThrow(/import \.\/missing\.js is missing: demo\/yusuf\/missing\.js/);

    const comment = copyStaticDemoToScratch();
    const commentCode = "const commentTemplate = `result ${/* } */ import('./missing.js')}`;";
    rewriteScratchFile(comment, 'main.js', (source) => `${source}\n${commentCode}\n`);
    expect(() => validateDelivery(comment)).toThrow(/import \.\/missing\.js is missing: demo\/yusuf\/missing\.js/);

    const regex = copyStaticDemoToScratch();
    const regexCode = "const regexTemplate = `result ${/}/.test('}') ? import('./missing.js') : 'ok'}`;";
    rewriteScratchFile(regex, 'main.js', (source) => `${source}\n${regexCode}\n`);
    expect(() => validateDelivery(regex)).toThrow(/import \.\/missing\.js is missing: demo\/yusuf\/missing\.js/);
  });

  it('ignores import-like text in raw template text and interpolation strings in scratch copies', () => {
    const rawText = copyStaticDemoToScratch();
    const rawTextCode = "const rawTemplate = `import('./missing.js')`;";
    rewriteScratchFile(rawText, 'main.js', (source) => `${source}\n${rawTextCode}\n`);
    expect(() => validateDelivery(rawText)).not.toThrow();

    const stringLiteral = copyStaticDemoToScratch();
    const stringLiteralCode = "const stringTemplate = `result ${'import(\"./missing.js\")'}`;";
    rewriteScratchFile(stringLiteral, 'main.js', (source) => `${source}\n${stringLiteralCode}\n`);
    expect(() => validateDelivery(stringLiteral)).not.toThrow();
  });

  it('classifies postfix increments and keyword-named properties as division in scratch copies', () => {
    const increment = copyStaticDemoToScratch();
    rewriteScratchFile(increment, 'main.js', (source) => `${source}\nlet n = 0; n++ / 2; import('https://example.com/x.js');\n`);
    expect(() => validateDelivery(increment)).toThrow(/external runtime target https:\/\/example\.com\/x\.js/);

    const decrement = copyStaticDemoToScratch();
    rewriteScratchFile(decrement, 'main.js', (source) => `${source}\nlet n = 0; n-- / 2; import('https://example.com/decrement.js');\n`);
    expect(() => validateDelivery(decrement)).toThrow(/external runtime target https:\/\/example\.com\/decrement\.js/);

    const property = copyStaticDemoToScratch();
    rewriteScratchFile(property, 'main.js', (source) => `${source}\nconst obj = { return: 4 }; obj.return / 2; import('https://example.com/property.js');\n`);
    expect(() => validateDelivery(property)).toThrow(/external runtime target https:\/\/example\.com\/property\.js/);

    const optional = copyStaticDemoToScratch();
    rewriteScratchFile(optional, 'main.js', (source) => `${source}\nconst obj = { return: 4 }; obj?.return / 2; import('https://example.com/optional.js');\n`);
    expect(() => validateDelivery(optional)).toThrow(/external runtime target https:\/\/example\.com\/optional\.js/);
  });

  it('recognizes regex literals at statement starts after control parentheses and blocks in scratch copies', () => {
    const controlParen = copyStaticDemoToScratch();
    rewriteScratchFile(controlParen, 'main.js', (source) => `${source}\nif (ok) /import('missing')/.test(text);\n`);
    expect(() => validateDelivery(controlParen)).not.toThrow();

    const controlBlock = copyStaticDemoToScratch();
    rewriteScratchFile(controlBlock, 'main.js', (source) => `${source}\nif (ok) {} /import('missing')/.test(text);\n`);
    expect(() => validateDelivery(controlBlock)).not.toThrow();

    const declarationBlock = copyStaticDemoToScratch();
    rewriteScratchFile(declarationBlock, 'main.js', (source) => `${source}\nfunction guard() {} /import('missing')/.test(text);\n`);
    expect(() => validateDelivery(declarationBlock)).not.toThrow();

    const prefixKeyword = copyStaticDemoToScratch();
    rewriteScratchFile(prefixKeyword, 'main.js', (source) => `${source}\nfunction guard() { return /import('missing')/.test(text); }\n`);
    expect(() => validateDelivery(prefixKeyword)).not.toThrow();
  });

  it('keeps division after expression-ending delimiters in scratch copies', () => {
    const grouped = copyStaticDemoToScratch();
    rewriteScratchFile(grouped, 'main.js', (source) => `${source}\nconst ratio = (a + b) / 2; import('https://example.com/grouped.js');\n`);
    expect(() => validateDelivery(grouped)).toThrow(/external runtime target https:\/\/example\.com\/grouped\.js/);

    const object = copyStaticDemoToScratch();
    rewriteScratchFile(object, 'main.js', (source) => `${source}\nconst ratio = { value: 4 } / 2; import('https://example.com/object.js');\n`);
    expect(() => validateDelivery(object)).toThrow(/external runtime target https:\/\/example\.com\/object\.js/);

    const expressionFunction = copyStaticDemoToScratch();
    rewriteScratchFile(expressionFunction, 'main.js', (source) => `${source}\nconst ratio = function() {} / 2; import('https://example.com/function.js');\n`);
    expect(() => validateDelivery(expressionFunction)).toThrow(/external runtime target https:\/\/example\.com\/function\.js/);

    const expressionClass = copyStaticDemoToScratch();
    rewriteScratchFile(expressionClass, 'main.js', (source) => `${source}\nconst Ratio = class {} / 2; import('https://example.com/class.js');\n`);
    expect(() => validateDelivery(expressionClass)).toThrow(/external runtime target https:\/\/example\.com\/class\.js/);
  });

  it('classifies contextual identifiers as division in module and classic scripts in scratch copies', () => {
    const moduleOf = copyStaticDemoToScratch();
    rewriteScratchFile(moduleOf, 'main.js', (source) => `${source}\nconst of = 4; const ratio = of / 2; import('https://example.com/x.js');\n`);
    expect(() => validateDelivery(moduleOf)).toThrow(/external runtime target https:\/\/example\.com\/x\.js/);

    const forHeaderOf = copyStaticDemoToScratch();
    rewriteScratchFile(forHeaderOf, 'main.js', (source) => `${source}\nlet of = 4; for (let i = 0; of / 2; i++) {} import('https://example.com/for-of.js');\n`);
    expect(() => validateDelivery(forHeaderOf)).toThrow(/external runtime target https:\/\/example\.com\/for-of\.js/);

    const classicYield = copyStaticDemoToScratch();
    writeFileSync(path.join(classicYield, 'demo/yusuf/classic.js'), "var yield = 4; var ratio = yield / 2; import('https://example.com/x.js');\n");
    rewriteScratchFile(classicYield, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(classicYield)).toThrow(/external runtime target https:\/\/example\.com\/x\.js/);

    const classicAwait = copyStaticDemoToScratch();
    writeFileSync(path.join(classicAwait, 'demo/yusuf/classic.js'), "var await = 4; var ratio = await / 2; import('https://example.com/await.js');\n");
    rewriteScratchFile(classicAwait, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(classicAwait)).toThrow(/external runtime target https:\/\/example\.com\/await\.js/);
  });

  it('recognizes regex literals after the for-of keyword in a scratch copy', () => {
    const forOf = copyStaticDemoToScratch();
    rewriteScratchFile(forOf, 'main.js', (source) => `${source}\nfor (const match of /import('missing')/.exec(text)) {}\n`);
    expect(() => validateDelivery(forOf)).not.toThrow();
  });

  it('recognizes regex literals after await in an async function in a scratch copy', () => {
    const asyncFunction = copyStaticDemoToScratch();
    rewriteScratchFile(asyncFunction, 'main.js', (source) => `${source}\nasync function load() { return await /import('missing')/.test(text); }\n`);
    expect(() => validateDelivery(asyncFunction)).not.toThrow();
  });

  it('recognizes regex literals after await in an async arrow function in a scratch copy', () => {
    const asyncArrow = copyStaticDemoToScratch();
    rewriteScratchFile(asyncArrow, 'main.js', (source) => `${source}\nconst loadConcise = async () => await /import('missing')/.test(text);\n`);
    expect(() => validateDelivery(asyncArrow)).not.toThrow();
  });

  it('recognizes regex literals after await in an async object method in a scratch copy', () => {
    const asyncMethod = copyStaticDemoToScratch();
    rewriteScratchFile(asyncMethod, 'main.js', (source) => `${source}\nconst api = { async load() { return await /import('missing')/.test(text); } };\n`);
    expect(() => validateDelivery(asyncMethod)).not.toThrow();
  });

  it('recognizes regex literals after yield in a generator function in a scratch copy', () => {
    const generatorFunction = copyStaticDemoToScratch();
    rewriteScratchFile(generatorFunction, 'main.js', (source) => `${source}\nfunction* generate() { yield /import('missing')/.test(text); }\n`);
    expect(() => validateDelivery(generatorFunction)).not.toThrow();
  });

  it('recognizes regex literals after yield in a generator method in a scratch copy', () => {
    const generatorMethod = copyStaticDemoToScratch();
    rewriteScratchFile(generatorMethod, 'main.js', (source) => `${source}\nclass Loader { *generate() { yield /import('missing')/.test(text); } }\n`);
    expect(() => validateDelivery(generatorMethod)).not.toThrow();
  });

  it('recognizes regex literals after yield and await in an async generator in a scratch copy', () => {
    const asyncGenerator = copyStaticDemoToScratch();
    rewriteScratchFile(asyncGenerator, 'main.js', (source) => `${source}\nasync function* stream() { yield await /import('missing')/.test(text); }\n`);
    expect(() => validateDelivery(asyncGenerator)).not.toThrow();
  });

  it('resets contextual keyword scope in nested non-async and non-generator functions in scratch copies', () => {
    const nestedAwait = copyStaticDemoToScratch();
    writeFileSync(path.join(nestedAwait, 'demo/yusuf/classic.js'), "async function outer() { function inner() { var await = 4; var ratio = await / 2; import('https://example.com/inner.js'); } }\n");
    rewriteScratchFile(nestedAwait, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(nestedAwait)).toThrow(/external runtime target https:\/\/example\.com\/inner\.js/);

    const nestedYield = copyStaticDemoToScratch();
    writeFileSync(path.join(nestedYield, 'demo/yusuf/classic.js'), "function* outer() { function inner() { var yield = 4; var ratio = yield / 2; import('https://example.com/inner-yield.js'); } }\n");
    rewriteScratchFile(nestedYield, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(nestedYield)).toThrow(/external runtime target https:\/\/example\.com\/inner-yield\.js/);
  });

  it('inherits enclosing async and generator scope inside template expressions in scratch copies', () => {
    const classicAwaitRegex = copyStaticDemoToScratch();
    writeFileSync(
      path.join(classicAwaitRegex, 'demo/yusuf/classic.js'),
      "async function load() { return `${await /import('missing')/.test(text)}`; }\n",
    );
    rewriteScratchFile(classicAwaitRegex, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(classicAwaitRegex)).not.toThrow();

    const generatorYieldRegex = copyStaticDemoToScratch();
    writeFileSync(
      path.join(generatorYieldRegex, 'demo/yusuf/classic.js'),
      "function* generate() { return `${yield /import('missing')/.test(text)}`; }\n",
    );
    rewriteScratchFile(generatorYieldRegex, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(generatorYieldRegex)).not.toThrow();

    const classicAwaitQuotedRegex = copyStaticDemoToScratch();
    writeFileSync(
      path.join(classicAwaitQuotedRegex, 'demo/yusuf/classic.js'),
      "async function load() { return `${await /[\"']/.test(text)}`; } import('https://example.com/x.js');\n",
    );
    rewriteScratchFile(classicAwaitQuotedRegex, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(classicAwaitQuotedRegex)).toThrow(/external runtime target https:\/\/example\.com\/x\.js/);

    const generatorYieldQuotedRegex = copyStaticDemoToScratch();
    writeFileSync(
      path.join(generatorYieldQuotedRegex, 'demo/yusuf/classic.js'),
      "function* generate() { return `${yield /[\"']/.test(text)}`; } import('https://example.com/x.js');\n",
    );
    rewriteScratchFile(generatorYieldQuotedRegex, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(generatorYieldQuotedRegex)).toThrow(/external runtime target https:\/\/example\.com\/x\.js/);

    const isolatedArrowScope = copyStaticDemoToScratch();
    writeFileSync(
      path.join(isolatedArrowScope, 'demo/yusuf/classic.js'),
      "function outer() { const text = `${async () => /import('missing')/.test(text)}`; var await = 4; var ratio = await / 2; import('https://example.com/after.js'); }\n",
    );
    rewriteScratchFile(isolatedArrowScope, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(isolatedArrowScope)).toThrow(/external runtime target https:\/\/example\.com\/after\.js/);
  });

  it('detects computed and private method headers for async and generator scopes in scratch copies', () => {
    const asyncPrivate = copyStaticDemoToScratch();
    writeFileSync(
      path.join(asyncPrivate, 'demo/yusuf/classic.js'),
      "class Loader { async #load() { return await /[\"']/.test(text); } } import('https://example.com/private.js');\n",
    );
    rewriteScratchFile(asyncPrivate, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(asyncPrivate)).toThrow(/external runtime target https:\/\/example\.com\/private\.js/);

    const computedAsync = copyStaticDemoToScratch();
    writeFileSync(
      path.join(computedAsync, 'demo/yusuf/classic.js'),
      "class Loader { async [names[0]]() { return await /[\"']/.test(text); } } import('https://example.com/computed.js');\n",
    );
    rewriteScratchFile(computedAsync, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(computedAsync)).toThrow(/external runtime target https:\/\/example\.com\/computed\.js/);

    const computedGenerator = copyStaticDemoToScratch();
    writeFileSync(
      path.join(computedGenerator, 'demo/yusuf/classic.js'),
      "class Loader { *[key]() { yield /[\"']/.test(text); } } import('https://example.com/generator.js');\n",
    );
    rewriteScratchFile(computedGenerator, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(computedGenerator)).toThrow(/external runtime target https:\/\/example\.com\/generator\.js/);

    const computedAsyncRegex = copyStaticDemoToScratch();
    writeFileSync(
      path.join(computedAsyncRegex, 'demo/yusuf/classic.js'),
      "class Loader { async [names[0]]() { return await /import('missing')/.test(text); } }\n",
    );
    rewriteScratchFile(computedAsyncRegex, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(computedAsyncRegex)).not.toThrow();

    const privateGeneratorRegex = copyStaticDemoToScratch();
    writeFileSync(
      path.join(privateGeneratorRegex, 'demo/yusuf/classic.js'),
      "class Loader { *#load() { yield /import('missing')/.test(text); } }\n",
    );
    rewriteScratchFile(privateGeneratorRegex, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(privateGeneratorRegex)).not.toThrow();

    const staticAsyncGeneratorRegex = copyStaticDemoToScratch();
    writeFileSync(
      path.join(staticAsyncGeneratorRegex, 'demo/yusuf/classic.js'),
      "class Loader { static async *[key]() { yield await /import('missing')/.test(text); } }\n",
    );
    rewriteScratchFile(staticAsyncGeneratorRegex, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(staticAsyncGeneratorRegex)).not.toThrow();
  });

  it('resets enclosing async and generator scope for sync computed and line-terminated methods in scratch copies', () => {
    const computedSyncInAsync = copyStaticDemoToScratch();
    writeFileSync(
      path.join(computedSyncInAsync, 'demo/yusuf/classic.js'),
      "async function outer() { const api = { [name]() { var await = 4; var ratio = await / 2; import('https://example.com/computed-sync.js'); } }; }\n",
    );
    rewriteScratchFile(computedSyncInAsync, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(computedSyncInAsync)).toThrow(/external runtime target https:\/\/example\.com\/computed-sync\.js/);

    const computedSyncInGenerator = copyStaticDemoToScratch();
    writeFileSync(
      path.join(computedSyncInGenerator, 'demo/yusuf/classic.js'),
      "function* outer() { const api = { [name]() { var yield = 4; var ratio = yield / 2; import('https://example.com/computed-generator-sync.js'); } }; }\n",
    );
    rewriteScratchFile(computedSyncInGenerator, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(computedSyncInGenerator)).toThrow(/external runtime target https:\/\/example\.com\/computed-generator-sync\.js/);

    const lineTerminatedAsyncField = copyStaticDemoToScratch();
    writeFileSync(
      path.join(lineTerminatedAsyncField, 'demo/yusuf/classic.js'),
      "class Loader {\n  async\n  load() {\n    var await = 4;\n    var ratio = await / 2;\n    import('https://example.com/line-terminated.js');\n  }\n}\n",
    );
    rewriteScratchFile(lineTerminatedAsyncField, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(lineTerminatedAsyncField)).toThrow(/external runtime target https:\/\/example\.com\/line-terminated\.js/);
  });

  it('rejects module syntax in a classic script resource in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    writeFileSync(path.join(scratch, 'demo/yusuf/classic.js'), "import './scene.js';\n");
    rewriteScratchFile(scratch, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(scratch)).toThrow(/static import is not supported in classic script demo\/yusuf\/classic\.js/);
  });

  it('rejects an export declaration in a classic script resource in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    writeFileSync(path.join(scratch, 'demo/yusuf/classic.js'), 'export const value = 1;\n');
    rewriteScratchFile(scratch, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(() => validateDelivery(scratch)).toThrow(/export is not supported in classic script demo\/yusuf\/classic\.js/);
  });

  it('keeps a local classic script resource out of the module graph in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    const classic = path.join(scratch, 'demo/yusuf/classic.js');
    writeFileSync(classic, 'window.classicLoaded = true;\n');
    rewriteScratchFile(scratch, 'index.html', (html) => html.replace('</body>', '    <script src="./classic.js"></script>\n  </body>'));
    expect(validateDelivery(scratch).has(classic)).toBe(true);
  });

  it('fails delivery when the page module script loses its module type', () => {
    const scratch = copyStaticDemoToScratch();
    rewriteScratchFile(scratch, 'index.html', (html) => html.replace('<script type="module" src="./main.js"></script>', '<script src="./main.js"></script>'));
    expect(() => validateDelivery(scratch)).toThrow(/import map must precede the module script/);
  });

  it('rejects remote CSS @import targets in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    rewriteScratchFile(scratch, 'styles.css', (css) => `@import "https://example.com/theme.css";\n${css}`);
    expect(() => validateDelivery(scratch)).toThrow(/external runtime target https:\/\/example\.com\/theme\.css in CSS import/);
  });

  it('rejects remote CSS url targets in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    rewriteScratchFile(scratch, 'styles.css', (css) => `${css}\nbody { background-image: url("https://example.com/background.png"); }\n`);
    expect(() => validateDelivery(scratch)).toThrow(/external runtime target https:\/\/example\.com\/background\.png in CSS url/);
  });

  it('rejects remote srcset and inline style URL targets in scratch copies', () => {
    const srcset = copyStaticDemoToScratch();
    rewriteScratchFile(srcset, 'index.html', (html) => html.replace('</body>', '    <img srcset="https://example.com/candidate.png 1x" alt="">\n  </body>'));
    expect(() => validateDelivery(srcset)).toThrow(/external runtime target https:\/\/example\.com\/candidate\.png in srcset/);

    const inlineStyle = copyStaticDemoToScratch();
    rewriteScratchFile(inlineStyle, 'index.html', (html) => html.replace('</body>', '    <div style="background-image: url(https://example.com/inline.png)"></div>\n  </body>'));
    expect(() => validateDelivery(inlineStyle)).toThrow(/external runtime target https:\/\/example\.com\/inline\.png in CSS url/);

    const styleBlock = copyStaticDemoToScratch();
    rewriteScratchFile(styleBlock, 'index.html', (html) => html.replace('</head>', '    <style>body { background-image: url(https://example.com/block.png); }</style>\n  </head>'));
    expect(() => validateDelivery(styleBlock)).toThrow(/external runtime target https:\/\/example\.com\/block\.png in CSS url/);
  });

  it('accepts inline data-URI srcset candidates without splitting embedded commas in scratch copies', () => {
    const scratch = copyStaticDemoToScratch();
    rewriteScratchFile(scratch, 'index.html', (html) => html.replace('</body>', '    <img srcset="data:image/png;base64,iVBORw0KGgo= 1x" alt="">\n  </body>'));
    expect(() => validateDelivery(scratch)).not.toThrow();
  });

  it('continues srcset validation after a data-URI candidate in scratch copies', () => {
    const remote = copyStaticDemoToScratch();
    rewriteScratchFile(remote, 'index.html', (html) => html.replace('</body>', '    <img srcset="data:image/png;base64,iVBORw0KGgo= 1x, https://example.com/after.png 2x" alt="">\n  </body>'));
    expect(() => validateDelivery(remote)).toThrow(/external runtime target https:\/\/example\.com\/after\.png in srcset/);

    const localImage = copyStaticDemoToScratch();
    writeFileSync(path.join(localImage, 'demo/yusuf/candidate.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    rewriteScratchFile(localImage, 'index.html', (html) => html.replace('</body>', '    <img srcset="data:image/png;base64,iVBORw0KGgo= 1x, ./candidate.png 2x" alt="">\n  </body>'));
    expect(() => validateDelivery(localImage)).toThrow(/page loads image file directly: demo\/yusuf\/candidate\.png/);
  });

  it('keeps commas inside local srcset URLs in scratch copies', () => {
    const scratch = copyStaticDemoToScratch();
    writeFileSync(path.join(scratch, 'demo/yusuf/candidate,name.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    rewriteScratchFile(scratch, 'index.html', (html) => html.replace('</body>', '    <img srcset="./candidate,name.png 1x" alt="">\n  </body>'));
    expect(() => validateDelivery(scratch)).toThrow(/page loads image file directly: demo\/yusuf\/candidate,name\.png/);

    const missing = copyStaticDemoToScratch();
    rewriteScratchFile(missing, 'index.html', (html) => html.replace('</body>', '    <img srcset="./missing,name.png 1x" alt="">\n  </body>'));
    expect(() => validateDelivery(missing)).toThrow(/srcset \.\/missing,name\.png is missing: demo\/yusuf\/missing,name\.png/);
  });

  it('keeps commas inside parenthesized srcset descriptors in scratch copies', () => {
    const directImage = copyStaticDemoToScratch();
    writeFileSync(path.join(directImage, 'demo/yusuf/candidate.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    rewriteScratchFile(directImage, 'index.html', (html) => html.replace('</body>', '    <img srcset="./candidate.png (future, descriptor) 1x" alt="">\n  </body>'));
    expect(() => validateDelivery(directImage)).toThrow(/page loads image file directly: demo\/yusuf\/candidate\.png/);

    const remoteAfter = copyStaticDemoToScratch();
    writeFileSync(path.join(remoteAfter, 'demo/yusuf/candidate.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    rewriteScratchFile(remoteAfter, 'index.html', (html) => html.replace('</body>', '    <img srcset="./candidate.png (future, descriptor) 1x, https://example.com/after.png 2x" alt="">\n  </body>'));
    expect(() => validateDelivery(remoteAfter)).toThrow(/external runtime target https:\/\/example\.com\/after\.png in srcset/);
  });

  it('rejects an unresolved bare module specifier in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    rewriteScratchFile(scratch, 'main.js', (source) => `${source}\nimport 'unmapped-package';\n`);
    expect(() => validateDelivery(scratch)).toThrow(/unresolved module specifier unmapped-package in demo\/yusuf\/main\.js/);
  });

  it('rejects missing and incomplete import maps in scratch copies', () => {
    const removed = copyStaticDemoToScratch();
    rewriteScratchFile(removed, 'index.html', (html) => html.replace(/<script\b[^>]*\btype\s*=\s*"importmap"[^>]*>[\s\S]*?<\/script>\s*/i, ''));
    expect(() => validateDelivery(removed)).toThrow(/import map must map three to the vendored Three\.js module/);

    const noImports = copyStaticDemoToScratch();
    rewriteScratchFile(noImports, 'index.html', (html) => rewriteImportMap(html, (map) => {
      delete map.imports;
    }));
    expect(() => validateDelivery(noImports)).toThrow(/import map has no imports object/);

    const missingAddons = copyStaticDemoToScratch();
    rewriteScratchFile(missingAddons, 'index.html', (html) => rewriteImportMap(html, (map) => {
      delete map.imports['three/addons/'];
    }));
    expect(() => validateDelivery(missingAddons)).toThrow(/import map must map three\/addons\/ to the vendored Three\.js addons/);
  });

  it('rejects an invalid import-map order in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    rewriteScratchFile(scratch, 'index.html', (html) => html
      .replace('<script type="module" src="./main.js"></script>', '')
      .replace('<script type="importmap">', '<script type="module" src="./main.js"></script>\n    <script type="importmap">'));
    expect(() => validateDelivery(scratch)).toThrow(/import map must precede the module script/);
  });

  it('rejects a referenced image file in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    writeFileSync(path.join(scratch, 'demo/yusuf/referenced.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    rewriteScratchFile(scratch, 'index.html', (html) => html.replace('</body>', '    <img src="./referenced.png" alt="">\n  </body>'));
    expect(() => validateDelivery(scratch)).toThrow(/page loads image file directly: demo\/yusuf\/referenced\.png/);

    const srcsetImage = copyStaticDemoToScratch();
    writeFileSync(path.join(srcsetImage, 'demo/yusuf/candidate.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    rewriteScratchFile(srcsetImage, 'index.html', (html) => html.replace('</body>', '    <img srcset="./candidate.png 1x" alt="">\n  </body>'));
    expect(() => validateDelivery(srcsetImage)).toThrow(/page loads image file directly: demo\/yusuf\/candidate\.png/);
  });

  it('rejects a model whose required extension is not configured', () => {
    const scratchPath = writeScratchGlb('unconfigured-extension.glb', encodeGlb({
      asset: { version: '2.0' },
      extensionsRequired: ['KHR_draco_mesh_compression'],
    }, Buffer.alloc(0)));
    const json = validateGlb(readFileSync(scratchPath));
    expect(() => validateModelExtensions(json)).toThrow(/unconfigured required extension/);
    expect(() => validateModelExtensions({ extensionsRequired: ['KHR_unlisted_extension'] })).toThrow(/unconfigured required extension/);
  });

  it('accepts configured external-decoder extension loaders in scratch copies', () => {
    for (const extension of EXTENSION_VIEWER_FIXTURES.keys()) {
      const { scratch } = createExtensionScratch(extension);
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).not.toThrow();
    }
  });

  it('accepts Meshopt decoder imports that follow another import from the same module in scratch copies', () => {
    const earlierImports = [
      "import * as MeshoptModule from 'three/addons/libs/meshopt_decoder.module.js';",
      "import MeshoptModule from 'three/addons/libs/meshopt_decoder.module.js';",
      "import 'three/addons/libs/meshopt_decoder.module.js'",
    ];
    for (const extension of ['KHR_meshopt_compression', 'EXT_meshopt_compression']) {
      for (const earlierImport of earlierImports) {
        const { scratch, config } = createExtensionScratch(extension);
        rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(
          `${config.importLine}\n`,
          () => `${earlierImport}\n${config.importLine}\n`,
        ));
        expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).not.toThrow();
      }
    }
  });

  it('rejects Meshopt imports with no named decoder binding in scratch copies', () => {
    for (const extension of ['KHR_meshopt_compression', 'EXT_meshopt_compression']) {
      const { scratch, config } = createExtensionScratch(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(
        `${config.importLine}\n`,
        "import * as MeshoptModule from 'three/addons/libs/meshopt_decoder.module.js';\n",
      ));
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not import MeshoptDecoder from vendored loader module ${config.module}`,
      );
    }
  });

  it('rejects external-decoder extensions whose loader module is not imported in scratch copies', () => {
    for (const extension of EXTENSION_VIEWER_FIXTURES.keys()) {
      const { scratch, config } = createExtensionScratch(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`${config.importLine}\n`, () => `// ${config.importLine}\n`));
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not import vendored loader module ${config.module}`,
      );
    }
  });

  it('rejects external-decoder extensions whose loader setter appears only in comments in scratch copies', () => {
    for (const extension of EXTENSION_VIEWER_FIXTURES.keys()) {
      const { scratch, config } = createExtensionScratch(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.setterLine}`, () => `    // ${config.setterLine}`));
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not call ${loader.setter}`,
      );
    }
  });

  it('rejects external-decoder loaders whose constructor appears only in comments in scratch copies', () => {
    for (const extension of ['KHR_draco_mesh_compression', 'KHR_texture_basisu']) {
      const { scratch, config } = createExtensionScratch(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.constructorLine}`, () => `    // ${config.constructorLine}`));
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not construct ${loader.loaderClass}`,
      );
    }
  });

  it('rejects external-decoder loaders whose decoder path is missing in scratch copies', () => {
    for (const extension of ['KHR_draco_mesh_compression', 'KHR_texture_basisu']) {
      const { scratch, config } = createExtensionScratch(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.pathLine}`, () => `    // ${config.pathLine}`));
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not set ${loader.pathSetter} to ./vendor/three/${loader.decoderDir}/`,
      );
    }
  });

  it('rejects decoder paths outside the vendored decoder directory in scratch copies', () => {
    const replacements = new Map([
      ['KHR_draco_mesh_compression', "    dracoLoader.setDecoderPath('./vendor/three/examples/jsm/libs/other/');"],
      ['KHR_texture_basisu', "    ktx2Loader.setTranscoderPath('./vendor/three/examples/jsm/libs/other/');"],
    ]);
    for (const [extension, replacement] of replacements) {
      const { scratch, config } = createExtensionScratch(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.pathLine}`, () => replacement));
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not set ${loader.pathSetter} to ./vendor/three/${loader.decoderDir}/`,
      );
    }
  });

  it('rejects missing declared decoder and transcoder assets in scratch copies', () => {
    for (const extension of ['KHR_draco_mesh_compression', 'KHR_texture_basisu']) {
      const config = EXTENSION_VIEWER_FIXTURES.get(extension);
      for (const relative of config.files) {
        const { scratch } = createExtensionScratch(extension);
        rmSync(path.join(scratch, 'demo/yusuf/vendor/three', relative));
        expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
          `model requires local decoder asset ${path.posix.basename(relative)}`,
        );
      }
    }
  });

  it('rejects a missing vendored Meshopt decoder module file in scratch copies', () => {
    for (const extension of ['KHR_meshopt_compression', 'EXT_meshopt_compression']) {
      const { scratch, config } = createExtensionScratch(extension);
      rmSync(path.join(scratch, 'demo/yusuf/vendor/three', config.module));
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `is missing: demo/yusuf/vendor/three/${config.module}`,
      );
    }
  });

  it('rejects extension configuration that appears only in comments or strings in a scratch copy', () => {
    const scratch = copyStaticDemoToScratch();
    const config = writeExtensionAssets(scratch, 'KHR_draco_mesh_compression');
    rewriteScratchFile(scratch, 'viewer.js', (source) => [
      config.importLine,
      `// ${config.constructorLine}`,
      `const decoy = ${JSON.stringify(`new DRACOLoader(); ${config.pathLine} ${config.setterLine}`)};`,
      source,
    ].join('\n'));
    expect(() => validateModelExtensions({ extensionsRequired: ['KHR_draco_mesh_compression'] }, scratch)).toThrow(
      'model requires an unconfigured required extension KHR_draco_mesh_compression: viewer.js does not construct DRACOLoader',
    );
  });

  it('rejects extension loaders whose decoder or transcoder path is set on an unrelated object in scratch copies', () => {
    for (const extension of ['KHR_draco_mesh_compression', 'KHR_texture_basisu']) {
      const { scratch, config } = createExtensionScratch(extension);
      const pathLine = `unrelatedLoader${config.pathLine.slice(config.pathLine.indexOf('.'))}`;
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.pathLine}`, () => `    ${pathLine}`));
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not set ${loader.pathSetter} to ./vendor/three/${loader.decoderDir}/`,
      );
    }
  });

  it('rejects extension loaders whose model-loader setter is called with no argument in scratch copies', () => {
    const replacements = new Map([
      ['KHR_draco_mesh_compression', 'loader.setDRACOLoader();'],
      ['KHR_texture_basisu', 'loader.setKTX2Loader();'],
      ['KHR_meshopt_compression', 'loader.setMeshoptDecoder();'],
      ['EXT_meshopt_compression', 'loader.setMeshoptDecoder();'],
    ]);
    for (const [extension, replacement] of replacements) {
      const { scratch, config } = createExtensionScratch(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.setterLine}`, () => `    ${replacement}`));
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      const detail = loader.loaderClass === undefined
        ? `viewer.js does not pass imported decoder MeshoptDecoder to ${loader.setter} on the model loader`
        : `viewer.js does not call ${loader.setter} on the model loader with constructed ${loader.loaderClass}`;
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: ${detail}`,
      );
    }
  });

  it('rejects extension loaders whose model-loader setter is given the wrong identifier in scratch copies', () => {
    const replacements = new Map([
      ['KHR_draco_mesh_compression', 'loader.setDRACOLoader(otherLoader);'],
      ['KHR_texture_basisu', 'loader.setKTX2Loader(otherLoader);'],
      ['KHR_meshopt_compression', 'loader.setMeshoptDecoder(OtherDecoder);'],
      ['EXT_meshopt_compression', 'loader.setMeshoptDecoder(OtherDecoder);'],
    ]);
    for (const [extension, replacement] of replacements) {
      const { scratch, config } = createExtensionScratch(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.setterLine}`, () => `    ${replacement}`));
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      const detail = loader.loaderClass === undefined
        ? `viewer.js does not pass imported decoder MeshoptDecoder to ${loader.setter} on the model loader`
        : `viewer.js does not call ${loader.setter} on the model loader with constructed ${loader.loaderClass}`;
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: ${detail}`,
      );
    }
  });

  it('rejects extension loaders whose model-loader setter is called on an unrelated object in scratch copies', () => {
    for (const extension of ['KHR_draco_mesh_compression', 'KHR_texture_basisu']) {
      const { scratch, config } = createExtensionScratch(extension);
      const setterLine = `unrelatedLoader${config.setterLine.slice(config.setterLine.indexOf('.'))}`;
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.setterLine}`, () => `    ${setterLine}`));
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not call ${loader.setter} on the model loader with constructed ${loader.loaderClass}`,
      );
    }
  });

  it('rejects extension loaders whose constructed result is never bound in scratch copies', () => {
    for (const extension of ['KHR_draco_mesh_compression', 'KHR_texture_basisu']) {
      const { scratch, config } = createExtensionScratch(extension);
      const loader = MODEL_EXTENSION_LOADERS.get(extension);
      rewriteScratchFile(scratch, 'viewer.js', (source) => source.replace(`    ${config.constructorLine}`, () => `    new ${loader.loaderClass}();`));
      expect(() => validateModelExtensions({ extensionsRequired: [extension] }, scratch)).toThrow(
        `model requires an unconfigured required extension ${extension}: viewer.js does not bind constructed ${loader.loaderClass}`,
      );
    }
  });
});

describe('Yusuf demo vendored Three.js', () => {
  it('pins three@0.187.0 with recorded registry metadata and exact vendored digests', async () => {
    expect(THREE_PIN.version).toBe('0.187.0');
    expect(THREE_PIN.integrity).toBe('sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==');
    expect(THREE_PIN.shasum).toBe('face29ee2de9bcc31a1b573a76f224e35e0b2894');
    const directory = validateVendor();
    const three = await import(pathToFileURL(path.join(directory, 'build/three.module.js')).href);
    expect(three.REVISION).toBe('187');
  });

  it('rejects a scratch copy with an altered vendor file', () => {
    const scratch = copyStaticDemoToScratch();
    const target = path.join(scratch, 'demo/yusuf/vendor/three/build/three.core.js');
    writeFileSync(target, Buffer.concat([readFileSync(target), Buffer.from(' ')]));
    expect(() => validateVendor(scratch)).toThrow(/digest mismatch/);
  });

  it('rejects scratch copies with missing or extra vendor files', () => {
    const missing = copyStaticDemoToScratch();
    rmSync(path.join(missing, 'demo/yusuf/vendor/three/LICENSE'));
    expect(() => validateVendor(missing)).toThrow(/file set mismatch/);
    const extra = copyStaticDemoToScratch();
    writeFileSync(path.join(extra, 'demo/yusuf/vendor/three/extra.js'), '');
    expect(() => validateVendor(extra)).toThrow(/file set mismatch/);
  });
});

describe('Yusuf demo page text and accessibility', () => {
  it('ships the exact title, accessible name, loading line, and failure sentences', () => {
    const html = readFileSync(path.join(DEMO_DIR, 'index.html'), 'utf8');
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe('Janissary');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Rotating 3D rendering of a Janissary soldier"');
    expect(html).toContain('aria-describedby="controls-description"');
    expect(html).toContain('id="controls-description"');
    expect(html).toContain('Drag or use the arrow keys to turn and tilt the view.');
    const loading = 'Loading 3D viewer…';
    const webgl = 'This demo requires WebGL, which is unavailable in this browser.';
    const load = 'This demo could not load its 3D viewer.';
    expect(html.split(loading).length - 1).toBe(1);
    expect(html).not.toContain('Loading 3D viewer...');
    expect(html.split(webgl).length - 1).toBe(1);
    expect(html.split(load).length - 1).toBe(2);
    const statusMatch = /<div\b[^>]*\bid\s*=\s*["']status["'][^>]*>([^<]*)<\/div>/i.exec(html);
    expect(statusMatch).not.toBeNull();
    expect(htmlAttribute(statusMatch[0], 'data-webgl-failure')).toBe(webgl);
    expect(htmlAttribute(statusMatch[0], 'data-load-failure')).toBe(load);
    expect(statusMatch[1]).toBe(loading);
    const noscriptContent = [...html.matchAll(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi)].map((match) => match[1]);
    expect(noscriptContent).toHaveLength(2);
    expect(noscriptContent[0]).toMatch(/#status\s*\{[^}]*display\s*:\s*none/i);
    const fallbackMatch = /<p\b[^>]*\bclass\s*=\s*["']status["'][^>]*>([\s\S]*?)<\/p>/i.exec(noscriptContent[1]);
    expect(fallbackMatch?.[1]).toBe(load);
    const statusSource = readFileSync(path.join(DEMO_DIR, 'status.js'), 'utf8');
    expect(statusSource).toContain('slot.dataset.webglFailure');
    expect(statusSource).toContain('slot.dataset.loadFailure');
    expect(statusSource).toContain('isInputEnabled');
    expect(statusSource).toContain('onInputEnabledChange');
    for (const literal of [loading, webgl, load]) expect(statusSource).not.toContain(literal);
    for (const tag of ['button', 'a', 'input', 'select', 'textarea', 'form']) {
      expect(html).not.toMatch(new RegExp(String.raw`<${tag}\b`, 'i'));
    }
    expect(html).not.toMatch(/\btabindex\s*=/i);
  });

  it('exposes the status slot as a polite, atomic live region', () => {
    const html = readFileSync(path.join(DEMO_DIR, 'index.html'), 'utf8');
    const statusTag = /<[a-z][^>]*\bid\s*=\s*["']status["'][^>]*>/i.exec(html)?.[0];
    expect(statusTag).toBeDefined();
    expect(htmlAttribute(statusTag, 'role')).toBe('status');
    expect(htmlAttribute(statusTag, 'aria-live')).toBe('polite');
    expect(htmlAttribute(statusTag, 'aria-atomic')).toBe('true');
  });
});

describe('Yusuf demo vignette', () => {
  function cssRule(source, selector) {
    const match = new RegExp(String.raw`(?:^|\n)${selector}\s*\{([^}]*)\}`).exec(source);
    expect(match).not.toBeNull();
    return match[1];
  }

  function declaration(rule, property) {
    const match = new RegExp(String.raw`(?:^|\n)\s*${property}\s*:\s*([^;]+);`).exec(rule);
    expect(match).not.toBeNull();
    return match[1].trim();
  }

  it('keeps the vignette clear of the figure while preserving the backdrop and layer order', () => {
    const css = readFileSync(path.join(DEMO_DIR, 'styles.css'), 'utf8');
    const body = cssRule(css, 'body');
    const canvas = cssRule(css, 'canvas');
    const after = cssRule(css, 'body::after');
    const status = cssRule(css, String.raw`\.status`);
    expect(declaration(body, 'background')).toBe('radial-gradient(ellipse at 50% 46%, #2a2a2a 0%, #171717 46%, #070707 100%)');
    expect(declaration(canvas, 'z-index')).toBe('1');
    expect(declaration(status, 'z-index')).toBe('3');
    expect(declaration(after, 'position')).toBe('fixed');
    expect(declaration(after, 'inset')).toBe('0');
    expect(declaration(after, 'z-index')).toBe('2');
    expect(declaration(after, 'pointer-events')).toBe('none');
    const gradient = declaration(after, 'background');
    expect(gradient).toBe('radial-gradient(ellipse at 50% 48%, transparent 65%, rgba(0, 0, 0, 0.24) 82%, rgba(0, 0, 0, 0.68) 100%)');
    const stops = gradient
      .replace(/^radial-gradient\(/, '')
      .replace(/\)$/, '')
      .split(/,(?![^(]*\))/)
      .slice(1)
      .map((stop) => {
        const match = /^\s*(.+?)\s+(\d+(?:\.\d+)?)%$/.exec(stop);
        expect(match).not.toBeNull();
        const color = match[1];
        const alpha = color === 'transparent' ? 0 : Number(/^rgba\(0, 0, 0, ([0-9.]+)\)$/.exec(color)[1]);
        return { alpha, offset: Number(match[2]) / 100 };
      });
    function alphaAt(fraction) {
      if (fraction <= stops[0].offset) return stops[0].alpha;
      for (let index = 1; index < stops.length; index += 1) {
        if (fraction <= stops[index].offset) {
          const previous = stops[index - 1];
          const next = stops[index];
          return previous.alpha + ((next.alpha - previous.alpha) * (fraction - previous.offset)) / (next.offset - previous.offset);
        }
      }
      return stops.at(-1).alpha;
    }
    expect(alphaAt(0.58)).toBe(0);
    expect(alphaAt(0.82)).toBeCloseTo(0.24, 10);
    expect(alphaAt(0.9)).toBeGreaterThan(0.24);
    expect(alphaAt(1)).toBeCloseTo(0.68, 10);
  });
});

const PAGE_MODULE_STUB_THREE = `
export const state = {
  events: [],
  targets: [],
  scenes: [],
  renderers: [],
  lights: [],
  meshes: [],
  cylinderGeometries: [],
  planeGeometries: [],
  canvasTextures: [],
  physicalMaterials: [],
  basicMaterials: [],
};

function vector3() {
  return {
    x: 0,
    y: 0,
    z: 0,
    set(x, y, z) {
      this.x = x;
      this.y = y;
      this.z = z;
    },
  };
}

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  applyMatrix4() {
    return this;
  }
}

export class Quaternion {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.w = 1;
  }
  copy(quaternion) {
    this.x = quaternion.x;
    this.y = quaternion.y;
    this.z = quaternion.z;
    this.w = quaternion.w;
    return this;
  }
  invert() {
    this.x = -this.x;
    this.y = -this.y;
    this.z = -this.z;
    return this;
  }
  multiply() {
    return this;
  }
  setFromAxisAngle() {
    return this;
  }
}

export class Box3 {
  constructor() {
    this.min = { x: Infinity, y: Infinity, z: Infinity };
    this.max = { x: -Infinity, y: -Infinity, z: -Infinity };
  }
  copy(box) {
    this.min = { x: box.min.x, y: box.min.y, z: box.min.z };
    this.max = { x: box.max.x, y: box.max.y, z: box.max.z };
    return this;
  }
  union(box) {
    this.min.x = Math.min(this.min.x, box.min.x);
    this.min.y = Math.min(this.min.y, box.min.y);
    this.min.z = Math.min(this.min.z, box.min.z);
    this.max.x = Math.max(this.max.x, box.max.x);
    this.max.y = Math.max(this.max.y, box.max.y);
    this.max.z = Math.max(this.max.z, box.max.z);
    return this;
  }
  applyMatrix4() {
    return this;
  }
  isEmpty() {
    return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z;
  }
}

export const SRGBColorSpace = 'srgb';
export const NeutralToneMapping = 'neutral';
export const PCFShadowMap = 'pcf';
export const LoopRepeat = 'repeat';

export class CanvasTexture {
  constructor(canvas) {
    this.canvas = canvas;
    this.disposed = 0;
    state.canvasTextures.push(this);
  }
  dispose() {
    this.disposed += 1;
    state.events.push('dispose:canvas-texture');
  }
}

export class CylinderGeometry {
  constructor(...args) {
    this.args = args;
    this.disposed = 0;
    state.cylinderGeometries.push(this);
  }
  dispose() {
    this.disposed += 1;
    state.events.push('dispose:cylinder-geometry');
  }
}

export class PlaneGeometry {
  constructor(...args) {
    this.args = args;
    this.disposed = 0;
    state.planeGeometries.push(this);
  }
  dispose() {
    this.disposed += 1;
    state.events.push('dispose:plane-geometry');
  }
}

export class MeshPhysicalMaterial {
  constructor(options) {
    this.options = options;
    this.disposed = 0;
    state.physicalMaterials.push(this);
  }
  dispose() {
    this.disposed += 1;
    state.events.push('dispose:physical-material');
  }
}

export class MeshBasicMaterial {
  constructor(options) {
    this.options = options;
    this.map = options.map;
    this.disposed = 0;
    state.basicMaterials.push(this);
  }
  dispose() {
    this.disposed += 1;
    state.events.push('dispose:basic-material');
  }
}

export class Mesh {
  constructor(geometry, material) {
    this.geometry = geometry;
    this.material = material;
    this.position = vector3();
    this.rotation = vector3();
    this.renderOrder = 0;
    this.castShadow = false;
    this.receiveShadow = false;
    state.meshes.push(this);
  }
}

export class DirectionalLight {
  constructor(color, intensity) {
    this.color = color;
    this.intensity = intensity;
    this.position = vector3();
    this.target = { position: vector3() };
    this.castShadow = false;
    this.shadow = {
      mapSize: { set() {} },
      camera: {},
      bias: 0,
      normalBias: 0,
      radius: 0,
      disposed: 0,
      dispose() {
        this.disposed += 1;
        state.events.push('dispose:shadow');
      },
    };
    state.lights.push(this);
  }
}

export class Group {
  constructor() {
    this.children = [];
    this.rotation = vector3();
  }
  add(...objects) {
    this.children.push(...objects);
  }
}

export class Scene {
  constructor() {
    this.children = [];
    this._environment = null;
    this.environmentIntensity = 1;
    this.background = 'unset';
    state.scenes.push(this);
  }
  get environment() {
    return this._environment;
  }
  set environment(value) {
    this._environment = value;
    state.events.push('environment:set:' + (value === null ? 'null' : String(value.id)));
  }
  add(...objects) {
    state.events.push('scene:add:' + objects.length);
    this.children.push(...objects);
  }
  remove(...objects) {
    state.events.push('scene:remove:' + objects.length);
    this.children = this.children.filter((child) => !objects.includes(child));
  }
}

export class PerspectiveCamera {
  constructor(fov, aspect, near, far) {
    this.fov = fov;
    this.aspect = aspect;
    this.near = near;
    this.far = far;
    this.position = vector3();
    this.lookAtCalls = [];
  }
  lookAt(x, y, z) {
    this.lookAtCalls.push([x, y, z]);
  }
  updateProjectionMatrix() {}
}

export class WebGLRenderer {
  constructor(options) {
    this.options = options;
    this.shadowMap = { enabled: false, type: null };
    this.outputColorSpace = null;
    this.toneMapping = null;
    this.toneMappingExposure = 1;
    this.clearColor = null;
    this.animationLoops = [];
    this.renderCalls = 0;
    this.disposed = 0;
    state.renderers.push(this);
    state.events.push('renderer:create');
  }
  setPixelRatio(ratio) {
    this.pixelRatio = ratio;
  }
  setSize(width, height, updateStyle) {
    this.size = [width, height, updateStyle];
  }
  setClearColor(color, alpha) {
    this.clearColor = [color, alpha];
  }
  setAnimationLoop(loop) {
    this.animationLoops.push(loop);
    state.events.push('loop:' + (loop === null ? 'null' : 'frame'));
  }
  render(scene, camera) {
    this.renderCalls += 1;
    state.events.push('render');
  }
  dispose() {
    this.disposed += 1;
    state.events.push('renderer:dispose');
  }
}

export class PMREMGenerator {
  constructor(renderer) {
    this.renderer = renderer;
    this.disposed = 0;
    state.events.push('pmrem:create');
  }
  fromScene(room, sigma) {
    const id = state.targets.length + 1;
    const target = {
      id,
      room,
      sigma,
      disposed: 0,
      texture: {
        id,
        isRenderTargetTexture: true,
        renderTargetDisposed: 0,
      },
    };
    target.dispose = () => {
      target.disposed += 1;
      target.texture.renderTargetDisposed += 1;
      state.events.push('environment:dispose:' + target.id);
    };
    state.targets.push(target);
    state.events.push('environment:create:' + target.id);
    return target;
  }
  dispose() {
    this.disposed += 1;
    state.events.push('pmrem:dispose');
  }
}

export class AnimationMixer {
  constructor(model) {
    this.model = model;
    this.actions = [];
    this.times = [];
    this.stopped = 0;
  }
  clipAction(clip) {
    const action = {
      clip,
      loop: null,
      repetitions: null,
      played: 0,
      setLoop(loop, repetitions) {
        this.loop = loop;
        this.repetitions = repetitions;
      },
      play() {
        this.played += 1;
      },
    };
    this.actions.push(action);
    return action;
  }
  setTime(time) {
    this.times.push(time);
  }
  stopAllAction() {
    this.stopped += 1;
  }
}

export class Timer {
  constructor() {
    this.connected = null;
    this.disposed = 0;
  }
  connect(target) {
    this.connected = target;
  }
  update() {}
  getDelta() {
    return 1;
  }
  dispose() {
    this.disposed += 1;
  }
}
`;

const PAGE_MODULE_STUB_ROOM = `
export const state = { rooms: [] };
export class RoomEnvironment {
  constructor() {
    this.disposed = 0;
    state.rooms.push(this);
  }
  dispose() {
    this.disposed += 1;
  }
}
`;

function createPageModuleScratch() {
  mkdirSync('temp', { recursive: true });
  if (fixture === undefined) fixture = mkdtempSync(path.resolve('temp/demo-yusuf-'));
  const directory = mkdtempSync(path.join(fixture, 'page-modules-'));
  const threePath = path.join(directory, 'stub-three.js');
  const roomPath = path.join(directory, 'stub-room.js');
  writeFileSync(threePath, PAGE_MODULE_STUB_THREE);
  writeFileSync(roomPath, PAGE_MODULE_STUB_ROOM);
  const fileNames = readdirSync(DEMO_DIR).filter((name) => name.endsWith('.js'));
  for (const fileName of fileNames) {
    const source = readFileSync(path.join(DEMO_DIR, fileName), 'utf8')
      .replaceAll("from 'three'", "from './stub-three.js'")
      .replaceAll("from 'three/addons/environments/RoomEnvironment.js'", "from './stub-room.js'");
    writeFileSync(path.join(directory, fileName), source);
  }
  return {
    threePath,
    roomPath,
    studioPath: path.join(directory, 'studio.js'),
    scenePath: path.join(directory, 'scene.js'),
  };
}

async function loadPageModules() {
  const scratch = createPageModuleScratch();
  const three = await import(pathToFileURL(scratch.threePath).href);
  const room = await import(pathToFileURL(scratch.roomPath).href);
  const studio = await import(pathToFileURL(scratch.studioPath).href);
  const scene = await import(pathToFileURL(scratch.scenePath).href);
  return { three, room, studio, scene };
}

function installPageDomStubs() {
  const hadDocument = Object.hasOwn(globalThis, 'document');
  const previousDocument = globalThis.document;
  const hadWindow = Object.hasOwn(globalThis, 'window');
  const previousWindow = globalThis.window;
  let lossCalls = 0;

  function createCanvas() {
    return {
      width: 0,
      height: 0,
      getContext(kind) {
        if (kind === 'webgl2') {
          return {
            getExtension(name) {
              if (name !== 'WEBGL_lose_context') return null;
              return {
                loseContext() {
                  lossCalls += 1;
                },
              };
            },
          };
        }
        if (kind === '2d') {
          return {
            fillStyle: '',
            fillRect() {},
            createRadialGradient() {
              return { addColorStop() {} };
            },
          };
        }
        return null;
      },
    };
  }

  Object.defineProperties(globalThis, {
    document: {
      value: {
        createElement(tag) {
          if (tag !== 'canvas') throw new Error('unexpected element ' + tag);
          return createCanvas();
        },
      },
      configurable: true,
      writable: true,
    },
    window: {
      value: {
        devicePixelRatio: 1,
        innerWidth: 1280,
        innerHeight: 720,
      },
      configurable: true,
      writable: true,
    },
  });
  return {
    lossCalls() {
      return lossCalls;
    },
    restore() {
      if (hadDocument) Object.defineProperty(globalThis, 'document', { value: previousDocument, configurable: true, writable: true });
      else Reflect.deleteProperty(globalThis, 'document');
      if (hadWindow) Object.defineProperty(globalThis, 'window', { value: previousWindow, configurable: true, writable: true });
      else Reflect.deleteProperty(globalThis, 'window');
    },
  };
}

function createSceneTestHarness(modules) {
  const listeners = new Map();
  const status = {
    webglUnavailable: 0,
    contextLost: 0,
    running: 0,
    loadFailed: 0,
    showWebglUnavailable() {
      status.webglUnavailable += 1;
    },
    showContextLost() {
      status.contextLost += 1;
    },
    showRunning() {
      status.running += 1;
    },
    showLoadFailure() {
      status.loadFailed += 1;
    },
  };
  const canvas = {
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
  };
  const handle = modules.scene.createScene({ canvas, status });
  const renderer = modules.three.state.renderers.at(-1);
  const scene = modules.three.state.scenes.at(-1);
  return { handle, listeners, status, renderer, scene };
}

function createSceneModelFixture({ withHead = false } = {}) {
  const geometry = {
    boundingBox: {
      min: { x: -0.6, y: 0, z: -0.3 },
      max: { x: 0.6, y: 2.5, z: 0.4 },
    },
  };
  const mesh = { isMesh: true, castShadow: false, receiveShadow: false, geometry };
  const node = { isMesh: false };
  node.traverse = (callback) => callback(node);
  const closeups = ['Yusuf_CloseupFace', 'Yusuf_CloseupHand', 'Yusuf_CloseupBanner'].map((name) => {
    const child = { isMesh: true, geometry };
    const closeup = { name, isMesh: false, children: [child] };
    closeup.traverse = (callback) => {
      callback(closeup);
      callback(child);
    };
    return closeup;
  });
  const headQuaternion = {
    x: 0,
    y: 0,
    z: 0,
    w: 1,
    copyCalls: 0,
    copy(source) {
      headQuaternion.copyCalls += 1;
      headQuaternion.x = source.x;
      headQuaternion.y = source.y;
      headQuaternion.z = source.z;
      headQuaternion.w = source.w;
      return headQuaternion;
    },
  };
  const head = withHead
    ? {
        name: 'head',
        isMesh: false,
        parent: null,
        quaternion: headQuaternion,
        updateWorldMatrix() {},
        getWorldQuaternion(quaternion) {
          quaternion.x = 0;
          quaternion.y = 0;
          quaternion.z = 0;
          quaternion.w = 1;
          return quaternion;
        },
      }
    : null;
  const scene = {
    traverse(callback) {
      callback(node);
      callback(mesh);
      for (const closeup of closeups) closeup.traverse(callback);
      if (head !== null) callback(head);
    },
    getObjectByName(name) {
      if (head !== null && name === head.name) return head;
      return closeups.find((closeup) => closeup.name === name) ?? null;
    },
  };
  if (head !== null) {
    scene.getWorldQuaternion = (quaternion) => {
      quaternion.x = 0;
      quaternion.y = 0;
      quaternion.z = 0;
      quaternion.w = 1;
      return quaternion;
    };
  }
  return {
    mesh,
    head,
    gltf: { scene, animations: [] },
  };
}

describe('Yusuf demo studio environment lifecycle', () => {
  it('refreshes the studio environment and disposes each replaced target without duplicating studio children', async () => {
    const dom = installPageDomStubs();
    try {
      const modules = await loadPageModules();
      const { three, room, studio } = modules;
      const renderer = new three.WebGLRenderer({});
      const scene = new three.Scene();
      const handle = studio.createStudio(renderer, scene);
      expect(typeof handle.refreshEnvironment).toBe('function');
      expect(typeof handle.dispose).toBe('function');
      expect(three.state.targets).toHaveLength(1);
      expect(scene.environment).toBe(three.state.targets[0].texture);
      expect(scene.environmentIntensity).toBe(0.3);
      expect(scene.children).toHaveLength(10);
      expect(three.state.lights).toHaveLength(4);
      expect(room.state.rooms).toHaveLength(1);
      expect(room.state.rooms[0].disposed).toBe(1);
      expect(three.state.events.filter((entry) => entry === 'scene:add:10')).toHaveLength(1);

      three.state.events.length = 0;
      handle.refreshEnvironment();
      expect(three.state.targets).toHaveLength(2);
      expect(three.state.targets[0].disposed).toBe(1);
      expect(three.state.targets[0].texture.renderTargetDisposed).toBe(1);
      expect(scene.environment).toBe(three.state.targets[1].texture);
      expect(scene.environmentIntensity).toBe(0.3);
      expect(scene.children).toHaveLength(10);
      expect(three.state.lights).toHaveLength(4);
      expect(room.state.rooms).toHaveLength(2);
      expect(room.state.rooms[1].disposed).toBe(1);
      expect(three.state.events).toEqual([
        'environment:set:null',
        'environment:dispose:1',
        'pmrem:create',
        'environment:create:2',
        'pmrem:dispose',
        'environment:set:2',
      ]);

      three.state.events.length = 0;
      handle.refreshEnvironment();
      expect(three.state.targets).toHaveLength(3);
      expect(three.state.targets[0].disposed).toBe(1);
      expect(three.state.targets[1].disposed).toBe(1);
      expect(scene.environment).toBe(three.state.targets[2].texture);
      expect(scene.children).toHaveLength(10);
      expect(three.state.events).toEqual([
        'environment:set:null',
        'environment:dispose:2',
        'pmrem:create',
        'environment:create:3',
        'pmrem:dispose',
        'environment:set:3',
      ]);

      three.state.events.length = 0;
      handle.dispose();
      expect(scene.environment).toBeNull();
      expect(scene.children).toHaveLength(0);
      expect(three.state.targets[2].disposed).toBe(1);
      expect(three.state.cylinderGeometries[0].disposed).toBe(1);
      expect(three.state.physicalMaterials[0].disposed).toBe(1);
      expect(three.state.planeGeometries[0].disposed).toBe(1);
      expect(three.state.canvasTextures[0].disposed).toBe(1);
      expect(three.state.basicMaterials[0].disposed).toBe(1);
      expect(three.state.lights.every((light) => light.shadow.disposed === 1)).toBe(true);
    } finally {
      dom.restore();
    }
  });

  it('refreshes the studio environment before restarting the loop after context restoration', async () => {
    const dom = installPageDomStubs();
    try {
      const modules = await loadPageModules();
      const { three } = modules;
      const harness = createSceneTestHarness(modules);
      expect(dom.lossCalls()).toBe(1);
      expect(three.state.targets).toHaveLength(1);
      expect(harness.scene.environment).toBe(three.state.targets[0].texture);
      expect(harness.scene.children).toHaveLength(10);
      expect(harness.renderer.animationLoops).toHaveLength(0);

      const model = createSceneModelFixture();
      harness.handle.setModel(model.gltf);
      expect(model.mesh.castShadow).toBe(true);
      expect(model.mesh.receiveShadow).toBe(true);
      expect(harness.scene.children).toHaveLength(11);
      expect(harness.renderer.animationLoops).toHaveLength(1);
      harness.renderer.animationLoops.at(-1)(1000);
      expect(harness.status.running).toBe(1);
      expect(harness.renderer.renderCalls).toBe(1);

      let defaultPrevented = 0;
      harness.listeners.get('webglcontextlost')({
        preventDefault() {
          defaultPrevented += 1;
        },
      });
      expect(defaultPrevented).toBe(1);
      expect(harness.status.contextLost).toBe(1);
      expect(harness.renderer.animationLoops.at(-1)).toBeNull();

      three.state.events.length = 0;
      harness.listeners.get('webglcontextrestored')();
      expect(three.state.targets).toHaveLength(2);
      expect(three.state.targets[0].disposed).toBe(1);
      expect(harness.scene.environment).toBe(three.state.targets[1].texture);
      expect(harness.scene.children).toHaveLength(11);
      expect(harness.renderer.animationLoops.at(-1)).toBeTypeOf('function');
      expect(three.state.events).toEqual([
        'environment:set:null',
        'environment:dispose:1',
        'pmrem:create',
        'environment:create:2',
        'pmrem:dispose',
        'environment:set:2',
        'loop:frame',
      ]);

      harness.renderer.animationLoops.at(-1)(2000);
      expect(harness.handle.getMotion().getElapsed()).toBe(0);
      expect(harness.status.running).toBe(2);
      expect(harness.renderer.renderCalls).toBe(2);
      harness.renderer.animationLoops.at(-1)(3000);
      expect(harness.handle.getMotion().getElapsed()).toBe(1);
      expect(harness.handle.getMotion().getAngle()).toBe(18);
      expect(harness.status.running).toBe(2);

      harness.listeners.get('webglcontextlost')({ preventDefault() {} });
      expect(harness.status.contextLost).toBe(2);
      three.state.events.length = 0;
      harness.listeners.get('webglcontextrestored')();
      expect(three.state.targets).toHaveLength(3);
      expect(three.state.targets[0].disposed).toBe(1);
      expect(three.state.targets[1].disposed).toBe(1);
      expect(harness.scene.environment).toBe(three.state.targets[2].texture);
      expect(harness.scene.children).toHaveLength(11);
      expect(three.state.events.filter((entry) => entry.startsWith('scene:add') || entry.startsWith('scene:remove'))).toEqual([]);

      harness.handle.dispose();
      expect(harness.scene.environment).toBeNull();
      expect(harness.scene.children).toHaveLength(1);
      expect(three.state.targets[2].disposed).toBe(1);
      expect(harness.renderer.disposed).toBe(1);
      expect(harness.renderer.animationLoops.at(-1)).toBeNull();
    } finally {
      dom.restore();
    }
  });

  it('refreshes the studio environment when a context is restored before the model loads', async () => {
    const dom = installPageDomStubs();
    try {
      const modules = await loadPageModules();
      const { three } = modules;
      const harness = createSceneTestHarness(modules);
      expect(three.state.targets).toHaveLength(1);
      expect(harness.renderer.animationLoops).toHaveLength(0);

      three.state.events.length = 0;
      harness.listeners.get('webglcontextrestored')();
      expect(three.state.targets).toHaveLength(2);
      expect(three.state.targets[0].disposed).toBe(1);
      expect(harness.scene.environment).toBe(three.state.targets[1].texture);
      expect(harness.scene.children).toHaveLength(10);
      expect(harness.renderer.animationLoops).toHaveLength(0);

      const model = createSceneModelFixture();
      harness.handle.setModel(model.gltf);
      expect(harness.scene.children).toHaveLength(11);
      expect(harness.renderer.animationLoops).toHaveLength(1);
      harness.renderer.animationLoops.at(-1)(1000);
      expect(harness.renderer.renderCalls).toBe(1);
      expect(harness.status.running).toBe(1);
      expect(harness.scene.environment).toBe(three.state.targets[1].texture);

      harness.handle.dispose();
      expect(three.state.targets[1].disposed).toBe(1);
      expect(harness.scene.children).toHaveLength(1);
      expect(harness.renderer.disposed).toBe(1);
    } finally {
      dom.restore();
    }
  });
});

function sceneCameraSnapshot(camera) {
  return {
    lookAt: [...camera.lookAtCalls.at(-1)],
    near: camera.near,
    far: camera.far,
    position: [camera.position.x, camera.position.y, camera.position.z],
  };
}

function displayedYaw(motion) {
  return ((motion.getAngle() + 25) % 360 + 360) % 360;
}

describe('Yusuf demo capture state application', () => {
  it('maps area, explicit angle, wrapped angle, and default requests to the displayed yaw', async () => {
    const dom = installPageDomStubs();
    try {
      const modules = await loadPageModules();
      const cases = [
        ['?area=front', 0],
        ['?area=profile', 90],
        ['?area=rear', 180],
        ['?area=closeup-face', 0],
        ['?area=closeup-hand', 0],
        ['?area=closeup-banner', 0],
        ['?angle=40.5', 40.5],
        ['?angle=-90', -90],
        ['?angle=405', 405],
        ['?time=0', 25],
      ];
      for (const [search, expectedYaw] of cases) {
        const request = parseCapture(search);
        expect(request).not.toBeNull();
        const harness = createSceneTestHarness(modules);
        const model = createSceneModelFixture();
        harness.handle.setModel(model.gltf, request);
        const motion = harness.handle.getMotion();
        const expected = ((expectedYaw % 360) + 360) % 360;
        expect(displayedYaw(motion)).toBeCloseTo(expected, 10);
        harness.handle.dispose();
      }
    } finally {
      dom.restore();
    }
  });

  it('applies the selected area framing for every accepted area', async () => {
    const dom = installPageDomStubs();
    try {
      const modules = await loadPageModules();
      for (const area of ['front', 'profile', 'rear', 'closeup-face', 'closeup-hand', 'closeup-banner']) {
        const request = parseCapture(`?area=${area}`);
        expect(request).not.toBeNull();
        const harness = createSceneTestHarness(modules);
        const model = createSceneModelFixture();
        harness.handle.setModel(model.gltf, request);
        const rig = harness.handle.getCameraRig();
        const captured = sceneCameraSnapshot(rig.camera);
        rig.setArea('full');
        const full = sceneCameraSnapshot(rig.camera);
        rig.setArea(area);
        const selected = sceneCameraSnapshot(rig.camera);
        expect(captured).toEqual(selected);
        if (area.startsWith('closeup-')) expect(captured).not.toEqual(full);
        else expect(captured).toEqual(full);
        harness.handle.dispose();
      }
    } finally {
      dom.restore();
    }
  });

  it('applies phase, pause, capture suppression, close-up framing, and head override', async () => {
    const dom = installPageDomStubs();
    try {
      const modules = await loadPageModules();
      const request = parseCapture('?area=closeup-hand&time=4.5&head=30');
      expect(request).not.toBeNull();
      const harness = createSceneTestHarness(modules);
      const model = createSceneModelFixture({ withHead: true });
      const motion = harness.handle.setModel(model.gltf, request);
      expect(motion.getAngle()).toBe(335);
      expect(motion.isPaused()).toBe(true);
      expect(motion.getAnimationPhase()).toBe(4.5);
      const rig = harness.handle.getCameraRig();
      const captured = sceneCameraSnapshot(rig.camera);
      rig.setArea('full');
      expect(captured).not.toEqual(sceneCameraSnapshot(rig.camera));
      rig.setArea('closeup-hand');
      expect(captured).toEqual(sceneCameraSnapshot(rig.camera));
      expect(model.head.quaternion.copyCalls).toBe(0);
      motion.resume();
      const frame = harness.renderer.animationLoops.at(-1);
      frame(0);
      expect(model.head.quaternion.copyCalls).toBe(1);
      frame(1000);
      expect(motion.getElapsed()).toBe(1);
      expect(motion.getAngle()).toBe(335);
      expect(motion.getAnimationPhase()).toBe(4.5);
      expect(motion.isPaused()).toBe(false);
      harness.handle.dispose();
    } finally {
      dom.restore();
    }
  });

  it('leaves default motion, framing, and head state untouched for an invalid request', async () => {
    const dom = installPageDomStubs();
    try {
      const modules = await loadPageModules();
      const request = parseCapture('?area=side&head=30');
      expect(request).toBeNull();
      const harness = createSceneTestHarness(modules);
      const model = createSceneModelFixture({ withHead: true });
      const motion = harness.handle.setModel(model.gltf, request);
      expect(motion.getAngle()).toBe(0);
      expect(motion.isPaused()).toBe(false);
      expect(motion.getAnimationPhase()).toBe(0);
      const rig = harness.handle.getCameraRig();
      const captured = sceneCameraSnapshot(rig.camera);
      rig.setArea('full');
      expect(captured).toEqual(sceneCameraSnapshot(rig.camera));
      const frame = harness.renderer.animationLoops.at(-1);
      frame(0);
      expect(model.head.quaternion.copyCalls).toBe(0);
      frame(1000);
      expect(motion.getElapsed()).toBe(1);
      expect(motion.getAngle()).toBe(18);
      expect(motion.getAnimationPhase()).toBe(1);
      expect(motion.isPaused()).toBe(false);
      expect(model.head.quaternion.copyCalls).toBe(0);
      harness.handle.dispose();
    } finally {
      dom.restore();
    }
  });
});

const MOTION_STUB_THREE = `
export const LoopRepeat = 'repeat';

export const state = {
  timers: [],
  mixers: [],
};

export class Timer {
  constructor() {
    this.connected = null;
    this.disposed = 0;
    this.lastTimestamp = null;
    this.delta = 0;
    this.updates = [];
    state.timers.push(this);
  }
  connect(target) {
    this.connected = target;
  }
  update(timestamp) {
    this.updates.push(timestamp);
    this.delta = 0;
    if (this.connected !== null && this.connected.hidden === true) {
      this.lastTimestamp = timestamp;
      return;
    }
    if (this.lastTimestamp !== null) this.delta = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
  }
  getDelta() {
    return this.delta;
  }
  dispose() {
    this.disposed += 1;
  }
}

export class AnimationMixer {
  constructor(model) {
    this.model = model;
    this.actions = [];
    this.times = [];
    this.stopped = 0;
    state.mixers.push(this);
  }
  clipAction(clip) {
    const action = {
      clip,
      loop: null,
      repetitions: null,
      played: 0,
      setLoop(loop, repetitions) {
        this.loop = loop;
        this.repetitions = repetitions;
      },
      play() {
        this.played += 1;
      },
    };
    this.actions.push(action);
    return action;
  }
  setTime(time) {
    this.times.push(time);
  }
  stopAllAction() {
    this.stopped += 1;
  }
}
`;

function createMotionScratch() {
  mkdirSync('temp', { recursive: true });
  if (fixture === undefined) fixture = mkdtempSync(path.resolve('temp/demo-yusuf-'));
  const directory = mkdtempSync(path.join(fixture, 'motion-'));
  const stubPath = path.join(directory, 'stub-three.js');
  const motionPath = path.join(directory, 'motion.js');
  writeFileSync(stubPath, MOTION_STUB_THREE);
  const source = readFileSync(path.join(DEMO_DIR, 'motion.js'), 'utf8')
    .replaceAll("from 'three'", "from './stub-three.js'");
  writeFileSync(motionPath, source);
  return { stubPath, motionPath };
}

async function loadMotionModules() {
  const scratch = createMotionScratch();
  const three = await import(pathToFileURL(scratch.stubPath).href);
  const motion = await import(pathToFileURL(scratch.motionPath).href);
  return { three, motion };
}

function installMotionDocument() {
  const hadDocument = Object.hasOwn(globalThis, 'document');
  const previousDocument = globalThis.document;
  const document = { hidden: false };
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true, writable: true });
  return {
    document,
    restore() {
      if (hadDocument) {
        Object.defineProperty(globalThis, 'document', { value: previousDocument, configurable: true, writable: true });
      } else {
        Reflect.deleteProperty(globalThis, 'document');
      }
    },
  };
}

function createMotionHarness(three, motion, { withHead = false, clips = [{ name: 'Yusuf_Idle' }] } = {}) {
  const head = withHead ? { name: 'head' } : null;
  const model = {
    getObjectByName(name) {
      return head !== null && name === head.name ? head : null;
    },
  };
  const turntable = { rotation: { y: 0 } };
  const handle = motion.createMotion({ model, clips, turntable });
  return {
    handle,
    turntable,
    head,
    timer: three.state.timers.at(-1),
    mixer: three.state.mixers.at(-1),
  };
}

function expectMotionAngle(handle, turntable, degrees) {
  expect(handle.getAngle()).toBeCloseTo(degrees, 10);
  expect((turntable.rotation.y * 180) / Math.PI).toBeCloseTo(degrees, 10);
}

describe('Yusuf demo motion timing', () => {
  it('sets elapsed zero at rest on the first frame and then turns eighteen degrees per second', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const clips = [{ name: 'Yusuf_Idle' }];
      const { handle, timer, mixer, turntable } = createMotionHarness(three, motion, { clips });
      expect(timer.connected).toBe(dom.document);
      expect(handle.getHeadBone()).toBeNull();
      expect(handle.getElapsed()).toBe(0);
      expect(handle.getAngle()).toBe(0);
      expect(handle.getAnimationPhase()).toBe(0);
      expect(handle.isPaused()).toBe(false);
      expect(mixer.times).toEqual([]);
      expect(mixer.actions).toHaveLength(1);
      expect(mixer.actions[0].clip).toBe(clips[0]);
      expect(mixer.actions[0].loop).toBe(three.LoopRepeat);
      expect(mixer.actions[0].repetitions).toBe(Infinity);
      expect(mixer.actions[0].played).toBe(1);

      handle.update(0);
      expect(timer.updates).toEqual([0]);
      expect(handle.getElapsed()).toBe(0);
      expect(handle.getAngle()).toBe(0);
      expect(turntable.rotation.y).toBe(0);
      expect(handle.getAnimationPhase()).toBe(0);
      expect(mixer.times).toEqual([0]);

      handle.update(1000);
      expect(handle.getElapsed()).toBe(1);
      expectMotionAngle(handle, turntable, 18);
      expect(handle.getAnimationPhase()).toBe(1);
      expect(mixer.times).toEqual([0, 1]);

      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expectMotionAngle(handle, turntable, 54);
      expect(handle.getAnimationPhase()).toBe(3);
      expect(mixer.times).toEqual([0, 1, 3]);
    } finally {
      dom.restore();
    }
  });

  it('stops the turn on takeover and resumes after exactly three seconds through a one-and-a-half-second smoothstep ramp', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, mixer, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);
      expect(handle.getElapsed()).toBe(1);
      expect(handle.getAnimationPhase()).toBe(1);
      expectMotionAngle(handle, turntable, 18);

      handle.beginTakeover();
      handle.update(2000);
      expect(handle.getElapsed()).toBe(2);
      expect(handle.getAnimationPhase()).toBe(2);
      expectMotionAngle(handle, turntable, 18);

      handle.endTakeover();
      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 18);

      handle.update(4500);
      expect(handle.getElapsed()).toBe(4.5);
      expect(handle.getAnimationPhase()).toBe(4.5);
      expectMotionAngle(handle, turntable, 18);

      handle.update(5000);
      expect(handle.getElapsed()).toBe(5);
      expect(handle.getAnimationPhase()).toBe(5);
      expectMotionAngle(handle, turntable, 18);

      handle.update(5500);
      expect(handle.getElapsed()).toBe(5.5);
      expect(handle.getAnimationPhase()).toBe(5.5);
      expectMotionAngle(handle, turntable, 18 + 5 / 6);
      const firstRamp = handle.getAngle() - 18;

      handle.update(6000);
      expect(handle.getElapsed()).toBe(6);
      expect(handle.getAnimationPhase()).toBe(6);
      expectMotionAngle(handle, turntable, 18 + 16 / 3);
      const secondRamp = handle.getAngle() - (18 + 5 / 6);

      handle.update(6500);
      expect(handle.getElapsed()).toBe(6.5);
      expect(handle.getAnimationPhase()).toBe(6.5);
      expectMotionAngle(handle, turntable, 18 + 13.5);
      const thirdRamp = handle.getAngle() - (18 + 16 / 3);
      expect(firstRamp).toBeCloseTo(5 / 6, 10);
      expect(secondRamp).toBeCloseTo(4.5, 10);
      expect(thirdRamp).toBeCloseTo(49 / 6, 10);
      expect(secondRamp).toBeGreaterThan(firstRamp);
      expect(thirdRamp).toBeGreaterThan(secondRamp);

      handle.update(7000);
      expect(handle.getElapsed()).toBe(7);
      expect(handle.getAnimationPhase()).toBe(7);
      expectMotionAngle(handle, turntable, 31.5 + 9);

      handle.update(8000);
      expect(handle.getElapsed()).toBe(8);
      expect(handle.getAnimationPhase()).toBe(8);
      expectMotionAngle(handle, turntable, 58.5);
      expect(mixer.times.at(-1)).toBe(8);
    } finally {
      dom.restore();
    }
  });

  it('cancels a pending resume when a fresh takeover begins during the wait', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);
      handle.beginTakeover();
      handle.update(2000);
      expectMotionAngle(handle, turntable, 18);
      handle.endTakeover();
      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 18);

      handle.beginTakeover();
      handle.update(4000);
      handle.update(5000);
      handle.update(6000);
      expect(handle.getElapsed()).toBe(6);
      expect(handle.getAnimationPhase()).toBe(6);
      expectMotionAngle(handle, turntable, 18);

      handle.endTakeover();
      handle.update(7000);
      handle.update(8000);
      handle.update(9000);
      expect(handle.getElapsed()).toBe(9);
      expect(handle.getAnimationPhase()).toBe(9);
      expectMotionAngle(handle, turntable, 18);

      handle.update(9500);
      expect(handle.getElapsed()).toBe(9.5);
      expect(handle.getAnimationPhase()).toBe(9.5);
      expectMotionAngle(handle, turntable, 18 + 5 / 6);
    } finally {
      dom.restore();
    }
  });

  it('keeps elapsed, wait, and ramp state across hidden time and skips the gap', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, mixer, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);
      handle.beginTakeover();
      handle.update(2000);
      handle.endTakeover();
      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 18);

      dom.document.hidden = true;
      handle.update(9000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 18);
      expect(mixer.times.at(-1)).toBe(3);

      dom.document.hidden = false;
      handle.update(10_000);
      expect(handle.getElapsed()).toBe(4);
      expect(handle.getAnimationPhase()).toBe(4);
      expectMotionAngle(handle, turntable, 18);

      handle.update(11_000);
      expect(handle.getElapsed()).toBe(5);
      expect(handle.getAnimationPhase()).toBe(5);
      expectMotionAngle(handle, turntable, 18);

      handle.update(11_500);
      expect(handle.getElapsed()).toBe(5.5);
      expect(handle.getAnimationPhase()).toBe(5.5);
      expectMotionAngle(handle, turntable, 18 + 5 / 6);

      dom.document.hidden = true;
      handle.update(16_500);
      expect(handle.getElapsed()).toBe(5.5);
      expect(handle.getAnimationPhase()).toBe(5.5);
      expectMotionAngle(handle, turntable, 18 + 5 / 6);

      dom.document.hidden = false;
      handle.update(17_000);
      expect(handle.getElapsed()).toBe(6);
      expect(handle.getAnimationPhase()).toBe(6);
      expectMotionAngle(handle, turntable, 18 + 16 / 3);

      handle.update(17_500);
      expect(handle.getElapsed()).toBe(6.5);
      expect(handle.getAnimationPhase()).toBe(6.5);
      expectMotionAngle(handle, turntable, 18 + 13.5);

      handle.update(18_000);
      expect(handle.getElapsed()).toBe(7);
      expect(handle.getAnimationPhase()).toBe(7);
      expectMotionAngle(handle, turntable, 31.5 + 9);
    } finally {
      dom.restore();
    }
  });

  it('skips the timestamp gap after suspendClock without advancing elapsed, wait, or ramp', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, mixer, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);
      handle.beginTakeover();
      handle.update(2000);
      handle.endTakeover();
      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 18);

      handle.suspendClock();
      handle.update(9000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 18);
      expect(mixer.times.at(-1)).toBe(3);

      handle.update(10_000);
      expect(handle.getElapsed()).toBe(4);
      expect(handle.getAnimationPhase()).toBe(4);
      expectMotionAngle(handle, turntable, 18);

      handle.update(11_000);
      expect(handle.getElapsed()).toBe(5);
      expect(handle.getAnimationPhase()).toBe(5);
      expectMotionAngle(handle, turntable, 18);

      handle.update(11_500);
      expect(handle.getElapsed()).toBe(5.5);
      expect(handle.getAnimationPhase()).toBe(5.5);
      expectMotionAngle(handle, turntable, 18 + 5 / 6);

      handle.suspendClock();
      handle.update(17_500);
      expect(handle.getElapsed()).toBe(5.5);
      expect(handle.getAnimationPhase()).toBe(5.5);
      expectMotionAngle(handle, turntable, 18 + 5 / 6);
      expect(mixer.times.at(-1)).toBe(5.5);

      handle.update(18_000);
      expect(handle.getElapsed()).toBe(6);
      expect(handle.getAnimationPhase()).toBe(6);
      expectMotionAngle(handle, turntable, 18 + 16 / 3);

      handle.update(18_500);
      expect(handle.getElapsed()).toBe(6.5);
      expect(handle.getAnimationPhase()).toBe(6.5);
      expectMotionAngle(handle, turntable, 18 + 13.5);

      handle.update(19_000);
      expect(handle.getElapsed()).toBe(7);
      expect(handle.getAnimationPhase()).toBe(7);
      expectMotionAngle(handle, turntable, 31.5 + 9);
    } finally {
      dom.restore();
    }
  });

  it('holds automatic turning for a disabled gate and resumes after three seconds through the smoothstep ramp', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);
      handle.setGateHeld(true);
      handle.setGateHeld(true);
      handle.update(2000);
      expect(handle.getElapsed()).toBe(2);
      expect(handle.getAnimationPhase()).toBe(2);
      expectMotionAngle(handle, turntable, 18);

      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 18);

      handle.setGateHeld(false);
      handle.update(4000);
      handle.update(5000);
      handle.update(6000);
      expect(handle.getElapsed()).toBe(6);
      expect(handle.getAnimationPhase()).toBe(6);
      expectMotionAngle(handle, turntable, 18);

      handle.update(6500);
      expect(handle.getElapsed()).toBe(6.5);
      expect(handle.getAnimationPhase()).toBe(6.5);
      expectMotionAngle(handle, turntable, 18 + 5 / 6);

      handle.update(7000);
      expect(handle.getElapsed()).toBe(7);
      expect(handle.getAnimationPhase()).toBe(7);
      expectMotionAngle(handle, turntable, 18 + 16 / 3);

      handle.update(7500);
      expect(handle.getElapsed()).toBe(7.5);
      expect(handle.getAnimationPhase()).toBe(7.5);
      expectMotionAngle(handle, turntable, 18 + 13.5);

      handle.update(8000);
      expect(handle.getElapsed()).toBe(8);
      expect(handle.getAnimationPhase()).toBe(8);
      expectMotionAngle(handle, turntable, 31.5 + 9);
    } finally {
      dom.restore();
    }
  });

  it('waits for a released gate before resuming after a takeover ended while held', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);
      handle.beginTakeover();
      handle.update(2000);
      handle.setGateHeld(true);
      handle.endTakeover();
      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 18);

      handle.update(4000);
      expect(handle.getElapsed()).toBe(4);
      expect(handle.getAnimationPhase()).toBe(4);
      expectMotionAngle(handle, turntable, 18);

      handle.setGateHeld(false);
      handle.update(5000);
      handle.update(6000);
      handle.update(7000);
      expect(handle.getElapsed()).toBe(7);
      expect(handle.getAnimationPhase()).toBe(7);
      expectMotionAngle(handle, turntable, 18);

      handle.update(7500);
      expect(handle.getElapsed()).toBe(7.5);
      expect(handle.getAnimationPhase()).toBe(7.5);
      expectMotionAngle(handle, turntable, 18 + 5 / 6);

      handle.update(8000);
      expect(handle.getElapsed()).toBe(8);
      expect(handle.getAnimationPhase()).toBe(8);
      expectMotionAngle(handle, turntable, 18 + 16 / 3);

      handle.update(8500);
      expect(handle.getElapsed()).toBe(8.5);
      expect(handle.getAnimationPhase()).toBe(8.5);
      expectMotionAngle(handle, turntable, 18 + 13.5);

      handle.update(9000);
      expect(handle.getElapsed()).toBe(9);
      expect(handle.getAnimationPhase()).toBe(9);
      expectMotionAngle(handle, turntable, 31.5 + 9);
    } finally {
      dom.restore();
    }
  });

  it('pauses automatic turning without resetting elapsed or phase and resumes immediately', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, mixer, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);
      expect(handle.getElapsed()).toBe(1);
      expect(handle.isPaused()).toBe(false);
      expectMotionAngle(handle, turntable, 18);

      handle.pause();
      expect(handle.isPaused()).toBe(true);
      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expect(mixer.times.at(-1)).toBe(3);
      expectMotionAngle(handle, turntable, 18);

      handle.resume();
      expect(handle.isPaused()).toBe(false);
      handle.update(4000);
      expect(handle.getElapsed()).toBe(4);
      expect(handle.getAnimationPhase()).toBe(4);
      expect(mixer.times.at(-1)).toBe(4);
      expectMotionAngle(handle, turntable, 36);
    } finally {
      dom.restore();
    }
  });

  it('normalizes finite angle and animation phase setpoints and ignores non-finite values without disturbing other state', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, mixer, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);

      expect(handle.setAngle(405)).toBe(45);
      expectMotionAngle(handle, turntable, 45);
      expect(handle.getElapsed()).toBe(1);
      expect(handle.getAnimationPhase()).toBe(1);

      expect(handle.setAngle(-90)).toBe(270);
      expectMotionAngle(handle, turntable, 270);
      const setAngleTimes = mixer.times.length;
      for (const value of [NaN, Infinity, -Infinity]) {
        expect(handle.setAngle(value)).toBe(270);
      }
      expectMotionAngle(handle, turntable, 270);
      expect(mixer.times).toHaveLength(setAngleTimes);
      expect(handle.getElapsed()).toBe(1);
      expect(handle.getAnimationPhase()).toBe(1);

      handle.update(2000);
      expect(handle.getElapsed()).toBe(2);
      expect(handle.getAnimationPhase()).toBe(2);
      expectMotionAngle(handle, turntable, 288);

      expect(handle.setAnimationPhase(41.5)).toBe(1.5);
      expect(handle.getAnimationPhase()).toBe(1.5);
      expect(mixer.times.at(-1)).toBe(1.5);
      expect(handle.getElapsed()).toBe(2);
      expectMotionAngle(handle, turntable, 288);

      expect(handle.setAnimationPhase(-1)).toBe(19);
      expect(handle.getAnimationPhase()).toBe(19);
      expect(mixer.times.at(-1)).toBe(19);

      expect(handle.setAnimationPhase(0)).toBe(0);
      expect(handle.getAnimationPhase()).toBe(0);
      expect(mixer.times.at(-1)).toBe(0);
      const setPhaseTimes = mixer.times.length;
      for (const value of [NaN, Infinity, -Infinity]) {
        expect(handle.setAnimationPhase(value)).toBe(0);
      }
      expect(mixer.times).toHaveLength(setPhaseTimes);

      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(0);
      expect(mixer.times.at(-1)).toBe(0);
      expectMotionAngle(handle, turntable, 306);
    } finally {
      dom.restore();
    }
  });

  it('suppresses automatic turning during capture while elapsed advances and visitor turning still works', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const { handle, mixer, turntable } = createMotionHarness(three, motion);
      handle.update(0);
      handle.update(1000);
      handle.setCaptureSuppression(true);
      expect(handle.isPaused()).toBe(false);

      handle.update(2000);
      expect(handle.getElapsed()).toBe(2);
      expect(handle.getAnimationPhase()).toBe(2);
      expect(mixer.times.at(-1)).toBe(2);
      expectMotionAngle(handle, turntable, 18);

      expect(handle.turnBy(12)).toBe(30);
      expectMotionAngle(handle, turntable, 30);
      expect(handle.getElapsed()).toBe(2);
      expect(handle.getAnimationPhase()).toBe(2);

      handle.update(3000);
      expect(handle.getElapsed()).toBe(3);
      expect(handle.getAnimationPhase()).toBe(3);
      expectMotionAngle(handle, turntable, 30);

      handle.setCaptureSuppression(false);
      handle.update(4000);
      expect(handle.getElapsed()).toBe(4);
      expect(handle.getAnimationPhase()).toBe(4);
      expectMotionAngle(handle, turntable, 48);
    } finally {
      dom.restore();
    }
  });

  it('initializes looping clip actions and disposes the timer and all mixer actions', async () => {
    const dom = installMotionDocument();
    try {
      const { three, motion } = await loadMotionModules();
      const clips = [{ name: 'Yusuf_Idle' }, { name: 'Banner_Ripple' }];
      const { handle, timer, mixer, turntable, head } = createMotionHarness(three, motion, { withHead: true, clips });
      expect(timer.connected).toBe(dom.document);
      expect(handle.getHeadBone()).toBe(head);
      expect(mixer.actions).toHaveLength(2);
      for (const [index, action] of mixer.actions.entries()) {
        expect(action.clip).toBe(clips[index]);
        expect(action.loop).toBe(three.LoopRepeat);
        expect(action.repetitions).toBe(Infinity);
        expect(action.played).toBe(1);
      }
      handle.update(0);
      handle.update(1000);
      expect(handle.getElapsed()).toBe(1);
      expectMotionAngle(handle, turntable, 18);
      expect(timer.disposed).toBe(0);
      expect(mixer.stopped).toBe(0);

      handle.dispose();
      expect(timer.disposed).toBe(1);
      expect(mixer.stopped).toBe(1);
    } finally {
      dom.restore();
    }
  });
});

function createCameraRigScratch() {
  mkdirSync('temp', { recursive: true });
  if (fixture === undefined) fixture = mkdtempSync(path.resolve('temp/demo-yusuf-'));
  const directory = mkdtempSync(path.join(fixture, 'camera-rig-'));
  const threeModule = path.join(DEMO_DIR, 'vendor/three/build/three.module.js');
  const relative = path.relative(directory, threeModule).split(path.sep).join('/');
  const specifier = relative.startsWith('.') ? relative : `./${relative}`;
  writeFileSync(path.join(directory, 'three.js'), `export * from ${JSON.stringify(specifier)};\n`);
  for (const fileName of ['camera.js', 'framing.js', 'capture.js']) {
    const source = readFileSync(path.join(DEMO_DIR, fileName), 'utf8')
      .replaceAll("from 'three'", "from './three.js'");
    writeFileSync(path.join(directory, fileName), source);
  }
  return {
    threeModule,
    cameraPath: path.join(directory, 'camera.js'),
    capturePath: path.join(directory, 'capture.js'),
  };
}

async function loadCameraRigModules() {
  const scratch = createCameraRigScratch();
  const three = await import(pathToFileURL(scratch.threeModule).href);
  const camera = await import(pathToFileURL(scratch.cameraPath).href);
  const capture = await import(pathToFileURL(scratch.capturePath).href);
  return { three, camera, capture };
}

function createCameraRigModelFixture(three) {
  const model = new three.Group();
  model.name = 'Yusuf';
  const body = new three.Mesh(new three.BoxGeometry(1, 2, 1), new three.MeshBasicMaterial());
  body.position.set(0, 1, 0);
  model.add(body);
  for (const name of ['Yusuf_CloseupFace', 'Yusuf_CloseupHand', 'Yusuf_CloseupBanner']) {
    const closeup = new three.Group();
    closeup.name = name;
    closeup.add(new three.Mesh(new three.BoxGeometry(0.3, 0.3, 0.3), new three.MeshBasicMaterial()));
    model.add(closeup);
  }
  return model;
}

function createCameraRigFixture(camera, model, headBone) {
  const rig = camera.createCameraRig({
    model,
    canvas: { clientWidth: 1280, clientHeight: 720 },
    headBone,
  });
  return rig;
}

describe('Yusuf demo capture URLs', () => {
  it('accepts every documented area with frozen defaults', () => {
    const areas = ['front', 'profile', 'rear', 'closeup-face', 'closeup-hand', 'closeup-banner'];
    for (const area of areas) {
      const request = parseCapture(`?area=${area}`);
      expect(request).toEqual({ area, angle: null, head: null, time: 0 });
      expect(Object.isFrozen(request)).toBe(true);
      expect(() => {
        request.area = 'front';
      }).toThrow(TypeError);
    }
  });

  it('accepts leading plus, negative, fractional, and wrapped angles', () => {
    const cases = [
      ['?angle=+90', 90],
      ['?angle=-15.5', -15.5],
      ['?angle=12.25', 12.25],
      ['?angle=725', 725],
      ['?angle=-405.5', -405.5],
    ];
    for (const [search, angle] of cases) {
      const request = parseCapture(search);
      expect(request).toEqual({ area: null, angle, head: null, time: 0 });
      expect(Object.isFrozen(request)).toBe(true);
      expect(requestedYaw(request, 25)).toBe(angle);
    }
  });

  it('accepts head at -60, 0, and 60 and time at 0 and just below 20', () => {
    const headCases = [
      ['?head=-60', -60],
      ['?head=0', 0],
      ['?head=60', 60],
      ['?head=+60', 60],
    ];
    for (const [search, head] of headCases) {
      expect(parseCapture(search)).toEqual({ area: null, angle: null, head, time: 0 });
    }
    const timeCases = [
      ['?time=0', 0],
      ['?time=19.999', 19.999],
      ['?time=+19.5', 19.5],
    ];
    for (const [search, time] of timeCases) {
      expect(parseCapture(search)).toEqual({ area: null, angle: null, head: null, time });
    }
  });

  it('supplies documented defaults and freezes omitted-parameter requests', () => {
    const requests = [
      [parseCapture('?head=15'), { area: null, angle: null, head: 15, time: 0 }],
      [parseCapture('?time=5'), { area: null, angle: null, head: null, time: 5 }],
      [parseCapture('?angle=30'), { area: null, angle: 30, head: null, time: 0 }],
    ];
    for (const [request, expected] of requests) {
      expect(request).toEqual(expected);
      expect(Object.isFrozen(request)).toBe(true);
    }
    const defaultRequest = parseCapture('?head=0');
    expect(defaultRequest).toEqual({ area: null, angle: null, head: 0, time: 0 });
    expect(requestedYaw(defaultRequest, 25)).toBe(25);
    expect(requestedYaw(defaultRequest, 12)).toBe(12);
  });

  it('maps every area to its requested yaw and preserves explicit and default yaws', () => {
    const areaYaws = [
      ['front', 0],
      ['profile', 90],
      ['rear', 180],
      ['closeup-face', 0],
      ['closeup-hand', 0],
      ['closeup-banner', 0],
    ];
    for (const [area, yaw] of areaYaws) {
      expect(requestedYaw(parseCapture(`?area=${area}`), 25)).toBe(yaw);
    }
    const angleRequest = parseCapture('?angle=-25.5');
    expect(requestedYaw(angleRequest, 25)).toBe(-25.5);
    const defaultRequest = parseCapture('?time=3');
    expect(requestedYaw(defaultRequest, 25)).toBe(25);
  });

  it('rejects bare or empty queries and empty parameter values', () => {
    const searches = ['', '?', '&&', '?&', '?area=', '?angle=', '?head=', '?time=', '?head', '?area=front&head='];
    for (const search of searches) {
      expect(parseCapture(search)).toBeNull();
    }
  });

  it('rejects malformed numeral grammar, whitespace padding, trailing text, and non-finite values', () => {
    const huge = '9'.repeat(400);
    const searches = [
      '?angle= 45',
      '?angle=45 ',
      '?angle=%2045',
      '?angle=45%20',
      '?head=%0930',
      '?time=10%0A',
      '?angle=1e2',
      '?angle=1E2',
      '?angle=1e+2',
      '?head=3e1',
      '?time=1e-1',
      '?angle=.5',
      '?angle=5.',
      '?angle=+.5',
      '?angle=-.5',
      '?head=-.5',
      '?time=5.',
      '?angle=12deg',
      '?head=30deg',
      '?time=5s',
      '?area=frontx',
      '?angle=12.5.5',
      '?angle=+',
      '?head=-',
      `?angle=${huge}`,
      `?head=-${huge}`,
      `?time=${huge}`,
    ];
    for (const search of searches) {
      expect(parseCapture(search)).toBeNull();
    }
  });

  it('rejects malformed percent encoding in keys and values', () => {
    const searches = [
      '?area=%E0%A4%A',
      '?area=%ZZ',
      '?angle=%',
      '?head=30%',
      '?%E0%A4%A=front',
      '?a%ZZrea=front',
    ];
    for (const search of searches) {
      expect(parseCapture(search)).toBeNull();
    }
  });

  it('rejects unknown, wrong-case, and repeated keys including encoded repeats', () => {
    const searches = [
      '?zoom=5',
      '?area=front&foo=1',
      '?time=5&mode=capture',
      '?Area=front',
      '?AREA=front',
      '?Head=30',
      '?TIME=5',
      '?Angle=10',
      '?head=10&head=20',
      '?head=10&head=10',
      '?angle=10&angle=20',
      '?area=front&area=profile',
      '?head=10&%68ead=20',
      '?%68ead=10&head=20',
      '?area=front&%61rea=profile',
    ];
    for (const search of searches) {
      expect(parseCapture(search)).toBeNull();
    }
  });

  it('rejects invalid areas and combining area with angle', () => {
    const searches = [
      '?area=side',
      '?area=full',
      '?area=Front',
      '?area=CLOSEUP-FACE',
      '?area=closeup',
      '?area=closeup-body',
      '?area=front%20',
      '?area=front&angle=10',
      '?angle=10&area=front',
      '?area=profile&angle=0',
      '?area=closeup-face&angle=-10.5',
      '?area=rear&angle=+0',
    ];
    for (const search of searches) {
      expect(parseCapture(search)).toBeNull();
    }
  });

  it('rejects out-of-range head and time values and mixed requests atomically', () => {
    const searches = [
      '?head=-60.1',
      '?head=60.1',
      '?head=-61',
      '?head=61',
      '?head=1000',
      '?head=-1000',
      '?time=-0.1',
      '?time=-1',
      '?time=20',
      '?time=20.1',
      '?time=100',
      '?area=front&head=61',
      '?head=10&time=25',
      '?angle=10&foo=1',
      '?area=front&area=profile',
      '?head=30&head=40',
      '?area=front&angle=10&head=20',
      '?head=30&time=',
    ];
    for (const search of searches) {
      expect(parseCapture(search)).toBeNull();
    }
  });
});

describe('Yusuf demo capture head override', () => {
  it('applies a capture head angle when the head bone has no parent', async () => {
    const dom = installPageDomStubs();
    try {
      const { three, camera, capture } = await loadCameraRigModules();
      const model = createCameraRigModelFixture(three);
      const headBone = new three.Object3D();
      headBone.name = 'head';
      const rig = createCameraRigFixture(camera, model, headBone);
      const identity = new three.Quaternion();
      expect(headBone.quaternion.angleTo(identity)).toBeLessThan(1e-6);
      expect(() => rig.applyHeadOverride()).not.toThrow();
      expect(headBone.quaternion.angleTo(identity)).toBeLessThan(1e-6);
      const request = capture.parseCapture('?head=30');
      expect(request).not.toBeNull();
      rig.setHeadAngle(request.head);
      expect(() => rig.applyHeadOverride()).not.toThrow();
      const expected = new three.Quaternion().setFromAxisAngle(new three.Vector3(0, 1, 0), (30 * Math.PI) / 180);
      expect(headBone.quaternion.angleTo(expected)).toBeLessThan(1e-6);
      rig.dispose();
    } finally {
      dom.restore();
    }
  });

  it('keeps the parented head override path and rest orientation unchanged', async () => {
    const dom = installPageDomStubs();
    try {
      const { three, camera, capture } = await loadCameraRigModules();
      const model = createCameraRigModelFixture(three);
      model.rotation.set(0.2, -0.3, 0.1);
      const neck = new three.Object3D();
      neck.rotation.set(0.4, 0.5, -0.2);
      const headBone = new three.Object3D();
      headBone.rotation.set(-0.1, 0.25, 0.15);
      neck.add(headBone);
      model.add(neck);
      model.updateMatrixWorld(true);
      const figureWorld = new three.Quaternion();
      const headWorld = new three.Quaternion();
      model.getWorldQuaternion(figureWorld);
      headBone.getWorldQuaternion(headWorld);
      const headRest = figureWorld.clone().invert().multiply(headWorld);
      const rig = createCameraRigFixture(camera, model, headBone);
      const request = capture.parseCapture('?head=-25');
      expect(request).not.toBeNull();
      rig.setHeadAngle(request.head);
      rig.applyHeadOverride();
      const yaw = new three.Quaternion().setFromAxisAngle(new three.Vector3(0, 1, 0), (-25 * Math.PI) / 180);
      const desiredWorld = figureWorld.clone().multiply(yaw).multiply(headRest);
      const actualWorld = new three.Quaternion();
      headBone.getWorldQuaternion(actualWorld);
      expect(actualWorld.angleTo(desiredWorld)).toBeLessThan(1e-6);
      rig.dispose();
    } finally {
      dom.restore();
    }
  });
});

function createOffsetCloseupModelFixture(three) {
  const model = new three.Group();
  model.name = 'Yusuf';
  const body = new three.Mesh(new three.BoxGeometry(1, 2, 1), new three.MeshBasicMaterial());
  body.position.set(0, 1, 0);
  model.add(body);
  const regions = [
    ['Yusuf_CloseupFace', [0, 1.8, 0], [0.3, 0.3, 0.3]],
    ['Yusuf_CloseupHand', [0.55, 1.15, 0.18], [0.18, 0.2, 0.36]],
    ['Yusuf_CloseupBanner', [-0.42, 1.48, 0.12], [0.22, 0.4, 0.44]],
  ];
  for (const [name, [x, y, z], [width, height, depth]] of regions) {
    const node = new three.Group();
    node.name = name;
    const mesh = new three.Mesh(new three.BoxGeometry(width, height, depth), new three.MeshBasicMaterial());
    mesh.position.set(x, y, z);
    node.add(mesh);
    model.add(node);
  }
  return model;
}

function closeupRegionWorldPoints(three, model, nodeName) {
  const node = model.getObjectByName(nodeName);
  const points = [];
  node.traverse((object) => {
    if (!object.isMesh) return;
    const position = object.geometry.getAttribute('position');
    for (let index = 0; index < position.count; index += 1) {
      points.push(new three.Vector3().fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld));
    }
  });
  return points;
}

function regionWorldCenter(three, points) {
  return new three.Box3().setFromPoints(points).getCenter(new three.Vector3());
}

function expectCameraTarget(camera, target) {
  const projected = target.clone().project(camera);
  expect(Math.abs(projected.x)).toBeLessThan(1e-5);
  expect(Math.abs(projected.y)).toBeLessThan(1e-5);
}

function expectPointInsideFrame(point, camera, limit = 0.96) {
  const projected = point.clone().project(camera);
  expect(Math.abs(projected.x)).toBeLessThanOrEqual(limit + 1e-6);
  expect(Math.abs(projected.y)).toBeLessThanOrEqual(limit + 1e-6);
  expect(Math.abs(projected.z)).toBeLessThan(1);
}

describe('Yusuf demo close-up camera framing', () => {
  it('tracks offset hand and banner close-up regions through a turn at both aspects', async () => {
    const dom = installPageDomStubs();
    try {
      const { three, camera } = await loadCameraRigModules();
      const areas = [
        ['closeup-hand', 'Yusuf_CloseupHand'],
        ['closeup-banner', 'Yusuf_CloseupBanner'],
      ];
      for (const [area, nodeName] of areas) {
        for (const [width, height] of [[1280, 740], [360, 760]]) {
          const model = createOffsetCloseupModelFixture(three);
          const rig = camera.createCameraRig({ model, canvas: { clientWidth: width, clientHeight: height } });
          rig.setArea(area);
          model.updateMatrixWorld(true);
          const restCenter = regionWorldCenter(three, closeupRegionWorldPoints(three, model, nodeName));
          for (const degrees of [0, 37, 90, 180, 270]) {
            model.rotation.y = (degrees * Math.PI) / 180;
            model.updateMatrixWorld(true);
            rig.refreshTarget();
            rig.camera.updateMatrixWorld(true);
            const rotatedCenter = restCenter.clone().applyMatrix4(model.matrixWorld);
            expectCameraTarget(rig.camera, rotatedCenter);
            for (const point of closeupRegionWorldPoints(three, model, nodeName)) {
              expectPointInsideFrame(point, rig.camera);
            }
          }
          rig.dispose();
        }
      }
    } finally {
      dom.restore();
    }
  });

  it('keeps a rotated close-up tracked and framed when reframed for a narrow panel', async () => {
    const dom = installPageDomStubs();
    try {
      const { three, camera } = await loadCameraRigModules();
      const model = createOffsetCloseupModelFixture(three);
      const canvas = { clientWidth: 1280, clientHeight: 740 };
      const rig = camera.createCameraRig({ model, canvas });
      rig.setArea('closeup-hand');
      model.updateMatrixWorld(true);
      const restCenter = regionWorldCenter(three, closeupRegionWorldPoints(three, model, 'Yusuf_CloseupHand'));
      model.rotation.y = (123 * Math.PI) / 180;
      model.updateMatrixWorld(true);
      canvas.clientWidth = 360;
      canvas.clientHeight = 760;
      rig.reframe();
      rig.camera.updateMatrixWorld(true);
      const rotatedCenter = restCenter.clone().applyMatrix4(model.matrixWorld);
      expectCameraTarget(rig.camera, rotatedCenter);
      for (const point of closeupRegionWorldPoints(three, model, 'Yusuf_CloseupHand')) {
        expectPointInsideFrame(point, rig.camera);
      }
      rig.dispose();
    } finally {
      dom.restore();
    }
  });

  it('keeps full-figure and face framing centered on the vertical axis through a turn', async () => {
    const dom = installPageDomStubs();
    try {
      const { three, camera } = await loadCameraRigModules();
      const model = createOffsetCloseupModelFixture(three);
      const canvas = { clientWidth: 1280, clientHeight: 740 };
      const rig = camera.createCameraRig({ model, canvas });
      model.updateMatrixWorld(true);
      const faceCenterY = regionWorldCenter(three, closeupRegionWorldPoints(three, model, 'Yusuf_CloseupFace')).y;
      const fullPosition = rig.camera.position.clone();
      const fullDirection = rig.camera.getWorldDirection(new three.Vector3());
      model.rotation.y = (70 * Math.PI) / 180;
      model.updateMatrixWorld(true);
      rig.refreshTarget();
      expect(rig.camera.position.distanceTo(fullPosition)).toBeLessThan(1e-9);
      expect(rig.camera.getWorldDirection(new three.Vector3()).angleTo(fullDirection)).toBeLessThan(1e-9);
      for (const [width, height] of [[1280, 740], [360, 760]]) {
        canvas.clientWidth = width;
        canvas.clientHeight = height;
        rig.setArea('closeup-face');
        rig.camera.updateMatrixWorld(true);
        const facePosition = rig.camera.position.clone();
        const faceDirection = rig.camera.getWorldDirection(new three.Vector3());
        model.rotation.y += (95 * Math.PI) / 180;
        model.updateMatrixWorld(true);
        rig.refreshTarget();
        rig.camera.updateMatrixWorld(true);
        expect(rig.camera.position.distanceTo(facePosition)).toBeLessThan(1e-9);
        expect(rig.camera.getWorldDirection(new three.Vector3()).angleTo(faceDirection)).toBeLessThan(1e-9);
        expectCameraTarget(rig.camera, new three.Vector3(0, faceCenterY, 0));
        for (const point of closeupRegionWorldPoints(three, model, 'Yusuf_CloseupFace')) {
          expectPointInsideFrame(point, rig.camera);
        }
      }
      rig.dispose();
    } finally {
      dom.restore();
    }
  });
});

describe('Yusuf demo camera tilt bounds', () => {
  it('clamps a low tilt to the new knee-height floor when resizing and preserves a tilt above it', async () => {
    const dom = installPageDomStubs();
    try {
      const { three, camera } = await loadCameraRigModules();
      const model = createCameraRigModelFixture(three);
      const canvas = { clientWidth: 1280, clientHeight: 740 };
      const rig = camera.createCameraRig({ model, canvas });
      const landscapeBounds = rig.getTiltBounds();
      expect(rig.setTilt(landscapeBounds.min)).toBeCloseTo(landscapeBounds.min, 6);

      canvas.clientWidth = 360;
      canvas.clientHeight = 760;
      rig.reframe();
      const portraitBounds = rig.getTiltBounds();
      expect(portraitBounds.min).toBeGreaterThan(landscapeBounds.min);
      expect(rig.getTilt()).toBeCloseTo(portraitBounds.min, 6);
      expect(rig.camera.position.y).toBeGreaterThanOrEqual(0.5 - 1e-9);

      const selected = portraitBounds.min + 10;
      rig.setTilt(selected);
      canvas.clientWidth = 1280;
      canvas.clientHeight = 740;
      rig.reframe();
      expect(rig.getTilt()).toBeCloseTo(selected, 6);
      rig.dispose();
    } finally {
      dom.restore();
    }
  });
});

function createControlsTestEnvironment() {
  const windowListeners = new Map();
  const documentListeners = new Map();
  const hadAddEventListener = Object.hasOwn(globalThis, 'addEventListener');
  const previousAddEventListener = globalThis.addEventListener;
  const hadRemoveEventListener = Object.hasOwn(globalThis, 'removeEventListener');
  const previousRemoveEventListener = globalThis.removeEventListener;
  const hadDocument = Object.hasOwn(globalThis, 'document');
  const previousDocument = globalThis.document;

  function addListener(registry) {
    return (type, listener) => {
      let listeners = registry.get(type);
      if (listeners === undefined) {
        listeners = new Set();
        registry.set(type, listeners);
      }
      listeners.add(listener);
    };
  }

  function removeListener(registry) {
    return (type, listener) => {
      const listeners = registry.get(type);
      if (listeners === undefined) return;
      listeners.delete(listener);
      if (listeners.size === 0) registry.delete(type);
    };
  }

  function dispatch(registry, type, event) {
    const listeners = registry.get(type);
    if (listeners === undefined) return;
    for (const listener of listeners) listener(event);
  }

  const document = {
    hidden: false,
    addEventListener: addListener(documentListeners),
    removeEventListener: removeListener(documentListeners),
  };

  Object.defineProperties(globalThis, {
    addEventListener: { value: addListener(windowListeners), configurable: true, writable: true },
    removeEventListener: { value: removeListener(windowListeners), configurable: true, writable: true },
    document: { value: document, configurable: true, writable: true },
  });

  return {
    document,
    windowListenerTypes() {
      return [...windowListeners.keys()].toSorted((a, b) => a.localeCompare(b));
    },
    documentListenerTypes() {
      return [...documentListeners.keys()].toSorted((a, b) => a.localeCompare(b));
    },
    hasWindowListener(type) {
      return (windowListeners.get(type)?.size ?? 0) > 0;
    },
    dispatchWindow(type, event) {
      dispatch(windowListeners, type, event);
    },
    dispatchDocument(type, event) {
      dispatch(documentListeners, type, event);
    },
    restore() {
      if (hadAddEventListener) {
        Object.defineProperty(globalThis, 'addEventListener', { value: previousAddEventListener, configurable: true, writable: true });
      } else {
        Reflect.deleteProperty(globalThis, 'addEventListener');
      }
      if (hadRemoveEventListener) {
        Object.defineProperty(globalThis, 'removeEventListener', { value: previousRemoveEventListener, configurable: true, writable: true });
      } else {
        Reflect.deleteProperty(globalThis, 'removeEventListener');
      }
      if (hadDocument) {
        Object.defineProperty(globalThis, 'document', { value: previousDocument, configurable: true, writable: true });
      } else {
        Reflect.deleteProperty(globalThis, 'document');
      }
    },
  };
}

function createControlsCanvasDouble(captureMode) {
  const listeners = new Map();
  const classes = new Set();
  const captureCalls = [];
  const releaseCalls = [];
  const canvas = {
    classList: {
      add(name) {
        classes.add(name);
      },
      remove(name) {
        classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      },
    },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type);
    },
    dispatch(type, event) {
      listeners.get(type)?.(event);
    },
    releasePointerCapture(pointerId) {
      releaseCalls.push(pointerId);
    },
  };
  if (captureMode === 'throws') {
    canvas.setPointerCapture = () => {
      throw new Error('pointer capture unavailable');
    };
  } else if (captureMode === 'captured') {
    canvas.setPointerCapture = (pointerId) => {
      captureCalls.push(pointerId);
    };
  }
  return { canvas, classes, listeners, captureCalls, releaseCalls };
}

function createControlsDependencies() {
  let elapsed = 0;
  let tilt = 0;
  let enabled = true;
  let listener = null;
  const motionLog = { begin: 0, end: 0, turns: [], gateHeld: [] };
  const cameraLog = { tilts: [] };
  const statusLog = { unsubscribed: 0 };
  const motion = {
    beginTakeover() {
      motionLog.begin += 1;
    },
    endTakeover() {
      motionLog.end += 1;
    },
    turnBy(degrees) {
      motionLog.turns.push(degrees);
    },
    setGateHeld(held) {
      motionLog.gateHeld.push(held);
    },
    getElapsed() {
      return elapsed;
    },
  };
  const cameraRig = {
    getTilt() {
      return tilt;
    },
    setTilt(next) {
      tilt = next;
      cameraLog.tilts.push(next);
    },
  };
  const status = {
    isInputEnabled() {
      return enabled;
    },
    onInputEnabledChange(nextListener) {
      listener = nextListener;
      return () => {
        if (listener === nextListener) listener = null;
        statusLog.unsubscribed += 1;
      };
    },
    setEnabled(next) {
      enabled = next;
      listener?.(next);
    },
  };
  return {
    motion,
    motionLog,
    cameraRig,
    cameraLog,
    status,
    statusLog,
    setElapsed(seconds) {
      elapsed = seconds;
    },
  };
}

function controlsPointerEvent(overrides = {}) {
  return {
    button: 0,
    pointerId: 1,
    clientX: 0,
    clientY: 0,
    preventDefault() {},
    ...overrides,
  };
}

function controlsKeyEvent(overrides = {}) {
  return {
    key: 'ArrowRight',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    preventDefault() {},
    ...overrides,
  };
}

describe('Yusuf demo visitor controls', () => {
  it('continues an uncaptured drag from window pointer events and cleans up on release', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('missing');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);

      canvas.canvas.dispatch('pointerdown', controlsPointerEvent({ pointerId: 7, clientX: 10, clientY: 20 }));
      expect(canvas.classes.has('is-dragging')).toBe(true);
      expect(deps.motionLog.begin).toBe(1);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup', 'pointercancel', 'pointermove', 'pointerup']);

      environment.dispatchWindow('pointermove', controlsPointerEvent({ pointerId: 7, clientX: 30, clientY: 30 }));
      expect(deps.motionLog.turns).toEqual([10]);
      expect(deps.cameraRig.getTilt()).toBe(2);

      environment.dispatchWindow('pointermove', controlsPointerEvent({ pointerId: 8, clientX: 100, clientY: 100 }));
      expect(deps.motionLog.turns).toEqual([10]);
      expect(deps.cameraRig.getTilt()).toBe(2);

      environment.dispatchWindow('pointerup', controlsPointerEvent({ pointerId: 7 }));
      expect(canvas.classes.has('is-dragging')).toBe(false);
      expect(deps.motionLog.end).toBe(1);
      expect(canvas.releaseCalls).toEqual([]);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);

      controls.dispose();
      expect(environment.windowListenerTypes()).toEqual([]);
      expect(environment.documentListenerTypes()).toEqual([]);
      expect(deps.statusLog.unsubscribed).toBe(1);
    } finally {
      environment.restore();
    }
  });

  it('falls back to window listeners when pointer capture throws and ends on pointercancel', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('throws');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });

      canvas.canvas.dispatch('pointerdown', controlsPointerEvent({ pointerId: 3, clientX: 5, clientY: 5 }));
      expect(canvas.classes.has('is-dragging')).toBe(true);
      expect(deps.motionLog.begin).toBe(1);
      expect(environment.hasWindowListener('pointermove')).toBe(true);

      environment.dispatchWindow('pointermove', controlsPointerEvent({ pointerId: 3, clientX: 15, clientY: 10 }));
      expect(deps.motionLog.turns).toEqual([5]);
      expect(deps.cameraRig.getTilt()).toBe(1);

      environment.dispatchWindow('pointercancel', controlsPointerEvent({ pointerId: 3 }));
      expect(canvas.classes.has('is-dragging')).toBe(false);
      expect(deps.motionLog.end).toBe(1);
      expect(canvas.releaseCalls).toEqual([]);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);

      controls.dispose();
      expect(environment.windowListenerTypes()).toEqual([]);
    } finally {
      environment.restore();
    }
  });

  it('keeps the captured pointer path and releases capture once without window drag listeners', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('captured');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });

      canvas.canvas.dispatch('pointerdown', controlsPointerEvent({ pointerId: 4, clientX: 0, clientY: 0 }));
      expect(canvas.captureCalls).toEqual([4]);
      expect(canvas.classes.has('is-dragging')).toBe(true);
      expect(deps.motionLog.begin).toBe(1);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);

      canvas.canvas.dispatch('pointermove', controlsPointerEvent({ pointerId: 4, clientX: 20, clientY: 10 }));
      expect(deps.motionLog.turns).toEqual([10]);
      expect(deps.cameraRig.getTilt()).toBe(2);

      canvas.canvas.dispatch('pointerup', controlsPointerEvent({ pointerId: 4 }));
      expect(canvas.releaseCalls).toEqual([4]);
      expect(canvas.classes.has('is-dragging')).toBe(false);
      expect(deps.motionLog.end).toBe(1);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);

      canvas.canvas.dispatch('pointerdown', controlsPointerEvent({ pointerId: 5, clientX: 0, clientY: 0 }));
      expect(deps.motionLog.begin).toBe(2);
      canvas.canvas.dispatch('lostpointercapture', controlsPointerEvent({ pointerId: 5 }));
      expect(canvas.releaseCalls).toEqual([4]);
      expect(canvas.classes.has('is-dragging')).toBe(false);
      expect(deps.motionLog.end).toBe(2);

      controls.dispose();
      expect(environment.windowListenerTypes()).toEqual([]);
    } finally {
      environment.restore();
    }
  });

  it('removes uncaptured window drag listeners on blur, visibility change, gate disable, and dispose', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('missing');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });

      function startDrag(pointerId) {
        canvas.canvas.dispatch('pointerdown', controlsPointerEvent({ pointerId, clientX: 0, clientY: 0 }));
        expect(canvas.classes.has('is-dragging')).toBe(true);
        expect(environment.hasWindowListener('pointermove')).toBe(true);
      }

      startDrag(1);
      environment.dispatchWindow('blur', {});
      expect(canvas.classes.has('is-dragging')).toBe(false);
      expect(deps.motionLog.end).toBe(1);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);

      startDrag(2);
      environment.document.hidden = true;
      environment.dispatchDocument('visibilitychange', {});
      expect(canvas.classes.has('is-dragging')).toBe(false);
      expect(deps.motionLog.end).toBe(2);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);

      environment.document.hidden = false;
      startDrag(3);
      deps.status.setEnabled(false);
      expect(canvas.classes.has('is-dragging')).toBe(false);
      expect(deps.motionLog.end).toBe(3);
      expect(deps.motionLog.gateHeld).toEqual([true]);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);
      deps.status.setEnabled(true);
      expect(deps.motionLog.gateHeld).toEqual([true, false]);

      startDrag(4);
      controls.dispose();
      expect(canvas.classes.has('is-dragging')).toBe(false);
      expect(deps.motionLog.end).toBe(4);
      expect(environment.windowListenerTypes()).toEqual([]);
      expect(environment.documentListenerTypes()).toEqual([]);
      expect(deps.statusLog.unsubscribed).toBe(1);
    } finally {
      environment.restore();
    }
  });

  it('keeps arrow key takeover and movement unchanged', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('missing');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
      let prevented = 0;

      environment.dispatchWindow('keydown', {
        key: 'ArrowRight',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        repeat: false,
        preventDefault() {
          prevented += 1;
        },
      });
      expect(prevented).toBe(1);
      expect(deps.motionLog.begin).toBe(1);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);

      environment.dispatchWindow('keyup', { key: 'ArrowRight' });
      expect(deps.motionLog.turns).toEqual([4]);
      expect(deps.motionLog.end).toBe(1);

      controls.dispose();
      expect(environment.windowListenerTypes()).toEqual([]);
    } finally {
      environment.restore();
    }
  });

  it('applies opposite four-degree minimum turns on quick ArrowRight and ArrowLeft presses', async () => {
    for (const [key, expected] of [['ArrowRight', 4], ['ArrowLeft', -4]]) {
      const environment = createControlsTestEnvironment();
      try {
        const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
        const canvas = createControlsCanvasDouble('missing');
        const deps = createControlsDependencies();
        const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
        let prevented = 0;
        deps.setElapsed(0);
        environment.dispatchWindow('keydown', controlsKeyEvent({
          key,
          preventDefault() {
            prevented += 1;
          },
        }));
        expect(prevented).toBe(1);
        expect(deps.motionLog.begin).toBe(1);
        expect(deps.motionLog.turns).toEqual([]);
        expect(deps.motionLog.end).toBe(0);
        deps.setElapsed(0.01);
        environment.dispatchWindow('keyup', controlsKeyEvent({ key }));
        expect(deps.motionLog.turns).toEqual([expected]);
        expect(deps.motionLog.end).toBe(1);
        expect(deps.cameraLog.tilts).toEqual([]);
        controls.dispose();
      } finally {
        environment.restore();
      }
    }
  });

  it('applies opposite two-degree minimum tilts on quick ArrowUp and ArrowDown presses', async () => {
    for (const [key, expected] of [['ArrowUp', 2], ['ArrowDown', -2]]) {
      const environment = createControlsTestEnvironment();
      try {
        const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
        const canvas = createControlsCanvasDouble('missing');
        const deps = createControlsDependencies();
        const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
        let prevented = 0;
        deps.setElapsed(0);
        environment.dispatchWindow('keydown', controlsKeyEvent({
          key,
          preventDefault() {
            prevented += 1;
          },
        }));
        expect(prevented).toBe(1);
        expect(deps.motionLog.begin).toBe(1);
        expect(deps.cameraLog.tilts).toEqual([]);
        expect(deps.motionLog.end).toBe(0);
        deps.setElapsed(0.01);
        environment.dispatchWindow('keyup', controlsKeyEvent({ key }));
        expect(deps.cameraLog.tilts).toEqual([expected]);
        expect(deps.cameraRig.getTilt()).toBe(expected);
        expect(deps.motionLog.turns).toEqual([]);
        expect(deps.motionLog.end).toBe(1);
        controls.dispose();
      } finally {
        environment.restore();
      }
    }
  });

  it('advances held horizontal arrows at ninety degrees per second from foreground elapsed', async () => {
    for (const [key, sign] of [['ArrowRight', 1], ['ArrowLeft', -1]]) {
      const environment = createControlsTestEnvironment();
      try {
        const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
        const canvas = createControlsCanvasDouble('missing');
        const deps = createControlsDependencies();
        const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
        let prevented = 0;
        deps.setElapsed(0);
        environment.dispatchWindow('keydown', controlsKeyEvent({
          key,
          preventDefault() {
            prevented += 1;
          },
        }));
        expect(prevented).toBe(1);
        expect(deps.motionLog.begin).toBe(1);
        expect(deps.motionLog.turns).toEqual([]);
        deps.setElapsed(0.5);
        controls.update();
        expect(deps.motionLog.turns).toEqual([45 * sign]);
        deps.setElapsed(1);
        controls.update();
        expect(deps.motionLog.turns).toEqual([45 * sign, 45 * sign]);
        deps.setElapsed(1.25);
        environment.dispatchWindow('keyup', controlsKeyEvent({ key }));
        expect(deps.motionLog.turns).toEqual([45 * sign, 45 * sign, 22.5 * sign]);
        expect(deps.motionLog.end).toBe(1);
        deps.setElapsed(2);
        controls.update();
        expect(deps.motionLog.turns).toEqual([45 * sign, 45 * sign, 22.5 * sign]);
        expect(deps.cameraLog.tilts).toEqual([]);
        controls.dispose();
      } finally {
        environment.restore();
      }
    }
  });

  it('advances held vertical arrows at forty-five degrees per second from foreground elapsed', async () => {
    for (const [key, sign] of [['ArrowUp', 1], ['ArrowDown', -1]]) {
      const environment = createControlsTestEnvironment();
      try {
        const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
        const canvas = createControlsCanvasDouble('missing');
        const deps = createControlsDependencies();
        const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
        let prevented = 0;
        deps.setElapsed(0);
        environment.dispatchWindow('keydown', controlsKeyEvent({
          key,
          preventDefault() {
            prevented += 1;
          },
        }));
        expect(prevented).toBe(1);
        expect(deps.motionLog.begin).toBe(1);
        expect(deps.cameraLog.tilts).toEqual([]);
        deps.setElapsed(0.5);
        controls.update();
        expect(deps.cameraLog.tilts).toEqual([22.5 * sign]);
        deps.setElapsed(1);
        controls.update();
        expect(deps.cameraLog.tilts).toEqual([22.5 * sign, 45 * sign]);
        deps.setElapsed(1.25);
        environment.dispatchWindow('keyup', controlsKeyEvent({ key }));
        expect(deps.cameraLog.tilts).toEqual([22.5 * sign, 45 * sign, 56.25 * sign]);
        expect(deps.cameraRig.getTilt()).toBe(56.25 * sign);
        expect(deps.motionLog.end).toBe(1);
        deps.setElapsed(2);
        controls.update();
        expect(deps.cameraLog.tilts).toEqual([22.5 * sign, 45 * sign, 56.25 * sign]);
        expect(deps.motionLog.turns).toEqual([]);
        controls.dispose();
      } finally {
        environment.restore();
      }
    }
  });

  it('ignores letter, Space, and Tab keydown events without preventing default or starting takeover', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('missing');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
      let prevented = 0;
      for (const key of ['a', 'W', ' ', 'Tab']) {
        environment.dispatchWindow('keydown', controlsKeyEvent({
          key,
          preventDefault() {
            prevented += 1;
          },
        }));
      }
      expect(prevented).toBe(0);
      expect(deps.motionLog.begin).toBe(0);
      expect(deps.motionLog.turns).toEqual([]);
      expect(deps.cameraLog.tilts).toEqual([]);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);
      expect(environment.documentListenerTypes()).toEqual(['visibilitychange']);
      controls.dispose();
    } finally {
      environment.restore();
    }
  });

  it('ignores arrow keydown events carrying Ctrl, Meta, Alt, or Shift', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('missing');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
      let prevented = 0;
      for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey']) {
        environment.dispatchWindow('keydown', controlsKeyEvent({
          [modifier]: true,
          preventDefault() {
            prevented += 1;
          },
        }));
      }
      expect(prevented).toBe(0);
      expect(deps.motionLog.begin).toBe(0);
      expect(deps.motionLog.turns).toEqual([]);
      expect(deps.cameraLog.tilts).toEqual([]);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);
      controls.dispose();
    } finally {
      environment.restore();
    }
  });

  it('ignores keyup events for keys that are not held', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('missing');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
      let prevented = 0;
      environment.dispatchWindow('keydown', controlsKeyEvent({
        preventDefault() {
          prevented += 1;
        },
      }));
      expect(prevented).toBe(1);
      expect(deps.motionLog.begin).toBe(1);
      for (const key of ['a', ' ', 'Tab', 'ArrowLeft']) {
        environment.dispatchWindow('keyup', controlsKeyEvent({ key }));
      }
      expect(deps.motionLog.turns).toEqual([]);
      expect(deps.cameraLog.tilts).toEqual([]);
      expect(deps.motionLog.end).toBe(0);
      deps.setElapsed(0.5);
      controls.update();
      expect(deps.motionLog.turns).toEqual([45]);
      environment.dispatchWindow('keyup', controlsKeyEvent());
      expect(deps.motionLog.turns).toEqual([45]);
      expect(deps.motionLog.end).toBe(1);
      controls.dispose();
    } finally {
      environment.restore();
    }
  });

  it('filters repeat keydown events without adding movement or resetting held state', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('missing');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
      environment.dispatchWindow('keydown', controlsKeyEvent({ key: 'ArrowLeft', repeat: true }));
      expect(deps.motionLog.begin).toBe(0);
      expect(deps.motionLog.turns).toEqual([]);
      expect(deps.cameraLog.tilts).toEqual([]);
      deps.setElapsed(0);
      environment.dispatchWindow('keydown', controlsKeyEvent());
      expect(deps.motionLog.begin).toBe(1);
      expect(deps.motionLog.turns).toEqual([]);
      deps.setElapsed(0.02);
      environment.dispatchWindow('keydown', controlsKeyEvent({ repeat: true }));
      expect(deps.motionLog.begin).toBe(1);
      expect(deps.motionLog.turns).toEqual([]);
      expect(deps.cameraLog.tilts).toEqual([]);
      deps.setElapsed(0.5);
      controls.update();
      expect(deps.motionLog.turns).toEqual([45]);
      environment.dispatchWindow('keydown', controlsKeyEvent({ repeat: true }));
      expect(deps.motionLog.turns).toEqual([45]);
      expect(deps.motionLog.begin).toBe(1);
      deps.setElapsed(1);
      controls.update();
      expect(deps.motionLog.turns).toEqual([45, 45]);
      environment.dispatchWindow('keyup', controlsKeyEvent());
      expect(deps.motionLog.turns).toEqual([45, 45]);
      expect(deps.motionLog.end).toBe(1);
      controls.dispose();
    } finally {
      environment.restore();
    }
  });

  it('cancels a held arrow on blur, hidden visibility, and gate disable and requires a fresh keydown', async () => {
    const triggers = [
      {
        cancel(environment) {
          environment.dispatchWindow('blur', {});
        },
        restore() {},
        expectedGateHeld: [],
      },
      {
        cancel(environment) {
          environment.document.hidden = true;
          environment.dispatchDocument('visibilitychange', {});
        },
        restore(environment) {
          environment.document.hidden = false;
        },
        expectedGateHeld: [],
      },
      {
        cancel(environment, deps) {
          deps.status.setEnabled(false);
        },
        restore(environment, deps) {
          deps.status.setEnabled(true);
        },
        expectedGateHeld: [true, false],
      },
    ];
    for (const trigger of triggers) {
      const environment = createControlsTestEnvironment();
      try {
        const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
        const canvas = createControlsCanvasDouble('missing');
        const deps = createControlsDependencies();
        const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
        let prevented = 0;
        deps.setElapsed(0);
        environment.dispatchWindow('keydown', controlsKeyEvent({
          preventDefault() {
            prevented += 1;
          },
        }));
        expect(prevented).toBe(1);
        expect(deps.motionLog.begin).toBe(1);
        deps.setElapsed(0.5);
        controls.update();
        expect(deps.motionLog.turns).toEqual([45]);
        trigger.cancel(environment, deps);
        expect(deps.motionLog.turns).toEqual([45]);
        expect(deps.motionLog.begin).toBe(1);
        expect(deps.motionLog.end).toBe(1);
        expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);
        expect(environment.documentListenerTypes()).toEqual(['visibilitychange']);
        environment.dispatchWindow('keyup', controlsKeyEvent());
        expect(deps.motionLog.turns).toEqual([45]);
        expect(deps.motionLog.end).toBe(1);
        deps.setElapsed(1);
        environment.dispatchWindow('keydown', controlsKeyEvent({ repeat: true }));
        controls.update();
        expect(deps.motionLog.turns).toEqual([45]);
        expect(deps.motionLog.begin).toBe(1);
        expect(deps.motionLog.end).toBe(1);
        trigger.restore(environment, deps);
        expect(deps.motionLog.gateHeld).toEqual(trigger.expectedGateHeld);
        deps.setElapsed(1.5);
        environment.dispatchWindow('keydown', controlsKeyEvent({
          preventDefault() {
            prevented += 1;
          },
        }));
        expect(prevented).toBe(2);
        expect(deps.motionLog.begin).toBe(2);
        deps.setElapsed(1.6);
        controls.update();
        expect(deps.motionLog.turns).toHaveLength(2);
        expect(deps.motionLog.turns[0]).toBe(45);
        expect(deps.motionLog.turns[1]).toBeCloseTo(9, 10);
        environment.dispatchWindow('keyup', controlsKeyEvent());
        expect(deps.motionLog.turns).toHaveLength(2);
        expect(deps.motionLog.end).toBe(2);
        expect(deps.cameraLog.tilts).toEqual([]);
        controls.dispose();
      } finally {
        environment.restore();
      }
    }
  });

  it('removes every window and document listener and ends takeover when disposed with a held arrow', async () => {
    const environment = createControlsTestEnvironment();
    try {
      const { createControls } = await import(pathToFileURL(path.join(DEMO_DIR, 'controls.js')).href);
      const canvas = createControlsCanvasDouble('missing');
      const deps = createControlsDependencies();
      const controls = createControls({ canvas: canvas.canvas, status: deps.status, motion: deps.motion, cameraRig: deps.cameraRig });
      let prevented = 0;
      environment.dispatchWindow('keydown', controlsKeyEvent({
        preventDefault() {
          prevented += 1;
        },
      }));
      expect(prevented).toBe(1);
      expect(deps.motionLog.begin).toBe(1);
      expect(environment.windowListenerTypes()).toEqual(['blur', 'keydown', 'keyup']);
      expect(environment.documentListenerTypes()).toEqual(['visibilitychange']);
      deps.setElapsed(0.5);
      controls.update();
      expect(deps.motionLog.turns).toEqual([45]);
      controls.dispose();
      expect(deps.motionLog.turns).toEqual([45]);
      expect(deps.motionLog.end).toBe(1);
      expect(environment.windowListenerTypes()).toEqual([]);
      expect(environment.documentListenerTypes()).toEqual([]);
      expect(canvas.listeners.size).toBe(0);
      expect(deps.statusLog.unsubscribed).toBe(1);
      deps.setElapsed(1);
      controls.update();
      expect(deps.motionLog.turns).toEqual([45]);
      expect(deps.motionLog.end).toBe(1);
    } finally {
      environment.restore();
    }
  });
});

const STATUS_LOADING_SENTENCE = 'Loading 3D viewer…';
const STATUS_WEBGL_SENTENCE = 'This demo requires WebGL, which is unavailable in this browser.';
const STATUS_LOAD_FAILURE_SENTENCE = 'This demo could not load its 3D viewer.';

function createStatusSlot() {
  const slot = {
    hidden: true,
    textContent: STATUS_LOADING_SENTENCE,
    dataset: {
      webglFailure: STATUS_WEBGL_SENTENCE,
      loadFailure: STATUS_LOAD_FAILURE_SENTENCE,
    },
  };
  slot.getAttribute = (name) => {
    if (name === 'data-webgl-failure') return slot.dataset.webglFailure;
    if (name === 'data-load-failure') return slot.dataset.loadFailure;
    return null;
  };
  return slot;
}

describe('Yusuf demo status controller', () => {
  it('restores the loading slot visibility and text with a disabled input state', () => {
    const slot = createStatusSlot();
    const controller = createStatusController(slot);
    expect(controller.getState()).toBe('loading');
    expect(controller.isInputEnabled()).toBe(false);
    expect(slot.hidden).toBe(false);
    expect(slot.textContent).toBe(STATUS_LOADING_SENTENCE);
  });

  it('writes each failure sentence, shows the slot, and disables input once', () => {
    const cases = [
      ['showWebglUnavailable', 'webgl-unavailable', STATUS_WEBGL_SENTENCE],
      ['showLoadFailure', 'load-failed', STATUS_LOAD_FAILURE_SENTENCE],
      ['showContextLost', 'context-lost', STATUS_WEBGL_SENTENCE],
    ];
    for (const [method, state, sentence] of cases) {
      const slot = createStatusSlot();
      const controller = createStatusController(slot);
      const changes = [];
      controller.onInputEnabledChange((enabled) => {
        changes.push(enabled);
      });
      controller[method]();
      expect(controller.getState()).toBe(state);
      expect(controller.isInputEnabled()).toBe(false);
      expect(slot.hidden).toBe(false);
      expect(slot.textContent).toBe(sentence);
      expect(changes).toEqual([]);
      controller.showRunning();
      expect(changes).toEqual([true]);
      controller[method]();
      expect(controller.getState()).toBe(state);
      expect(controller.isInputEnabled()).toBe(false);
      expect(slot.hidden).toBe(false);
      expect(slot.textContent).toBe(sentence);
      expect(changes).toEqual([true, false]);
      controller[method]();
      expect(controller.getState()).toBe(state);
      expect(controller.isInputEnabled()).toBe(false);
      expect(slot.hidden).toBe(false);
      expect(slot.textContent).toBe(sentence);
      expect(changes).toEqual([true, false]);
    }
  });

  it('hides and clears the slot and enables input once when running', () => {
    const slot = createStatusSlot();
    const controller = createStatusController(slot);
    const changes = [];
    controller.onInputEnabledChange((enabled) => {
      changes.push(enabled);
    });
    controller.showRunning();
    expect(controller.getState()).toBe('running');
    expect(controller.isInputEnabled()).toBe(true);
    expect(slot.hidden).toBe(true);
    expect(slot.textContent).toBe('');
    expect(changes).toEqual([true]);
    controller.showRunning();
    expect(controller.getState()).toBe('running');
    expect(controller.isInputEnabled()).toBe(true);
    expect(slot.hidden).toBe(true);
    expect(slot.textContent).toBe('');
    expect(changes).toEqual([true]);
  });

  it('stops notifying an unsubscribed listener without stopping other listeners', () => {
    const controller = createStatusController(createStatusSlot());
    const first = [];
    const second = [];
    const unsubscribe = controller.onInputEnabledChange((enabled) => {
      first.push(enabled);
    });
    controller.onInputEnabledChange((enabled) => {
      second.push(enabled);
    });
    controller.showRunning();
    expect(first).toEqual([true]);
    expect(second).toEqual([true]);
    unsubscribe();
    unsubscribe();
    controller.showWebglUnavailable();
    expect(first).toEqual([true]);
    expect(second).toEqual([true, false]);
  });
});

const VIEWER_STUB_THREE = `
export const state = { managers: [] };
export class LoadingManager {
  constructor() {
    this.onError = null;
    state.managers.push(this);
  }
}
`;

const VIEWER_STUB_GLTF_LOADER = `
export const state = { loaders: [], calls: [] };
export class GLTFLoader {
  constructor(manager) {
    this.manager = manager;
    state.loaders.push(this);
  }
  load(url, onLoad, onProgress, onError) {
    state.calls.push({ loader: this, url, onLoad, onProgress, onError });
  }
}
`;

function createViewerScratch() {
  mkdirSync('temp', { recursive: true });
  if (fixture === undefined) fixture = mkdtempSync(path.resolve('temp/demo-yusuf-'));
  const directory = mkdtempSync(path.join(fixture, 'viewer-'));
  const threePath = path.join(directory, 'stub-three.js');
  const loaderPath = path.join(directory, 'stub-gltf-loader.js');
  const viewerPath = path.join(directory, 'viewer.js');
  writeFileSync(threePath, VIEWER_STUB_THREE);
  writeFileSync(loaderPath, VIEWER_STUB_GLTF_LOADER);
  const source = readFileSync(path.join(DEMO_DIR, 'viewer.js'), 'utf8')
    .replaceAll("from 'three'", "from './stub-three.js'")
    .replaceAll("from 'three/addons/loaders/GLTFLoader.js'", "from './stub-gltf-loader.js'");
  writeFileSync(viewerPath, source);
  return { threePath, loaderPath, viewerPath };
}

async function loadViewerModules() {
  const scratch = createViewerScratch();
  const three = await import(pathToFileURL(scratch.threePath).href);
  const loader = await import(pathToFileURL(scratch.loaderPath).href);
  const viewer = await import(pathToFileURL(scratch.viewerPath).href);
  return { three, loader, viewer };
}

describe('Yusuf demo model loader', () => {
  it('resolves with the loaded gltf through the declared model URL and loading manager', async () => {
    const { three, loader, viewer } = await loadViewerModules();
    const pending = viewer.loadModel();
    expect(three.state.managers).toHaveLength(1);
    expect(loader.state.loaders).toHaveLength(1);
    expect(loader.state.calls).toHaveLength(1);
    const manager = three.state.managers[0];
    const instance = loader.state.loaders[0];
    const call = loader.state.calls[0];
    expect(instance.manager).toBe(manager);
    expect(call.loader).toBe(instance);
    expect(call.url).toBe('./yusuf.glb');
    expect(call.onProgress).toBeUndefined();
    expect(typeof call.onLoad).toBe('function');
    expect(typeof call.onError).toBe('function');
    expect(typeof manager.onError).toBe('function');
    const gltf = { scene: { name: 'yusuf' }, animations: [] };
    call.onLoad(gltf);
    await expect(pending).resolves.toBe(gltf);
  });

  it('rejects with loader errors and wraps non-error reasons', async () => {
    const { loader, viewer } = await loadViewerModules();
    const firstPending = viewer.loadModel();
    const firstError = new Error('network failure');
    loader.state.calls[0].onError(firstError);
    await expect(firstPending).rejects.toBe(firstError);

    const secondPending = viewer.loadModel();
    loader.state.calls[1].onError('offline');
    await expect(secondPending).rejects.toThrow(/^Failed to load offline$/);
  });

  it('rejects when the loading manager reports an embedded texture or missing item', async () => {
    const { loader, viewer } = await loadViewerModules();
    for (const url of ['embedded texture', './missing.glb']) {
      const pending = viewer.loadModel();
      const call = loader.state.calls.at(-1);
      call.loader.manager.onError(url);
      await expect(pending).rejects.toThrow(`Failed to load ${url}`);
    }
  });

  it('settles once and ignores callbacks that arrive after settlement', async () => {
    const { loader, viewer } = await loadViewerModules();
    const failed = viewer.loadModel();
    const failedCall = loader.state.calls.at(-1);
    const firstError = new Error('first failure');
    failedCall.onError(firstError);
    failedCall.onError(new Error('second failure'));
    failedCall.loader.manager.onError('./late-missing.glb');
    failedCall.onLoad({ scene: { name: 'late success' } });
    await expect(failed).rejects.toBe(firstError);

    const loaded = viewer.loadModel();
    const loadedCall = loader.state.calls.at(-1);
    const gltf = { scene: { name: 'first success' }, animations: [] };
    loadedCall.onLoad(gltf);
    loadedCall.onLoad({ scene: { name: 'second success' } });
    loadedCall.onError(new Error('late failure'));
    loadedCall.loader.manager.onError('./late-missing.glb');
    await expect(loaded).resolves.toBe(gltf);
  });
});

const STARTUP_STATUS_WRAPPER = `
import { createStatusController as createRealStatusController } from './real-status.js';
import { log } from './log.js';

export const controllers = [];

export function createStatusController(slot) {
  const controller = createRealStatusController(slot);
  controllers.push(controller);
  log.push({ type: 'status', controller });
  return controller;
}
`;

const STARTUP_SCENE_STUBS = {
  ok: `
import { log } from './log.js';

export function createScene(options) {
  log.push({ type: 'createScene', options });
  return {
    setModel(gltf, capture) {
      log.push({ type: 'setModel', gltf, capture });
      return { motion: true };
    },
    getCameraRig() {
      return { cameraRig: true };
    },
    setControls(controls) {
      log.push({ type: 'setControls', controls });
    },
  };
}
`,
  throw: `
import { log } from './log.js';

export function createScene(options) {
  log.push({ type: 'createScene', options });
  throw new Error('scene startup failed');
}
`,
  'setModel-throws': `
import { log } from './log.js';

export function createScene(options) {
  log.push({ type: 'createScene', options });
  return {
    setModel(gltf, capture) {
      log.push({ type: 'setModel', gltf, capture });
      throw new Error('model application failed');
    },
    getCameraRig() {
      return { cameraRig: true };
    },
    setControls() {
      log.push({ type: 'setControls' });
    },
  };
}
`,
};

const STARTUP_VIEWER_STUBS = {
  ok: `
import { log } from './log.js';

export function loadModel() {
  log.push({ type: 'loadModel' });
  return Promise.resolve({ scene: { name: 'stub-gltf' }, animations: [] });
}
`,
  reject: `
import { log } from './log.js';

export function loadModel() {
  log.push({ type: 'loadModel' });
  return Promise.reject(new Error('model startup failed'));
}
`,
  throw: `
import { log } from './log.js';

export function loadModel() {
  log.push({ type: 'loadModel' });
  throw new Error('model startup failed');
}
`,
};

const STARTUP_CONTROLS_STUB = `
import { log } from './log.js';

export function createControls(options) {
  log.push({ type: 'createControls', options });
  return { controls: true };
}
`;

function createStartupScratch({ sceneMode = 'ok', modelMode = 'ok' } = {}) {
  mkdirSync('temp', { recursive: true });
  if (fixture === undefined) fixture = mkdtempSync(path.resolve('temp/demo-yusuf-'));
  const directory = mkdtempSync(path.join(fixture, 'startup-'));
  writeFileSync(path.join(directory, 'main.js'), readFileSync(path.join(DEMO_DIR, 'main.js'), 'utf8'));
  writeFileSync(path.join(directory, 'capture.js'), readFileSync(path.join(DEMO_DIR, 'capture.js'), 'utf8'));
  writeFileSync(path.join(directory, 'real-status.js'), readFileSync(path.join(DEMO_DIR, 'status.js'), 'utf8'));
  writeFileSync(path.join(directory, 'log.js'), 'export const log = [];\n');
  writeFileSync(path.join(directory, 'status.js'), STARTUP_STATUS_WRAPPER);
  writeFileSync(path.join(directory, 'scene.js'), STARTUP_SCENE_STUBS[sceneMode]);
  writeFileSync(path.join(directory, 'viewer.js'), STARTUP_VIEWER_STUBS[modelMode]);
  writeFileSync(path.join(directory, 'controls.js'), STARTUP_CONTROLS_STUB);
  return {
    mainPath: path.join(directory, 'main.js'),
    logPath: path.join(directory, 'log.js'),
    statusPath: path.join(directory, 'status.js'),
  };
}

function createStartupWindow() {
  const listeners = new Map();

  function listenerCapture(options) {
    return options === true || options?.capture === true;
  }

  function addEventListener(type, listener, options) {
    let entries = listeners.get(type);
    if (entries === undefined) {
      entries = [];
      listeners.set(type, entries);
    }
    entries.push({ listener, capture: listenerCapture(options) });
  }

  function removeEventListener(type, listener, options) {
    const entries = listeners.get(type);
    if (entries === undefined) return;
    const capture = listenerCapture(options);
    const remaining = entries.filter((entry) => entry.listener !== listener || entry.capture !== capture);
    if (remaining.length === 0) listeners.delete(type);
    else listeners.set(type, remaining);
  }

  function dispatch(type, event) {
    const entries = listeners.get(type) ?? [];
    for (const entry of entries) entry.listener(event);
  }

  return {
    addEventListener,
    removeEventListener,
    dispatch,
    listenerTypes() {
      return [...listeners.keys()].toSorted((a, b) => a.localeCompare(b));
    },
    listenerCount(type) {
      return listeners.get(type)?.length ?? 0;
    },
    listenerCaptures(type) {
      return (listeners.get(type) ?? []).map((entry) => entry.capture);
    },
  };
}

function installStartupGlobals({ slot, canvas, search, windowStub, log }) {
  const saved = new Map();

  function setGlobal(name, value) {
    saved.set(name, { had: Object.hasOwn(globalThis, name), value: globalThis[name] });
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }

  class Event {
    constructor(type) {
      this.type = type;
    }
  }

  setGlobal('document', {
    querySelector(selector) {
      if (selector === '#status') return slot;
      if (selector === '#scene') return canvas;
      return null;
    },
  });
  setGlobal('window', windowStub);
  setGlobal('location', {
    get search() {
      log.push({ type: 'location.search' });
      return search;
    },
  });
  setGlobal('Event', Event);
  setGlobal('dispatchEvent', (event) => {
    log.push({ type: 'dispatchEvent', event });
    windowStub.dispatch(event.type, event);
  });

  return {
    restore() {
      for (const [name, entry] of saved) {
        if (entry.had) {
          Object.defineProperty(globalThis, name, { value: entry.value, configurable: true, writable: true });
        } else {
          Reflect.deleteProperty(globalThis, name);
        }
      }
    },
  };
}

async function runStartupScenario({ search, sceneMode = 'ok', modelMode = 'ok' }) {
  const scratch = createStartupScratch({ sceneMode, modelMode });
  const logModule = await import(pathToFileURL(scratch.logPath).href);
  const statusModule = await import(pathToFileURL(scratch.statusPath).href);
  const slot = createStatusSlot();
  const canvas = { name: 'canvas' };
  const windowStub = createStartupWindow();
  const globals = installStartupGlobals({ slot, canvas, search, windowStub, log: logModule.log });
  try {
    await import(pathToFileURL(scratch.mainPath).href);
  } finally {
    globals.restore();
  }
  return {
    slot,
    canvas,
    log: logModule.log,
    controllers: statusModule.controllers,
    windowStub,
  };
}

function classicWatchdogSource() {
  const html = readFileSync(path.join(DEMO_DIR, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const classic = scripts.filter(([, attributes]) => (
    htmlAttribute(attributes, 'src') === null && (htmlAttribute(attributes, 'type') ?? '').trim() === ''
  ));
  expect(classic).toHaveLength(1);
  return classic[0][2];
}

function runClassicWatchdog({ protocol, slot }) {
  const windowStub = createStartupWindow();
  runInNewContext(classicWatchdogSource(), {
    document: {
      getElementById(id) {
        return id === 'status' ? slot : null;
      },
    },
    window: windowStub,
    location: { protocol },
  });
  return windowStub;
}

describe('Yusuf demo startup failure handling', () => {
  it('dispatches the boot event before capture, scene, model, and control wiring on success', async () => {
    const result = await runStartupScenario({ search: '?head=15' });
    expect(result.controllers).toHaveLength(1);
    const status = result.controllers[0];
    expect(status.getState()).toBe('loading');
    expect(status.isInputEnabled()).toBe(false);
    const entries = result.log;
    const types = entries.map((entry) => entry.type);
    expect(types).toEqual([
      'status',
      'dispatchEvent',
      'location.search',
      'createScene',
      'loadModel',
      'setModel',
      'createControls',
      'setControls',
    ]);
    const dispatchEntry = entries.find((entry) => entry.type === 'dispatchEvent');
    expect(dispatchEntry.event.type).toBe('janissary-demo-booted');
    const createSceneEntry = entries.find((entry) => entry.type === 'createScene');
    expect(createSceneEntry.options.canvas).toBe(result.canvas);
    expect(createSceneEntry.options.status).toBe(status);
    const setModelEntry = entries.find((entry) => entry.type === 'setModel');
    expect(setModelEntry.gltf).toEqual({ scene: { name: 'stub-gltf' }, animations: [] });
    expect(setModelEntry.capture).toEqual({ area: null, angle: null, head: 15, time: 0 });
    const createControlsEntry = entries.find((entry) => entry.type === 'createControls');
    expect(createControlsEntry.options.canvas).toBe(result.canvas);
    expect(createControlsEntry.options.status).toBe(status);
    expect(createControlsEntry.options.motion).toEqual({ motion: true });
    expect(createControlsEntry.options.cameraRig).toEqual({ cameraRig: true });
    const setControlsEntry = entries.find((entry) => entry.type === 'setControls');
    expect(setControlsEntry.controls).toEqual({ controls: true });
    expect(result.slot.hidden).toBe(false);
    expect(result.slot.textContent).toBe(STATUS_LOADING_SENTENCE);
  });

  it('reaches the load-failure state with input disabled when capture parsing throws', async () => {
    const result = await runStartupScenario({ search: undefined });
    expect(result.controllers).toHaveLength(2);
    const status = result.controllers.at(-1);
    expect(status.getState()).toBe('load-failed');
    expect(status.isInputEnabled()).toBe(false);
    expect(result.slot.hidden).toBe(false);
    expect(result.slot.textContent).toBe(STATUS_LOAD_FAILURE_SENTENCE);
    expect(result.controllers[0].getState()).toBe('loading');
    expect(result.controllers[0].isInputEnabled()).toBe(false);
    const types = result.log.map((entry) => entry.type);
    expect(types).toEqual(['status', 'dispatchEvent', 'location.search', 'status']);
  });

  it('reaches the load-failure state with input disabled when scene creation throws', async () => {
    const result = await runStartupScenario({ search: '?area=front', sceneMode: 'throw' });
    expect(result.controllers).toHaveLength(2);
    const status = result.controllers.at(-1);
    expect(status.getState()).toBe('load-failed');
    expect(status.isInputEnabled()).toBe(false);
    expect(result.slot.hidden).toBe(false);
    expect(result.slot.textContent).toBe(STATUS_LOAD_FAILURE_SENTENCE);
    expect(result.controllers[0].getState()).toBe('loading');
    expect(result.controllers[0].isInputEnabled()).toBe(false);
    const types = result.log.map((entry) => entry.type);
    expect(types).toEqual(['status', 'dispatchEvent', 'location.search', 'createScene', 'status']);
    const createSceneEntry = result.log.find((entry) => entry.type === 'createScene');
    expect(createSceneEntry.options.status).toBe(result.controllers[0]);
  });

  it('reaches the load-failure state with input disabled when model loading throws or rejects', async () => {
    for (const modelMode of ['reject', 'throw']) {
      const result = await runStartupScenario({ search: '?head=10', modelMode });
      expect(result.controllers).toHaveLength(2);
      const status = result.controllers.at(-1);
      expect(status.getState()).toBe('load-failed');
      expect(status.isInputEnabled()).toBe(false);
      expect(result.slot.hidden).toBe(false);
      expect(result.slot.textContent).toBe(STATUS_LOAD_FAILURE_SENTENCE);
      expect(result.controllers[0].getState()).toBe('loading');
      expect(result.controllers[0].isInputEnabled()).toBe(false);
      const types = result.log.map((entry) => entry.type);
      expect(types).toEqual(['status', 'dispatchEvent', 'location.search', 'createScene', 'loadModel', 'status']);
    }
  });

  it('reaches the load-failure state with input disabled when scene.setModel throws', async () => {
    const result = await runStartupScenario({ search: '?head=10', sceneMode: 'setModel-throws' });
    expect(result.controllers).toHaveLength(2);
    const status = result.controllers.at(-1);
    expect(status.getState()).toBe('load-failed');
    expect(status.isInputEnabled()).toBe(false);
    expect(result.slot.hidden).toBe(false);
    expect(result.slot.textContent).toBe(STATUS_LOAD_FAILURE_SENTENCE);
    expect(result.controllers[0].getState()).toBe('loading');
    expect(result.controllers[0].isInputEnabled()).toBe(false);
    const types = result.log.map((entry) => entry.type);
    expect(types).toEqual([
      'status',
      'dispatchEvent',
      'location.search',
      'createScene',
      'loadModel',
      'setModel',
      'status',
    ]);
  });

  it('shows the load-failure sentence for a file URL without arming watchdog listeners', () => {
    const slot = createStatusSlot();
    const windowStub = runClassicWatchdog({ protocol: 'file:', slot });
    expect(slot.hidden).toBe(false);
    expect(slot.textContent).toBe(STATUS_LOAD_FAILURE_SENTENCE);
    expect(windowStub.listenerTypes()).toEqual([]);
  });

  it('shows the load-failure sentence and disarms the watchdog for pre-boot errors', () => {
    for (const type of ['error', 'unhandledrejection']) {
      const slot = createStatusSlot();
      const windowStub = runClassicWatchdog({ protocol: 'http:', slot });
      expect(windowStub.listenerTypes()).toEqual(['error', 'janissary-demo-booted', 'unhandledrejection']);
      expect(windowStub.listenerCaptures('error')).toEqual([true]);
      expect(slot.hidden).toBe(true);
      expect(slot.textContent).toBe(STATUS_LOADING_SENTENCE);
      windowStub.dispatch(type, { type });
      expect(slot.hidden).toBe(false);
      expect(slot.textContent).toBe(STATUS_LOAD_FAILURE_SENTENCE);
      expect(windowStub.listenerTypes()).toEqual([]);
      slot.textContent = 'after disarm';
      windowStub.dispatch(type, { type });
      expect(slot.textContent).toBe('after disarm');
    }
  });

  it('disarms the watchdog on the boot event so later errors and rejections are ignored', () => {
    const slot = createStatusSlot();
    const windowStub = runClassicWatchdog({ protocol: 'http:', slot });
    expect(windowStub.listenerTypes()).toEqual(['error', 'janissary-demo-booted', 'unhandledrejection']);
    windowStub.dispatch('janissary-demo-booted', { type: 'janissary-demo-booted' });
    expect(windowStub.listenerTypes()).toEqual([]);
    expect(slot.hidden).toBe(true);
    expect(slot.textContent).toBe(STATUS_LOADING_SENTENCE);
    windowStub.dispatch('error', { type: 'error' });
    windowStub.dispatch('unhandledrejection', { type: 'unhandledrejection' });
    expect(slot.hidden).toBe(true);
    expect(slot.textContent).toBe(STATUS_LOADING_SENTENCE);
  });
});
