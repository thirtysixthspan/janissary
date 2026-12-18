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
const GLTF_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const GLTF_COMPONENT_BYTES = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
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
