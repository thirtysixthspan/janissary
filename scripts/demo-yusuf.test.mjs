import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const { dirname, resolve, relative } = path;
const root = fileURLToPath(new URL('../demo/yusuf/', import.meta.url));
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const modules = readdirSync(root).filter(name => name.endsWith('.js'));
const mb = 1_000_000;

function sizeOf(path) {
  const info = statSync(path);
  if (info.isFile()) return info.size;
  return readdirSync(path).reduce((sum, name) => sum + sizeOf(resolve(path, name)), 0);
}

function expectLocalFile(specifier, importer) {
  expect(specifier, importer).toMatch(/^\.\.?\//u);
  const target = resolve(dirname(importer), specifier);
  expect(relative(root, target), importer).not.toMatch(/^\.\.(?:\/|$)/u);
  expect(statSync(target, { throwIfNoEntry: false }) !== undefined, target).toBe(true);
}

function moduleSpecifiers(source) {
  return [...source.matchAll(/(?:^\s*import\s*|\bfrom\s+|\bimport\()['"]([^'"]+)['"]/gmu)]
    .map(match => match[1]);
}

function expectSupportedExtensions(required) {
  const supported = new Set(['KHR_materials_sheen', 'KHR_materials_clearcoat', 'EXT_texture_webp',
    'KHR_draco_mesh_compression', 'KHR_mesh_quantization', 'KHR_texture_transform']);
  for (const extension of required) expect(supported.has(extension), extension).toBe(true);
  if (required.includes('KHR_draco_mesh_compression')) {
    for (const name of ['draco_decoder.wasm', 'draco_wasm_wrapper.js', 'draco_decoder.js']) {
      const path = resolve(root, 'vendor/addons/libs/draco', name);
      expect(statSync(path, { throwIfNoEntry: false })?.isFile(), path).toBe(true);
    }
  }
}

describe('Yusuf standalone viewer', () => {
  it('uses local modules, import-map targets and static assets', () => {
    const index = resolve(root, 'index.html');
    for (const match of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/gu)) {
      if (match[1] === 'data:,') continue;
      expectLocalFile(match[1], index);
    }
    const map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/u);
    const { imports } = JSON.parse(map[1]);
    for (const target of Object.values(imports)) expectLocalFile(target, index);
    expectLocalFile('./viewer.js', index);
    for (const name of ['index.html', ...modules]) {
      const path = resolve(root, name);
      const source = readFileSync(path, 'utf8');
      expect(source, name).not.toMatch(/https?:\/\//u);
      for (const specifier of moduleSpecifiers(source)) {
        if (specifier.startsWith('.')) {
          expectLocalFile(specifier, path);
        } else if (Object.hasOwn(imports, specifier)) {
          expectLocalFile(imports[specifier], index);
        } else {
          const prefix = Object.keys(imports).find(key => key.endsWith('/') && specifier.startsWith(key));
          expect(prefix, specifier).toBeDefined();
          expectLocalFile(imports[prefix] + specifier.slice(prefix.length), index);
        }
      }
    }
  });

  it('vendors Three.js r187 and its upstream license', async () => {
    const three = await import('../demo/yusuf/vendor/build/three.module.js');
    expect(three.REVISION).toBe('187');
    expect(readFileSync(resolve(root, 'vendor/LICENSE'), 'utf8')).toContain('MIT License');
  });

  it('ships one self-contained glTF binary within the delivery budgets', () => {
    const files = readdirSync(root);
    const models = files.filter(name => name.endsWith('.glb'));
    expect(models).toEqual(['yusuf.glb']);
    const model = readFileSync(resolve(root, models[0]));
    expect(model.length).toBeLessThanOrEqual(12 * mb);
    expect(model.toString('ascii', 0, 4)).toBe('glTF');
    expect(model.readUInt32LE(4)).toBe(2);
    expect(model.readUInt32LE(8)).toBe(model.length);
    expect(model.toString('ascii', 16, 20)).toBe('JSON');
    const end = 20 + model.readUInt32LE(12);
    expect(end).toBeLessThan(model.length);
    const gltf = JSON.parse(model.toString('utf8', 20, end));
    expect(gltf.asset.version).toBe('2.0');
    expectSupportedExtensions(gltf.extensionsRequired ?? []);
    for (const resource of [...gltf.buffers, ...gltf.images ?? []]) {
      expect(resource.uri).toBeUndefined();
    }
    const runtimeBytes = files.filter(name => name !== 'reference' && name !== 'source')
      .reduce((sum, name) => sum + sizeOf(resolve(root, name)), 0);
    expect(runtimeBytes).toBeLessThanOrEqual(15 * mb);
    expect(sizeOf(resolve(root, 'source'))).toBeLessThanOrEqual(10 * mb);
  });

  it('exposes the exact title, accessible name, and loading and failure messages', () => {
    expect(html).toContain('<title>Janissary</title>');
    expect(html).toContain('aria-label="Rotating 3D rendering of a Janissary soldier"');
    expect(html).toMatch(/aria-description="[^"]*arrow keys[^"]*"/u);
    expect(html).toContain('Loading 3D viewer…');
    expect(html).toContain('This demo could not load its 3D viewer.');
    expect(readFileSync(resolve(root, 'viewer.js'), 'utf8'))
      .toContain('This demo requires WebGL, which is unavailable in this browser.');
  });
});
