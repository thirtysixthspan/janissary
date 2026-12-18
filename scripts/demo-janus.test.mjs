import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import { decodeImages, parseManifest, sortAndRound, validateManifest } from './demo-janus-reference.mjs';
import {
  ANCHOR_LIMIT,
  ANCHORS,
  CLOSEUP_MATERIALS as EXPECTED_CLOSEUPS,
  CONTACT_SHEET_PATH,
  LUMINANCE_LIMIT,
  PERIOD_LIMIT,
  REPORT_PATH,
  TURNAROUND_THRESHOLDS,
  WEBGL_MESSAGE,
  YAW_LIMIT,
  YAW_STEP,
  YUSUF_THRESHOLDS,
  anchorLab,
  bestYaw,
  chinRow,
  formatTable,
  materialCells,
  scoreMaterial,
  startStaticServer,
  yawSweep,
} from './demo-janus-compare.mjs';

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

const DEMO_DIR = path.resolve('demo/janus');
const INDEX_FILE = path.join(DEMO_DIR, 'index.html');
const STYLES_FILE = path.join(DEMO_DIR, 'styles.css');
const SOLDIER_FILE = path.join(DEMO_DIR, 'soldier.js');

const INDEX_SOURCE = fs.readFileSync(INDEX_FILE, 'utf8');
const STYLES_SOURCE = fs.readFileSync(STYLES_FILE, 'utf8');
const SOLDIER_SOURCE = fs.readFileSync(SOLDIER_FILE, 'utf8');

const LOADING_TEXT = 'Loading 3D viewer…';
const WEBGL_FAILURE_TEXT = 'This demo requires WebGL, which is unavailable in this browser.';
const LOAD_FAILURE_TEXT = 'This demo could not load its 3D viewer.';
const NOSCRIPT_TEXT = 'This demo requires JavaScript, which is disabled in this browser.';
const ACCESSIBLE_NAME = 'Rotating 3D rendering of a Janissary soldier';

function matches(source, pattern) {
  return [...source.matchAll(pattern)];
}

function scriptTags(html) {
  return matches(html, /<script\b[^>]*>/gi).map((match) => match[0]);
}

function externalScriptTags(html) {
  return scriptTags(html).filter((tag) => /\bsrc="/.test(tag));
}

function inlineScriptBodies(html) {
  return matches(html, /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi).map((match) => match[1]);
}

function stylesheetHrefs(html) {
  return matches(html, /<link\b[^>]*\brel="stylesheet"[^>]*>/gi).map((match) => /\bhref="([^"]+)"/.exec(match[0])[1]);
}

function noscriptBlocks(html) {
  return matches(html, /<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi).map((match) => match[1]);
}

function statusTag(html) {
  return /<div\b[^>]*\bid="status"[^>]*>/.exec(html)[0];
}

function statusText(html) {
  return /<div\b[^>]*\bid="status"[^>]*>([\s\S]*?)<\/div>/.exec(html)[1];
}

function readRule(css, selector) {
  const escaped = selector.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  const match = new RegExp(String.raw`(?:^|[{}])\s*${escaped}\s*\{([^}]*)\}`, 'm').exec(css);
  return match ? match[1] : '';
}

function createStatus() {
  return { dataset: { state: 'loading' }, textContent: LOADING_TEXT, hidden: false };
}

