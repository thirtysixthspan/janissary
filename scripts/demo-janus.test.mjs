import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const DEMO_DIR = path.resolve('demo/janus');
const INDEX_HTML = readFileSync(path.join(DEMO_DIR, 'index.html'), 'utf8');
const SOLDIER_JS = readFileSync(path.join(DEMO_DIR, 'soldier.js'), 'utf8');
const LOAD_FAILED = 'This demo could not load its 3D viewer.';
const WEBGL_UNAVAILABLE = 'This demo requires WebGL, which is unavailable in this browser.';
const BUNDLE_SHA256 = 'fb21626de00e3407b77f40a7b6663c02b30a44aceddfe67e5fdcaa84f8d85a6b';

function scriptTags(html) {
  return [...html.matchAll(/<script([^>]*)>(.*?)<\/script>/gs)].map((match) => ({
    attributes: match[1],
    body: match[2],
    index: match.index,
    tag: match[0],
  }));
}

function attribute(tag, name) {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`));
  return match ? match[1] : undefined;
}

function runSoldierScript({ hasThree = true, trialContext = {}, trialContextThrows = false, rendererThrows = false } = {}) {
  const status = { textContent: '', style: {} };
  const canvas = { id: 'janus-canvas' };
  const trialCanvas = {
    getContext() {
      if (trialContextThrows) {
        throw new Error('trial context failed');
      }
      return trialContext;
    },
  };
  const documentFake = {
    querySelector(selector) {
      if (selector === '#janus-status') {
        return status;
      }
      if (selector === '#janus-canvas') {
        return canvas;
      }
      return null;
    },
    createElement() {
      return trialCanvas;
    },
  };
  const windowFake = { innerWidth: 800, innerHeight: 600 };
  const rendererCalls = [];
  const setSizeCalls = [];
  const renderCalls = [];
  class FakeWebGLRenderer {
    constructor(options) {
      rendererCalls.push(options);
      if (rendererThrows) {
        throw new Error('renderer failed');
      }
      this.setSize = (...args) => {
        setSizeCalls.push(args);
      };
      this.render = (...args) => {
        renderCalls.push(args);
      };
    }
  }
  class FakeScene {}
  class FakePerspectiveCamera {
    constructor(...args) {
      this.args = args;
      const position = {
        values: null,
        set(...values) {
          position.values = values;
        },
      };
      this.position = position;
    }
  }
  const sandbox = { document: documentFake, window: windowFake };
  if (hasThree) {
    sandbox.THREE = {
      WebGLRenderer: FakeWebGLRenderer,
      Scene: FakeScene,
      PerspectiveCamera: FakePerspectiveCamera,
    };
  }
  vm.createContext(sandbox);
  new vm.Script(SOLDIER_JS).runInContext(sandbox);
  return { status, canvas, window: windowFake, rendererCalls, setSizeCalls, renderCalls };
}

describe('demo/janus file-based page shell', () => {
  it('loads only relative classic scripts and a relative stylesheet that exist on disk', () => {
    const tags = scriptTags(INDEX_HTML);
    const external = tags.filter((tag) => attribute(tag.tag, 'src') !== undefined);
    expect(external).toHaveLength(2);
    for (const tag of external) {
      const src = attribute(tag.tag, 'src');
      expect(src.startsWith('http://') || src.startsWith('https://') || src.startsWith('//') || src.startsWith('/')).toBe(false);
      expect(tag.tag).not.toContain('type="module"');
      expect(existsSync(path.join(DEMO_DIR, src))).toBe(true);
    }
    expect(INDEX_HTML).not.toContain('type="importmap"');
    expect(INDEX_HTML).not.toMatch(/(?:src|href)="https?:\/\//);
    expect(INDEX_HTML).toContain('<link rel="stylesheet" href="styles.css">');
    expect(existsSync(path.join(DEMO_DIR, 'styles.css'))).toBe(true);
    expect(existsSync(path.join(DEMO_DIR, 'vendor/three-0.187.0/LICENSE'))).toBe(true);
  });

  it('defines the load-failure helper inline before both external scripts, each carrying onerror', () => {
    const tags = scriptTags(INDEX_HTML);
    const inline = tags.filter((tag) => attribute(tag.tag, 'src') === undefined);
    const external = tags.filter((tag) => attribute(tag.tag, 'src') !== undefined);
    expect(inline).toHaveLength(1);
    expect(inline[0].body).toContain('janusScriptLoadFailed');
    expect(inline[0].body).toContain(LOAD_FAILED);
    expect(inline[0].body).toContain('window.janusFirstFrameRendered');
    for (const tag of external) {
      expect(inline[0].index).toBeLessThan(tag.index);
      expect(attribute(tag.tag, 'onerror')).toBe('janusScriptLoadFailed()');
    }
    expect(INDEX_HTML).toContain('id="janus-canvas"');
    expect(INDEX_HTML).toContain('id="janus-status"');
  });

  it('carries the exact title, accessible name, and loading line', () => {
    expect(INDEX_HTML).toContain('<title>Janissary</title>');
    expect(INDEX_HTML).toContain('aria-label="Rotating 3D rendering of a Janissary soldier"');
    expect(INDEX_HTML).toContain('>Loading 3D viewer…<');
    const statusSlot = INDEX_HTML.match(/<div[^>]*id="janus-status"[^>]*>/);
    expect(statusSlot).not.toBeNull();
    expect(statusSlot[0]).toContain('role="status"');
    expect(statusSlot[0]).toContain('aria-live="polite"');
  });

  it('shows both failure sentences and names the first-frame flag in both script files', () => {
    expect(SOLDIER_JS).toContain(WEBGL_UNAVAILABLE);
    expect(SOLDIER_JS).toContain(LOAD_FAILED);
    expect(SOLDIER_JS).toContain('window.janusFirstFrameRendered');
    expect(INDEX_HTML).toContain(LOAD_FAILED);
    expect(INDEX_HTML).toContain('window.janusFirstFrameRendered');
  });

  it('compiles soldier.js as a classic script with its vendored-global guard before renderer creation', () => {
    expect(() => new vm.Script(SOLDIER_JS)).not.toThrow();
    expect(SOLDIER_JS.indexOf(LOAD_FAILED)).toBeGreaterThan(-1);
    expect(SOLDIER_JS.indexOf(LOAD_FAILED)).toBeLessThan(SOLDIER_JS.indexOf('WebGLRenderer'));
    expect(SOLDIER_JS.indexOf("typeof THREE === 'undefined'")).toBeLessThan(SOLDIER_JS.indexOf('WebGLRenderer'));
  });

  it('evaluates the vendored bundle as THREE revision 187 with RoomEnvironment', () => {
    const bundleBytes = readFileSync(path.join(DEMO_DIR, 'vendor/three-0.187.0/three.global.js'));
    expect(createHash('sha256').update(bundleBytes).digest('hex')).toBe(BUNDLE_SHA256);
    const stubConsole = {
      debug() {},
      error() {},
      info() {},
      log() {},
      warn() {},
    };
    const sandbox = { console: stubConsole };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    new vm.Script(bundleBytes.toString('utf8')).runInContext(sandbox);
    expect(sandbox.console).toBe(stubConsole);
    expect(sandbox.console).not.toBe(console);
    expect(sandbox.THREE.REVISION).toBe('187');
    expect(typeof sandbox.THREE.RoomEnvironment).toBe('function');
  });
});

// Real WebGL context creation still needs the manual browser check; these fakes cannot prove it.
describe('demo/janus soldier.js startup paths', () => {
  it('shows the load-failure sentence and creates no renderer when the vendored global is missing', () => {
    const result = runSoldierScript({ hasThree: false });
    expect(result.status.textContent).toBe(LOAD_FAILED);
    expect(result.rendererCalls).toHaveLength(0);
    expect(result.window.janusFirstFrameRendered).not.toBe(true);
  });

  it('shows the WebGL sentence and creates no renderer when the trial context is unavailable', () => {
    const result = runSoldierScript({ trialContext: null });
    expect(result.status.textContent).toBe(WEBGL_UNAVAILABLE);
    expect(result.rendererCalls).toHaveLength(0);
    expect(result.window.janusFirstFrameRendered).not.toBe(true);
  });

  it('shows the WebGL sentence and creates no renderer when the trial context creation throws', () => {
    const result = runSoldierScript({ trialContextThrows: true });
    expect(result.status.textContent).toBe(WEBGL_UNAVAILABLE);
    expect(result.rendererCalls).toHaveLength(0);
    expect(result.window.janusFirstFrameRendered).not.toBe(true);
  });

  it('shows the WebGL sentence when renderer creation throws', () => {
    const result = runSoldierScript({ rendererThrows: true });
    expect(result.status.textContent).toBe(WEBGL_UNAVAILABLE);
    expect(result.rendererCalls).toHaveLength(1);
    expect(result.renderCalls).toHaveLength(0);
    expect(result.window.janusFirstFrameRendered).not.toBe(true);
    expect(result.status.style.display).not.toBe('none');
  });

  it('renders once, sets the first-frame flag, and hides the status on success', () => {
    const result = runSoldierScript();
    expect(result.rendererCalls).toEqual([{ canvas: result.canvas, alpha: true, antialias: true }]);
    expect(result.setSizeCalls).toEqual([[800, 600, false]]);
    expect(result.renderCalls).toHaveLength(1);
    expect(result.window.janusFirstFrameRendered).toBe(true);
    expect(result.status.style.display).toBe('none');
    expect(result.status.textContent).toBe('');
  });
});
