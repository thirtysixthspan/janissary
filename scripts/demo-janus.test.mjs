import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const DEMO = path.resolve('demo/janus');
const VENDOR = path.join(DEMO, 'vendor/three');
const MB = 1024 * 1024;

const html = readFileSync(path.join(DEMO, 'index.html'), 'utf8');
const moduleDir = path.join(DEMO, 'js');
const modules = readdirSync(moduleDir)
  .filter((name) => name.endsWith('.js'))
  .map((name) => ({ file: path.join(moduleDir, name), source: readFileSync(path.join(moduleDir, name), 'utf8') }));

function attributeValues(tag, attribute) {
  const pattern = new RegExp(String.raw`<${tag}\b[^>]*\b${attribute}="([^"]+)"`, 'g');
  return [...html.matchAll(pattern)].map((match) => match[1]);
}

function importMap() {
  const match = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  return JSON.parse(match[1]).imports;
}

function isRelative(url) {
  return !/^[a-z][a-z\d+.-]*:/i.test(url) && !url.startsWith('/') && !url.startsWith('//');
}

function resolveSpecifier(specifier, fromFile) {
  if (specifier.startsWith('.')) return path.resolve(path.dirname(fromFile), specifier);
  for (const [prefix, target] of Object.entries(importMap())) {
    if (specifier === prefix) return path.resolve(DEMO, target);
    if (prefix.endsWith('/') && specifier.startsWith(prefix)) return path.resolve(DEMO, target + specifier.slice(prefix.length));
  }
  return null;
}

function moduleSpecifiers(source) {
  const found = new Set();
  for (const match of source.matchAll(/\bimport\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)) found.add(match[1]);
  for (const match of source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) found.add(match[1]);
  for (const match of source.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g)) found.add(match[1]);
  return [...found];
}

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  });
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function totalSize(files) {
  return files.reduce((sum, file) => sum + statSync(file).size, 0);
}

function readGlb(file) {
  const buffer = readFileSync(file);
  const length = buffer.readUInt32LE(12);
  return {
    magic: buffer.toString('ascii', 0, 4),
    version: buffer.readUInt32LE(4),
    chunkType: buffer.readUInt32LE(16),
    json: JSON.parse(buffer.toString('utf8', 20, 20 + length)),
  };
}