function createCanvasElement(options = {}, fillStyles = null) {
  const gradient = { addColorStop() {} };
  const canvas = {
    images: [],
    getContext: (type) => {
      if (type !== '2d') return {};
      if (options.failSceneConstruction) return null;
      return {
        createRadialGradient: () => gradient,
        createLinearGradient: () => gradient,
        createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
        getImageData: (x, y, width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
        putImageData: (image) => {
          canvas.images.push(image);
        },
        fillRect() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        bezierCurveTo() {},
        quadraticCurveTo() {},
        arc() {},
        ellipse() {},
        fill() {},
        stroke() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        scale() {},
        clip() {},
        setLineDash() {},
        set fillStyle(value) {
          fillStyles?.push(value);
        },
        set strokeStyle(value) {},
        set lineWidth(value) {},
        set globalAlpha(value) {},
        set globalCompositeOperation(value) {},
      };
    },
  };
  return canvas;
}

function createRenderHarness(options = {}) {
  const status = createStatus();
  const viewer = { clientWidth: 800, clientHeight: 600 };
  const observed = [];
  const listeners = [];
  const classes = new Set();
  const sizes = [];
  const sizeUpdateStyles = [];
  const pixelRatios = [];
  const fillStyles = [];
  let camera = null;
  let scene = null;
  let rendererOptions = null;
  let observerCallback = null;
  let animationLoop = null;
  let sizeCalls = 0;

  const renderer = {
    shadowMap: {},
    capabilities: { getMaxAnisotropy: () => 16 },
    setAnimationLoop(callback) {
      animationLoop = callback;
    },
    setPixelRatio(ratio) {
      pixelRatios.push(ratio);
    },
    setSize(width, height, updateStyle) {
      sizeCalls += 1;
      sizes.push([width, height]);
      sizeUpdateStyles.push(updateStyle);
      if (options.throwAfterFirstSize && sizeCalls > 1) throw new Error('setSize failed');
    },
    render(renderedScene, renderedCamera) {
      scene = renderedScene;
      camera = renderedCamera;
    },
  };

  const { context } = loadGlobalBundle();
  const bundleTHREE = context.THREE;
  const THREE = {};
  for (const key of Object.getOwnPropertyNames(bundleTHREE)) {
    THREE[key] = bundleTHREE[key];
  }
  const RealPerspectiveCamera = bundleTHREE.PerspectiveCamera;
  function WebGLRenderer(optionsArg) {
    rendererOptions = optionsArg;
    return renderer;
  }
  function PerspectiveCamera(...args) {
    camera = new RealPerspectiveCamera(...args);
    return camera;
  }
  THREE.WebGLRenderer = WebGLRenderer;
  THREE.PerspectiveCamera = PerspectiveCamera;
  context.THREE = THREE;

  context.document = {
    querySelector: (selector) => (selector === '#viewer' ? viewer : selector === '#status' ? status : null),
    createElement: () => createCanvasElement(options, fillStyles),
    body: {
      classList: {
        add: (...names) => {
          for (const name of names) classes.add(name);
        },
      },
    },
  };
  context.URLSearchParams = URLSearchParams;
  context.devicePixelRatio = options.devicePixelRatio ?? 1;
  context.performance = { now: () => 0 };
  context.location = { search: options.search ?? '' };
  context.window = {
    addEventListener(type, listener) {
      listeners.push([type, listener]);
    },
  };

  if (options.withObserver) {
    context.ResizeObserver = class {
      constructor(callback) {
        observerCallback = callback;
      }
      observe(target) {
        observed.push(target);
      }
    };
  }

  new vm.Script(SOLDIER_SOURCE, { filename: SOLDIER_FILE }).runInContext(context);

  return {
    status,
    viewer,
    observed,
    listeners,
    classes,
    sizes,
    sizeUpdateStyles,
    pixelRatios,
    fillStyles,
    camera,
    scene,
    renderer,
    THREE,
    context,
    rendererOptions,
    fireObserver: () => observerCallback(),
    get animationLoop() {
      return animationLoop;
    },
  };
}

describe('demo/janus page shell', () => {
  describe('file-based loading and offline assets', () => {
    it('links one relative stylesheet', () => {
      const hrefs = stylesheetHrefs(INDEX_SOURCE);
      expect(hrefs).toHaveLength(1);
      expect(hrefs[0]).toBe('styles.css');
    });

    it('loads the vendor global before the app script as classic scripts', () => {
      const tags = externalScriptTags(INDEX_SOURCE);
      expect(tags).toHaveLength(2);
      expect(tags[0]).toContain('src="vendor/three-0.187.0/three.global.js"');
      expect(tags[1]).toContain('src="soldier.js"');
      for (const tag of tags) {
        expect(tag).toContain('onerror="viewerScriptFailed()"');
      }
      const inline = inlineScriptBodies(INDEX_SOURCE);
      expect(inline).toHaveLength(1);
      expect(inline[0]).toContain('function viewerScriptFailed');
      expect(INDEX_SOURCE.indexOf('function viewerScriptFailed')).toBeLessThan(INDEX_SOURCE.indexOf('three.global.js'));
      expect(INDEX_SOURCE.indexOf('three.global.js')).toBeLessThan(INDEX_SOURCE.indexOf('soldier.js'));
    });

    it('uses no module syntax, import map, image, or remote URL', () => {
      expect(INDEX_SOURCE).not.toMatch(/type="module"/);
      expect(INDEX_SOURCE).not.toContain('importmap');
      expect(INDEX_SOURCE).not.toMatch(/<img\b/i);
      expect(INDEX_SOURCE).not.toMatch(/https?:\/\//);
    });

    it('resolves every referenced asset to a file under demo/janus', () => {
      const refs = [
        ...stylesheetHrefs(INDEX_SOURCE),
        ...externalScriptTags(INDEX_SOURCE).map((tag) => /\bsrc="([^"]+)"/.exec(tag)[1]),
      ];
      for (const ref of refs) {
        expect(ref.startsWith('/')).toBe(false);
        expect(fs.existsSync(path.join(DEMO_DIR, ref))).toBe(true);
      }
    });

    it('loads no image, font, or JSON at run time', () => {
      expect(STYLES_SOURCE).not.toContain('url(');
      for (const token of ['fetch', 'XMLHttpRequest', 'import(', 'TextureLoader', 'GLTFLoader', '.png', 'reference/', 'agent-images']) {
        expect(SOLDIER_SOURCE).not.toContain(token);
      }
    });
  });

  describe('passive showcase', () => {
    it('has no controls or focusable elements in the markup', () => {
      for (const tag of ['button', 'a', 'input', 'select', 'textarea']) {
        expect(INDEX_SOURCE).not.toMatch(new RegExp(String.raw`<${tag}\b`, 'i'));
      }
      expect(INDEX_SOURCE).not.toMatch(/tabindex|contenteditable/i);
      expect(INDEX_SOURCE).not.toMatch(/\son(?:pointer|mouse|click|key|wheel|touch)\w*\s*=/i);
    });

    it('registers no camera controls or input listeners in the app script', () => {
      for (const token of ['OrbitControls', 'PointerLockControls', 'TrackballControls']) {
        expect(SOLDIER_SOURCE).not.toContain(token);
      }
      expect(SOLDIER_SOURCE).not.toMatch(/addEventListener\s*\(\s*['"](?:pointer|mouse|wheel|key|touch)/);
    });
  });

  describe('exact text and accessible name', () => {
    it('declares UTF-8 and the exact document title', () => {
      expect(INDEX_SOURCE).toMatch(/<meta\s+charset="utf-8"/i);
      expect(/<title>([^<]*)<\/title>/.exec(INDEX_SOURCE)[1]).toBe('Janissary');
    });

    it('exposes the canvas as an image with the accessible name', () => {
      const canvas = /<canvas\b[^>]*>/.exec(INDEX_SOURCE)[0];
      expect(canvas).toContain('role="img"');
      expect(canvas).toContain(`aria-label="${ACCESSIBLE_NAME}"`);
      expect(canvas).not.toContain('tabindex');
    });

    it('starts the status slot on the loading line with the single-character ellipsis', () => {
      const tag = statusTag(INDEX_SOURCE);
      expect(tag).toContain('role="status"');
      expect(tag).toContain('data-state="loading"');
      expect(tag).not.toMatch(/\bhidden\b/);
      const text = statusText(INDEX_SOURCE);
      expect(text).toBe(LOADING_TEXT);
      expect(text).toContain('\u{2026}');
      expect(text).not.toContain('...');
    });

    it('shows no other on-page text', () => {
      const withoutScripts = INDEX_SOURCE.replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      const withoutStatus = withoutScripts.replaceAll(/<div\b[^>]*\bid="status"[^>]*>[\s\S]*?<\/div>/gi, '');
      const withoutNoscript = withoutStatus.replaceAll(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '');
      const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(withoutNoscript)[1];
      expect(body.replaceAll(/<[^>]*>/g, '').trim()).toBe('');
    });

    it('carries both exact failure sentences', () => {
      expect(INDEX_SOURCE).toContain(LOAD_FAILURE_TEXT);
      expect(SOLDIER_SOURCE).toContain(WEBGL_FAILURE_TEXT);
    });
  });

  describe('no-JavaScript fallback', () => {
    it('has exactly one noscript block with the JavaScript requirement', () => {
      const blocks = noscriptBlocks(INDEX_SOURCE);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).toContain(NOSCRIPT_TEXT);
    });

    it('hides the loading line from inside the noscript block', () => {
      const style = /<style\b[^>]*>([\s\S]*?)<\/style>/i.exec(noscriptBlocks(INDEX_SOURCE)[0])[1];
      expect(readRule(style, '#status')).toMatch(/display:\s*none/);
    });
  });

  describe('status transitions', () => {
    it('reports a load failure only from the loading state', () => {
      const status = createStatus();
      const context = vm.createContext({ document: { getElementById: () => status } });
      new vm.Script(inlineScriptBodies(INDEX_SOURCE)[0], { filename: 'index.html inline helper' }).runInContext(context);
      context.viewerScriptFailed();
      expect(status.dataset.state).toBe('load-failed');
      expect(status.textContent).toBe(LOAD_FAILURE_TEXT);
      status.dataset.state = 'ready';
      status.textContent = '';
      status.hidden = true;
      context.viewerScriptFailed();
      expect(status.dataset.state).toBe('ready');
      expect(status.textContent).toBe('');
      expect(status.hidden).toBe(true);
    });

    it('reports a load failure when the Three.js global is missing', () => {
      function run(status) {
        const context = vm.createContext({
          URLSearchParams,
          location: { search: '' },
          document: {
            querySelector: (selector) => (selector === '#viewer' ? {} : selector === '#status' ? status : null),
            createElement: () => {
              throw new Error('the WebGL probe must not run without THREE');
            },
          },
        });
        expect(() => new vm.Script(SOLDIER_SOURCE, { filename: SOLDIER_FILE }).runInContext(context)).not.toThrow();
      }

      const status = createStatus();
      run(status);
      expect(status.dataset.state).toBe('load-failed');
      expect(status.textContent).toBe(LOAD_FAILURE_TEXT);
      expect(status.hidden).toBe(false);

      for (const state of ['load-failed', 'webgl-failed', 'ready']) {
        const settled = { dataset: { state }, textContent: `${state} message`, hidden: state === 'ready' };
        run(settled);
        expect(settled.dataset.state).toBe(state);
        expect(settled.textContent).toBe(`${state} message`);
      }
    });

    it('reports WebGL failure from the probe without constructing a renderer', () => {
      const status = createStatus();
      const viewer = {};
      const probe = { getContext: () => null };
      let constructed = false;
      function WebGLRenderer() {
        constructed = true;
        throw new Error('renderer must not be constructed without WebGL');
      }
      const context = vm.createContext({
        URLSearchParams,
        location: { search: '' },
        document: {
          querySelector: (selector) => (selector === '#viewer' ? viewer : selector === '#status' ? status : null),
          createElement: () => probe,
        },
        THREE: { WebGLRenderer },
      });
      expect(() => new vm.Script(SOLDIER_SOURCE, { filename: SOLDIER_FILE }).runInContext(context)).not.toThrow();
      expect(status.dataset.state).toBe('webgl-failed');
      expect(status.textContent).toBe(WEBGL_FAILURE_TEXT);
      expect(constructed).toBe(false);
    });
  });

  describe('renderer startup', () => {
    it('constructs the renderer, sizes it to the viewer, and hides the loading line', () => {
      const harness = createRenderHarness({ withObserver: true });

      expect(harness.rendererOptions).toEqual({
        canvas: harness.viewer,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      expect(harness.pixelRatios).toEqual([1]);
      expect(harness.sizes).toEqual([[800, 600]]);
      expect(harness.sizeUpdateStyles).toEqual([false]);
      expect(harness.camera.aspect).toBe(800 / 600);
      expect(harness.status.dataset.state).toBe('ready');
      expect(harness.status.hidden).toBe(true);
      expect(harness.observed).toEqual([harness.viewer]);
    });

    it('reports a scene-construction failure instead of leaving the loading line up', () => {
      const harness = createRenderHarness({ withObserver: true, failSceneConstruction: true });

      expect(harness.status.dataset.state).toBe('webgl-failed');
      expect(harness.status.textContent).toBe(WEBGL_FAILURE_TEXT);
      expect(harness.status.hidden).toBe(false);
      expect(harness.sizes).toEqual([]);
      expect(harness.observed).toEqual([]);
    });

    it('caps the pixel ratio at two on a high-density display', () => {
      const harness = createRenderHarness({ withObserver: true, devicePixelRatio: 3 });

      expect(harness.pixelRatios).toEqual([2]);
    });

    it('falls back to a pixel ratio of one without a usable devicePixelRatio', () => {
      const harness = createRenderHarness({ withObserver: true, devicePixelRatio: 0 });

      expect(harness.pixelRatios).toEqual([1]);
    });
  });

  describe('resize handling', () => {
    it('observes the viewer and reports a resize failure after the first frame', () => {
      const harness = createRenderHarness({ withObserver: true, throwAfterFirstSize: true });
      expect(harness.observed).toEqual([harness.viewer]);
      expect(harness.sizes).toEqual([[800, 600]]);
      expect(harness.status.dataset.state).toBe('ready');
      expect(harness.status.hidden).toBe(true);

      expect(() => harness.fireObserver()).not.toThrow();

      expect(harness.status.dataset.state).toBe('webgl-failed');
      expect(harness.status.textContent).toBe(WEBGL_FAILURE_TEXT);
      expect(harness.status.hidden).toBe(false);
    });

    it('falls back to a window resize listener and reports its failures', () => {
      const harness = createRenderHarness({ withObserver: false, throwAfterFirstSize: true });
      expect(harness.listeners.map(([type]) => type)).toEqual(['resize']);

      expect(() => harness.listeners[0][1]()).not.toThrow();

      expect(harness.status.dataset.state).toBe('webgl-failed');
      expect(harness.status.textContent).toBe(WEBGL_FAILURE_TEXT);
      expect(harness.status.hidden).toBe(false);
    });

    it('keeps a more specific failure message when a resize fails again', () => {
      const harness = createRenderHarness({ withObserver: true, throwAfterFirstSize: true });
      harness.fireObserver();
      harness.fireObserver();
      expect(harness.status.dataset.state).toBe('webgl-failed');
      expect(harness.status.textContent).toBe(WEBGL_FAILURE_TEXT);
      expect(harness.status.hidden).toBe(false);
    });
  });

  describe('classic script validity', () => {
    it('compiles the app script and the inline helper without module syntax', () => {
      expect(() => new vm.Script(SOLDIER_SOURCE, { filename: SOLDIER_FILE })).not.toThrow();
      expect(() => new vm.Script(inlineScriptBodies(INDEX_SOURCE)[0], { filename: 'index.html inline helper' })).not.toThrow();
    });
  });

  describe('viewport and vignette CSS', () => {
    it('keeps the vignette between the canvas and the status slot', () => {
      const canvasIndex = INDEX_SOURCE.indexOf('<canvas');
      const vignetteIndex = INDEX_SOURCE.indexOf('<div class="vignette" aria-hidden="true"></div>');
      const statusIndex = INDEX_SOURCE.indexOf('id="status"');
      expect(canvasIndex).toBeGreaterThan(-1);
      expect(vignetteIndex).toBeGreaterThan(canvasIndex);
      expect(statusIndex).toBeGreaterThan(vignetteIndex);
    });

    it('fills the viewport without scrollbars over a radial studio backdrop', () => {
      for (const selector of ['html', 'body']) {
        const rule = readRule(STYLES_SOURCE, selector);
        expect(rule).toMatch(/overflow:\s*hidden/);
        expect(rule).toMatch(/margin:\s*0/);
      }
      expect(readRule(STYLES_SOURCE, 'body')).toMatch(/background:[^;]*radial-gradient/);
      const canvasRule = readRule(STYLES_SOURCE, '#viewer');
      expect(canvasRule).toMatch(/position:\s*fixed/);
      expect(canvasRule).toMatch(/width:\s*100%/);
      expect(canvasRule).toMatch(/height:\s*100%/);
    });

    it('draws a non-interactive vignette and hides the status slot when hidden', () => {
      const vignetteRule = readRule(STYLES_SOURCE, '.vignette');
      expect(vignetteRule).toMatch(/position:\s*fixed/);
      expect(vignetteRule).toMatch(/radial-gradient/);
      expect(vignetteRule).toMatch(/pointer-events:\s*none/);
      expect(readRule(STYLES_SOURCE, '.status[hidden]')).toMatch(/display:\s*none/);
    });
  });
});

const REFERENCE_DIR = path.join(DEMO_DIR, 'reference');
const MANIFEST_FILE = path.join(REFERENCE_DIR, 'manifest.json');
const YUSUF_DIR = path.resolve('agent-images/yusuf');

const YUSUF_TURNS = { south: 0, 'south-east': 45, 'south-west': -45 };
const YUSUF_VIEW_NAMES = Object.keys(YUSUF_TURNS);
const GENERATED_VIEWS = ['front', 'right', 'back'];
const CLOSEUP_MATERIALS = ['wool-green', 'wool-crimson', 'wool-brown', 'silk-banner', 'felt', 'leather', 'wood', 'brass', 'steel'];
const FIGURE_LANDMARKS = ['finialTip', 'plumeTip', 'borkCrown', 'borkBase', 'chin', 'shoulder', 'sashTop', 'sashBottom', 'skirtHem', 'knee', 'bootTop'];
const BANNER_LANDMARKS = ['bannerTop', 'bannerBottom'];

function readManifest() {
  return JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
}

function sorted(values) {
  return [...values].toSorted((a, b) => a.localeCompare(b));
}

function manifestPath(relative) {
  expect(typeof relative).toBe('string');
  expect(path.isAbsolute(relative)).toBe(false);
  return path.resolve(REFERENCE_DIR, relative);
}

function referencePngs() {
  return sorted(fs.readdirSync(REFERENCE_DIR).filter((name) => name.endsWith('.png')));
}

function fileHash(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function pngHeader(file) {
  const bytes = fs.readFileSync(file);
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: bytes.length };
}

describe('demo/janus reference set', () => {
  const manifest = readManifest();

  it('has exactly the five manifest members and a known mode', () => {
    expect(Object.keys(manifest)).toEqual(['mode', 'frontView', 'views', 'closeups', 'landmarks']);
    expect(['generated', 'yusuf-fallback']).toContain(manifest.mode);
  });

  it('names an existing front view for its mode', () => {
    expect(Object.keys(manifest.views)).toContain(manifest.frontView);
    expect(manifest.frontView).toBe(manifest.mode === 'generated' ? 'front' : 'south');
  });

  it('lists the three Yusuf views with their nominal turns', () => {
    for (const name of YUSUF_VIEW_NAMES) {
      expect(manifest.views[name]).toBeDefined();
      expect(manifest.views[name].turn).toBe(YUSUF_TURNS[name]);
    }
  });

  it('points the Yusuf entries at the full-size views without copying them', () => {
    const yusufHashes = new Set();
    for (const name of YUSUF_VIEW_NAMES) {
      const expected = path.join(YUSUF_DIR, `${name}-generated.png`);
      expect(fs.existsSync(expected)).toBe(true);
      expect(manifestPath(manifest.views[name].path)).toBe(expected);
      yusufHashes.add(fileHash(expected));
    }
    for (const png of referencePngs()) {
      expect(yusufHashes.has(fileHash(path.join(REFERENCE_DIR, png)))).toBe(false);
    }
  });

  it('records the provenance of every generated view', () => {
    if (manifest.mode !== 'generated') {
      for (const name of GENERATED_VIEWS) expect(manifest.views[name]).toBeUndefined();
      return;
    }
    for (const name of GENERATED_VIEWS) {
      const view = manifest.views[name];
      expect(view).toBeDefined();
      expect(view.turn).toBeUndefined();
      for (const field of ['tool', 'model', 'prompt']) {
        expect(typeof view[field]).toBe('string');
        expect(view[field].trim()).not.toBe('');
      }
      expect(Array.isArray(view.inputs)).toBe(true);
      for (const input of view.inputs) expect(Object.keys(YUSUF_TURNS)).toContain(input);
      expect(view.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('records a field size for every close-up', () => {
    if (manifest.mode !== 'generated') {
      expect(manifest.closeups).toEqual({});
      return;
    }
    expect(sorted(Object.keys(manifest.closeups))).toEqual(sorted(CLOSEUP_MATERIALS));
    const closeups = Object.values(manifest.closeups);
    for (const entry of closeups) {
      expect(fs.existsSync(manifestPath(entry.path))).toBe(true);
      expect(typeof entry.fieldCm).toBe('number');
      expect(entry.fieldCm).toBeGreaterThan(0);
    }
  });

  it('lists all thirteen landmarks within range', () => {
    expect(sorted(Object.keys(manifest.landmarks))).toEqual(sorted([...FIGURE_LANDMARKS, ...BANNER_LANDMARKS]));
    const landmarks = Object.values(manifest.landmarks);
    for (const value of landmarks) {
      expect(value).toBeGreaterThan(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(manifest.landmarks.finialTip).toBe(1);
  });

  it('orders the figure landmarks from the finial down to the boot top', () => {
    const values = FIGURE_LANDMARKS.map((name) => manifest.landmarks[name]);
    for (let index = 1; index < values.length; index += 1) expect(values[index]).toBeLessThan(values[index - 1]);
    expect(manifest.landmarks.bootTop).toBe(Math.min(...values));
  });

  it('keeps the banner landmarks below the finial and above the ground', () => {
    const { finialTip, bannerTop, bannerBottom } = manifest.landmarks;
    expect(bannerTop).toBeLessThan(finialTip);
    expect(bannerBottom).toBeGreaterThan(0);
    expect(bannerBottom).toBeLessThan(bannerTop);
  });

  it('resolves every manifest path and lists every committed image', () => {
    const listed = new Set();
    const entries = [...Object.values(manifest.views), ...Object.values(manifest.closeups)];
    for (const entry of entries) {
      const resolved = manifestPath(entry.path);
      expect(fs.existsSync(resolved)).toBe(true);
      if (path.dirname(resolved) === REFERENCE_DIR) listed.add(path.basename(resolved));
    }
    expect(sorted(listed)).toEqual(referencePngs());
  });

  it('keeps every committed image within the size limits', () => {
    const generatedViews = manifest.mode === 'generated' ? GENERATED_VIEWS : [];
    for (const name of generatedViews) {
      const header = pngHeader(manifestPath(manifest.views[name].path));
      expect(header.width).toBeLessThanOrEqual(1024);
      expect(header.height).toBeLessThanOrEqual(1024);
      expect(header.bytes).toBeLessThanOrEqual(1024 * 1024);
    }
    const closeups = Object.values(manifest.closeups);
    for (const entry of closeups) {
      const header = pngHeader(manifestPath(entry.path));
      expect(header.width).toBeLessThanOrEqual(1024);
      expect(header.height).toBeLessThanOrEqual(1024);
      expect(header.bytes).toBeLessThanOrEqual(1024 * 1024);
    }
  });

  it('holds only the Yusuf views in fallback mode', () => {
    if (manifest.mode !== 'yusuf-fallback') return;
    expect(referencePngs()).toEqual([]);
    expect(sorted(Object.keys(manifest.views))).toEqual(sorted(Object.keys(YUSUF_TURNS)));
  });
});

const PROFILES_FILE = path.join(REFERENCE_DIR, 'profiles.json');

describe('demo/janus reference profiles', () => {
  describe('manifest validation', () => {
    it('reports invalid JSON with the manifest path', () => {
      const { error } = parseManifest('{ "mode": ', 'demo/janus/reference/manifest.json');
      expect(error).toContain('demo/janus/reference/manifest.json');
      expect(error).toContain('invalid JSON');
    });

    it('reports a listed image that does not exist', () => {
      const manifest = readManifest();
      manifest.views.right = { path: 'missing.png' };
      expect(validateManifest(manifest, 'demo/janus/reference/manifest.json').error).toBe(
        'demo/janus/reference/manifest.json: views.right.path "missing.png" does not exist',
      );
    });

    it('names a missing mode', () => {
      const manifest = readManifest();
      delete manifest.mode;
      expect(validateManifest(manifest, 'demo/janus/reference/manifest.json').error).toContain('mode');
    });

    it('names a missing close-up field size', () => {
      const manifest = readManifest();
      manifest.closeups = { 'wool-green': { path: 'manifest.json' } };
      expect(validateManifest(manifest, 'demo/janus/reference/manifest.json').error).toContain('closeups.wool-green.fieldCm');
    });
  });

  describe('decode failures', () => {
    const manifest = readManifest();
    const viewName = Object.keys(manifest.views)[0];
    const browserError = new Error('the browser could not decode it');

    it('names the view and its listed image when a view cannot be decoded', async () => {
      const job = { file: manifest.views[viewName].path, kind: 'view', name: viewName };
      const decode = async () => {
        throw browserError;
      };
      await expect(decodeImages(manifest, [job], decode)).rejects.toThrow(
        `demo/janus/reference/manifest.json: views.${viewName}.path ${JSON.stringify(manifest.views[viewName].path)}: the browser could not decode it`,
      );
    });

    it('names the close-up and its listed image when a close-up cannot be decoded', async () => {
      const closeup = { path: 'wool-green.png', fieldCm: 12 };
      const job = { closeup, file: closeup.path, kind: 'closeup', name: 'wool-green' };
      const decode = async () => {
        throw browserError;
      };
      await expect(decodeImages(manifest, [job], decode)).rejects.toThrow(
        'demo/janus/reference/manifest.json: closeups "wool-green.png": the browser could not decode it',
      );
    });

    it('keeps the decode error as the cause', async () => {
      const job = { file: manifest.views[viewName].path, kind: 'view', name: viewName };
      const decode = async () => {
        throw browserError;
      };
      let thrown;
      try {
        await decodeImages(manifest, [job], decode);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(Error);
      expect(thrown.cause).toBe(browserError);
    });

    it('decodes each distinct file once', async () => {
      const decoded = [];
      const decode = async (file) => {
        decoded.push(file);
        return { file };
      };
      const jobs = [{ file: 'south.png' }, { file: 'south.png' }, { file: 'east.png' }];
      const images = await decodeImages(manifest, jobs, decode);
      expect(decoded).toEqual(['south.png', 'east.png']);
      expect([...images.keys()]).toEqual(['south.png', 'east.png']);
    });
  });

  describe('profiles.json', () => {
    const profiles = JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf8'));
    const manifest = readManifest();

    it('matches the manifest mode and the sorted schema', () => {
      expect(profiles.mode).toBe(manifest.mode);
      expect(Object.keys(profiles)).toEqual(['materials', 'mode', 'views']);
    });

    it('lists every manifest view with 64 numeric extent pairs', () => {
      for (const name of Object.keys(manifest.views)) {
        const record = profiles.views[name];
        expect(record).toBeDefined();
        expect(record.samples).toHaveLength(64);
        for (const sample of record.samples) {
          expect(typeof sample.left).toBe('number');
          expect(typeof sample.right).toBe('number');
        }
      }
      for (const name of YUSUF_VIEW_NAMES) expect(profiles.views[name]).toBeDefined();
    });

    it('carries the landmarks on exactly the front view', () => {
      for (const [name, record] of Object.entries(profiles.views)) {
        if (name === manifest.frontView) expect(record.landmarks).toEqual(manifest.landmarks);
        else expect(record.landmarks).toBeUndefined();
      }
    });

    it('gives every listed close-up Lab statistics and a period', () => {
      expect(sorted(Object.keys(profiles.materials))).toEqual(sorted(Object.keys(manifest.closeups)));
      for (const record of Object.values(profiles.materials)) {
        expect(record.meanLab).toHaveLength(3);
        expect(record.stdDevLab).toHaveLength(3);
        for (const value of [...record.meanLab, ...record.stdDevLab]) expect(typeof value).toBe('number');
        expect(record.periodMm === null || typeof record.periodMm === 'number').toBe(true);
      }
    });

    it('writes every number with at most four decimal places', () => {
      const text = fs.readFileSync(PROFILES_FILE, 'utf8');
      for (const match of text.matchAll(/-?\d+\.(\d+)/g)) expect(match[1].length).toBeLessThanOrEqual(4);
    });
  });

  it('sortAndRound sorts nested keys and rounds every number', () => {
    const sorted = sortAndRound({ b: 1.23456, a: { d: 0.00004, c: [2.00005, 1] } });
    expect(Object.keys(sorted)).toEqual(['a', 'b']);
    expect(Object.keys(sorted.a)).toEqual(['c', 'd']);
    expect(sorted).toEqual({ a: { c: [2.0001, 1], d: 0 }, b: 1.2346 });
  });
});

function soldierGlobals() {
  const context = vm.createContext({});
  new vm.Script(SOLDIER_SOURCE, { filename: SOLDIER_FILE }).runInContext(context);
  return context;
}

describe('demo/janus figure foundation', () => {
  it('evaluates without a document or THREE and defines the pure constants', () => {
    const context = soldierGlobals();
    expect(context.REFERENCE_PROFILES).toBeTypeOf('object');
    expect(context.ARM_RIG).toBeTypeOf('object');
  });

  it('bakes reference profile rows for all six parts', () => {
    const profiles = soldierGlobals().REFERENCE_PROFILES;
    const parts = ['bork', 'head', 'kaftanSkirt', 'salvar', 'boots', 'banner'];
    expect(Object.keys(profiles.parts).toSorted((a, b) => a.localeCompare(b))).toEqual(['banner', 'boots', 'bork', 'head', 'kaftanSkirt', 'salvar']);
    for (const part of parts) {
      const rows = profiles.parts[part];
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(typeof row.h).toBe('number');
        expect(typeof row.halfWidth).toBe('number');
        expect(typeof row.halfDepth).toBe('number');
      }
    }
  });

  it('defines the arm rig with both shoulders, grips, and elbow poles', () => {
    const rig = soldierGlobals().ARM_RIG;
    for (const field of ['upperArm', 'forearm', 'shoulderLeft', 'shoulderRight', 'gripLeft', 'gripRight', 'elbowPoleLeft', 'elbowPoleRight']) {
      expect(rig[field]).toBeDefined();
    }
    expect(rig.gripRight[1]).toBeGreaterThan(rig.gripLeft[1]);
  });

  it('builds the figure and studio through the render harness', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, renderer, camera, THREE } = harness;
    for (const name of [
      'figureRoot',
      'pelvisGroup',
      'chestGroup',
      'neckPivot',
      'headPivot',
      'shoulderPivotLeft',
      'shoulderPivotRight',
      'elbowPivotLeft',
      'elbowPivotRight',
      'staffPivot',
    ]) {
      expect(scene.getObjectByName(name)).toBeDefined();
    }
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(renderer.shadowMap.type).toBe(THREE.PCFShadowMap);
    expect(camera.isPerspectiveCamera).toBe(true);
    expect(camera.fov).toBe(38);
    expect(camera.aspect).toBe(800 / 600);
  });

  it('uses the current shadow map and no removed API', () => {
    expect(SOLDIER_SOURCE).toContain('PCFShadowMap');
    expect(SOLDIER_SOURCE).not.toContain('PCFSoftShadowMap');
  });
});

describe('demo/janus kaftan back detail', () => {
  it('lays the back seam and vent outside the skirt surface', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE } = harness;
    const skirt = scene.getObjectByName('kaftanSkirt');
    expect(skirt).toBeDefined();
    scene.updateMatrixWorld(true);

    const ventBox = new THREE.Box3().setFromObject(scene.getObjectByName('kaftanVent'));
    expect(ventBox.max.x - ventBox.min.x).toBeCloseTo(0.035, 3);
    expect(ventBox.max.y - ventBox.min.y).toBeCloseTo(0.13, 2);

    const raycaster = new THREE.Raycaster();
    const direction = new THREE.Vector3(0, 0, 1);
    const origin = new THREE.Vector3();
    const buried = [];
    let hits = 0;
    for (const name of ['kaftanBackSeam', 'kaftanVent']) {
      const piece = scene.getObjectByName(name);
      expect(piece).toBeDefined();
      const position = piece.geometry.getAttribute('position');
      expect(position.count).toBeGreaterThan(0);
      for (let index = 0; index < position.count; index += 1) {
        const vertex = new THREE.Vector3(position.getX(index), position.getY(index), position.getZ(index));
        raycaster.set(origin.set(vertex.x, vertex.y, vertex.z - 1), direction);
        const [surface] = raycaster.intersectObject(skirt, false);
        if (!surface) continue;
        hits += 1;
        if (vertex.z > surface.point.z + 1e-9) {
          buried.push({ name, index, vertexZ: vertex.z, skirtZ: surface.point.z });
        }
      }
    }
    expect(hits).toBeGreaterThan(0);
    expect(buried).toEqual([]);
  });
});

describe('demo/janus sash drape', () => {
  it('keeps every sash tail vertex in front of the skirt surface', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE } = harness;
    const skirt = scene.getObjectByName('kaftanSkirt');
    expect(skirt).toBeDefined();
    scene.updateMatrixWorld(true);

    const raycaster = new THREE.Raycaster();
    const direction = new THREE.Vector3(0, 0, -1);
    const origin = new THREE.Vector3();
    const buried = [];
    let hits = 0;
    for (const name of ['sashTail-Left', 'sashTail-Right']) {
      const tail = scene.getObjectByName(name);
      expect(tail).toBeDefined();
      const position = tail.geometry.getAttribute('position');
      expect(position.count).toBeGreaterThan(0);
      for (let index = 0; index < position.count; index += 1) {
        const vertex = new THREE.Vector3(position.getX(index), position.getY(index), position.getZ(index));
        raycaster.set(origin.set(vertex.x, vertex.y, vertex.z + 1), direction);
        const [surface] = raycaster.intersectObject(skirt, false);
        if (!surface) continue;
        hits += 1;
        if (vertex.z < surface.point.z - 1e-9) buried.push({ name, index, vertexZ: vertex.z, skirtZ: surface.point.z });
      }
    }
    expect(hits).toBeGreaterThan(0);
    expect(buried).toEqual([]);
  });
});

const DETAILED_PARTS = [
  'head',
  'eye-left',
  'eye-right',
  'eyeball',
  'iris',
  'pupil',
  'eyelid',
  'ear-left',
  'ear-right',
  'mustache',
  'beard',
  'eyebrow',
  'hand-left',
  'hand-right',
  'thumb',
  'finger',
  'knuckle',
  'wrist-band-left',
  'wrist-band-right',
  'burn',
];

function maskGrayValue(style) {
  const match = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(style);
  if (!match) return null;
  const [red, green, blue] = match.slice(1).map(Number);
  if (red !== green || green !== blue) return null;
  return green;
}

describe('demo/janus head, hands, and grooming', () => {
  it('sculpts the named head, hand, and grooming parts without loading assets', () => {
    for (const name of DETAILED_PARTS) expect(SOLDIER_SOURCE).toContain(name);
    expect(SOLDIER_SOURCE).toContain('LatheGeometry');
    expect(SOLDIER_SOURCE).toContain('TubeGeometry');
    for (const token of ['fetch', 'XMLHttpRequest', 'TextureLoader', 'GLTFLoader']) {
      expect(SOLDIER_SOURCE).not.toContain(token);
    }
  });

  it('stacks the eye layers so they shrink outward and cannot z-fight', () => {
    const context = soldierGlobals();
    const { EYE_RADIUS, IRIS_RADIUS, PUPIL_RADIUS, IRIS_OFFSET, PUPIL_OFFSET } = context;
    for (const value of [EYE_RADIUS, IRIS_RADIUS, PUPIL_RADIUS, IRIS_OFFSET, PUPIL_OFFSET]) {
      expect(typeof value).toBe('number');
    }
    expect(PUPIL_RADIUS).toBeLessThan(IRIS_RADIUS);
    expect(IRIS_RADIUS).toBeLessThan(EYE_RADIUS);
    expect(IRIS_OFFSET).toBeGreaterThan(0);
    expect(IRIS_OFFSET).toBeLessThan(PUPIL_OFFSET);
    expect(SOLDIER_SOURCE).toMatch(/headPivot\.add\(eyePivot\)/);
  });

  it('wraps every finger joint outside the staff and keeps the right grip higher', () => {
    const context = soldierGlobals();
    const { ARM_RIG, GRIP_CLEARANCE, gripJointCentres } = context;
    expect(ARM_RIG).toBeTypeOf('object');
    expect(GRIP_CLEARANCE).toBeGreaterThan(0);
    expect(gripJointCentres).toBeTypeOf('function');
    for (let staffRadius = 0.008; staffRadius <= 0.0205; staffRadius += 0.003) {
      for (let fingerRadius = 0.005; fingerRadius <= 0.0125; fingerRadius += 0.00175) {
        const reach = staffRadius + fingerRadius + GRIP_CLEARANCE;
        for (const phase of [0, 0.14, 0.28, 0.42]) {
          const centres = gripJointCentres(staffRadius, fingerRadius, phase);
          expect(centres).toHaveLength(3);
          const angles = [];
          for (const centre of centres) {
            expect(Math.hypot(centre.x, centre.z)).toBeGreaterThanOrEqual(reach - 1e-9);
            angles.push(Math.atan2(centre.z, centre.x));
          }
          for (let index = 1; index < angles.length; index += 1) {
            expect(angles[index]).toBeGreaterThan(angles[index - 1]);
          }
        }
      }
    }
    expect(ARM_RIG.staffRadius).toBeGreaterThan(0);
    expect(ARM_RIG.gripRight[1] - ARM_RIG.gripLeft[1]).toBeGreaterThanOrEqual(0.12);
  });

  it('gives the hair cards alpha coverage without transparency', () => {
    const start = SOLDIER_SOURCE.indexOf('function fringeCardFactory');
    const end = SOLDIER_SOURCE.indexOf('function orientCard');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const cardSource = SOLDIER_SOURCE.slice(start, end);
    for (const token of [
      'alphaToCoverage',
      'alphaTest: 0.5',
      'DoubleSide',
      'transparent: false',
      'castShadow',
      'CanvasTexture',
      'NoColorSpace',
      'ClampToEdgeWrapping',
    ]) {
      expect(cardSource).toContain(token);
    }
    expect(cardSource).not.toContain('TextureLoader');
    expect(SOLDIER_SOURCE).not.toContain('TextureLoader');
  });

  it('paints every hair-card mask pixel as an opaque gray taper', () => {
    const harness = createRenderHarness({ withObserver: true });
    // The hair mask paints rgb() gray values; the banner maps use hex and rgba
    // styles on their own canvases, so only rgb() styles are mask candidates.
    const styles = harness.fillStyles.filter((style) => typeof style === 'string' && style.startsWith('rgb('));
    expect(styles.length).toBeGreaterThan(0);
    expect(maskGrayValue('rgba(255, 255, 255, 0.500)')).toBeNull();
    const values = styles.map((style) => {
      const value = maskGrayValue(style);
      expect(value).not.toBeNull();
      return value;
    });
    expect(new Set(values).size).toBeGreaterThan(1);
    let lowest = 255;
    let highest = 0;
    for (const value of values) {
      lowest = Math.min(lowest, value);
      highest = Math.max(highest, value);
    }
    expect(lowest).toBeGreaterThanOrEqual(128);
    expect(highest).toBeGreaterThanOrEqual(250);
  });
});

const UNIFORM_PARTS = ['bork', 'kasiklik', 'plume', 'kaftanDetails', 'sash', 'axe', 'salvarCuffs', 'boots', 'staff'];

describe('demo/janus uniform, equipment, and staff', () => {
  it('names every uniform, equipment, and staff part', () => {
    for (const name of UNIFORM_PARTS) expect(SOLDIER_SOURCE).toContain(name);
    for (const detail of ['kaftanDetails.collar', 'kaftanDetails.cuffs', 'kaftanDetails.frogging', 'kaftanDetails.hemTrim']) {
      expect(SOLDIER_SOURCE).toContain(detail);
    }
    for (const subpart of ['plumeQuill', 'plumeVanes', 'plumeCards', 'staffShaft', 'staffFinial', 'staffBands', 'staffFerrule']) {
      expect(SOLDIER_SOURCE).toContain(subpart);
    }
  });

  it('gives the plume cards the alpha-coverage contract', () => {
    const index = SOLDIER_SOURCE.indexOf('plumeCardMaterial');
    expect(index).toBeGreaterThan(-1);
    const window = SOLDIER_SOURCE.slice(index - 200, index + 400);
    expect(window).toContain('createFringedCard');
    expect(window).toContain('alphaToCoverage');
    expect(window).toContain('alphaTest');
    expect(SOLDIER_SOURCE).not.toContain('TextureLoader');
  });

  it('keeps both hands on bare shaft with the tie bands above the right grip', () => {
    const context = soldierGlobals();
    const { ARM_RIG, STAFF_BAND_HEIGHTS, STAFF_RADIUS } = context;
    expect(ARM_RIG.staffRadius).toBe(STAFF_RADIUS);
    expect(STAFF_BAND_HEIGHTS.length).toBeGreaterThan(0);
    const lowestBand = Math.min(...STAFF_BAND_HEIGHTS);
    expect(lowestBand - ARM_RIG.gripRight[1]).toBeGreaterThanOrEqual(0.2);
    expect(ARM_RIG.gripRight[1]).toBeGreaterThan(ARM_RIG.gripLeft[1]);
  });

  it('hangs every part from its pivot', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene } = harness;
    const ancestry = (name) => {
      const object = scene.getObjectByName(name);
      expect(object).toBeDefined();
      const chain = [];
      for (let current = object; current; current = current.parent) chain.push(current.name);
      return chain;
    };
    for (const name of ['bork', 'kasiklik', 'plume']) expect(ancestry(name)).toContain('headPivot');
    for (const name of ['sash', 'axe', 'salvarCuffs', 'boots', 'hemTrim']) expect(ancestry(name)).toContain('pelvisGroup');
    expect(ancestry('kaftanCollar')).toContain('chestGroup');
    expect(ancestry('kaftanFrogging')).toContain('chestGroup');
    for (const name of ['forearmSleeveLeft', 'kaftanCuffLeft']) expect(ancestry(name)).toContain('elbowPivotLeft');
    for (const name of ['forearmSleeveRight', 'kaftanCuffRight']) expect(ancestry(name)).toContain('elbowPivotRight');
    expect(ancestry('staff')).toContain('staffPivot');
  });

  it('plants the staff beside the right boot with its finial as the highest point', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE } = harness;
    scene.updateMatrixWorld(true);
    const staffBox = new THREE.Box3().setFromObject(scene.getObjectByName('staff'));
    const borkBox = new THREE.Box3().setFromObject(scene.getObjectByName('bork'));
    const bandsBox = new THREE.Box3().setFromObject(scene.getObjectByName('staffBands'));
    const { ARM_RIG, FIGURE_LANDMARKS } = soldierGlobals();
    expect(staffBox.min.y).toBeCloseTo(0, 2);
    expect(staffBox.min.x).toBeLessThan(-0.2);
    expect(staffBox.max.y).toBeCloseTo(FIGURE_LANDMARKS.finialTip, 2);
    expect(staffBox.max.y).toBeGreaterThan(borkBox.max.y);
    expect(staffBox.min.y).toBeLessThan(ARM_RIG.gripLeft[1]);
    expect(staffBox.max.y).toBeGreaterThan(ARM_RIG.gripRight[1]);
    expect(bandsBox.min.y - ARM_RIG.gripRight[1]).toBeGreaterThanOrEqual(0.2);
  });

  it('trims the hem all the way around and finishes the back of every part', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE } = harness;
    scene.updateMatrixWorld(true);
    const hemTrim = scene.getObjectByName('hemTrim');
    expect(hemTrim.children).toHaveLength(2);
    const trimBox = new THREE.Box3().setFromObject(hemTrim);
    expect(trimBox.max.z).toBeGreaterThan(0.1);
    expect(trimBox.min.z).toBeLessThan(-0.1);
    const trimVertices = [];
    for (const band of hemTrim.children) {
      const position = band.geometry.getAttribute('position');
      for (let index = 0; index < position.count; index += 1) {
        trimVertices.push(new THREE.Vector3(position.getX(index), position.getY(index), position.getZ(index)));
      }
    }
    expect(trimVertices.some((vertex) => vertex.x > 0.3)).toBe(true);
    expect(trimVertices.some((vertex) => vertex.x < -0.3)).toBe(true);
    expect(trimVertices.some((vertex) => Math.abs(vertex.x) < 0.02 && vertex.z > 0.2)).toBe(false);
    expect(trimVertices.some((vertex) => Math.abs(vertex.x) < 0.02 && vertex.z < -0.2)).toBe(false);
    for (const name of ['axeBlade-Front', 'axeBlade-Back', 'axeLoop', 'bootHeelCounter-left', 'bootBackSeam-right', 'bootHobnail-left-0', 'plumeQuill']) {
      expect(scene.getObjectByName(name)).toBeDefined();
    }
    const cards = scene.getObjectByName('plumeCards');
    const cardDepths = cards.children.map((card) => card.position.z);
    expect(Math.max(...cardDepths)).toBeGreaterThan(0.13);
    expect(Math.min(...cardDepths)).toBeLessThan(0.13);
    const vanes = scene.getObjectByName('plumeVanes');
    const vaneDepths = [];
    for (const vane of vanes.children) {
      const position = vane.geometry.getAttribute('position');
      for (let index = 0; index < position.count; index += 1) {
        vaneDepths.push(position.getZ(index));
      }
    }
    expect(Math.min(...vaneDepths)).toBeLessThan(0.128 - 0.04);
    expect(Math.max(...vaneDepths)).toBeGreaterThan(0.128 + 0.04);
  });

  it('runs the front-parting cords down the front of the skirt', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE } = harness;
    scene.updateMatrixWorld(true);
    for (const name of ['frontParting-Left', 'frontParting-Right']) {
      const cord = scene.getObjectByName(name);
      expect(cord).toBeDefined();
      const cordBox = new THREE.Box3().setFromObject(cord);
      expect(cordBox.min.z).toBeGreaterThan(0.05);
      expect(cordBox.min.x).toBeGreaterThan(-0.15);
      expect(cordBox.max.x).toBeLessThan(0.15);
    }
  });
});

