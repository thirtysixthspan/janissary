// Structural checks for the shipped Yusuf demo (requirements 1-8 of
// product/plans/ready/three-js-janissary-soldier-demo.md). These test the web
// deliverable as files: what the page loads, what it says, and whether the
// model is a valid glTF within budget. They do not test the model's geometry,
// textures or animation, the page's motion or input code, or the Blender
// scripts.
//
// Vendored Three.js pin (refreshing it is a manual step):
//   version   0.187.0
//   integrity sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==
//   shasum    face29ee2de9bcc31a1b573a76f224e35e0b2894
// When refreshing: verify the archive against that integrity, run
// `$janissary/scripts/run.mjs check-malicious-package three@<version>`, copy the
// upstream files, and update the digest table below.

import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const { join, posix, resolve } = path;

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const DEMO = join(ROOT, 'demo', 'yusuf');

const THREE_PIN = { version: '0.187.0', revision: '187' };

const VENDORED_FILES = [
  ['vendor/three/LICENSE', '8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc'],
  ['vendor/three/build/three.core.js', '613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578'],
  ['vendor/three/build/three.module.js', '104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341'],
  ['vendor/three/examples/jsm/loaders/GLTFLoader.js', '532ac726e120039acbcd6cf54328c57acbf7b438176afaa6951257126d11bff1'],
  ['vendor/three/examples/jsm/utils/BufferGeometryUtils.js', '7bda2a8ba836b2bcf67cb938d4b9e1bb5d1b1bc616817103ed858c0b58296ce7'],
  ['vendor/three/examples/jsm/utils/SkeletonUtils.js', 'b1632a703206c3d830de9fcbe515696770d04b71a15ee6b50afa6d2c3298c86f'],
];

// Extensions GLTFLoader supports with the viewer's plain loader setup (no
// Draco, KTX2 or meshopt decoders are configured by demo/yusuf/src/model.js).
const SUPPORTED_EXTENSIONS = new Set([
  'KHR_materials_anisotropy',
  'KHR_materials_clearcoat',
  'KHR_materials_emissive_strength',
  'KHR_materials_ior',
  'KHR_materials_sheen',
  'KHR_materials_specular',
  'KHR_materials_unlit',
  'KHR_mesh_quantization',
  'KHR_texture_transform',
  'EXT_texture_webp',
]);

const EXACT_TEXT = {
  title: '<title>Janissary</title>',
  accessibleName: 'aria-label="Rotating 3D rendering of a Janissary soldier"',
  loading: 'Loading 3D viewer…',
  webglFailure: 'This demo requires WebGL, which is unavailable in this browser.',
  loadFailure: 'This demo could not load its 3D viewer.',
};

const scratchDirs = [];

afterEach(async () => {
  while (scratchDirs.length > 0) {
    await rm(scratchDirs.pop(), { recursive: true, force: true });
  }
});

async function scratchCopy() {
  const dir = await mkdtemp(join(tmpdir(), 'yusuf-demo-'));
  scratchDirs.push(dir);
  await cp(DEMO, dir, { recursive: true });
  return dir;
}

async function walk(dir, base = dir) {
  const files = [];
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.pop();
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        pending.push(full);
      } else {
        files.push(full.slice(base.length + 1));
      }
    }
  }
  return files.toSorted((a, b) => a.localeCompare(b));
}

const IMPORT_PATTERNS = [
  /\b(?:import|export)\b[^'"();]*?\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
];

function extractSpecifiers(source) {
  const found = new Set();
  for (const pattern of IMPORT_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      found.add(match[1]);
    }
  }
  return [...found];
}

function parseHtml(html) {
  const importMapMatch = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  const importMap = importMapMatch ? JSON.parse(importMapMatch[1]) : { imports: {} };
  const scripts = [];
  for (const match of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const attrs = match[1];
    if (attrs.includes('type="importmap"')) {
      continue;
    }
    const src = attrs.match(/\bsrc="([^"]+)"/);
    scripts.push(src ? { kind: 'external', value: src[1] } : { kind: 'inline', value: match[2] });
  }
  const styles = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  return { importMap, scripts, styles };
}

