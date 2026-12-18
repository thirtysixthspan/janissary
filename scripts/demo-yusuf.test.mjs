import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const { dirname, join, relative, resolve, sep } = path;
const root = fileURLToPath(new URL('../demo/yusuf/', import.meta.url));
const html = readFileSync(join(root, 'index.html'), 'utf8');
const mb = 1_000_000;

function filesIn(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

function checkDelivery(folder) {
  const index = join(folder, 'index.html');
  const document = new JSDOM(readFileSync(index, 'utf8')).window.document;
  const { imports } = JSON.parse(document.querySelector('[type="importmap"]').textContent);
  const visited = new Set();
  const models = new Set();

  function local(specifier, owner) {
    assert.match(specifier, /^\.\.?\//u);
    const path = resolve(dirname(owner), specifier);
    assert.ok(!relative(folder, path).split(sep).includes('..'), specifier);
    assert.ok(statSync(path, { throwIfNoEntry: false })?.isFile(), path);
    return path;
  }

  function follow(specifier, owner) {
    const key = Object.keys(imports).toSorted((a, b) => b.length - a.length)
      .find(name => name === specifier || (name.endsWith('/') && specifier.startsWith(name)));
    const path = key ? local(imports[key] + specifier.slice(key.length), index) : local(specifier, owner);
    if (visited.has(path)) return;
    visited.add(path);
    scan(readFileSync(path, 'utf8'), path);
  }

  function scan(source, owner) {
    for (const dependency of ts.preProcessFile(source, true, true).importedFiles) {
      follow(dependency.fileName, owner);
    }
    if (relative(folder, owner).startsWith('vendor/')) return;
    assert.doesNotMatch(source, /https?:\/\//u);
    for (const call of source.matchAll(/\.loadAsync\(\s*(['"])([^'"]+)\1\s*\)/gu)) {
      models.add(local(call[2], index));
    }
  }

  for (const link of document.querySelectorAll('link[href]')) {
    if (link.getAttribute('href') === 'data:,') continue;
    const path = local(link.getAttribute('href'), index);
    if (link.rel === 'stylesheet') {
      for (const [, url] of readFileSync(path, 'utf8').matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gu)) {
        local(url, path);
      }
    }
  }
  for (const script of document.querySelectorAll('script')) {
    if (script.src) follow(script.getAttribute('src'), index);
    else if (script.type !== 'importmap') scan(script.textContent, index);
  }
  assert.deepEqual([...models], [join(folder, 'yusuf.glb')]);
}

function checkVendor(folder) {
  const release = JSON.parse(readFileSync(join(folder, 'release.json')));
  assert.equal(release.package, 'three');
  assert.equal(release.version, '0.187.0');
  assert.equal(release.integrity,
    'sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==');
  const paths = filesIn(folder).map(path => relative(folder, path)).filter(name => name !== 'release.json');
  assert.deepEqual(new Set(paths), new Set(Object.keys(release.files)));
  for (const [name, { upstream, sha256 }] of Object.entries(release.files)) {
    assert.equal(upstream, name.replace(/^addons\//u, 'examples/jsm/'));
    assert.equal(createHash('sha256').update(readFileSync(join(folder, name))).digest('hex'), sha256, name);
  }
}

function validateModel(model) {
  assert.equal(model.toString('ascii', 0, 4), 'glTF');
  assert.equal(model.readUInt32LE(4), 2);
  assert.equal(model.readUInt32LE(8), model.length);
  assert.equal(model.toString('ascii', 16, 20), 'JSON');
  const bin = 20 + model.readUInt32LE(12);
  assert.ok(bin % 4 === 0 && bin + 8 <= model.length);
  const gltf = JSON.parse(model.toString('utf8', 20, bin));
  assert.equal(gltf.asset.version, '2.0');
  assert.equal(model.toString('ascii', bin + 4, bin + 8), 'BIN\0');
  const length = model.readUInt32LE(bin);
  assert.ok(length % 4 === 0 && bin + 8 + length === model.length, 'BIN length');
  assert.equal(gltf.buffers.length, 1);
  const [buffer] = gltf.buffers;
  assert.equal(buffer.uri, undefined);
  assert.ok(Number.isSafeInteger(buffer.byteLength) && buffer.byteLength > 0 &&
    length >= buffer.byteLength && length - buffer.byteLength < 4);
  for (const view of gltf.bufferViews) {
    const offset = view.byteOffset ?? 0;
    assert.equal(view.buffer, 0);
    assert.ok(Number.isSafeInteger(offset) && offset >= 0 && Number.isSafeInteger(view.byteLength) &&
      view.byteLength > 0 && offset + view.byteLength <= buffer.byteLength, 'buffer view bounds');
  }
  const images = gltf.images ?? [];
  for (const image of images) {
    assert.equal(image.uri, undefined);
    assert.ok(Number.isSafeInteger(image.bufferView) && gltf.bufferViews[image.bufferView], 'embedded image view');
    assert.ok(['image/png', 'image/jpeg', 'image/webp'].includes(image.mimeType));
  }
  const builtIn = new Set(['KHR_materials_sheen', 'KHR_materials_clearcoat', 'EXT_texture_webp',
    'KHR_mesh_quantization', 'KHR_texture_transform']);
  const required = gltf.extensionsRequired ?? [];
  for (const extension of required) {
    assert.ok(builtIn.has(extension), 'Unsupported required extension: ' + extension);
  }
}

function withFixture(fn) {
  const folder = mkdtempSync(join(tmpdir(), 'yusuf-viewer-'));
  try {
    cpSync(root, folder, { recursive: true });
    fn(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe('Yusuf standalone viewer', () => {
  it('resolves the runtime module graph and model from the page', () => checkDelivery(root));

  it('detects a missing transitive loader helper', () => withFixture(folder => {
    rmSync(join(folder, 'vendor/addons/utils/BufferGeometryUtils.js'));
    expect(() => checkDelivery(folder)).toThrow(/BufferGeometryUtils/u);
  }));

  it('detects an incorrect URL at the model load site', () => withFixture(folder => {
    const path = join(folder, 'viewer.js');
    writeFileSync(path, readFileSync(path, 'utf8').replace('./yusuf.glb', './missing.glb'));
    expect(() => checkDelivery(folder)).toThrow(/missing\.glb/u);
  }));

  it('verifies the pinned files and license before importing the renderer', async () => {
    checkVendor(join(root, 'vendor'));
    expect(readFileSync(join(root, 'vendor/LICENSE'), 'utf8')).toContain('MIT License');
    const { REVISION } = await import('../demo/yusuf/vendor/build/three.module.js');
    expect(REVISION).toBe('187');
  });

  it('detects an altered vendored module offline', () => withFixture(folder => {
    writeFileSync(join(folder, 'vendor/build/three.module.js'), 'export const REVISION = "187"');
    expect(() => checkVendor(join(folder, 'vendor'))).toThrow(/three\.module\.js/u);
  }));

  it('ships a self-contained model within all three size limits', () => {
    const paths = filesIn(root);
    const model = readFileSync(join(root, 'yusuf.glb'));
    expect(readdirSync(root).filter(name => name.endsWith('.glb'))).toEqual(['yusuf.glb']);
    validateModel(model);
    const bytes = files => files.reduce((sum, path) => sum + statSync(path).size, 0);
    expect(model.length).toBeLessThanOrEqual(12 * mb);
    expect(bytes(paths.filter(path => !/^(reference|source)\//u.test(relative(root, path))))).toBeLessThanOrEqual(15 * mb);
    expect(bytes(filesIn(join(root, 'source')))).toBeLessThanOrEqual(10 * mb);
  });

  it('rejects a damaged BIN chunk', () => {
    const model = readFileSync(join(root, 'yusuf.glb'));
    const bin = 20 + model.readUInt32LE(12);
    model.writeUInt32LE(4, bin);
    expect(() => validateModel(model)).toThrow(/BIN length/u);
  });

  it('rejects a model requiring an unconfigured decoder', () => {
    const model = readFileSync(join(root, 'yusuf.glb'));
    const bin = 20 + model.readUInt32LE(12);
    const gltf = JSON.parse(model.toString('utf8', 20, bin));
    gltf.extensionsRequired = ['KHR_draco_mesh_compression'];
    const json = Buffer.from(JSON.stringify(gltf));
    const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, ' ');
    json.copy(padded);
    const fixture = Buffer.concat([model.subarray(0, 20), padded, model.subarray(bin)]);
    fixture.writeUInt32LE(fixture.length, 8);
    fixture.writeUInt32LE(padded.length, 12);
    expect(() => validateModel(fixture)).toThrow(/KHR_draco_mesh_compression/u);
  });

  it('exposes the title, accessible canvas and loading and failure messages', () => {
    expect(html).toContain('<title>Janissary</title>');
    expect(html).toContain('aria-label="Rotating 3D rendering of a Janissary soldier"');
    expect(html).toMatch(/aria-description="[^"]*arrow keys[^"]*"/u);
    expect(html).toContain('Loading 3D viewer…');
    expect(html).toContain('This demo could not load its 3D viewer.');
    expect(readFileSync(join(root, 'viewer.js'), 'utf8'))
      .toContain('This demo requires WebGL, which is unavailable in this browser.');
  });
});