describe('demo/janus sanjak banner', () => {
  function bannerBuffers() {
    const context = soldierGlobals();
    const grid = context.BANNER_GRID;
    const positions = new Float32Array(grid.columns * grid.rows * 3);
    const normals = new Float32Array(grid.columns * grid.rows * 3);
    return { context, grid, positions, normals };
  }

  it('defines the grid, the pure rest drape, and the arm rig', () => {
    const { context, grid } = bannerBuffers();
    expect(grid.columns).toBe(64);
    expect(grid.rows).toBe(48);
    expect(context.bannerRestDrape).toBeTypeOf('function');
    expect(context.ARM_RIG).toBeTypeOf('object');
    expect(grid.hoistHeight).toBeCloseTo(grid.hoistTop - grid.hoistBottom, 9);
    expect(grid.widestRowWidth).toBeGreaterThan(0);
    expect(grid.boundingRadius).toBeCloseTo(grid.widestRowWidth + grid.hoistHeight / 2 + 0.1, 9);
  });

  it('keeps the hoist clear of the right hand', () => {
    const { context, grid } = bannerBuffers();
    expect(grid.hoistBottom - context.ARM_RIG.gripRight[1]).toBeGreaterThanOrEqual(0.2);
  });

  it('returns the arrays it was given and pins only the hoist column', () => {
    const { context, grid, positions, normals } = bannerBuffers();
    const result = context.bannerRestDrape(positions, normals);
    expect(result.positions).toBe(positions);
    expect(result.normals).toBe(normals);
    const firstPass = [...positions];
    const firstNormals = [...normals];
    context.bannerRestDrape(positions, normals);
    expect([...positions]).toEqual(firstPass);
    expect([...normals]).toEqual(firstNormals);
    for (let row = 0; row < grid.rows; row += 1) {
      const base = row * grid.columns * 3;
      expect(positions[base]).toBe(0);
      expect(positions[base + 2]).toBe(0);
      for (let column = 1; column < grid.columns; column += 1) {
        expect(positions[base + column * 3]).toBeGreaterThan(0);
      }
    }
  });

  it('stays planar with unit +z normals', () => {
    const { context, positions, normals } = bannerBuffers();
    context.bannerRestDrape(positions, normals);
    for (let index = 0; index < positions.length; index += 3) {
      expect(positions[index + 2]).toBe(0);
      expect(normals[index]).toBe(0);
      expect(normals[index + 1]).toBe(0);
      expect(normals[index + 2]).toBe(1);
    }
  });

  it('droops every row to 60 degrees with its baked reference width', () => {
    const { context, grid, positions, normals } = bannerBuffers();
    context.bannerRestDrape(positions, normals);
    for (let row = 0; row < grid.rows; row += 1) {
      const base = row * grid.columns * 3;
      let length = 0;
      for (let column = 1; column < grid.columns; column += 1) {
        const previous = base + (column - 1) * 3;
        const index = base + column * 3;
        length += Math.hypot(positions[index] - positions[previous], positions[index + 1] - positions[previous + 1]);
      }
      const hoistHeight = grid.hoistTop - (grid.hoistHeight * row) / (grid.rows - 1);
      const reference = 2 * context.profileAt('banner', hoistHeight).halfWidth;
      expect(Math.abs(length - reference) / reference).toBeLessThan(0.01);
      const end = base + (grid.columns - 1) * 3;
      const before = end - 3;
      const tangent =
        (Math.atan2(positions[before + 1] - positions[end + 1], positions[end] - positions[before]) * 180) / Math.PI;
      expect(tangent).toBeGreaterThanOrEqual(55);
      expect(tangent).toBeLessThanOrEqual(65);
    }
  });

  it('keeps every vertex inside the bounding radius around the hoist midpoint', () => {
    const { context, grid, positions, normals } = bannerBuffers();
    context.bannerRestDrape(positions, normals);
    const midpoint = (grid.hoistTop + grid.hoistBottom) / 2;
    let farthest = 0;
    for (let index = 0; index < positions.length; index += 3) {
      farthest = Math.max(farthest, Math.hypot(positions[index], positions[index + 1] - midpoint, positions[index + 2]));
    }
    expect(farthest).toBeLessThanOrEqual(grid.boundingRadius);
  });

  it('runs u and v monotonically from 0 to 1 with a unique value per column and row', () => {
    const { grid } = bannerBuffers();
    const us = [];
    const vs = [];
    for (let column = 0; column < grid.columns; column += 1) us.push(column / (grid.columns - 1));
    for (let row = 0; row < grid.rows; row += 1) vs.push(row / (grid.rows - 1));
    for (const values of [us, vs]) {
      expect(values[0]).toBe(0);
      expect(values.at(-1)).toBe(1);
      expect(new Set(values).size).toBe(values.length);
      for (let index = 1; index < values.length; index += 1) expect(values[index]).toBeGreaterThan(values[index - 1]);
    }
  });

  it('builds the grid once with dynamic attributes and fixed bounds', () => {
    const start = SOLDIER_SOURCE.indexOf('function createBannerGeometry');
    const end = SOLDIER_SOURCE.indexOf('function createBannerMaps');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const source = SOLDIER_SOURCE.slice(start, end);
    for (const token of ['DynamicDrawUsage', 'geometry.boundingSphere', 'Float32BufferAttribute', 'setIndex', 'new THREE.Sphere']) {
      expect(source).toContain(token);
    }
    expect(source).not.toContain('computeBoundingSphere');
  });

  it('dresses the banner in one double-sided alpha-covered silk material', () => {
    const start = SOLDIER_SOURCE.indexOf('function createBannerMaps');
    const end = SOLDIER_SOURCE.indexOf('function buildBanner');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const source = SOLDIER_SOURCE.slice(start, end);
    for (const token of [
      'MeshPhysicalMaterial',
      'DoubleSide',
      'sheen',
      'roughnessMap',
      'metalnessMap',
      'alphaToCoverage',
      'alphaTest: 0.5',
      'transparent: false',
      'ClampToEdgeWrapping',
      'flipY = false',
    ]) {
      expect(source).toContain(token);
    }
    expect(source.match(/SRGBColorSpace/g)).toHaveLength(1);
    expect(source).not.toContain('new Image');
    expect(source).not.toContain('TextureLoader');
    expect(source).toContain('weaveTexture');
    expect(source).not.toContain('bumpMap');
  });

  it('hangs one grid from the staff with the design mapped across it', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE } = harness;
    const mesh = scene.getObjectByName('bannerCloth');
    expect(mesh).toBeDefined();
    const ancestry = [];
    for (let current = mesh; current; current = current.parent) ancestry.push(current.name);
    expect(ancestry).toContain('banner');
    expect(ancestry).toContain('staff');
    expect(ancestry).toContain('staffPivot');
    const geometry = mesh.geometry;
    expect(geometry.getAttribute('position').count).toBe(64 * 48);
    expect(geometry.getAttribute('position').usage).toBe(THREE.DynamicDrawUsage);
    expect(geometry.getAttribute('normal').usage).toBe(THREE.DynamicDrawUsage);
    expect(geometry.getIndex().count).toBe(63 * 47 * 6);
    const grid = soldierGlobals().BANNER_GRID;
    expect(geometry.boundingSphere.radius).toBeCloseTo(grid.boundingRadius, 9);
    expect(geometry.boundingSphere.center.y).toBeCloseTo((grid.hoistTop + grid.hoistBottom) / 2, 9);
    const uv = geometry.getAttribute('uv');
    for (let row = 0; row < 48; row += 1) {
      for (let column = 0; column < 64; column += 1) {
        const index = row * 64 + column;
        expect(uv.getX(index)).toBeCloseTo(column / 63, 6);
        expect(uv.getY(index)).toBeCloseTo(row / 47, 6);
      }
    }
    const material = mesh.material;
    expect(material.side).toBe(THREE.DoubleSide);
    expect(material.alphaToCoverage).toBe(true);
    expect(material.alphaTest).toBe(0.5);
    expect(material.transparent).toBe(false);
    expect(material.sheen).toBeGreaterThan(0);
    expect(material.map.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(material.roughnessMap).toBe(material.metalnessMap);
    expect(material.roughnessMap.colorSpace).toBe(THREE.NoColorSpace);
    for (const texture of [material.map, material.roughnessMap]) {
      expect(texture.wrapS).toBe(THREE.ClampToEdgeWrapping);
      expect(texture.wrapT).toBe(THREE.ClampToEdgeWrapping);
      expect(texture.flipY).toBe(false);
    }
    expect(mesh.castShadow).toBe(true);
    expect(mesh.receiveShadow).toBe(true);
  });
});