function resolveSpecifier(specifier, importer, importMap) {
  let current = specifier;
  let from = importer;
  for (;;) {
    if (/^(?:https?:)?\/\//.test(current)) {
      return { external: current };
    }
    if (current.startsWith('./') || current.startsWith('../') || current.startsWith('/')) {
      return { path: posix.normalize(posix.join(posix.dirname(from), current)).replace(/^\//, '') };
    }
    const imports = importMap.imports ?? {};
    if (Object.hasOwn(imports, current)) {
      current = imports[current];
      from = 'index.html';
      continue;
    }
    const prefix = Object.keys(imports).find((key) => key.endsWith('/') && current.startsWith(key));
    if (prefix) {
      current = imports[prefix] + current.slice(prefix.length);
      from = 'index.html';
      continue;
    }
    return { bare: current };
  }
}

async function checkDelivery(root) {
  const errors = [];
  const html = await readFile(join(root, 'index.html'), 'utf8');
  const { importMap, scripts, styles } = parseHtml(html);
  for (const href of styles) {
    if (!existsSync(join(root, href))) {
      errors.push(`missing stylesheet ${href}`);
    }
  }
  const queue = [];
  for (const script of scripts) {
    if (script.kind === 'external') {
      queue.push([script.value, 'index.html']);
    } else {
      for (const specifier of extractSpecifiers(script.value)) {
        queue.push([specifier, 'index.html']);
      }
    }
  }
  const reached = new Set();
  while (queue.length > 0) {
    const [specifier, importer] = queue.shift();
    const resolved = resolveSpecifier(specifier, importer, importMap);
    if (resolved.external) {
      errors.push(`external runtime target ${resolved.external} from ${importer}`);
      continue;
    }
    if (resolved.bare) {
      errors.push(`unmapped bare specifier ${resolved.bare} from ${importer}`);
      continue;
    }
    const path = resolved.path;
    if (path.startsWith('..')) {
      errors.push(`module ${specifier} from ${importer} escapes demo/yusuf/`);
      continue;
    }
    if (reached.has(path)) {
      continue;
    }
    reached.add(path);
    if (!existsSync(join(root, path))) {
      errors.push(`missing module ${path} (imported by ${importer})`);
      continue;
    }
    if (/\.(?:js|mjs)$/.test(path)) {
      const source = await readFile(join(root, path), 'utf8');
      for (const next of extractSpecifiers(source)) {
        queue.push([next, path]);
      }
    }
  }
  const modelSource = await readFile(join(root, 'src', 'model.js'), 'utf8');
  const modelMatch = modelSource.match(/MODEL_URL\s*=\s*['"]([^'"]+)['"]/);
  if (!modelMatch) {
    errors.push('the viewer declares no MODEL_URL');
  } else if (!existsSync(join(root, modelMatch[1]))) {
    errors.push(`missing model ${modelMatch[1]}`);
  }
  return { errors, reached };
}

function decodeGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const binHeader = 20 + jsonLength;
  const binLength = view.getUint32(binHeader, true);
  const bin = bytes.subarray(binHeader + 8, binHeader + 8 + binLength);
  return { json, bin };
}

function encodeGlb(json, bin) {
  const jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const padJson = (4 - (jsonBytes.length % 4)) % 4;
  const paddedJson = Buffer.concat([jsonBytes, Buffer.alloc(padJson, 0x20)]);
  const padBin = (4 - (bin.length % 4)) % 4;
  const paddedBin = Buffer.concat([bin, Buffer.alloc(padBin, 0)]);
  const total = 12 + 8 + paddedJson.length + 8 + paddedBin.length;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46_54_6c_67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(paddedJson.length, 12);
  out.writeUInt32LE(0x4e_4f_53_4a, 16);
  paddedJson.copy(out, 20);
  const binHeader = 20 + paddedJson.length;
  out.writeUInt32LE(paddedBin.length, binHeader);
  out.writeUInt32LE(0x00_4e_49_42, binHeader + 4);
  paddedBin.copy(out, binHeader + 8);
  return out;
}

function validateGlb(bytes) {
  if (bytes.length < 20) {
    return { errors: ['file is too short for a GLB header'], json: null };
  }
  const errors = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46_54_6c_67) {
    errors.push('wrong magic');
  }
  if (view.getUint32(4, true) !== 2) {
    errors.push('glTF version is not 2');
  }
  if (view.getUint32(8, true) !== bytes.length) {
    errors.push('declared length does not match the file');
  }
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + length;
    if (end > bytes.length) {
      errors.push('chunk runs past the end of the file');
      break;
    }
    if (type === 0x4e_4f_53_4a) {
      if (json) {
        errors.push('more than one JSON chunk');
      }
      try {
        json = JSON.parse(new TextDecoder().decode(bytes.subarray(start, end)));
      } catch {
        errors.push('JSON chunk is not valid JSON');
      }
    } else if (type === 0x00_4e_49_42) {
      if (bin) {
        errors.push('more than one BIN chunk');
      }
      bin = bytes.subarray(start, end);
    } else {
      errors.push(`unknown chunk type 0x${type.toString(16)}`);
    }
    offset = end;
  }
  if (!json) {
    errors.push('no JSON chunk');
  }
  if (!bin) {
    errors.push('no BIN chunk');
  }
  if (json) {
    const binLength = bin ? bin.length : 0;
    const buffers = json.buffers ?? [];
    for (const buffer of buffers) {
      if (buffer.uri) {
        errors.push('external buffer');
      }
    }
    const bufferViews = json.bufferViews ?? [];
    for (const [index, bufferView] of bufferViews.entries()) {
      const start = bufferView.byteOffset ?? 0;
      if (start + bufferView.byteLength > binLength) {
        errors.push(`bufferView ${index} is outside the BIN chunk`);
      }
    }
    const images = json.images ?? [];
    for (const [index, image] of images.entries()) {
      if (image.uri) {
        errors.push(`image ${index} is not embedded`);
      } else if (image.bufferView === undefined) {
        errors.push(`image ${index} has no bufferView`);
      }
    }
    const required = json.extensionsRequired ?? [];
    for (const extension of required) {
      if (!SUPPORTED_EXTENSIONS.has(extension)) {
        errors.push(`required extension ${extension} is not supported by the configured loader`);
      }
    }
  }
  return { errors, json };
}

