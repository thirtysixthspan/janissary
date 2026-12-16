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
  const bufferGeometries = [];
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
  class FakeTransform {
    x = 0;
    y = 0;
    z = 0;
    set(xValue, yValue, zValue) {
      this.x = xValue;
      this.y = yValue;
      this.z = zValue;
    }
  }
  class FakeGroup {
    name = '';
    children = [];
    position = new FakeTransform();
    rotation = new FakeTransform();
    scale = new FakeTransform();
    add(...children) {
      this.children.push(...children);
    }
  }
  class FakeScene extends FakeGroup {}
  class FakeQuaternion {
    from = null;
    to = null;
    setFromUnitVectors(from, to) {
      this.from = from;
      this.to = to;
    }
  }
  class FakeMesh {
    name = '';
    position = new FakeTransform();
    rotation = new FakeTransform();
    scale = new FakeTransform();
    quaternion = new FakeQuaternion();
    constructor(geometry, material) {
      this.geometry = geometry;
      this.material = material;
    }
  }
  class FakeBufferGeometry {
    attributes = {};
    index = null;
    constructor() {
      bufferGeometries.push(this);
    }
    setAttribute(attributeName, value) {
      this.attributes[attributeName] = value;
    }
    setIndex(value) {
      this.index = value;
    }
    computeVertexNormals() {}
  }
  class FakeFloat32BufferAttribute {
    constructor(values, itemSize) {
      this.values = values;
      this.itemSize = itemSize;
    }
  }
  class FakeVector2 {
    constructor(xValue, yValue) {
      this.x = xValue;
      this.y = yValue;
    }
  }
  class FakeVector3 {
    constructor(xValue, yValue, zValue) {
      this.x = xValue;
      this.y = yValue;
      this.z = zValue;
    }
  }
  class FakeCatmullRomCurve3 {
    constructor(points) {
      this.points = points;
    }
    getPoint(at) {
      const scaled = at * (this.points.length - 1);
      const lowerIndex = Math.min(Math.floor(scaled), this.points.length - 1);
      const upperIndex = Math.min(lowerIndex + 1, this.points.length - 1);
      const fraction = upperIndex === lowerIndex ? 0 : scaled - lowerIndex;
      const from = this.points[lowerIndex];
      const to = this.points[upperIndex];
      return {
        x: from.x + (to.x - from.x) * fraction,
        y: from.y + (to.y - from.y) * fraction,
        z: from.z + (to.z - from.z) * fraction,
      };
    }
    getTangent(at) {
      const before = this.getPoint(Math.max(0, at - 0.01));
      const after = this.getPoint(Math.min(1, at + 0.01));
      const dx = after.x - before.x;
      const dy = after.y - before.y;
      const dz = after.z - before.z;
      const size = Math.hypot(dx, dy, dz) || 1;
      return { x: dx / size, y: dy / size, z: dz / size };
    }
  }
  class FakeGeometry {
    constructor(...args) {
      this.args = args;
    }
  }
  class FakeShape {
    moveTo() {}
    lineTo() {}
    quadraticCurveTo() {}
  }
  class FakeLight {
    position = new FakeTransform();
    constructor(color, intensity) {
      this.color = color;
      this.intensity = intensity;
    }
  }
  class FakeMeshStandardMaterial {
    name = '';
    constructor(options) {
      this.options = options;
    }
  }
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
      Group: FakeGroup,
      Mesh: FakeMesh,
      BufferGeometry: FakeBufferGeometry,
      Float32BufferAttribute: FakeFloat32BufferAttribute,
      Vector2: FakeVector2,
      Vector3: FakeVector3,
      CatmullRomCurve3: FakeCatmullRomCurve3,
      Shape: FakeShape,
      TubeGeometry: FakeGeometry,
      LatheGeometry: FakeGeometry,
      CapsuleGeometry: FakeGeometry,
      CylinderGeometry: FakeGeometry,
      ExtrudeGeometry: FakeGeometry,
      SphereGeometry: FakeGeometry,
      BoxGeometry: FakeGeometry,
      TorusGeometry: FakeGeometry,
      AmbientLight: FakeLight,
      DirectionalLight: FakeLight,
      MeshStandardMaterial: FakeMeshStandardMaterial,
      DoubleSide: 2,
    };
  }
  vm.createContext(sandbox);
  new vm.Script(SOLDIER_JS).runInContext(sandbox);
  return { status, canvas, window: windowFake, rendererCalls, setSizeCalls, renderCalls, scene: renderCalls[0]?.[0] ?? null, bufferGeometries };
}

function collectRuntimeNodes(root) {
  const nodes = [];
  const visit = (node) => {
    if (node === null || typeof node !== 'object') {
      return;
    }
    nodes.push(node);
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        visit(child);
      }
    }
  };
  visit(root);
  return nodes;
}