describe('demo/janus banner breeze', () => {
  function breezeGlobals() {
    const context = soldierGlobals();
    const grid = context.BANNER_GRID;
    const size = grid.columns * grid.rows * 3;
    const positions = new Float32Array(size);
    const normals = new Float32Array(size);
    const restPositions = new Float32Array(size);
    const restNormals = new Float32Array(size);
    context.bannerRestDrape(restPositions, restNormals);
    return { context, grid, positions, normals, restPositions, restNormals };
  }

  function maxDifference(first, second) {
    let worst = 0;
    for (let index = 0; index < first.length; index += 1) worst = Math.max(worst, Math.abs(first[index] - second[index]));
    return worst;
  }

  function rowLength(values, row, grid) {
    const base = row * grid.columns * 3;
    let length = 0;
    for (let column = 1; column < grid.columns; column += 1) {
      const index = base + column * 3;
      length += Math.hypot(
        values[index] - values[index - 3],
        values[index + 1] - values[index - 2],
        values[index + 2] - values[index - 1],
      );
    }
    return length;
  }

  it('defines the breeze functions and the keep-out capsules', () => {
    const { context } = breezeGlobals();
    const breeze = vm.runInContext(
      '({ bannerShape, bannerDroop, bannerRestDrape, BANNER_KEEP_OUT, BANNER_CLEARANCE, BANNER_GRID })',
      context,
    );
    expect(breeze.bannerShape).toBeTypeOf('function');
    expect(breeze.bannerDroop).toBeTypeOf('function');
    expect(breeze.bannerRestDrape).toBeTypeOf('function');
    expect(breeze.BANNER_KEEP_OUT).toBeTypeOf('object');
    expect(breeze.BANNER_CLEARANCE).toBeGreaterThan(0);
    expect(breeze.BANNER_GRID.columns * breeze.BANNER_GRID.rows).toBeGreaterThanOrEqual(48 * 64);
    const names = Object.keys(breeze.BANNER_KEEP_OUT).toSorted((a, b) => a.localeCompare(b));
    expect(names).toEqual(['headwear', 'rightForearm', 'rightHand', 'rightShoulder']);
    for (const name of names) {
      const capsule = breeze.BANNER_KEEP_OUT[name];
      expect(capsule.from, name).toHaveLength(3);
      expect(capsule.to, name).toHaveLength(3);
      expect(capsule.radius, name).toBeGreaterThan(0);
    }
  });

  it('reproduces the rest drape exactly at elapsed zero', () => {
    const { context, positions, normals, restPositions, restNormals } = breezeGlobals();
    const result = context.bannerShape(0, positions, normals);
    expect(result.positions).toBe(positions);
    expect(result.normals).toBe(normals);
    expect(maxDifference(positions, restPositions)).toBeLessThan(1e-9);
    expect(maxDifference(normals, restNormals)).toBeLessThan(1e-9);
    expect(context.bannerDroop(0)).toBe(60);
    let farthestZ = 0;
    for (let index = 2; index < positions.length; index += 3) farthestZ = Math.max(farthestZ, Math.abs(positions[index]));
    expect(farthestZ).toBe(0);
  });

  it('repeats exactly every 20 seconds', { timeout: 30_000 }, () => {
    const { context, positions, normals } = breezeGlobals();
    let worstPosition = 0;
    let worstNormal = 0;
    for (let seconds = 0; seconds < 20; seconds += 0.1) {
      context.bannerShape(seconds, positions, normals);
      const firstPositions = Float32Array.from(positions);
      const firstNormals = Float32Array.from(normals);
      context.bannerShape(seconds + 20, positions, normals);
      worstPosition = Math.max(worstPosition, maxDifference(positions, firstPositions));
      worstNormal = Math.max(worstNormal, maxDifference(normals, firstNormals));
    }
    expect(worstPosition).toBeLessThan(1e-6);
    expect(worstNormal).toBeLessThan(1e-6);
  });

  it('drives the fly droop on a 10-second eased table', () => {
    const { context } = breezeGlobals();
    expect(context.bannerDroop(0)).toBeCloseTo(60, 12);
    expect(context.bannerDroop(2.5)).toBeCloseTo(50, 12);
    expect(context.bannerDroop(5)).toBeCloseTo(60, 12);
    expect(context.bannerDroop(7.5)).toBeCloseTo(65, 12);
    expect(context.bannerDroop(10)).toBeCloseTo(60, 12);
    let lowest = Infinity;
    let highest = -Infinity;
    let worstPeriod = 0;
    for (let seconds = 0; seconds <= 40; seconds += 0.01) {
      const value = context.bannerDroop(seconds);
      lowest = Math.min(lowest, value);
      highest = Math.max(highest, value);
      worstPeriod = Math.max(worstPeriod, Math.abs(value - context.bannerDroop(seconds + 10)));
    }
    expect(lowest).toBeGreaterThanOrEqual(50 - 1e-9);
    expect(highest).toBeLessThanOrEqual(65 + 1e-9);
    expect(worstPeriod).toBeLessThan(1e-9);
    for (const key of [0, 2.5, 5, 7.5]) {
      expect(Math.abs(context.bannerDroop(key + 0.001) - context.bannerDroop(key)), String(key)).toBeLessThan(1e-5);
    }
  });

  it('wraps negative seconds into the breeze cycle', () => {
    const { context, positions, normals } = breezeGlobals();
    expect(context.bannerDroop(-2.5)).toBe(context.bannerDroop(7.5));
    expect(context.bannerDroop(-10)).toBe(60);
    context.bannerShape(-1, positions, normals);
    const wrappedPositions = Float32Array.from(positions);
    const wrappedNormals = Float32Array.from(normals);
    context.bannerShape(19, positions, normals);
    expect(maxDifference(positions, wrappedPositions)).toBeLessThan(1e-9);
    expect(maxDifference(normals, wrappedNormals)).toBeLessThan(1e-9);
  });

  it('shares the idle loop constants and easing helpers', () => {
    const start = SOLDIER_SOURCE.indexOf('function bannerDroop');
    const end = SOLDIER_SOURCE.indexOf('// The boot shaft');
    const source = SOLDIER_SOURCE.slice(start, end);
    for (const name of ['idleModulo', 'idleRamp', 'IDLE_STAFF_PERIOD', 'IDLE_LOOK_PERIOD', 'IDLE_TWO_PI']) {
      expect(source).toContain(name);
    }
    for (const name of ['TURNTABLE_PERIOD', 'BANNER_TWO_PI', 'BANNER_DROOP_STEP']) {
      expect(SOLDIER_SOURCE).not.toContain(name);
    }
    expect(SOLDIER_SOURCE).toMatch(/rotation\.y = [^;]*IDLE_TWO_PI[^;]*IDLE_LOOK_PERIOD/);
  });

  it('pins the hoist edge and grows the drape away from it', { timeout: 30_000 }, () => {
    const { context, grid, positions, normals, restPositions } = breezeGlobals();
    let hoistDrift = 0;
    let growthViolations = 0;
    for (let seconds = 0; seconds <= 20; seconds += 0.1) {
      context.bannerShape(seconds, positions, normals);
      for (let row = 0; row < grid.rows; row += 1) {
        const base = row * grid.columns * 3;
        hoistDrift = Math.max(
          hoistDrift,
          Math.abs(positions[base] - restPositions[base]),
          Math.abs(positions[base + 1] - restPositions[base + 1]),
          Math.abs(positions[base + 2] - restPositions[base + 2]),
        );
        let near = 0;
        let far = 0;
        for (let column = 1; column < grid.columns; column += 1) {
          const index = base + column * 3;
          const displacement = Math.hypot(
            positions[index] - restPositions[index],
            positions[index + 1] - restPositions[index + 1],
            positions[index + 2] - restPositions[index + 2],
          );
          if (column < grid.columns / 8) near = Math.max(near, displacement);
          if (column >= grid.columns / 2) far = Math.max(far, displacement);
        }
        if (far < near - 1e-9) growthViolations += 1;
      }
    }
    expect(hoistDrift).toBe(0);
    expect(growthViolations).toBe(0);
  });

  it('keeps ripples under 6 cm with 4 cm crests at the fly', { timeout: 30_000 }, () => {
    const { context, grid, positions, normals } = breezeGlobals();
    let largest = 0;
    let atFly = 0;
    for (let seconds = 0; seconds <= 20; seconds += 0.1) {
      context.bannerShape(seconds, positions, normals);
      for (let index = 2; index < positions.length; index += 3) largest = Math.max(largest, Math.abs(positions[index]));
      const flyBase = (grid.columns - 1) * 3;
      for (let row = 0; row < grid.rows; row += 1) {
        atFly = Math.max(atFly, Math.abs(positions[row * grid.columns * 3 + flyBase + 2]));
      }
    }
    expect(largest).toBeLessThanOrEqual(0.06);
    expect(atFly).toBeGreaterThanOrEqual(0.04);
  });

  it('keeps every row within 3% of its rest length', { timeout: 30_000 }, () => {
    const { context, grid, positions, normals, restPositions } = breezeGlobals();
    const restLengths = [];
    for (let row = 0; row < grid.rows; row += 1) restLengths.push(rowLength(restPositions, row, grid));
    let worst = 0;
    for (let seconds = 0; seconds <= 20; seconds += 0.1) {
      context.bannerShape(seconds, positions, normals);
      for (let row = 0; row < grid.rows; row += 1) {
        worst = Math.max(worst, Math.abs(rowLength(positions, row, grid) - restLengths[row]) / restLengths[row]);
      }
    }
    expect(worst).toBeLessThan(0.03);
  });

  it('keeps the cloth outward, off the floor, clear of the body, and inside its sphere', { timeout: 30_000 }, () => {
    const { context, grid, positions, normals } = breezeGlobals();
    const capsules = Object.entries(context.BANNER_KEEP_OUT).map(([name, capsule]) => {
      const axis = capsule.to.map((value, index) => value - capsule.from[index]);
      return {
        name,
        from: capsule.from,
        axis,
        lengthSquared: axis.reduce((sum, value) => sum + value * value, 0),
        radius: capsule.radius,
      };
    });
    const clearance = context.BANNER_CLEARANCE;
    const midpoint = (grid.hoistTop + grid.hoistBottom) / 2;
    let inward = 0;
    let low = 0;
    let intrusion = 0;
    let outside = 0;
    for (let seconds = 0; seconds <= 20; seconds += 0.1) {
      context.bannerShape(seconds, positions, normals);
      for (let index = 0; index < positions.length; index += 3) {
        const x = positions[index];
        const y = positions[index + 1];
        const z = positions[index + 2];
        inward = Math.max(inward, -x);
        low = Math.max(low, 0.03 - y);
        outside = Math.max(outside, Math.hypot(x, y - midpoint, z) - grid.boundingRadius);
        for (const capsule of capsules) {
          const along = Math.min(1, Math.max(0,
            ((x - capsule.from[0]) * capsule.axis[0] + (y - capsule.from[1]) * capsule.axis[1] + (z - capsule.from[2]) * capsule.axis[2]) /
              capsule.lengthSquared));
          const gap = Math.hypot(
            x - capsule.from[0] - capsule.axis[0] * along,
            y - capsule.from[1] - capsule.axis[1] * along,
            z - capsule.from[2] - capsule.axis[2] * along,
          ) - capsule.radius;
          intrusion = Math.max(intrusion, clearance - gap);
        }
      }
    }
    expect(inward).toBeLessThanOrEqual(1e-9);
    expect(low).toBeLessThanOrEqual(1e-9);
    expect(intrusion).toBeLessThanOrEqual(1e-6);
    expect(outside).toBeLessThanOrEqual(1e-9);
  });

  it('writes unit normals everywhere', { timeout: 30_000 }, () => {
    const { context, positions, normals } = breezeGlobals();
    let worst = 0;
    for (let seconds = 0; seconds <= 20; seconds += 0.1) {
      context.bannerShape(seconds, positions, normals);
      for (let index = 0; index < normals.length; index += 3) {
        worst = Math.max(worst, Math.abs(Math.hypot(normals[index], normals[index + 1], normals[index + 2]) - 1));
      }
    }
    expect(worst).toBeLessThan(1e-6);
  });

  it('moves no vertex more than 2 cm between samples', { timeout: 30_000 }, () => {
    const { context, positions, normals } = breezeGlobals();
    context.bannerShape(0, positions, normals);
    const previous = Float32Array.from(positions);
    let step = 0;
    for (let seconds = 0.05; seconds <= 20; seconds += 0.05) {
      context.bannerShape(seconds, positions, normals);
      for (let index = 0; index < positions.length; index += 3) {
        step = Math.max(step, Math.hypot(
          positions[index] - previous[index],
          positions[index + 1] - previous[index + 1],
          positions[index + 2] - previous[index + 2],
        ));
      }
      previous.set(positions);
    }
    expect(step).toBeLessThan(0.02);
  });

  it('returns the arrays it was given and rewrites both in place', () => {
    const { context, positions, normals } = breezeGlobals();
    positions.fill(NaN);
    normals.fill(NaN);
    const result = context.bannerShape(3.7, positions, normals);
    expect(result.positions).toBe(positions);
    expect(result.normals).toBe(normals);
    expect([...positions].every((value) => Number.isFinite(value))).toBe(true);
    expect([...normals].every((value) => Number.isFinite(value))).toBe(true);
  });

  it('drives the turntable and the breeze from the one clamped timer', () => {
    expect(SOLDIER_SOURCE).toContain('THREE.Timer');
    expect(SOLDIER_SOURCE).toContain('timer.connect(document)');
    expect(SOLDIER_SOURCE).not.toMatch(/THREE\.Clock|new Clock/);
    expect(SOLDIER_SOURCE).toMatch(/rotation\.y = [^;]*elapsed/);
    expect(SOLDIER_SOURCE).toMatch(/bannerShape\(elapsed/);
  });

  it('turns the figure and rewrites the banner in the render loop', () => {
    const harness = createRenderHarness({ withObserver: true });
    const root = harness.scene.getObjectByName('figureRoot');
    const attribute = harness.scene.getObjectByName('bannerCloth').geometry.getAttribute('position');
    const version = attribute.version;
    expect(harness.animationLoop).toBeTypeOf('function');
    harness.animationLoop(1000);
    const first = root.rotation.y;
    harness.animationLoop(1500);
    expect(first).toBeGreaterThan(0);
    expect(root.rotation.y).toBeGreaterThan(first);
    expect(attribute.version).toBeGreaterThan(version);
  });
});

describe('demo/janus framing and studio', () => {
  function measuredBox(scene, THREE) {
    scene.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(scene.getObjectByName('figureRoot'));
  }

  function cornerRadius(box, centreY) {
    let radius = 0;
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) radius = Math.max(radius, Math.hypot(x, y - centreY, z));
      }
    }
    return radius;
  }

  function projectedExtent(camera, box, THREE) {
    camera.updateMatrixWorld();
    const point = new THREE.Vector3();
    let horizontal = 0;
    let vertical = 0;
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          point.set(x, y, z).project(camera);
          horizontal = Math.max(horizontal, Math.abs(point.x));
          vertical = Math.max(vertical, Math.abs(point.y));
        }
      }
    }
    return { horizontal, vertical };
  }

  it('contains the breezed cloth in the frame box at every turntable angle', { timeout: 60_000 }, () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE, context } = harness;
    const root = scene.getObjectByName('figureRoot');
    const banner = scene.getObjectByName('bannerCloth');
    const grid = context.BANNER_GRID;
    const positions = new Float32Array(grid.columns * grid.rows * 3);
    const normals = new Float32Array(grid.columns * grid.rows * 3);
    const { frame, figure } = context.computeFrameBoxes(THREE, root);
    expect(frame.min.y).toBe(figure.min.y);
    expect(frame.max.y).toBe(figure.max.y);
    const point = new THREE.Vector3();
    let outside = 0;
    for (const turn of [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (3 * Math.PI) / 2]) {
      root.rotation.y = turn;
      root.updateWorldMatrix(true, true);
      for (let seconds = 0; seconds < 20; seconds += 0.25) {
        context.bannerShape(seconds, positions, normals);
        for (let index = 0; index < positions.length; index += 3) {
          point.set(positions[index], positions[index + 1], positions[index + 2]).applyMatrix4(banner.matrixWorld);
          outside = Math.max(outside, frame.distanceToPoint(point));
        }
      }
    }
    expect(outside).toBe(0);
  });

  it('sizes the key light shadow from the figure, not the banner sweep', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE, context } = harness;
    const root = scene.getObjectByName('figureRoot');
    const figureBox = measuredBox(scene, THREE).expandByScalar(context.FRAME_MARGIN);
    const centreY = (figureBox.min.y + figureBox.max.y) / 2;
    const figureRadius = cornerRadius(figureBox, centreY);
    const key = scene.children.find((child) => child.isDirectionalLight && child.castShadow);
    expect(key).toBeDefined();
    expect(key.target.position.y).toBeCloseTo(centreY, 9);
    for (const extent of ['left', 'right', 'top', 'bottom']) {
      expect(Math.abs(key.shadow.camera[extent]), extent).toBeCloseTo(figureRadius * 1.1, 9);
    }
    const { frame } = context.computeFrameBoxes(THREE, root);
    const frameRadius = cornerRadius(frame, (frame.min.y + frame.max.y) / 2);
    expect(figureRadius).toBeLessThan(frameRadius);
    expect(key.shadow.camera.right).toBeLessThan(frameRadius * 1.1);
  });

  it('covers the breezed cloth with the key shadow camera', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE, context } = harness;
    const root = scene.getObjectByName('figureRoot');
    const banner = scene.getObjectByName('bannerCloth');
    const figureBox = measuredBox(scene, THREE).expandByScalar(context.FRAME_MARGIN);
    const centreY = (figureBox.min.y + figureBox.max.y) / 2;
    const key = scene.children.find((child) => child.isDirectionalLight && child.castShadow);
    const grid = context.BANNER_GRID;
    const positions = new Float32Array(grid.columns * grid.rows * 3);
    const normals = new Float32Array(grid.columns * grid.rows * 3);
    let farthest = 0;
    for (const turn of [0, Math.PI / 2]) {
      root.rotation.y = turn;
      root.updateWorldMatrix(true, true);
      for (let seconds = 0; seconds < 20; seconds += 1) {
        context.bannerShape(seconds, positions, normals);
        for (let index = 0; index < positions.length; index += 3) {
          const point = new THREE.Vector3(positions[index], positions[index + 1], positions[index + 2]).applyMatrix4(banner.matrixWorld);
          farthest = Math.max(farthest, Math.hypot(point.x, point.y - centreY, point.z));
        }
      }
    }
    expect(farthest).toBeLessThanOrEqual(key.shadow.camera.right);
  });

  it("keeps the soldier's fill in landscape and the frame inside the viewport in portrait", () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE, camera, context, viewer } = harness;
    const root = scene.getObjectByName('figureRoot');
    const figureBox = measuredBox(scene, THREE);
    const landscape = projectedExtent(camera, figureBox, THREE);
    expect(landscape.vertical).toBeGreaterThanOrEqual(0.6);
    expect(landscape.vertical).toBeLessThanOrEqual(0.8);
    expect(landscape.horizontal).toBeLessThanOrEqual(0.8);
    viewer.clientWidth = 400;
    viewer.clientHeight = 800;
    harness.fireObserver();
    expect(camera.aspect).toBe(0.5);
    const portraitFrame = projectedExtent(camera, context.computeFrameBoxes(THREE, root).frame, THREE);
    expect(portraitFrame.horizontal).toBeCloseTo(0.8, 9);
    const portrait = projectedExtent(camera, figureBox, THREE);
    expect(portrait.horizontal).toBeLessThanOrEqual(0.8);
    expect(portrait.vertical).toBeLessThanOrEqual(0.8);
  });
});

