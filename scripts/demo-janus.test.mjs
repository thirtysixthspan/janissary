import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const VENDOR_DIR = path.resolve('demo/janus/vendor/three-0.187.0');
const BUNDLE_FILE = path.join(VENDOR_DIR, 'three.global.js');
const LICENSE_FILE = path.join(VENDOR_DIR, 'LICENSE');

function loadGlobalBundle() {
  const source = fs.readFileSync(BUNDLE_FILE, 'utf8');
  const context = vm.createContext({});
  new vm.Script(source, { filename: BUNDLE_FILE }).runInContext(context);
  return { context, source };
}

describe('demo/janus vendor bundle', () => {
  it('is a classic script that evaluates to the pinned Three.js revision', () => {
    const { context } = loadGlobalBundle();
    expect(context.THREE).toBeTypeOf('object');
    expect(context.THREE.REVISION).toBe('187');
    expect(context.THREE.RoomEnvironment).toBeTypeOf('function');
  });

  it('heads the bundle with the upstream license banner', () => {
    const { source } = loadGlobalBundle();
    const banner = source.split('\n', 5).join('\n');
    expect(banner).toContain('@license');
    expect(banner).toContain('Three.js Authors');
    expect(banner).toContain('SPDX-License-Identifier: MIT');
  });

  it('ships the upstream MIT license', () => {
    const license = fs.readFileSync(LICENSE_FILE, 'utf8');
    expect(license).toContain('The MIT License');
    expect(license).toContain('three.js authors');
  });
});