function runtimeNames(nodes) {
  return nodes.map((node) => node.name).filter((name) => typeof name === 'string' && name !== '');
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

describe('demo/janus lofted clothed body', () => {
  it('builds the cloth forms with lofted BufferGeometry along CatmullRomCurve3 spines', () => {
    for (const apiName of ['BufferGeometry', 'CatmullRomCurve3', 'ExtrudeGeometry', 'TubeGeometry', 'MeshStandardMaterial']) {
      expect(SOLDIER_JS).toContain(apiName);
    }
    expect(SOLDIER_JS).toContain('loftMesh');
    expect(SOLDIER_JS).toContain('foldAngle');
    expect(SOLDIER_JS).toContain('foldAlong');
    expect(SOLDIER_JS).toContain('capEnd: true');
  });

  it('uses plain MeshStandardMaterial zones at the palette anchors with no tuned values', () => {
    for (const anchor of ['#7a1622', '#1d2b4a', '#4a2c1a', '#ffffff']) {
      expect(SOLDIER_JS).toContain(anchor);
    }
    expect(SOLDIER_JS).not.toContain('MeshPhysicalMaterial');
    expect(SOLDIER_JS).not.toContain('CanvasTexture');
    expect(SOLDIER_JS).not.toContain('roughness');
    expect(SOLDIER_JS).not.toContain('metalness');
  });

  it('carries the clothing hierarchy and wrist attachment points at runtime without later-subplan groups', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const names = runtimeNames(nodes);
    for (const groupName of ['figure', 'linen-undershirt', 'kaftan', 'şalvar', 'boots', 'right-boot', 'left-boot', 'right-wrist', 'left-wrist']) {
      expect(names).toContain(groupName);
    }
    const figure = nodes.find((node) => node.name === 'figure');
    expect(figure).toBeDefined();
    const figureChildNames = figure.children.map((child) => child.name);
    for (const childName of ['linen-undershirt', 'kaftan', 'şalvar', 'boots', 'right-wrist', 'left-wrist']) {
      expect(figureChildNames).toContain(childName);
    }
    for (const laterPart of ['headwear', 'sash', 'yatağan', 'matchlock']) {
      expect(names).not.toContain(laterPart);
    }
  });

  it('builds the named loft meshes with runtime buffer geometry', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const bufferGeometries = new Set(result.bufferGeometries);
    const meshByName = new Map(nodes.filter((node) => node.geometry).map((node) => [node.name, node]));
    for (const partName of ['torso', 'kaftan-bodice', 'kaftan-skirt', 'right-sleeve', 'left-sleeve', 'right-salvar-leg', 'left-salvar-leg', 'right-boot-shaft', 'left-boot-shaft', 'linen-placket', 'linen-collar', 'waistband', 'right-boot-foot', 'left-boot-foot']) {
      const mesh = meshByName.get(partName);
      expect(mesh).toBeDefined();
      expect(bufferGeometries.has(mesh.geometry)).toBe(true);
    }
  });

  it('keeps every lofted buffer geometry finite with in-bounds integer indices', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const bufferGeometries = new Set(result.bufferGeometries);
    const loftMeshes = nodes.filter((node) => node.geometry && bufferGeometries.has(node.geometry));
    expect(loftMeshes).toHaveLength(result.bufferGeometries.length);
    expect(loftMeshes.length).toBeGreaterThan(0);
    for (const mesh of loftMeshes) {
      const geometry = mesh.geometry;
      const position = geometry.attributes.position;
      expect(position).toBeDefined();
      expect(position.itemSize).toBeGreaterThan(0);
      expect(position.values.length % position.itemSize).toBe(0);
      const vertexCount = position.values.length / position.itemSize;
      expect(vertexCount).toBeGreaterThan(0);
      for (const value of position.values) {
        expect(Number.isFinite(value)).toBe(true);
      }
      expect(Array.isArray(geometry.index)).toBe(true);
      expect(geometry.index.length).toBeGreaterThan(0);
      for (const index of geometry.index) {
        expect(Number.isSafeInteger(index)).toBe(true);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(vertexCount);
      }
    }
  });

  it('carries the layered collar, trim, closure, and boot details at runtime', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const names = runtimeNames(collectRuntimeNodes(result.scene));
    const detailNames = [
      'linen-placket',
      'linen-collar',
      'right-lapel',
      'left-lapel',
      'right-collar-flap',
      'left-collar-flap',
      'back-collar',
      'back-seam',
      'hem-trim',
      'back-vent',
      'waistband',
      'right-cuff',
      'left-cuff',
      'right-cuff-flap',
      'left-cuff-flap',
      'right-sole',
      'left-sole',
      'right-heel',
      'left-heel',
      'right-toe-cap',
      'left-toe-cap',
      'right-heel-counter',
      'left-heel-counter',
      'right-buckle',
      'left-buckle',
      'right-ankle-crease',
      'left-ankle-crease',
      'right-ankle-crease-lower',
      'left-ankle-crease-lower',
      'right-boot-back-seam',
      'left-boot-back-seam',
      'right-boot-strap',
      'left-boot-strap',
      'right-vent-trim',
      'left-vent-trim',
    ];
    for (const sideName of ['right', 'left']) {
      for (let cordIndex = 0; cordIndex < 2; cordIndex += 1) {
        detailNames.push(`${sideName}-braid-trim-${cordIndex}`);
      }
      for (let rowIndex = 0; rowIndex < 3; rowIndex += 1) {
        detailNames.push(`${sideName}-frog-button-${rowIndex}`);
      }
    }
    for (let rowIndex = 0; rowIndex < 3; rowIndex += 1) {
      detailNames.push(`frog-closure-${rowIndex}`);
    }
    for (const detailName of detailNames) {
      expect(names).toContain(detailName);
    }
  });

  it('loads nothing from the network', () => {
    expect(SOLDIER_JS).not.toMatch(/\bfetch\s*\(/);
    expect(SOLDIER_JS).not.toContain('XMLHttpRequest');
    expect(SOLDIER_JS).not.toContain('TextureLoader');
    expect(SOLDIER_JS).not.toContain('GLTFLoader');
  });
});