describe('demo/janus boot finish', () => {
  it('seats the sole plate and hobnails on the sole', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE } = harness;
    scene.updateMatrixWorld(true);
    for (const label of ['left', 'right']) {
      const boot = scene.getObjectByName('boots-' + label);
      const foundation = scene.getObjectByName('bootSoleFoundation-' + label);
      expect(foundation).toBeDefined();
      const foundationBox = new THREE.Box3().setFromObject(foundation);
      const plateBox = new THREE.Box3().setFromObject(scene.getObjectByName('bootSole-' + label));
      expect(plateBox.min.y).toBeGreaterThanOrEqual(foundationBox.max.y - 1e-9);
      const hobnails = boot.children.filter((child) => child.name.startsWith('bootHobnail-'));
      expect(hobnails.length).toBeGreaterThan(0);
      for (const hobnail of hobnails) {
        const nailBox = new THREE.Box3().setFromObject(hobnail);
        expect(nailBox.min.y).toBeLessThan(foundationBox.min.y);
      }
    }
  });

  it('seats the side studs and ankle creases on the shaft', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { scene, THREE } = harness;
    scene.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster();
    const centre = new THREE.Vector3();
    const radial = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const origin = new THREE.Vector3();
    const surfaceRadius = (shaft, legX, height, towardX, towardZ) => {
      centre.set(legX, height, 0.01);
      radial.set(towardX, 0, towardZ).normalize();
      raycaster.set(origin.copy(centre).addScaledVector(radial, 1), direction.copy(radial).negate());
      const [surface] = raycaster.intersectObject(shaft, false);
      expect(surface).toBeDefined();
      return 1 - surface.distance;
    };
    const buried = [];
    let hits = 0;
    for (const label of ['left', 'right']) {
      const legX = harness.context.LEG_STANCE_X * (label === 'left' ? 1 : -1);
      const boot = scene.getObjectByName('boots-' + label);
      const shaft = scene.getObjectByName('bootShaft-' + label);
      expect(shaft).toBeDefined();
      const studs = boot.children.filter((child) => child.name.startsWith('bootStud-'));
      for (const stud of studs) {
        const studBox = new THREE.Box3().setFromObject(stud);
        const side = Math.sign(stud.position.x - legX);
        const leather = surfaceRadius(shaft, legX, stud.position.y, side, 0);
        const inner = side > 0 ? studBox.min.x - legX : legX - studBox.max.x;
        const outer = side > 0 ? studBox.max.x - legX : legX - studBox.min.x;
        expect(inner).toBeLessThan(leather);
        expect(outer).toBeGreaterThan(leather);
      }
      const creases = boot.children.filter((child) => child.name.startsWith('bootCrease-'));
      for (const crease of creases) {
        const position = crease.geometry.getAttribute('position');
        expect(position.count).toBeGreaterThan(0);
        for (let index = 0; index < position.count; index += 3) {
          const vertex = new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(crease.matrixWorld);
          radial.set(vertex.x - legX, 0, vertex.z - 0.01);
          const distance = radial.length();
          radial.normalize();
          centre.set(legX, vertex.y, 0.01);
          raycaster.set(origin.copy(centre).addScaledVector(radial, 1), direction.copy(radial).negate());
          const [surface] = raycaster.intersectObject(shaft, false);
          if (!surface) continue;
          hits += 1;
          if (distance < 1 - surface.distance - 0.008) buried.push({ name: crease.name, index, distance, leather: 1 - surface.distance });
        }
      }
    }
    expect(hits).toBeGreaterThan(0);
    expect(buried).toEqual([]);
  });
});