async function topLevelGlbs(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const models = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.glb'));
  return models.map((entry) => entry.name);
}

async function fileSize(file) {
  const info = await stat(file);
  return info.size;
}

async function directorySize(dir) {
  let total = 0;
  const files = await walk(dir);
  for (const file of files) {
    total += await fileSize(join(dir, file));
  }
  return total;
}

describe('delivery', () => {
  it('serves every runtime file from demo/yusuf/ with no external target', async () => {
    const { errors, reached } = await checkDelivery(DEMO);
    expect(errors).toEqual([]);
    expect(reached.has('vendor/three/examples/jsm/loaders/GLTFLoader.js')).toBe(true);
    expect(reached.has('vendor/three/build/three.module.js')).toBe(true);
  });

  it('fails delivery when an imported vendor helper is missing', async () => {
    const dir = await scratchCopy();
    await rm(join(dir, 'vendor/three/examples/jsm/utils/SkeletonUtils.js'));
    const { errors } = await checkDelivery(dir);
    expect(errors.some((error) => error.includes('SkeletonUtils.js'))).toBe(true);
  });

  it('fails delivery when the model URL is broken', async () => {
    const dir = await scratchCopy();
    const modelPath = join(dir, 'src', 'model.js');
    const source = await readFile(modelPath, 'utf8');
    await writeFile(modelPath, source.replace('./yusuf.glb', './missing.glb'));
    const { errors } = await checkDelivery(dir);
    expect(errors.some((error) => error.includes('missing.glb'))).toBe(true);
  });
});