describe('demo/janus anatomical head and articulated hands', () => {
  it('builds the head base with LatheGeometry and the mustache locks with TubeGeometry', () => {
    expect(SOLDIER_JS).toContain('LatheGeometry');
    expect(SOLDIER_JS).toContain('TubeGeometry');
    expect(SOLDIER_JS).toContain('CapsuleGeometry');
    expect(SOLDIER_JS).toContain('#c68b62');
  });

  it('carries the named head parts at runtime under the head group', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const names = runtimeNames(nodes);
    const head = nodes.find((node) => node.name === 'head');
    expect(head).toBeDefined();
    const figure = nodes.find((node) => node.name === 'figure');
    expect(figure.children.map((child) => child.name)).toContain('head');
    const expectedHeadParts = [
      'neck',
      'head-base',
      'nose-bridge',
      'nose-tip',
      'chin',
      'lips',
      'hair',
      'hair-nape',
      'mustache-base',
    ];
    for (const sideName of ['right', 'left']) {
      expectedHeadParts.push(
        `${sideName}-brow-ridge`,
        `${sideName}-cheekbone`,
        `${sideName}-jaw`,
        `${sideName}-eyeball-sclera`,
        `${sideName}-iris`,
        `${sideName}-pupil`,
        `${sideName}-eyelid`,
        `${sideName}-eyebrow`,
        `${sideName}-ear`,
        `${sideName}-ear-inner`,
        `${sideName}-hair-sideburn`,
        `${sideName}-nose-wing`,
        `${sideName}-nostril`,
      );
      for (let lockIndex = 0; lockIndex < 3; lockIndex += 1) {
        expectedHeadParts.push(`${sideName}-mustache-lock-${lockIndex}`);
      }
    }
    for (const partName of expectedHeadParts) {
      expect(names).toContain(partName);
    }
    const headChildNames = head.children.map((child) => child.name);
    for (const partName of ['neck', 'head-base', 'hair', 'mustache-base']) {
      expect(headChildNames).toContain(partName);
    }
  });

  it('carries both palms, thumbs, and four three-segment fingers per hand at the wrists', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const names = runtimeNames(nodes);
    for (const sideName of ['right', 'left']) {
      expect(names).toContain(`${sideName}-hand`);
      expect(names).toContain(`${sideName}-palm`);
      const wrist = nodes.find((node) => node.name === `${sideName}-wrist`);
      expect(wrist).toBeDefined();
      expect(wrist.children.map((child) => child.name)).toContain(`${sideName}-hand`);
      for (let segmentIndex = 0; segmentIndex < 2; segmentIndex += 1) {
        expect(names).toContain(`${sideName}-thumb-${segmentIndex}`);
      }
      for (const fingerName of ['index', 'middle', 'ring', 'pinky']) {
        for (let segmentIndex = 0; segmentIndex < 3; segmentIndex += 1) {
          expect(names).toContain(`${sideName}-${fingerName}-finger-${segmentIndex}`);
        }
      }
    }
    expect(names.filter((name) => /-finger-\d$/.test(name))).toHaveLength(24);
    expect(names.filter((name) => /-thumb-\d$/.test(name))).toHaveLength(4);
  });

  it('still loads nothing from the network', () => {
    expect(SOLDIER_JS).not.toMatch(/\bfetch\s*\(/);
    expect(SOLDIER_JS).not.toContain('XMLHttpRequest');
    expect(SOLDIER_JS).not.toContain('TextureLoader');
    expect(SOLDIER_JS).not.toContain('GLTFLoader');
  });
});