describe('demo/janus material finishing', () => {
  it('carries the period palette anchors in the zone table', () => {
    const table = soldierGlobals().MATERIAL_ZONES;
    const bases = new Set(Object.values(table).map((zone) => zone.base));
    for (const anchor of ['#1d4424', '#8a1219', '#e2d8bb', '#3f2a18', '#66401f', '#9d7526', '#4a2c14', '#b47846', '#4c4a47', '#8c2a26']) {
      expect(bases.has(anchor), anchor).toBe(true);
    }
  });

  it('describes every zone with a power-of-two map, a tile size, an anchor, and a roughness', () => {
    const table = soldierGlobals().MATERIAL_ZONES;
    for (const [zone, descriptor] of Object.entries(table)) {
      expect(descriptor, zone).toBeDefined();
      expect(descriptor.mapSize).toBeGreaterThanOrEqual(512);
      expect(descriptor.mapSize).toBeLessThanOrEqual(1024);
      expect(Math.log2(descriptor.mapSize) % 1, zone).toBe(0);
      expect(descriptor.tileCm).toBeGreaterThan(0);
      expect(descriptor.base, zone).toMatch(/^#[0-9a-f]{6}$/i);
      expect(descriptor.roughness).toBeGreaterThanOrEqual(0);
      expect(descriptor.roughness).toBeLessThanOrEqual(1);
    }
  });

  it('seeds the height field deterministically, in range, and without a seam', () => {
    const { seededHeightField } = soldierGlobals();
    const size = 256;
    const first = seededHeightField(size, 1234, 'twill');
    const again = seededHeightField(size, 1234, 'twill');
    const other = seededHeightField(size, 4321, 'twill');
    expect([...first]).toEqual([...again]);
    expect([...first]).not.toEqual([...other]);
    let min = Infinity;
    let max = -Infinity;
    for (const value of first) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(max).toBeLessThanOrEqual(1);
    let interior = 0;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size - 1; x += 1) {
        interior = Math.max(interior, Math.abs(first[y * size + x + 1] - first[y * size + x]));
      }
    }
    for (let y = 0; y < size; y += 1) {
      expect(Math.abs(first[y * size] - first[y * size + size - 1])).toBeLessThanOrEqual(interior);
    }
  });

  it('derives unit-length tangent normals from a height field', () => {
    const { heightToNormal } = soldierGlobals();
    const size = 32;
    const flat = new Float32Array(size * size).fill(0.5);
    const flatNormals = heightToNormal(flat, size);
    expect(flatNormals[0]).toBeCloseTo(0.5, 6);
    expect(flatNormals[1]).toBeCloseTo(0.5, 6);
    expect(flatNormals[2]).toBeCloseTo(1, 6);
    const ramp = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) ramp[y * size + x] = x / (size - 1);
    }
    const rampNormals = heightToNormal(ramp, size);
    const centre = (16 * size + 16) * 3;
    expect(rampNormals[centre]).toBeLessThan(0.5);
    expect(rampNormals[centre + 1]).toBeCloseTo(0.5, 6);
    for (let index = 0; index < size * size; index += 1) {
      const x = rampNormals[index * 3] * 2 - 1;
      const y = rampNormals[index * 3 + 1] * 2 - 1;
      const z = rampNormals[index * 3 + 2] * 2 - 1;
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 4);
    }
  });

  it('builds the zone normal maps from the shared height-to-normal helper', () => {
    const start = SOLDIER_SOURCE.indexOf('function createZoneMaps');
    const end = SOLDIER_SOURCE.indexOf('function createZoneMaterial');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const source = SOLDIER_SOURCE.slice(start, end);
    expect(source).toContain('heightToNormal(field, resolution)');
    expect(source).not.toContain('slopeX');
  });

  it('caps fold and contact occlusion at 35%', () => {
    const { foldOcclusion, contactOcclusion, combinedDarkening } = soldierGlobals();
    expect(foldOcclusion(-0.1, 0.5)).toBe(0);
    expect(foldOcclusion(0, 0.5)).toBe(0);
    expect(foldOcclusion(0.5, 0.5)).toBeCloseTo(0.35, 9);
    expect(foldOcclusion(0.25, 0.5)).toBeLessThan(0.35);
    expect(contactOcclusion(0)).toBe(1);
    expect(contactOcclusion(2)).toBe(0);
    expect(contactOcclusion(3)).toBe(0);
    let previous = 1;
    for (let distance = 0; distance <= 2; distance += 0.1) {
      const value = contactOcclusion(distance);
      expect(value).toBeLessThanOrEqual(previous + 1e-9);
      previous = value;
    }
    for (const foldDepth of [0, 0.1, 0.5, 1]) {
      for (const contact of [0, 0.5, 1, 2, 5]) {
        expect(combinedDarkening(foldDepth, 0.5, contact)).toBeLessThanOrEqual(0.35);
      }
    }
  });

  it('bakes every contact pair with the staff only as a neighbour', () => {
    const harness = createRenderHarness({ withObserver: true });
    const { CONTACT_ZONES, meshesForPart } = harness.context;
    expect(CONTACT_ZONES).toEqual([
      ['neck', 'collar'],
      ['sash', 'kaftan'],
      ['sashKnots', 'sash'],
      ['upperArms', 'torso'],
      ['bootShafts', 'salvarLegs'],
      ['head', 'borkBrim'],
      ['forearms', 'wristBands'],
      ['fingers', 'staff'],
    ]);
    expect(CONTACT_ZONES.some(([receiver]) => receiver === 'staff')).toBe(false);
    expect(CONTACT_ZONES.some(([, neighbour]) => neighbour === 'staff')).toBe(true);
    const figure = harness.scene.getObjectByName('figureRoot');
    expect(figure).toBeDefined();
    for (const [receiver, neighbour] of CONTACT_ZONES) {
      for (const part of [receiver, neighbour]) {
        expect(meshesForPart(figure, part).length, part).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the glossy eye finish', () => {
    const { EYE_CLEARCOAT, EYE_CLEARCOAT_ROUGHNESS } = soldierGlobals();
    expect(EYE_CLEARCOAT).toBe(1);
    expect(EYE_CLEARCOAT_ROUGHNESS).toBeLessThanOrEqual(0.05);
  });

  it('finishes the renderer with Neutral tone mapping and a controlled environment', () => {
    expect(SOLDIER_SOURCE).toContain('NeutralToneMapping');
    expect(SOLDIER_SOURCE).not.toContain('ACESFilmicToneMapping');
    for (const token of ['toneMappingExposure', 'environmentIntensity', 'environmentRotation', 'PMREMGenerator', 'RoomEnvironment']) {
      expect(SOLDIER_SOURCE).toContain(token);
    }
  });

  it('configures colour maps as sRGB, keeps data maps linear, and loads no image', () => {
    for (const token of ['SRGBColorSpace', 'RepeatWrapping', 'anisotropy', 'getMaxAnisotropy', 'normalScale', 'CanvasTexture']) {
      expect(SOLDIER_SOURCE).toContain(token);
    }
    for (const token of ['TextureLoader', 'GLTFLoader', 'XMLHttpRequest']) {
      expect(SOLDIER_SOURCE).not.toContain(token);
    }
    expect(SOLDIER_SOURCE).not.toMatch(/\bfetch\s*\(/);
  });

  it('finishes every material family with physical shading markers', () => {
    for (const token of ['MeshPhysicalMaterial', 'sheen', 'clearcoat', 'clearcoatRoughness', 'vertexColors', 'BackSide', 'castShadow', 'receiveShadow']) {
      expect(SOLDIER_SOURCE).toContain(token);
    }
  });
});

describe('demo/janus finished figure', () => {
  let harness;

  beforeAll(() => {
    harness = createRenderHarness({ withObserver: true });
  }, 30_000);

  it('casts and receives shadows on every figure mesh, banner included', () => {
    const figure = harness.scene.getObjectByName('figureRoot');
    expect(figure).toBeDefined();
    const meshes = [];
    figure.traverse((object) => {
      if (object.isMesh) meshes.push(object);
    });
    expect(meshes.length).toBeGreaterThan(100);
    const missing = meshes.filter((mesh) => !mesh.castShadow || !mesh.receiveShadow).map((mesh) => mesh.name);
    expect(missing).toEqual([]);
    const banner = harness.scene.getObjectByName('bannerCloth');
    expect(banner.castShadow).toBe(true);
    expect(banner.receiveShadow).toBe(true);
  });

  it('binds the occlusion attribute to every vertex-coloured mesh and leaves the banner out', () => {
    const figure = harness.scene.getObjectByName('figureRoot');
    const missing = [];
    figure.traverse((object) => {
      if (!object.isMesh || !object.material || !object.material.vertexColors) return;
      if (!object.geometry.getAttribute('color')) missing.push(object.name);
    });
    expect(missing).toEqual([]);
    const banner = harness.scene.getObjectByName('bannerCloth');
    expect(banner.geometry.getAttribute('color')).toBeUndefined();
  });

  it('keeps a contact pair from shading a part with its own meshes', () => {
    const figure = harness.scene.getObjectByName('figureRoot');
    const { meshesForPart, contactNeighbours, OCCLUSION_LIMIT } = harness.context;
    const knots = meshesForPart(figure, 'sashKnots');
    expect(knots.length).toBeGreaterThan(0);
    const effective = contactNeighbours(knots, meshesForPart(figure, 'sash'));
    expect(effective.filter((mesh) => knots.includes(mesh))).toEqual([]);
    expect(effective.some((mesh) => mesh.name.startsWith('sashWrap'))).toBe(true);
    expect(effective.some((mesh) => mesh.name.startsWith('sashTail'))).toBe(true);
    let lightest = 0;
    let darkest = 1;
    for (const knot of knots) {
      const colour = knot.geometry.getAttribute('color');
      for (let vertex = 0; vertex < colour.count; vertex += 1) {
        lightest = Math.max(lightest, colour.getX(vertex));
        darkest = Math.min(darkest, colour.getX(vertex));
      }
    }
    expect(lightest).toBeGreaterThan(1 - OCCLUSION_LIMIT + 1e-3);
    expect(darkest).toBeLessThan(1);
  });

  it('lines only the cuffs, whose inner wall the camera can see', () => {
    const figure = harness.scene.getObjectByName('figureRoot');
    const linings = [];
    figure.traverse((object) => {
      if (object.isMesh && object.material && object.material.name === 'lining') linings.push(object);
    });
    expect(linings).toHaveLength(2);
    for (const lining of linings) {
      expect(lining.material.side).toBe(harness.THREE.BackSide);
      const outer = lining.parent.children.find((child) => child !== lining && child.geometry === lining.geometry);
      expect(outer).toBeDefined();
      expect(outer.name).toMatch(/^kaftanCuff(Left|Right)$/);
      expect(lining.name).toBe(outer.name + 'Lining');
    }
    expect(new Set(linings.map((lining) => lining.name)).size).toBe(2);
    for (const name of ['kaftanSkirtLining', 'kaftanVentLining', 'kaftanCollarLining']) {
      expect(harness.scene.getObjectByName(name), name).toBeUndefined();
    }
  });

  it('gives every figure mesh a unique name', () => {
    const figure = harness.scene.getObjectByName('figureRoot');
    const names = [];
    figure.traverse((object) => {
      if (object.isMesh && object.name) names.push(object.name);
    });
    expect(names.length).toBeGreaterThan(100);
    const duplicates = names.filter((name, index) => names.indexOf(name) !== index);
    expect(duplicates).toEqual([]);
  });

  it('shows the cuff lining from outside instead of a hole', () => {
    const { scene, THREE } = harness;
    const figure = scene.getObjectByName('figureRoot');
    scene.updateMatrixWorld(true);
    const linings = [];
    figure.traverse((object) => {
      if (object.isMesh && object.material && object.material.name === 'lining') linings.push(object);
    });
    expect(linings.length).toBeGreaterThan(0);
    const camera = new THREE.Vector3(0, 0.5, 2);
    const raycaster = new THREE.Raycaster();
    let visible = 0;
    for (const lining of linings) {
      const position = lining.geometry.getAttribute('position');
      for (let index = 0; index < position.count; index += 20) {
        const target = new THREE.Vector3(position.getX(index), position.getY(index), position.getZ(index)).applyMatrix4(lining.matrixWorld);
        const direction = target.clone().sub(camera);
        const distance = direction.length();
        direction.normalize();
        raycaster.set(camera, direction);
        raycaster.far = distance + 0.005;
        const [first] = raycaster.intersectObject(figure, true);
        if (first && first.object.material && first.object.material.name === 'lining') visible += 1;
      }
    }
    expect(visible).toBeGreaterThan(0);
  }, 30_000);

  it('keeps the environment a controlled fill under Neutral tone mapping', () => {
    expect(harness.scene.environmentIntensity).toBeGreaterThanOrEqual(0.4);
    expect(harness.scene.environmentIntensity).toBeLessThanOrEqual(0.6);
    expect(harness.renderer.toneMapping).toBe(harness.THREE.NeutralToneMapping);
    expect(harness.renderer.toneMappingExposure).toBeGreaterThan(0);
  });

  it('dresses the cloth zones with procedural maps and the physical response', () => {
    const skirt = harness.scene.getObjectByName('kaftanSkirt');
    expect(skirt.material).toBeInstanceOf(harness.THREE.MeshPhysicalMaterial);
    expect(skirt.material.map).toBeInstanceOf(harness.THREE.CanvasTexture);
    expect(skirt.material.normalMap).toBeInstanceOf(harness.THREE.CanvasTexture);
    expect(skirt.material.roughnessMap).toBeInstanceOf(harness.THREE.CanvasTexture);
    expect(skirt.material.vertexColors).toBe(true);
    expect(skirt.material.sheen).toBeGreaterThan(0);
  });

  it('packs the zone normal maps byte-identically from the shared encoding', () => {
    const material = harness.scene.getObjectByName('kaftanSkirt').material;
    const descriptor = harness.context.MATERIAL_ZONES[material.name];
    const size = descriptor.mapSize;
    const resolution = size / 2;
    const field = harness.context.seededHeightField(resolution, descriptor.seed, descriptor.pattern);
    const expected = new Uint32Array(size * size);
    const scale = resolution * 0.5;
    for (let y = 0; y < resolution; y += 1) {
      const row = y * resolution;
      const down = ((y - 1 + resolution) % resolution) * resolution;
      const up = ((y + 1) % resolution) * resolution;
      for (let x = 0; x < resolution; x += 1) {
        const left = field[row + ((x - 1 + resolution) % resolution)];
        const right = field[row + ((x + 1) % resolution)];
        const slopeX = (right - left) * scale;
        const slopeY = (field[up + x] - field[down + x]) * scale;
        const length = Math.sqrt(slopeX * slopeX + slopeY * slopeY + 1);
        const nx = Math.trunc(((-slopeX / length) * 0.5 + 0.5) * 255);
        const ny = Math.trunc(((-slopeY / length) * 0.5 + 0.5) * 255);
        const nz = Math.trunc(((1 / length) * 0.5 + 0.5) * 255);
        const pixel = (255 << 24) | (nz << 16) | (ny << 8) | nx;
        for (let blockY = 0; blockY < 2; blockY += 1) {
          const target = (y * 2 + blockY) * size + x * 2;
          expected[target] = pixel;
          expected[target + 1] = pixel;
        }
      }
    }
    const image = material.normalMap.image.images.at(-1);
    expect(new Uint32Array(image.data.buffer, image.data.byteOffset, image.data.byteLength / 4)).toEqual(expected);
  });

  it('gives each eye a glossy clear-coated material and the iris a fibred disc', () => {
    const sclera = harness.scene.getObjectByName('eyeball-left');
    const iris = harness.scene.getObjectByName('iris-left');
    expect(sclera.material.clearcoat).toBe(1);
    expect(sclera.material.clearcoatRoughness).toBeLessThanOrEqual(0.05);
    expect(iris.material.clearcoat).toBe(1);
    expect(iris.material.map).toBeInstanceOf(harness.THREE.CanvasTexture);
  });

  it('assigns every material zone to a mesh or shares it deliberately', () => {
    const figure = harness.scene.getObjectByName('figureRoot');
    const used = new Set();
    figure.traverse((object) => {
      if (object.isMesh && object.material) used.add(object.material.name);
    });
    const shared = new Map(Object.entries(harness.context.SHARED_ZONE_MAPS));
    const dead = Object.keys(harness.context.MATERIAL_ZONES).filter((zone) => !used.has(shared.get(zone) || zone));
    expect(dead).toEqual([]);
  });

  it('splits the shaved scalp into a stubble mesh over the unchanged head surface', () => {
    const figure = harness.scene.getObjectByName('figureRoot');
    const head = figure.getObjectByName('head');
    const scalp = figure.getObjectByName('shavedScalp');
    expect(head).toBeDefined();
    expect(scalp).toBeDefined();
    expect(scalp.geometry).not.toBe(head.geometry);
    expect(scalp.material.name).toBe('stubble');
    expect(scalp.material.vertexColors).toBe(true);
    const positions = (mesh) => {
      const attribute = mesh.geometry.getAttribute('position');
      const keys = new Set();
      for (let index = 0; index < attribute.count; index += 1) {
        keys.add([attribute.getX(index), attribute.getY(index), attribute.getZ(index)].join(','));
      }
      return keys;
    };
    const headPositions = positions(head);
    const scalpPositions = positions(scalp);
    expect(scalpPositions.size).toBeGreaterThan(100);
    expect([...scalpPositions].filter((key) => headPositions.has(key)).length).toBeGreaterThan(0);
    const headBox = new harness.THREE.Box3().setFromObject(head);
    const scalpBox = new harness.THREE.Box3().setFromObject(scalp);
    expect(scalpBox.min.y).toBeGreaterThanOrEqual(headBox.min.y - 1e-9);
    expect(scalpBox.max.y).toBeLessThanOrEqual(headBox.max.y + 1e-9);
    expect(scalpBox.max.z).toBeLessThan(headBox.max.z);
    expect(scalpBox.min.z).toBeLessThan(headBox.min.z);
  });

  it('normalizes fold occlusion against the unsplit head across the scalp boundary', () => {
    const figure = harness.scene.getObjectByName('figureRoot');
    const byPosition = (mesh) => {
      const position = mesh.geometry.getAttribute('position');
      const colour = mesh.geometry.getAttribute('color');
      const map = new Map();
      for (let index = 0; index < position.count; index += 1) {
        const key = [position.getX(index), position.getY(index), position.getZ(index)].join(',');
        map.set(key, [colour.getX(index), colour.getY(index), colour.getZ(index)]);
      }
      return map;
    };
    const headColours = byPosition(figure.getObjectByName('head'));
    const scalpColours = byPosition(figure.getObjectByName('shavedScalp'));
    const shared = [...scalpColours.keys()].filter((key) => headColours.has(key));
    expect(shared.length).toBeGreaterThan(0);
    for (const key of shared) {
      expect(scalpColours.get(key), key).toEqual(headColours.get(key));
    }
  });

  it('splits a loft without dropping or moving a triangle', () => {
    const { THREE, context } = harness;
    const spine = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)]);
    const options = { spine, radialSegments: 8, spineSegments: 4 };
    const loft = context.loftGeometry({
      ...options,
      halfWidth: () => 0.1,
      halfDepth: () => 0.1,
    });
    const parts = context.splitLoftBand(THREE, loft, options, (t, angle) => angle > 0 && angle < Math.PI);
    const positions = (geometry) => {
      const attribute = geometry.getAttribute('position');
      const keys = new Set();
      for (let index = 0; index < attribute.count; index += 1) {
        keys.add([attribute.getX(index), attribute.getY(index), attribute.getZ(index)].join(','));
      }
      return keys;
    };
    const original = positions(loft);
    const band = positions(parts.band);
    const rest = positions(parts.rest);
    expect(parts.band.getIndex().count).toBeGreaterThan(0);
    expect(parts.rest.getIndex().count).toBeGreaterThan(0);
    expect(parts.band.getIndex().count + parts.rest.getIndex().count).toBe(loft.getIndex().count);
    for (const key of [...band, ...rest]) expect(original.has(key), key).toBe(true);
    expect(new Set([...band, ...rest])).toEqual(original);
    expect([...band].filter((key) => rest.has(key)).length).toBeGreaterThan(0);
    expect(parts.band.userData.foldMaxDepth).toBeUndefined();
    expect(parts.rest.userData.foldMaxDepth).toBeUndefined();
    const folded = context.loftGeometry({
      ...options,
      halfWidth: () => 0.1,
      halfDepth: () => 0.1,
      fold: (t, angle) => 1 - 0.2 * Math.sin(angle) ** 2,
    });
    const depths = folded.getAttribute('foldDepth');
    let maxDepth = 0;
    for (let index = 0; index < depths.count; index += 1) maxDepth = Math.max(maxDepth, depths.getX(index));
    const foldedParts = context.splitLoftBand(THREE, folded, options, (t, angle) => angle > 0 && angle < Math.PI);
    expect(foldedParts.band.userData.foldMaxDepth).toBe(maxDepth);
    expect(foldedParts.rest.userData.foldMaxDepth).toBe(maxDepth);
  });
});