describe('demo/janus static delivery', () => {
  it('loads every script, stylesheet, and import-map entry from a relative file under demo/janus', () => {
    const urls = [...attributeValues('script', 'src'), ...attributeValues('link', 'href'), ...Object.values(importMap())];
    expect(urls.length).toBeGreaterThan(3);
    for (const url of urls) {
      expect(isRelative(url), url).toBe(true);
      const target = path.resolve(DEMO, url);
      expect(target.startsWith(DEMO + path.sep), url).toBe(true);
      if (!url.endsWith('/')) expect(existsSync(target), url).toBe(true);
    }
  });

  it('resolves every import in the hand-written modules to a file under demo/janus', () => {
    for (const { file, source } of modules) {
      for (const specifier of moduleSpecifiers(source)) {
        const target = resolveSpecifier(specifier, file);
        expect(target, `${path.basename(file)} imports ${specifier}`).not.toBeNull();
        expect(target.startsWith(DEMO + path.sep), specifier).toBe(true);
        expect(existsSync(target), `${path.basename(file)} imports ${specifier}`).toBe(true);
      }
    }
  });

  it('names no other host in the page or its hand-written modules', () => {
    for (const source of [html, ...modules.map((entry) => entry.source)]) {
      expect(source).not.toMatch(/https?:\/\//);
    }
  });
});

describe('vendored Three.js', () => {
  const MANIFEST = 'vendored.json';
  const manifest = JSON.parse(readFileSync(path.join(VENDOR, MANIFEST), 'utf8'));

  it('ships the module build with the upstream licence', () => {
    for (const file of ['build/three.module.js', 'build/three.core.js', 'LICENSE']) {
      expect(existsSync(path.join(VENDOR, file)), file).toBe(true);
    }
    expect(readFileSync(path.join(VENDOR, 'LICENSE'), 'utf8')).toMatch(/MIT License/);
  });

  it('is release 187', async () => {
    const three = await import(pathToFileURL(path.join(VENDOR, 'build/three.module.js')).href);
    expect(three.REVISION).toBe('187');
  });

  it('matches its integrity manifest file for file', () => {
    const byPath = (left, right) => left.localeCompare(right);
    const onDisk = filesUnder(VENDOR)
      .map((file) => path.relative(VENDOR, file).split(path.sep).join('/'))
      .filter((relative) => relative !== MANIFEST)
      .toSorted(byPath);
    expect(onDisk).toEqual(Object.keys(manifest.files).toSorted(byPath));
    for (const relative of onDisk) {
      expect(sha256(path.join(VENDOR, relative)), relative).toBe(manifest.files[relative]);
    }
  });

  it('records the vendored release in its manifest', async () => {
    const three = await import(pathToFileURL(path.join(VENDOR, 'build/three.module.js')).href);
    expect(manifest.name).toBe('three');
    expect(manifest.version).toMatch(new RegExp(String.raw`^0\.${three.REVISION}\.\d+$`));
    expect(manifest.tarball).toBe(`https://registry.npmjs.org/${manifest.name}/-/${manifest.name}-${manifest.version}.tgz`);
    expect(manifest.integrity).toMatch(/^sha512-[A-Za-z\d+/]{86}==$/);
  });
});

describe('the model', () => {
  const glbs = readdirSync(DEMO).filter((name) => name.endsWith('.glb'));

  it('is exactly one binary glTF 2.0 file within 12 MB', () => {
    expect(glbs).toHaveLength(1);
    const file = path.join(DEMO, glbs[0]);
    expect(statSync(file).size).toBeLessThanOrEqual(12 * MB);
    const glb = readGlb(file);
    expect(glb.magic).toBe('glTF');
    expect(glb.version).toBe(2);
    expect(glb.chunkType).toBe(0x4e_4f_53_4a);
    expect(glb.json.asset.version).toBe('2.0');
  });

  it('requires only extensions the vendored loader reads, with the Draco decoder present when needed', () => {
    const { json } = readGlb(path.join(DEMO, glbs[0]));
    const loader = readFileSync(path.join(VENDOR, 'examples/jsm/loaders/GLTFLoader.js'), 'utf8');
    const required = json.extensionsRequired ?? [];
    for (const extension of required) expect(loader, extension).toContain(`'${extension}'`);
    if (required.includes('KHR_draco_mesh_compression')) {
      for (const file of ['draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
        expect(existsSync(path.join(VENDOR, 'examples/jsm/libs/draco/gltf', file)), file).toBe(true);
      }
    }
  });

  it('keeps the page files within 15 MB and the build sources within 10 MB', () => {
    const shipped = filesUnder(DEMO).filter((file) => {
      const relative = path.relative(DEMO, file).split(path.sep)[0];
      return relative !== 'source' && relative !== 'reference';
    });
    expect(totalSize(shipped)).toBeLessThanOrEqual(15 * MB);
    expect(totalSize(filesUnder(path.join(DEMO, 'source')))).toBeLessThanOrEqual(10 * MB);
  });
});

describe('page text', () => {
  const shipped = [html, ...modules.map((entry) => entry.source)].join('\n');

  it('titles the tab and names the canvas', () => {
    expect(html).toMatch(/<title>Janissary<\/title>/);
    expect(html).toMatch(/<canvas\b[^>]*aria-label="Rotating 3D rendering of a Janissary soldier"/);
    const described = /<canvas\b[^>]*aria-describedby="([^"]+)"/.exec(html)[1];
    expect(html).toMatch(new RegExp(`id="${described}"[^>]*>[^<]*arrow keys`));
  });

  it('carries the loading line and both failure messages exactly', () => {
    expect(html).toContain('Loading 3D viewer…');
    expect(shipped).toContain('This demo requires WebGL, which is unavailable in this browser.');
    expect(shipped).toContain('This demo could not load its 3D viewer.');
  });
});