describe('vendored three.js', () => {
  it('holds the pinned Three.js file set with matching digests', async () => {
    const files = await walk(join(DEMO, 'vendor', 'three'));
    const expected = VENDORED_FILES.map(([path]) => path.slice('vendor/three/'.length)).toSorted((a, b) => a.localeCompare(b));
    expect(files).toEqual(expected);
    for (const [path, digest] of VENDORED_FILES) {
      const bytes = await readFile(join(DEMO, path));
      expect(createHash('sha256').update(bytes).digest('hex'), path).toBe(digest);
    }
  });

  it('reports the pinned revision', async () => {
    const module = await import(pathToFileURL(join(DEMO, 'vendor/three/build/three.module.js')).href);
    expect(THREE_PIN.version).toBe(`0.${module.REVISION}.0`);
  });
});

describe('model', () => {
  it('ships exactly one top-level GLB within 12 MB', async () => {
    const models = await topLevelGlbs(DEMO);
    expect(models).toEqual(['yusuf.glb']);
    expect(await fileSize(join(DEMO, models[0]))).toBeLessThanOrEqual(12 * 1024 * 1024);
  });

  it('is a well-formed GLB whose views and images fit the BIN chunk', async () => {
    const bytes = await readFile(join(DEMO, 'yusuf.glb'));
    const { errors } = validateGlb(bytes);
    expect(errors).toEqual([]);
  });

  it('fails validation when the BIN chunk is malformed', async () => {
    const bytes = await readFile(join(DEMO, 'yusuf.glb'));
    const broken = Buffer.from(bytes);
    const jsonLength = broken.readUInt32LE(12);
    const binHeader = 20 + jsonLength;
    broken.writeUInt32LE(0x00_4e_49_43, binHeader + 4);
    const { errors } = validateGlb(broken);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('fails validation when a required extension has no loader support', async () => {
    const bytes = await readFile(join(DEMO, 'yusuf.glb'));
    const { json, bin } = decodeGlb(bytes);
    json.extensionsRequired = [...(json.extensionsRequired ?? []), 'KHR_needs_a_decoder'];
    const { errors } = validateGlb(encodeGlb(json, bin));
    expect(errors.some((error) => error.includes('KHR_needs_a_decoder'))).toBe(true);
  });

  it('keeps the shipped files within the size budgets', async () => {
    const entries = await readdir(DEMO, { withFileTypes: true });
    let shipped = 0;
    for (const entry of entries) {
      if (entry.isDirectory() && (entry.name === 'reference' || entry.name === 'source')) {
        continue;
      }
      shipped += entry.isFile() ? await fileSize(join(DEMO, entry.name)) : await directorySize(join(DEMO, entry.name));
    }
    expect(shipped).toBeLessThanOrEqual(15 * 1024 * 1024);
    expect(await directorySize(join(DEMO, 'source'))).toBeLessThanOrEqual(10 * 1024 * 1024);
  });
});

describe('page text', () => {
  it('carries the title, accessible name, loading line and both failure sentences', async () => {
    const html = await readFile(join(DEMO, 'index.html'), 'utf8');
    const moduleNames = await readdir(join(DEMO, 'src'));
    const modules = await Promise.all(moduleNames.map((name) => readFile(join(DEMO, 'src', name), 'utf8')));
    const all = html + '\n' + modules.join('\n');
    expect(html).toContain(EXACT_TEXT.title);
    expect(html).toContain(EXACT_TEXT.accessibleName);
    expect(all).toContain(EXACT_TEXT.loading);
    expect(all).toContain(EXACT_TEXT.webglFailure);
    expect(all).toContain(EXACT_TEXT.loadFailure);
  });
});