const IDLE_DEGREE = Math.PI / 180;
const IDLE_FIELDS = [
  'chestDepth',
  'chestWidth',
  'elbowOffsetLeft',
  'elbowOffsetRight',
  'eyeYaw',
  'headYaw',
  'lift',
  'neckYaw',
  'shoulderOffsetLeft',
  'shoulderOffsetRight',
  'staffTilt',
];
const IDLE_ARM_FIELDS = ['shoulderOffsetLeft', 'shoulderOffsetRight', 'elbowOffsetLeft', 'elbowOffsetRight'];

function idleGlobals() {
  const context = soldierGlobals();
  return {
    context,
    idlePose: vm.runInContext('idlePose', context),
    rig: vm.runInContext('ARM_RIG', context),
  };
}

function idleSamples(idlePose, start, end, step) {
  const samples = [];
  for (let seconds = start; seconds <= end; seconds += step) {
    samples.push({ seconds, pose: idlePose(seconds, {}) });
  }
  return samples;
}

function idleShoulder(rig, side, pose) {
  const point = rig['shoulder' + side];
  return [point[0], point[1] + pose.lift, point[2]];
}

function idleGrip(rig, side, pose) {
  const point = rig['grip' + side];
  return [point[0], point[1] * Math.cos(pose.staffTilt), point[2] + point[1] * Math.sin(pose.staffTilt)];
}

function idleUnit(vector) {
  const length = Math.hypot(...vector);
  return vector.map((value) => value / length);
}

function idleDot(first, second) {
  return first.reduce((sum, value, index) => sum + value * second[index], 0);
}

function idleCross(first, second) {
  return [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0],
  ];
}

// Rebuilds one arm's elbow from the rig and the returned pose offsets through
// the shared solve, the same way the loop does, so the offsets can be checked
// against the geometry. The reach the shoulder-grip distance allows and the
// reach the pose angle implies are recorded from the same helper.
function idleElbowFromPose(rig, side, pose, context) {
  const shoulder = idleShoulder(rig, side, pose);
  const grip = idleGrip(rig, side, pose);
  const pole = rig['elbowPole' + side];
  const angle = rig['elbowAngle' + side] + pose['elbowOffset' + side];
  const elbow = [0, 0, 0];
  context.idleSolveArm(rig, rig['shoulder' + side], rig['grip' + side], pole, pose.lift, pose.staffTilt, elbow);
  const reach = elbow.reach;
  context.idleSolveArm(rig, rig['shoulder' + side], rig['grip' + side], pole, pose.lift, pose.staffTilt, elbow, angle);
  const reconstructed = elbow.reach;
  return { shoulder, grip, elbow, angle, reach, reconstructed };
}

describe('demo/janus resting idle', () => {
  it('evaluates in a bare vm and defines idlePose and ARM_RIG', () => {
    const context = soldierGlobals();
    expect(vm.runInContext('typeof idlePose', context)).toBe('function');
    expect(vm.runInContext('typeof ARM_RIG', context)).toBe('object');
  });

  it('carries the rest fields with no duplicated pole or hand point', () => {
    const { rig } = idleGlobals();
    for (const field of [
      'upperArm',
      'forearm',
      'shoulderLeft',
      'shoulderRight',
      'gripLeft',
      'gripRight',
      'elbowPoleLeft',
      'elbowPoleRight',
      'staffRadius',
      'elbowLeft',
      'elbowRight',
      'elbowAngleLeft',
      'elbowAngleRight',
    ]) {
      expect(rig[field], field).toBeDefined();
    }
    for (const side of ['Left', 'Right']) {
      expect(Math.hypot(...rig['elbowPole' + side])).toBeCloseTo(1, 2);
      expect(rig['elbow' + side]).toHaveLength(3);
      expect(typeof rig['elbowAngle' + side]).toBe('number');
    }
    const keys = Object.keys(rig);
    expect(keys.filter((key) => /pole/i.test(key)).toSorted((a, b) => a.localeCompare(b))).toEqual(['elbowPoleLeft', 'elbowPoleRight']);
    expect(keys.filter((key) => /grip|hand/i.test(key)).toSorted((a, b) => a.localeCompare(b))).toEqual(['gripLeft', 'gripRight']);
  });

  it('repeats exactly every 20 seconds', () => {
    const { idlePose } = idleGlobals();
    for (const { seconds, pose } of idleSamples(idlePose, 0, 19.95, 0.05)) {
      const later = idlePose(seconds + 20, {});
      for (const field of IDLE_FIELDS) {
        expect(Math.abs(pose[field] - later[field]), field + ' at ' + seconds).toBeLessThan(1e-9);
      }
    }
  });

  it('starts at the rest pose', () => {
    const { idlePose, context } = idleGlobals();
    const pose = idlePose(0, {});
    expect(pose.neckYaw).toBe(0);
    expect(pose.headYaw).toBe(0);
    expect(pose.eyeYaw).toBe(0);
    expect(pose.staffTilt).toBe(0);
    for (const field of IDLE_ARM_FIELDS) expect(pose[field], field).toBe(0);
    expect(pose.chestWidth).toBeCloseTo(1.005, 12);
    expect(pose.chestDepth).toBeCloseTo(1.0075, 12);
    expect(pose.lift).toBeCloseTo(context.IDLE_REST_LIFT, 12);
  });

  it('keeps every value inside its bound and splits the look 40/60', () => {
    const { idlePose } = idleGlobals();
    for (const { pose } of idleSamples(idlePose, 0, 40, 0.05)) {
      expect(pose.chestDepth).toBeLessThanOrEqual(1.015 + 1e-12);
      expect(pose.chestWidth).toBeLessThanOrEqual(1.01 + 1e-12);
      expect(pose.lift).toBeLessThanOrEqual(0.003 + 1e-12);
      expect(Math.abs(pose.neckYaw + pose.headYaw)).toBeLessThanOrEqual(25 * IDLE_DEGREE + 1e-12);
      expect(Math.abs(pose.eyeYaw)).toBeLessThanOrEqual(10 * IDLE_DEGREE + 1e-12);
      expect(Math.abs(pose.staffTilt)).toBeLessThanOrEqual(1 * IDLE_DEGREE + 1e-12);
      for (const field of IDLE_ARM_FIELDS) {
        expect(Math.abs(pose[field]), field).toBeLessThanOrEqual(3 * IDLE_DEGREE + 1e-12);
      }
      const look = pose.neckYaw + pose.headYaw;
      if (Math.abs(look) > 1e-9) {
        expect(pose.neckYaw / look).toBeCloseTo(0.4, 12);
        expect(pose.headYaw / look).toBeCloseTo(0.6, 12);
      }
    }
  });

  it('solves both arms onto the tilted staff', () => {
    const { idlePose, rig, context } = idleGlobals();
    for (const { seconds, pose } of idleSamples(idlePose, 0, 40, 0.05)) {
      for (const side of ['Left', 'Right']) {
        const label = side + ' at ' + seconds;
        const solved = idleElbowFromPose(rig, side, pose, context);
        expect(solved.reconstructed, label).toBeCloseTo(solved.reach, 9);
        const upper = solved.elbow.map((value, index) => value - solved.shoulder[index]);
        const forearm = solved.elbow.map((value, index) => value - solved.grip[index]);
        expect(Math.hypot(...upper), label).toBeCloseTo(rig.upperArm, 9);
        expect(Math.hypot(...forearm), label).toBeCloseTo(rig.forearm, 9);
        const interior = Math.acos(Math.min(1, Math.max(-1, idleDot(upper, forearm) / (rig.upperArm * rig.forearm))));
        expect(interior, label).toBeCloseTo(solved.angle, 9);
        const restShoulder = [rig['shoulder' + side][0], rig['shoulder' + side][1] + context.IDLE_REST_LIFT, rig['shoulder' + side][2]];
        const restUpper = rig['elbow' + side].map((value, index) => value - restShoulder[index]);
        const swing = Math.atan2(Math.hypot(...idleCross(restUpper, upper)), idleDot(restUpper, upper));
        expect(swing, label).toBeCloseTo(pose['shoulderOffset' + side], 9);
        const hand = solved.shoulder.map(
          (value, index) => value + rig.upperArm * idleUnit(upper)[index] - rig.forearm * idleUnit(forearm)[index],
        );
        expect(Math.hypot(...hand.map((value, index) => value - solved.grip[index])), label).toBeLessThan(0.002);
      }
    }
  });

  it('clamps the shared solve to the reachable band', () => {
    const { context, rig } = idleGlobals();
    const elbow = [0, 0, 0];
    context.idleSolveArm(rig, rig.shoulderLeft, [0, 5, 0], rig.elbowPoleLeft, 0, 0, elbow);
    expect(elbow.reach).toBeCloseTo(rig.upperArm + rig.forearm - context.IDLE_REACH_MARGIN, 12);
    const near = [rig.shoulderLeft[0] + 0.001, rig.shoulderLeft[1], rig.shoulderLeft[2]];
    context.idleSolveArm(rig, rig.shoulderLeft, near, rig.elbowPoleLeft, 0, 0, elbow);
    expect(elbow.reach).toBeCloseTo(Math.abs(rig.upperArm - rig.forearm) + context.IDLE_REACH_MARGIN, 12);
  });

  it('turns the head once each way for two seconds and breathes five times', () => {
    const { idlePose } = idleGlobals();
    const samples = idleSamples(idlePose, 0, 19.95, 0.05);
    const limit = 25 * IDLE_DEGREE;
    const look = samples.map(({ pose }) => pose.neckYaw + pose.headYaw);
    const highest = Math.max(...look);
    const lowest = Math.min(...look);
    expect(highest).toBeCloseTo(limit, 9);
    expect(lowest).toBeCloseTo(-limit, 9);
    expect(look.indexOf(highest)).toBeLessThan(look.indexOf(lowest));
    for (const extreme of [limit, -limit]) {
      const held = look.filter((value) => Math.abs(value - extreme) < 1e-6).length;
      expect(held).toBeGreaterThanOrEqual(40);
      expect(held).toBeLessThanOrEqual(41);
    }
    const breathPeaks = samples.filter(({ pose }) => pose.chestDepth >= 1.015 - 1e-9).map(({ seconds }) => seconds);
    expect(breathPeaks).toHaveLength(5);
    for (const [index, seconds] of breathPeaks.entries()) expect(seconds).toBeCloseTo(1 + index * 4, 1);
  });

  it('keeps adjacent samples within each curve peak rate', () => {
    const { idlePose } = idleGlobals();
    const samples = idleSamples(idlePose, 0, 40, 0.05);
    for (let index = 1; index < samples.length; index += 1) {
      const before = samples[index - 1].pose;
      const after = samples[index].pose;
      expect(Math.abs(after.chestDepth - before.chestDepth)).toBeLessThanOrEqual(0.0015);
      expect(Math.abs(after.chestWidth - before.chestWidth)).toBeLessThanOrEqual(0.001);
      expect(Math.abs(after.lift - before.lift)).toBeLessThanOrEqual(0.0003);
      expect(Math.abs(after.neckYaw + after.headYaw - before.neckYaw - before.headYaw)).toBeLessThanOrEqual(1.35 * IDLE_DEGREE);
      expect(Math.abs(after.eyeYaw - before.eyeYaw)).toBeLessThanOrEqual(1.4 * IDLE_DEGREE);
      expect(Math.abs(after.staffTilt - before.staffTilt)).toBeLessThanOrEqual(0.02 * IDLE_DEGREE);
      for (const field of IDLE_ARM_FIELDS) {
        expect(Math.abs(after[field] - before[field]), field).toBeLessThanOrEqual(0.2 * IDLE_DEGREE);
      }
    }
  });

  it('reuses out and writes only the documented numeric fields', () => {
    const { idlePose } = idleGlobals();
    const out = {};
    expect(idlePose(3.7, out)).toBe(out);
    expect(Object.keys(out).toSorted((a, b) => a.localeCompare(b))).toEqual([...IDLE_FIELDS].toSorted((a, b) => a.localeCompare(b)));
    for (const field of IDLE_FIELDS) expect(typeof out[field]).toBe('number');
  });

  it('applies a frame through the render harness loop', () => {
    const harness = createRenderHarness({ withObserver: true });
    expect(harness.animationLoop).toBeTypeOf('function');
    expect(() => harness.animationLoop(1000)).not.toThrow();
  });

  it('runs on one clamped THREE.Timer loop', () => {
    expect(SOLDIER_SOURCE).toContain('THREE.Timer');
    expect(SOLDIER_SOURCE).toContain('timer.connect(document)');
    expect(SOLDIER_SOURCE).toContain('setAnimationLoop');
    expect(SOLDIER_SOURCE).not.toContain('THREE.Clock');
    expect(SOLDIER_SOURCE).toMatch(/Math\.min\(timer\.getDelta\(\), 0\.1\)/);
  });
});

describe('demo/janus authoring view mode', () => {
  it('evaluates in a bare vm and defines the parser, the yaw table, and the texture table', () => {
    const context = soldierGlobals();
    expect(vm.runInContext('typeof parseAuthoringView', context)).toBe('function');
    expect(vm.runInContext('typeof VIEW_YAW', context)).toBe('object');
    expect(vm.runInContext('typeof MATERIAL_TEXTURES', context)).toBe('object');
  });

  it('maps each named view to its exact turn', () => {
    const { parseAuthoringView, VIEW_YAW } = soldierGlobals();
    expect(VIEW_YAW).toEqual({ front: 0, right: 90, back: 180, 'south-east': 45, 'south-west': -45 });
    for (const [name, yaw] of Object.entries(VIEW_YAW)) {
      expect(parseAuthoringView(new URLSearchParams(`view=${name}`))).toEqual({ mode: 'still', yaw });
    }
  });

  it('lets an integer yaw override the named view', () => {
    const { parseAuthoringView } = soldierGlobals();
    expect(parseAuthoringView(new URLSearchParams('view=front&yaw=30'))).toEqual({ mode: 'still', yaw: 30 });
    expect(parseAuthoringView(new URLSearchParams('view=south-west&yaw=-45'))).toEqual({ mode: 'still', yaw: -45 });
    expect(parseAuthoringView(new URLSearchParams('view=right&yaw=0'))).toEqual({ mode: 'still', yaw: 0 });
  });

  it('clamps an out-of-range yaw and ignores a non-integer one', () => {
    const { parseAuthoringView } = soldierGlobals();
    expect(parseAuthoringView(new URLSearchParams('view=front&yaw=181'))).toEqual({ mode: 'still', yaw: 180 });
    expect(parseAuthoringView(new URLSearchParams('view=front&yaw=-181'))).toEqual({ mode: 'still', yaw: -180 });
    for (const override of ['12.5', 'abc', '', ' 30']) {
      expect(parseAuthoringView(new URLSearchParams(`view=right&yaw=${encodeURIComponent(override)}`))).toEqual({ mode: 'still', yaw: 90 });
    }
  });

  it('keeps the first occurrence of a repeated parameter', () => {
    const { parseAuthoringView } = soldierGlobals();
    expect(parseAuthoringView(new URLSearchParams('view=right&view=front'))).toEqual({ mode: 'still', yaw: 90 });
    expect(parseAuthoringView(new URLSearchParams('view=front&yaw=10&yaw=20'))).toEqual({ mode: 'still', yaw: 10 });
  });

  it('selects swatches without reading yaw', () => {
    const { parseAuthoringView } = soldierGlobals();
    expect(parseAuthoringView(new URLSearchParams('view=swatches'))).toEqual({ mode: 'swatches' });
    expect(parseAuthoringView(new URLSearchParams('view=swatches&yaw=30'))).toEqual({ mode: 'swatches' });
  });

  it('keeps the turntable for every other view value and for yaw alone', () => {
    const { parseAuthoringView } = soldierGlobals();
    for (const query of ['view=other', 'view=south', 'view=FRONT', 'view=', 'yaw=30', '']) {
      expect(parseAuthoringView(new URLSearchParams(query)), query).toEqual({ mode: 'turntable' });
    }
    expect(parseAuthoringView(new URLSearchParams())).toEqual({ mode: 'turntable' });
  });

  it('renders one orthographic still frame at rest with the floor, shadow, and vignette gone', () => {
    const harness = createRenderHarness({ withObserver: true, search: '?view=front&yaw=30' });
    expect(harness.animationLoop).toBeNull();
    expect(harness.camera.isOrthographicCamera).toBe(true);
    expect(harness.status.dataset.state).toBe('ready');
    expect(harness.status.hidden).toBe(true);
    expect(harness.sizes).toEqual([[800, 600]]);
    expect(harness.classes.has('view-mode')).toBe(true);
    expect(harness.scene.getObjectByName('turntableFloor').visible).toBe(false);
    expect(harness.scene.getObjectByName('contactShadow').visible).toBe(false);
    expect(harness.scene.getObjectByName('figureRoot').rotation.y).toBeCloseTo(Math.PI / 6, 12);
    expect(harness.scene.getObjectByName('chestGroup').scale.x).toBeCloseTo(1.005, 12);
    expect(harness.scene.getObjectByName('bannerCloth').geometry.getAttribute('position').version).toBeGreaterThan(0);
  });

  it('reframes the still on resize without starting the loop', () => {
    const harness = createRenderHarness({ withObserver: true, search: '?view=front' });
    const rendered = harness.sizes.length;
    harness.fireObserver();
    expect(harness.sizes.length).toBe(rendered + 1);
    expect(harness.animationLoop).toBeNull();
  });

  it('keeps the still path ahead of the animation loop and reads one shared texture table', () => {
    expect(SOLDIER_SOURCE).toMatch(/if \(still\) return;[\s\S]*setAnimationLoop/);
    for (const token of ['OrthographicCamera', 'idlePose(0', 'bannerShape(0', 'MATERIAL_TEXTURES', 'createMaterialTextures()']) {
      expect(SOLDIER_SOURCE).toContain(token);
    }
  });

  it('writes the swatch canvas contract and the authoring CSS', () => {
    for (const attribute of ['dataset.material', 'dataset.map', 'dataset.tileCm']) {
      expect(SOLDIER_SOURCE).toContain(attribute);
    }
    for (const token of ["container.id = 'swatches'", "row.className = 'swatch-row'", "canvas.className = 'swatch'", 'drawImage(']) {
      expect(SOLDIER_SOURCE).toContain(token);
    }
    expect(readRule(STYLES_SOURCE, '.view-mode .vignette')).toMatch(/display:\s*none/);
    expect(readRule(STYLES_SOURCE, '.swatch-mode #viewer')).toMatch(/display:\s*none/);
    expect(readRule(STYLES_SOURCE, '.swatch-mode')).toMatch(/overflow-y:\s*auto/);
    expect(readRule(STYLES_SOURCE, '#swatches')).toMatch(/flex-wrap:\s*wrap/);
    expect(readRule(STYLES_SOURCE, '.swatch')).toMatch(/width:\s*128px/);
  });
});

const COMPARE_FILE = path.resolve('scripts/demo-janus-compare.mjs');
const COMPARE_SOURCE = fs.readFileSync(COMPARE_FILE, 'utf8');

function swatch(overrides = {}) {
  return {
    meanLab: anchorLab('wool-green'),
    stdDevLab: [10, 4, 6],
    periodPx: null,
    tileCm: 12,
    width: 1024,
    ...overrides,
  };
}

describe('demo/janus reference comparison', () => {
  it('drives the authoring views through the shared browser and metrics modules', () => {
    expect(fs.existsSync(COMPARE_FILE)).toBe(true);
    expect(COMPARE_SOURCE).toContain("from './docs-screenshots/browser.mjs'");
    expect(COMPARE_SOURCE).toContain("from './demo-janus-reference-metrics.mjs'");
    expect(COMPARE_SOURCE).toContain("from './demo-janus-reference.mjs'");
    expect(CONTACT_SHEET_PATH).toBe('temp/demo-janus-compare/contact-sheet.png');
    expect(REPORT_PATH).toBe('temp/demo-janus-compare/report.json');
  });

  it('carries the reference thresholds and material limits', () => {
    expect(TURNAROUND_THRESHOLDS).toEqual({ front: 0.85, right: 0.8, back: 0.85 });
    expect(YUSUF_THRESHOLDS).toEqual({ south: 0.78, 'south-east': 0.72, 'south-west': 0.72 });
    expect(ANCHOR_LIMIT).toBe(6);
    expect(LUMINANCE_LIMIT).toBe(0.35);
    expect(PERIOD_LIMIT).toBe(0.3);
  });

  it('sweeps each three-quarter view in 5 degree steps toward its side, bounded at 45', () => {
    expect(YAW_STEP).toBe(5);
    expect(YAW_LIMIT).toBe(45);
    expect(yawSweep('south-east')).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45]);
    expect(yawSweep('south-west')).toEqual([0, -5, -10, -15, -20, -25, -30, -35, -40, -45]);
  });

  it('scores each three-quarter view at its best yaw and breaks ties toward zero', () => {
    expect(bestYaw([{ yaw: 0, iou: 0.5 }, { yaw: 15, iou: 0.7 }, { yaw: 20, iou: 0.6 }])).toEqual({ yaw: 15, iou: 0.7 });
    expect(bestYaw([{ yaw: 20, iou: 0.5 }, { yaw: 0, iou: 0.5 }])).toEqual({ yaw: 0, iou: 0.5 });
    expect(bestYaw([{ yaw: -15, iou: 0.5 }, { yaw: -5, iou: 0.5 }])).toEqual({ yaw: -5, iou: 0.5 });
  });

  it('cuts the Yusuf comparison at the chin landmark', () => {
    expect(chinRow(0.6181, 1024)).toBe(391);
    expect(chinRow(1, 1024)).toBe(0);
    expect(chinRow(0.5, 256)).toBe(128);
  });

  it('passes a material only when its anchor, luminance, and period are within their limits', () => {
    const closeup = { stdDevLab: [10, 0, 0], periodMm: 1 };
    expect(scoreMaterial('wool-green', swatch(), null).pass).toBe(true);
    expect(scoreMaterial('wool-green', swatch({ meanLab: [30, -40, 40] }), null).pass).toBe(false);
    expect(scoreMaterial('wool-green', swatch(), closeup).pass).toBe(false);
    const periodPx = (1 * 1024) / (12 * 10);
    expect(scoreMaterial('wool-green', swatch({ periodPx }), closeup).pass).toBe(true);
    expect(scoreMaterial('wool-green', swatch({ periodPx: periodPx * 1.4 }), closeup).pass).toBe(false);
    expect(scoreMaterial('wool-green', swatch({ stdDevLab: [14, 0, 0], periodPx }), closeup).pass).toBe(false);
    expect(scoreMaterial('wool-green', swatch({ stdDevLab: [13.4, 0, 0], periodPx }), closeup).pass).toBe(true);
  });

  it('formats one fixed-width row per check', () => {
    const table = formatTable([{ check: 'south', measured: 'IoU 0.800', limit: '>= 0.78', detail: '-', result: 'ok' }]);
    const [header, row] = table.split('\n');
    expect(header).toMatch(/^check\s+measured\s+limit\s+detail\s+result$/);
    expect(row).toMatch(/^south\s+IoU 0\.800\s+>= 0\.78\s+-\s+ok$/);
    expect(materialCells({ deltaE: 3.9, deltaELimit: 6, luminanceRatio: 1.12, periodMm: 1.1, referencePeriodMm: 1 })).toEqual({
      measured: 'dE 3.9 lum +12% period 1.1mm',
      limit: 'dE<=6 lum±35% period±30%',
      detail: 'period ref 1.0mm',
    });
  });

  it('branches on yusuf-fallback and keeps the exact WebGL message', () => {
    expect(COMPARE_SOURCE).toContain('yusuf-fallback');
    expect(WEBGL_MESSAGE).toBe('WebGL is unavailable in the automation browser.');
    expect(ANCHORS['silk-banner']).toBe(ANCHORS['wool-crimson']);
    expect(Object.keys(ANCHORS)).not.toContain('steel');
    expect(EXPECTED_CLOSEUPS).toContain('steel');
  });

  it('serves only files under the root and survives a malformed request path', async () => {
    const { server, origin } = await startStaticServer(DEMO_DIR);
    try {
      const served = await fetch(`${origin}/index.html`);
      expect(served.status).toBe(200);
      expect(await served.text()).toContain('<title>Janissary</title>');
      // Containment is lexical: fs.readFile follows a symlink inside the served tree wherever it points.
      const escaped = await fetch(`${origin}/..%2fscripts/demo-janus-compare.mjs`);
      expect(escaped.status).toBe(403);
      const malformed = await fetch(`${origin}/index.html%00`);
      expect(malformed.status).toBe(400);
      const alive = await fetch(`${origin}/index.html`);
      expect(alive.status).toBe(200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
