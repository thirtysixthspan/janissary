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
// Every runtime test here executes the whole demo startup in a fake THREE sandbox, which takes
// seconds on its own and longer on a loaded CI runner, so the 5s default timeout is too tight.
const SCRIPT_TIMEOUT = 30_000;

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

function runSoldierScript({
  hasThree = true,
  trialContext = {},
  trialContextThrows = false,
  rendererThrows = false,
  pmremThrows = false,
  hasResizeObserver = true,
} = {}) {
  const status = { textContent: '', style: {} };
  const canvas = { id: 'janus-canvas' };
  const createdCanvases = [];
  const textures = [];
  const createdMaterials = [];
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
    createElement(tagName) {
      const createdCanvas = {
        tagName,
        width: 0,
        height: 0,
        getContext(contextType) {
          if (contextType === '2d') {
            return {
              createImageData(widthValue, heightValue) {
                return { data: new Uint8ClampedArray(widthValue * heightValue * 4), width: widthValue, height: heightValue };
              },
              putImageData(imageData) {
                createdCanvas.imageData = {
                  data: new Uint8ClampedArray(imageData.data),
                  width: imageData.width,
                  height: imageData.height,
                };
              },
            };
          }
          if (trialContextThrows) {
            throw new Error('trial context failed');
          }
          return trialContext;
        },
      };
      createdCanvases.push(createdCanvas);
      return createdCanvas;
    },
  };
  const windowResizeListeners = [];
  const consoleErrors = [];
  const windowFake = {
    innerWidth: 800,
    innerHeight: 600,
    devicePixelRatio: 3,
    addEventListener(type, listener) {
      if (type === 'resize') {
        windowResizeListeners.push(listener);
      }
    },
  };
  const rendererCalls = [];
  const renderers = [];
  const setSizeCalls = [];
  const pixelRatioCalls = [];
  const renderCalls = [];
  const animationLoops = [];
  const bufferGeometries = [];
  const boxMeasurements = [];
  const timers = [];
  const timerUpdates = [];
  const pmremGenerators = [];
  const resizeObservers = [];
  class FakeWebGLRenderer {
    pixelRatio = 1;
    constructor(options) {
      rendererCalls.push(options);
      if (rendererThrows) {
        throw new Error('renderer failed');
      }
      renderers.push(this);
      this.capabilities = { getMaxAnisotropy: () => 16 };
      this.shadowMap = { enabled: false, type: null };
      this.setPixelRatio = (value) => {
        pixelRatioCalls.push(value);
        this.pixelRatio = value;
      };
      this.setSize = (...args) => {
        setSizeCalls.push(args);
      };
      this.render = (...args) => {
        renderCalls.push(args);
      };
      this.setAnimationLoop = (callback) => {
        animationLoops.push({
          callback,
          renderCallsAtStart: renderCalls.length,
          firstFrameFlagAtStart: windowFake.janusFirstFrameRendered,
          statusDisplayAtStart: status.style.display,
        });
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
    traverse(visitor) {
      visitor(this);
      for (const child of this.children) {
        if (typeof child.traverse === 'function') {
          child.traverse(visitor);
        } else {
          visitor(child);
        }
      }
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
    isMesh = true;
    castShadow = false;
    receiveShadow = false;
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
    computeVertexNormals() {
      const position = this.attributes.position;
      const vertexCount = position.values.length / position.itemSize;
      const normals = Array.from({ length: vertexCount * 3 }, () => 0);
      for (let offset = 0; offset < this.index.length; offset += 3) {
        const a = this.index[offset] * 3;
        const b = this.index[offset + 1] * 3;
        const c = this.index[offset + 2] * 3;
        const abx = position.values[b] - position.values[a];
        const aby = position.values[b + 1] - position.values[a + 1];
        const abz = position.values[b + 2] - position.values[a + 2];
        const acx = position.values[c] - position.values[a];
        const acy = position.values[c + 1] - position.values[a + 1];
        const acz = position.values[c + 2] - position.values[a + 2];
        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;
        normals[a] += nx;
        normals[a + 1] += ny;
        normals[a + 2] += nz;
        normals[b] += nx;
        normals[b + 1] += ny;
        normals[b + 2] += nz;
        normals[c] += nx;
        normals[c + 1] += ny;
        normals[c + 2] += nz;
      }
      for (let vertex = 0; vertex < vertexCount; vertex += 1) {
        const offset = vertex * 3;
        const length = Math.hypot(normals[offset], normals[offset + 1], normals[offset + 2]) || 1;
        normals[offset] /= length;
        normals[offset + 1] /= length;
        normals[offset + 2] /= length;
      }
      this.setAttribute('normal', new FakeFloat32BufferAttribute(normals, 3));
    }
  }
  class FakeFloat32BufferAttribute {
    constructor(values, itemSize) {
      this.values = values;
      this.itemSize = itemSize;
    }
    getX(index) {
      return this.values[index * this.itemSize];
    }
    getY(index) {
      return this.values[index * this.itemSize + 1];
    }
    getZ(index) {
      return this.values[index * this.itemSize + 2];
    }
    setXYZ(index, xValue, yValue, zValue) {
      this.values[index * this.itemSize] = xValue;
      this.values[index * this.itemSize + 1] = yValue;
      this.values[index * this.itemSize + 2] = zValue;
    }
  }
  class FakeVector2 {
    constructor(xValue, yValue) {
      this.x = xValue;
      this.y = yValue;
    }
    get width() {
      return this.x;
    }
    get height() {
      return this.y;
    }
    set(xValue, yValue) {
      this.x = xValue;
      this.y = yValue;
      return this;
    }
  }
  class FakeVector3 {
    constructor(xValue, yValue, zValue) {
      this.x = xValue;
      this.y = yValue;
      this.z = zValue;
    }
    set(xValue, yValue, zValue) {
      this.x = xValue;
      this.y = yValue;
      this.z = zValue;
      return this;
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
    points = [];
    moveTo(xValue, yValue) {
      this.points.push({ x: xValue, y: yValue });
    }
    lineTo(xValue, yValue) {
      this.points.push({ x: xValue, y: yValue });
    }
    quadraticCurveTo(_controlX, _controlY, xValue, yValue) {
      this.points.push({ x: xValue, y: yValue });
    }
  }
  class FakeShadowCamera {
    left = 0;
    right = 0;
    top = 0;
    bottom = 0;
    near = 0;
    far = 0;
    projectionUpdates = 0;
    updateProjectionMatrix() {
      this.projectionUpdates += 1;
    }
  }
  class FakeLight {
    position = new FakeTransform();
    target = { position: new FakeTransform(), name: '' };
    castShadow = false;
    constructor(color, intensity) {
      this.color = color;
      this.intensity = intensity;
      this.shadow = {
        mapSize: new FakeVector2(0, 0),
        bias: 0,
        normalBias: 0,
        camera: new FakeShadowCamera(),
      };
    }
  }
  class FakeMeshStandardMaterial {
    name = '';
    materialType = 'standard';
    constructor(options = {}) {
      this.options = options;
      Object.assign(this, options);
      createdMaterials.push(this);
    }
  }
  class FakeMeshPhysicalMaterial extends FakeMeshStandardMaterial {
    constructor(options = {}) {
      super(options);
      this.materialType = 'physical';
    }
  }
  class FakeCanvasTexture {
    constructor(image) {
      this.image = image;
      this.colorSpace = '';
      this.wrapS = 0;
      this.wrapT = 0;
      this.repeat = new FakeVector2(1, 1);
      this.anisotropy = 1;
      this.needsUpdate = false;
      textures.push(this);
    }
  }
  class FakeMeshBasicMaterial {
    name = '';
    constructor(options = {}) {
      Object.assign(this, options);
      createdMaterials.push(this);
    }
  }
  class FakeBox3 {
    constructor() {
      this.min = new FakeVector3(-0.4, -0.78, -0.25);
      this.max = new FakeVector3(0.4, 1.02, 0.25);
    }
    setFromObject(object) {
      boxMeasurements.push(object);
      return this;
    }
    getSize(target) {
      return target.set(this.max.x - this.min.x, this.max.y - this.min.y, this.max.z - this.min.z);
    }
    getCenter(target) {
      return target.set(
        (this.min.x + this.max.x) / 2,
        (this.min.y + this.max.y) / 2,
        (this.min.z + this.max.z) / 2,
      );
    }
  }
  class FakeTimer {
    document = null;
    previous = null;
    delta = 0;
    constructor() {
      timers.push(this);
    }
    connect(documentValue) {
      this.document = documentValue;
    }
    update(timestamp) {
      if (this.previous !== null) {
        this.delta = Math.max(0, (timestamp - this.previous) / 1000);
      }
      this.previous = timestamp;
      timerUpdates.push(timestamp);
    }
    getDelta() {
      return this.delta;
    }
  }
  class FakePMREMGenerator {
    constructor(renderer) {
      this.renderer = renderer;
      this.disposed = false;
      this.fromSceneArgs = null;
      pmremGenerators.push(this);
    }
    fromScene(sceneValue, sigma) {
      if (pmremThrows) {
        throw new Error('pmrem failed');
      }
      this.fromSceneArgs = [sceneValue, sigma];
      return { texture: { name: 'pmrem-environment-texture' } };
    }
    dispose() {
      this.disposed = true;
    }
  }
  class FakeRoomEnvironment extends FakeScene {
    kind = 'room-environment';
  }
  class FakeResizeObserver {
    disconnected = false;
    constructor(callback) {
      this.callback = callback;
      this.observed = [];
      resizeObservers.push(this);
    }
    observe(element) {
      this.observed.push(element);
    }
    disconnect() {
      this.disconnected = true;
    }
  }
  class FakePerspectiveCamera {
    constructor(...args) {
      this.args = args;
      this.fov = args[0];
      this.aspect = args[1];
      this.projectionUpdates = 0;
      this.lookAtValues = null;
      const position = {
        values: null,
        set(...values) {
          position.values = values;
        },
      };
      this.position = position;
    }
    lookAt(...values) {
      this.lookAtValues = values;
    }
    updateProjectionMatrix() {
      this.projectionUpdates += 1;
    }
  }
  const sandbox = {
    document: documentFake,
    window: windowFake,
    console: {
      error: (error) => {
        consoleErrors.push(error);
      },
    },
  };
  if (hasResizeObserver) {
    sandbox.ResizeObserver = FakeResizeObserver;
  }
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
      CircleGeometry: FakeGeometry,
      AmbientLight: FakeLight,
      DirectionalLight: FakeLight,
      MeshStandardMaterial: FakeMeshStandardMaterial,
      MeshPhysicalMaterial: FakeMeshPhysicalMaterial,
      MeshBasicMaterial: FakeMeshBasicMaterial,
      CanvasTexture: FakeCanvasTexture,
      Box3: FakeBox3,
      Timer: FakeTimer,
      PMREMGenerator: FakePMREMGenerator,
      RoomEnvironment: FakeRoomEnvironment,
      MathUtils: { degToRad: (degrees) => (degrees * Math.PI) / 180 },
      SRGBColorSpace: 'srgb',
      NoColorSpace: '',
      RepeatWrapping: 1000,
      DoubleSide: 2,
      ACESFilmicToneMapping: 'aces-filmic',
      PCFSoftShadowMap: 'pcf-soft',
    };
  }
  vm.createContext(sandbox);
  const scriptResult = new vm.Script(SOLDIER_JS).runInContext(sandbox);
  return {
    status,
    canvas,
    window: windowFake,
    rendererCalls,
    renderers,
    setSizeCalls,
    pixelRatioCalls,
    renderCalls,
    animationLoops,
    scene: renderCalls[0]?.[0] ?? null,
    bufferGeometries,
    boxMeasurements,
    timers,
    timerUpdates,
    pmremGenerators,
    resizeObservers,
    windowResizeListeners,
    consoleErrors,
    createdCanvases,
    materials: createdMaterials,
    textures,
    createTextureSet: scriptResult?.createTextureSet,
  };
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

function loftedMeshMap(result) {
  const nodes = collectRuntimeNodes(result.scene);
  const bufferGeometries = new Set(result.bufferGeometries);
  return new Map(
    nodes
      .filter((node) => node.geometry && bufferGeometries.has(node.geometry))
      .map((node) => [node.name, node]),
  );
}

function geometryTriangles(geometry) {
  const position = geometry.attributes.position.values;
  const uv = geometry.attributes.uv.values;
  const triangles = [];
  for (let offset = 0; offset < geometry.index.length; offset += 3) {
    const vertexIndices = [geometry.index[offset], geometry.index[offset + 1], geometry.index[offset + 2]];
    triangles.push(
      vertexIndices.map((vertexIndex) => ({
        index: vertexIndex,
        u: uv[vertexIndex * 2],
        v: uv[vertexIndex * 2 + 1],
        position: [position[vertexIndex * 3], position[vertexIndex * 3 + 1], position[vertexIndex * 3 + 2]],
      })),
    );
  }
  return triangles;
}

function capFanCenters(geometry) {
  const counts = new Map();
  for (let offset = 0; offset < geometry.index.length; offset += 1) {
    const vertexIndex = geometry.index[offset];
    counts.set(vertexIndex, (counts.get(vertexIndex) ?? 0) + 1);
  }
  const centers = [];
  for (const [vertexIndex, count] of counts) {
    if (count > 12) {
      centers.push(vertexIndex);
    }
  }
  return centers;
}

function sideWallTriangles(geometry, fanCenters) {
  const centers = new Set(fanCenters);
  return geometryTriangles(geometry).filter((triangle) => triangle.every((vertex) => !centers.has(vertex.index)));
}

function positionsMatch(first, second) {
  return first.position.every((value, axis) => Math.abs(value - second.position[axis]) < 1e-9);
}

function seededTextures(result) {
  const contactShadow = result.textures.filter((texture) => texture.name === 'contact-shadow-texture');
  expect(contactShadow, 'contact shadow texture').toHaveLength(1);
  expect(contactShadow[0].image.imageData, 'contact shadow pixels').toBeDefined();
  return result.textures.filter((texture) => texture.name !== 'contact-shadow-texture');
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
    const canvasSlot = INDEX_HTML.match(/<canvas[^>]*id="janus-canvas"[^>]*>/);
    expect(canvasSlot).not.toBeNull();
    expect(canvasSlot[0]).toContain('role="img"');
    expect(canvasSlot[0]).toContain('aria-label="Rotating 3D rendering of a Janissary soldier"');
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
describe('demo/janus soldier.js startup paths', { timeout: SCRIPT_TIMEOUT }, () => {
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

  it('shows the load-failure sentence instead of the WebGL one when scene setup fails', () => {
    const result = runSoldierScript({ pmremThrows: true });
    expect(result.status.textContent).toBe(LOAD_FAILED);
    expect(result.status.textContent).not.toBe(WEBGL_UNAVAILABLE);
    expect(result.renderCalls).toHaveLength(0);
    expect(result.window.janusFirstFrameRendered).not.toBe(true);
    expect(result.status.style.display).not.toBe('none');
    expect(result.consoleErrors).toHaveLength(1);
    expect(result.consoleErrors[0].message).toBe('pmrem failed');
  });

  it('renders once, sets the first-frame flag, and hides the status on success', () => {
    const result = runSoldierScript();
    expect(result.rendererCalls).toEqual([
      { canvas: result.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' },
    ]);
    expect(result.setSizeCalls).toEqual([[800, 600, false]]);
    expect(result.renderCalls).toHaveLength(1);
    expect(result.window.janusFirstFrameRendered).toBe(true);
    expect(result.status.style.display).toBe('none');
    expect(result.status.textContent).toBe('');
    expect(result.animationLoops).toHaveLength(1);
    expect(result.animationLoops[0].renderCallsAtStart).toBe(1);
    expect(result.animationLoops[0].firstFrameFlagAtStart).toBe(true);
    expect(result.animationLoops[0].statusDisplayAtStart).toBe('none');
  });
});

describe('demo/janus lofted clothed body', { timeout: SCRIPT_TIMEOUT }, () => {
  it('builds the cloth forms with lofted BufferGeometry along CatmullRomCurve3 spines', () => {
    for (const apiName of ['BufferGeometry', 'CatmullRomCurve3', 'ExtrudeGeometry', 'TubeGeometry', 'MeshStandardMaterial']) {
      expect(SOLDIER_JS).toContain(apiName);
    }
    expect(SOLDIER_JS).toContain('loftMesh');
    expect(SOLDIER_JS).toContain('foldAngle');
    expect(SOLDIER_JS).toContain('foldAlong');
    expect(SOLDIER_JS).toContain('capEnd: true');
  });

  it('assigns textured PBR material zones at the palette anchors', () => {
    for (const anchor of ['#7a1622', '#e8e1d2', '#1d2b4a', '#4a2c1a', '#b8863b', '#5a361d', '#c68b62', '#ffffff']) {
      expect(SOLDIER_JS).toContain(anchor);
    }
    expect(SOLDIER_JS).toContain('MeshPhysicalMaterial');
    expect(SOLDIER_JS).toContain('CanvasTexture');
    expect(SOLDIER_JS).toContain('roughness');
    expect(SOLDIER_JS).toContain('metalness');
  });

  it('carries the clothing hierarchy and wrist attachment points at runtime', () => {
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

describe('demo/janus anatomical head and articulated hands', { timeout: SCRIPT_TIMEOUT }, () => {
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

describe('demo/janus headwear, sash, and weapons', { timeout: SCRIPT_TIMEOUT }, () => {
  it('builds the headdress and weapons with lathe, extrude, and tube construction', () => {
    for (const apiName of ['LatheGeometry', 'ExtrudeGeometry', 'TubeGeometry']) {
      expect(SOLDIER_JS).toContain(apiName);
    }
    for (const marker of ['bork-crown', 'kasiklik-body', 'plume-quill', 'plume-vane-', 'sash-wrap-', 'yatagan-scabbard', 'yatagan-blade', 'matchlock-stock', 'matchlock-barrel']) {
      expect(SOLDIER_JS).toContain(marker);
    }
    for (const anchor of ['#e8e1d2', '#b8863b', '#5a361d']) {
      expect(SOLDIER_JS).toContain(anchor);
    }
  });

  it('carries the named börk, kaşıklık, and plume parts at runtime', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const names = runtimeNames(nodes);
    const figure = nodes.find((node) => node.name === 'figure');
    expect(figure).toBeDefined();
    expect(figure.children.map((child) => child.name)).toContain('headwear');
    for (const groupName of ['headwear', 'börk', 'kaşıklık', 'plume']) {
      expect(names).toContain(groupName);
    }
    const expectedParts = [
      'bork-crown',
      'bork-brim-edge',
      'bork-crown-roll',
      'bork-fold-ring-0',
      'bork-fold-ring-1',
      'kasiklik-body',
      'kasiklik-collar-0',
      'kasiklik-collar-1',
      'kasiklik-collar-2',
      'kasiklik-finial',
      'kasiklik-finial-spike',
      'kasiklik-front-plaque',
      'plume-base',
      'plume-quill',
    ];
    for (let seamIndex = 0; seamIndex < 8; seamIndex += 1) {
      expectedParts.push(`bork-panel-seam-${seamIndex}`);
    }
    for (const layerName of ['front', 'back']) {
      expectedParts.push(`plume-vane-tip-${layerName}`);
      for (const sideName of ['right', 'left']) {
        for (let vaneIndex = 0; vaneIndex < 5; vaneIndex += 1) {
          expectedParts.push(`plume-vane-${layerName}-${sideName}-${vaneIndex}`);
        }
      }
    }
    for (const partName of expectedParts) {
      expect(names).toContain(partName);
    }
    expect(names.filter((name) => name.startsWith('plume-vane-'))).toHaveLength(22);
    expect(names.filter((name) => name.startsWith('bork-panel-seam-'))).toHaveLength(8);
  });

  it('carries the named sash, yatağan, and matchlock parts at runtime on both faces', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const names = runtimeNames(nodes);
    const figure = nodes.find((node) => node.name === 'figure');
    expect(figure).toBeDefined();
    for (const groupName of ['sash', 'yatağan', 'matchlock']) {
      expect(names).toContain(groupName);
      expect(figure.children.map((child) => child.name)).toContain(groupName);
    }
    const expectedParts = [
      'sash-wrap-0',
      'sash-wrap-1',
      'sash-wrap-2',
      'sash-wrap-back-trim',
      'sash-roll',
      'sash-knot',
      'sash-knot-loop-front',
      'sash-knot-loop-lower',
      'sash-tail',
      'sash-tail-edge',
      'sash-tassel-head',
      'yatagan-scabbard',
      'yatagan-blade',
      'yatagan-guard',
      'yatagan-grip',
      'yatagan-pommel',
      'yatagan-pommel-ear-outer',
      'yatagan-pommel-ear-inner',
      'yatagan-suspension-strap-front',
      'yatagan-suspension-strap-back',
      'matchlock-stock',
      'matchlock-barrel',
      'matchlock-muzzle',
      'matchlock-bore',
      'matchlock-ramrod',
      'matchlock-lock-plate',
      'matchlock-lock-plate-reverse',
      'matchlock-serpentine',
      'matchlock-serpentine-reverse',
      'matchlock-slow-match-cord',
      'matchlock-slow-match-cord-reverse',
      'matchlock-slow-match-tip',
      'matchlock-trigger',
      'matchlock-trigger-guard',
      'matchlock-butt-plate',
      'matchlock-fore-end-cap',
      'matchlock-barrel-tang',
    ];
    for (let strandIndex = 0; strandIndex < 5; strandIndex += 1) {
      expectedParts.push(`sash-tassel-strand-${strandIndex}`);
    }
    for (let ribIndex = 0; ribIndex < 3; ribIndex += 1) {
      expectedParts.push(`yatagan-grip-rib-${ribIndex}`);
    }
    for (const bandName of ['throat', 'mid', 'chape']) {
      expectedParts.push(`yatagan-${bandName}-band-front`, `yatagan-${bandName}-band-back`);
    }
    for (let bandIndex = 0; bandIndex < 3; bandIndex += 1) {
      expectedParts.push(`matchlock-barrel-band-${bandIndex}`);
    }
    for (const partName of expectedParts) {
      expect(names).toContain(partName);
    }
    expect(names.filter((name) => name.startsWith('yatagan-') && name.endsWith('-band-front'))).toHaveLength(3);
    expect(names.filter((name) => name.startsWith('yatagan-') && name.endsWith('-band-back'))).toHaveLength(3);
    expect(names.filter((name) => name.includes('-reverse'))).toHaveLength(3);
  });

  it('seats the sash back trim proud of the middle wrap across the back', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const trim = nodes.find((node) => node.name === 'sash-wrap-back-trim');
    expect(trim).toBeDefined();
    const points = trim.geometry.args[0].points;
    expect(points.length).toBeGreaterThan(0);
    expect(Math.min(...points.map((point) => point.z))).toBeLessThanOrEqual(-0.172);
  });

  it('seats the matchlock stock through the right-hand curl and the yatağan at the left hip', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const stock = nodes.find((node) => node.name === 'matchlock-stock');
    expect(stock).toBeDefined();
    expect(stock.position.x).toBeCloseTo(-0.202);
    expect(stock.position.z).toBeCloseTo(0.255);
    const rightWrist = nodes.find((node) => node.name === 'right-wrist');
    expect(rightWrist).toBeDefined();
    const stockPoints = stock.geometry.args[0].points;
    expect(stockPoints.length).toBeGreaterThan(0);
    const stockMinY = Math.min(...stockPoints.map((point) => point.y));
    const stockMaxY = Math.max(...stockPoints.map((point) => point.y));
    const fingerMidpoints = nodes
      .filter((node) => /^right-(?:index|middle|ring|pinky)-finger-\d$/.test(node.name))
      .map((node) => ({
        x: rightWrist.position.x + node.position.x,
        y: rightWrist.position.y + node.position.y,
        z: rightWrist.position.z + node.position.z,
      }))
      .filter((point) => point.y >= stockMinY && point.y <= stockMaxY);
    expect(fingerMidpoints.length).toBeGreaterThan(0);
    const fingerMinY = Math.min(...fingerMidpoints.map((point) => point.y));
    const fingerMaxY = Math.max(...fingerMidpoints.map((point) => point.y));
    expect(stockMinY).toBeLessThan(fingerMinY);
    expect(stockMaxY).toBeGreaterThan(fingerMaxY);
    expect(fingerMidpoints.some((point) => point.x < -0.241)).toBe(true);
    expect(fingerMidpoints.some((point) => point.x > -0.199)).toBe(true);
    const frontEdgeZ = stock.position.z + Math.max(...stockPoints.map((point) => point.x));
    expect(fingerMidpoints.some((point) => point.x >= -0.241 && point.x <= -0.199 && Math.abs(point.z - frontEdgeZ) <= 0.01)).toBe(true);
    const scabbard = nodes.find((node) => node.name === 'yatagan-scabbard');
    expect(scabbard).toBeDefined();
    const leftWrist = nodes.find((node) => node.name === 'left-wrist');
    expect(leftWrist).toBeDefined();
    const guard = nodes.find((node) => node.name === 'yatagan-guard');
    expect(guard).toBeDefined();
    expect(Math.abs(guard.position.x - leftWrist.position.x)).toBeLessThanOrEqual(0.05);
    const leftPalm = nodes.find((node) => node.name === 'left-palm');
    expect(leftPalm).toBeDefined();
    const leftPalmZ = leftWrist.position.z + leftPalm.position.z;
    expect(guard.position.z).toBeGreaterThan(leftPalmZ);
    expect(guard.position.z - leftPalmZ).toBeLessThan(0.1);
    const barrel = nodes.find((node) => node.name === 'matchlock-barrel');
    expect(barrel).toBeDefined();
    const barrelPoints = barrel.geometry.args[0].points;
    for (const point of barrelPoints) {
      expect(point.z).toBeCloseTo(0.28);
    }
    for (const seatedName of ['matchlock-muzzle', 'matchlock-bore']) {
      const seated = nodes.find((node) => node.name === seatedName);
      expect(seated).toBeDefined();
      expect(seated.position.z).toBeCloseTo(0.28);
    }
    for (let bandIndex = 0; bandIndex < 3; bandIndex += 1) {
      const band = nodes.find((node) => node.name === `matchlock-barrel-band-${bandIndex}`);
      expect(band).toBeDefined();
      const bandPoints = band.geometry.args[0].points;
      const bandMinZ = Math.min(...bandPoints.map((point) => point.z));
      const bandMaxZ = Math.max(...bandPoints.map((point) => point.z));
      expect((bandMinZ + bandMaxZ) / 2).toBeCloseTo(0.28);
    }
    for (const pinSide of ['outer', 'inner']) {
      for (let pinIndex = 0; pinIndex < 2; pinIndex += 1) {
        const pin = nodes.find((node) => node.name === `matchlock-stock-pin-${pinSide}-${pinIndex}`);
        expect(pin).toBeDefined();
        expect(pin.position.z).toBeCloseTo(0.28);
      }
    }
    const ramrod = nodes.find((node) => node.name === 'matchlock-ramrod');
    expect(ramrod).toBeDefined();
    const ramrodPoints = ramrod.geometry.args[0].points;
    for (const point of ramrodPoints) {
      expect(point.z).toBeCloseTo(0.297);
    }
    expect(Math.max(...ramrodPoints.map((point) => point.y))).toBeCloseTo(1.78);
    const cap = nodes.find((node) => node.name === 'matchlock-fore-end-cap');
    expect(cap).toBeDefined();
    const capPoints = cap.geometry.args[0].points;
    expect(Math.max(...capPoints.map((point) => point.z))).toBeGreaterThanOrEqual(0.294);
    expect(Math.min(...capPoints.map((point) => point.z))).toBeLessThanOrEqual(0.247);
    const tang = nodes.find((node) => node.name === 'matchlock-barrel-tang');
    expect(tang).toBeDefined();
    expect(tang.position.y).toBeCloseTo(1.51);
    expect(tang.position.z).toBeCloseTo(0.235);
    expect(tang.rotation.x).toBeCloseTo(0.03);
  });

  it('renders the matchlock trigger and trigger guard outside the stock back edge', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const guard = nodes.find((node) => node.name === 'matchlock-trigger-guard');
    expect(guard).toBeDefined();
    const points = guard.geometry.args[0].points;
    expect(Math.min(...points.map((point) => point.z))).toBeLessThan(0.226);
    for (const endPoint of [points[0], points.at(-1)]) {
      expect(endPoint.z).toBeGreaterThan(0.22);
      expect(endPoint.z).toBeLessThan(0.24);
    }
    for (const point of points) {
      expect(point.y).toBeLessThan(1.36);
    }
    const trigger = nodes.find((node) => node.name === 'matchlock-trigger');
    expect(trigger).toBeDefined();
    expect(trigger.position.x).toBeCloseTo(-0.22);
    expect(trigger.position.z).toBeLessThan(0.226);
  });

  it('loads nothing from the network with the equipment added', () => {
    expect(SOLDIER_JS).not.toMatch(/\bfetch\s*\(/);
    expect(SOLDIER_JS).not.toContain('XMLHttpRequest');
    expect(SOLDIER_JS).not.toContain('TextureLoader');
    expect(SOLDIER_JS).not.toContain('GLTFLoader');
  });
});

describe('demo/janus procedural textures and tuned PBR materials', { timeout: SCRIPT_TIMEOUT }, () => {
  const textureZones = [
    'crimson-wool',
    'white-linen',
    'indigo-salvar',
    'chestnut-leather',
    'light-olive-skin',
    'skin-shadow',
    'lip-color',
    'dark-brown-hair',
    'warm-ivory-felt',
    'white-plume',
    'aged-brass',
    'brushed-steel',
    'walnut-wood',
  ];

  it('generates seeded canvas color, roughness, and height-derived normal maps in code', () => {
    expect(SOLDIER_JS).toContain('CanvasTexture');
    expect(SOLDIER_JS).toContain('SRGBColorSpace');
    expect(SOLDIER_JS).toContain('NoColorSpace');
    expect(SOLDIER_JS).toContain('RepeatWrapping');
    expect(SOLDIER_JS).toContain('SURFACE_SIZE = 512');
    expect(SOLDIER_JS).toContain('createNoiseTable');
    expect(SOLDIER_JS).not.toContain('Math.random');
    expect(SOLDIER_JS).toMatch(/normalX = \(left - right\) \* normalStrength/);
    for (const familyName of [
      'woolTwillSample',
      'linenWeaveSample',
      'feltNapSample',
      'leatherGrainSample',
      'woodGrainSample',
      'brassPatinaSample',
      'brushedSteelSample',
      'skinSample',
      'hairStrandSample',
    ]) {
      expect(SOLDIER_JS).toContain(familyName);
    }
    const seeds = [...SOLDIER_JS.matchAll(/seed: \d+/g)];
    expect(seeds.length).toBeGreaterThanOrEqual(9);
  });

  it('points normal-map vertical slopes away from height peaks along the flipped texture axis', () => {
    const result = runSoldierScript();
    expect(typeof result.createTextureSet).toBe('function');
    const size = 5;
    const peakX = 2;
    const peakY = 2;
    const maps = result.createTextureSet(
      { capabilities: { getMaxAnisotropy: () => 16 } },
      {
        size,
        seed: 17,
        repeat: [1, 1],
        normalStrength: 1,
        createSample: () => (u, v, out) => {
          const x = Math.floor(u * size);
          const y = Math.floor(v * size);
          out.height = x === peakX && y === peakY ? 1 : 0;
          out.red = 1;
          out.green = 1;
          out.blue = 1;
          out.roughness = 0.5;
        },
      },
    );
    const normalCanvas = maps.normalMap.image;
    expect(normalCanvas.imageData).toBeDefined();
    expect(normalCanvas.imageData.width).toBe(size);
    expect(normalCanvas.imageData.height).toBe(size);
    const { data } = normalCanvas.imageData;
    const pixelAt = (x, y) => {
      const offset = (y * size + x) * 4;
      return { red: data[offset], green: data[offset + 1], blue: data[offset + 2], alpha: data[offset + 3] };
    };
    const above = pixelAt(peakX, peakY - 1);
    const below = pixelAt(peakX, peakY + 1);
    const left = pixelAt(peakX - 1, peakY);
    const right = pixelAt(peakX + 1, peakY);
    expect(above.green).toBeGreaterThan(128);
    expect(below.green).toBeLessThan(128);
    expect(right.red).toBeGreaterThan(128);
    expect(left.red).toBeLessThan(128);
    expect(Math.sign(above.green - 128)).toBe(Math.sign(right.red - 128));
    expect(Math.sign(below.green - 128)).toBe(Math.sign(left.red - 128));
    for (const neighbor of [above, below, left, right]) {
      expect(neighbor.blue).toBeGreaterThan(128);
      expect(neighbor.alpha).toBe(255);
    }
  });

  it('regenerates byte-identical canvas pixels for all nine seeded texture sets', () => {
    const canvasHashes = (result) => {
      const seeded = seededTextures(result);
      expect(seeded, 'seeded texture count').toHaveLength(27);
      const textureCanvases = result.textures.map((texture) => texture.image);
      expect(result.createdCanvases.filter((createdCanvas) => createdCanvas.imageData !== undefined), 'recorded canvas count').toEqual(textureCanvases);
      const hashes = [];
      for (let setIndex = 0; setIndex < 9; setIndex += 1) {
        for (let mapIndex = 0; mapIndex < 3; mapIndex += 1) {
          const texture = seeded[setIndex * 3 + mapIndex];
          const imageCanvas = texture.image;
          expect(imageCanvas, `set ${setIndex} map ${mapIndex}`).toBeDefined();
          expect(imageCanvas.width, `set ${setIndex} map ${mapIndex}`).toBe(512);
          expect(imageCanvas.height, `set ${setIndex} map ${mapIndex}`).toBe(512);
          expect(imageCanvas.imageData, `set ${setIndex} map ${mapIndex}`).toBeDefined();
          expect(imageCanvas.imageData.width, `set ${setIndex} map ${mapIndex}`).toBe(512);
          expect(imageCanvas.imageData.height, `set ${setIndex} map ${mapIndex}`).toBe(512);
          expect(imageCanvas.imageData.data, `set ${setIndex} map ${mapIndex}`).toBeInstanceOf(Uint8ClampedArray);
          expect(imageCanvas.imageData.data, `set ${setIndex} map ${mapIndex}`).toHaveLength(512 * 512 * 4);
          hashes.push(createHash('sha256').update(imageCanvas.imageData.data).digest('hex'));
        }
      }
      return hashes;
    };
    const firstHashes = canvasHashes(runSoldierScript());
    const secondHashes = canvasHashes(runSoldierScript());
    expect(firstHashes).toHaveLength(27);
    expect(secondHashes).toHaveLength(27);
    expect(firstHashes).toEqual(secondHashes);
  });

  it('gives every seeded texture family non-constant maps within valid channel ranges', () => {
    const result = runSoldierScript();
    const seeded = seededTextures(result);
    expect(seeded, 'seeded texture count').toHaveLength(27);
    for (let setIndex = 0; setIndex < 9; setIndex += 1) {
      for (let mapIndex = 0; mapIndex < 3; mapIndex += 1) {
        const label = `set ${setIndex} map ${mapIndex}`;
        const imageCanvas = seeded[setIndex * 3 + mapIndex].image;
        expect(imageCanvas.imageData, label).toBeDefined();
        const { data, width, height } = imageCanvas.imageData;
        expect(width, label).toBe(512);
        expect(height, label).toBe(512);
        expect(data, label).toBeInstanceOf(Uint8ClampedArray);
        expect(data, label).toHaveLength(512 * 512 * 4);
        const channelMin = [255, 255, 255];
        const channelMax = [0, 0, 0];
        let alphaValid = true;
        for (let offset = 0; offset < data.length; offset += 4) {
          for (let channel = 0; channel < 3; channel += 1) {
            const value = data[offset + channel];
            if (!Number.isSafeInteger(value) || value < 0 || value > 255) {
              channelMin[channel] = -1;
              channelMax[channel] = -1;
            } else {
              channelMin[channel] = Math.min(channelMin[channel], value);
              channelMax[channel] = Math.max(channelMax[channel], value);
            }
          }
          if (data[offset + 3] !== 255) {
            alphaValid = false;
          }
        }
        expect(alphaValid, label).toBe(true);
        for (let channel = 0; channel < 3; channel += 1) {
          expect(channelMin[channel], `${label} channel ${channel} minimum`).toBeGreaterThanOrEqual(0);
          expect(channelMax[channel], `${label} channel ${channel} maximum`).toBeLessThanOrEqual(255);
          expect(channelMin[channel], `${label} channel ${channel} variation`).toBeLessThan(channelMax[channel]);
        }
        if (mapIndex === 2) {
          expect(channelMin[2], `${label} normal blue range`).toBeGreaterThan(127);
        }
      }
    }
  });

  it('tunes physical material zones with sheen, clearcoat, metalness, and roughness at the palette anchors', () => {
    expect(SOLDIER_JS).toContain('MeshPhysicalMaterial');
    for (const propertyName of ['sheen', 'sheenRoughness', 'clearcoat', 'clearcoatRoughness', 'metalness', 'roughness', 'normalScale']) {
      expect(SOLDIER_JS).toContain(propertyName);
    }
    for (const anchor of ['#7a1622', '#e8e1d2', '#1d2b4a', '#4a2c1a', '#b8863b', '#5a361d', '#c68b62']) {
      expect(SOLDIER_JS).toContain(anchor);
    }
  });

  it('assigns every named surface zone sRGB color, linear roughness and normal maps, repeat wrapping, and anisotropy capped at 8', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    expect(seededTextures(result), 'seeded texture count').toHaveLength(27);
    const materialByName = new Map(result.materials.map((material) => [material.name, material]));
    for (const zoneName of textureZones) {
      const material = materialByName.get(zoneName);
      expect(material, zoneName).toBeDefined();
      expect(material.map, zoneName).toBeDefined();
      expect(material.roughnessMap, zoneName).toBeDefined();
      expect(material.normalMap, zoneName).toBeDefined();
      expect(material.map.colorSpace).toBe('srgb');
      expect(material.roughnessMap.colorSpace).toBe('');
      expect(material.normalMap.colorSpace).toBe('');
      expect(material.normalScale.x).toBeGreaterThan(0);
      expect(material.normalScale.x).toBeLessThan(1);
      for (const texture of [material.map, material.roughnessMap, material.normalMap]) {
        expect(texture.wrapS).toBe(1000);
        expect(texture.wrapT).toBe(1000);
        expect(texture.anisotropy).toBe(8);
        expect(texture.image.width).toBeGreaterThanOrEqual(512);
        expect(texture.image.width).toBeLessThanOrEqual(1024);
        expect(texture.image.height).toBe(texture.image.width);
        expect(texture.repeat.x).toBeGreaterThan(0);
        expect(texture.repeat.y).toBeGreaterThan(0);
      }
    }
    for (const eyeZone of ['eye-sclera', 'eye-iris', 'eye-pupil']) {
      expect(materialByName.get(eyeZone)).toBeDefined();
    }
  });

  it('keeps the named material responses distinct across cloth, leather, skin, metal, and wood', () => {
    const result = runSoldierScript();
    const materialByName = new Map(result.materials.map((material) => [material.name, material]));
    const wool = materialByName.get('crimson-wool');
    const salvar = materialByName.get('indigo-salvar');
    const linen = materialByName.get('white-linen');
    const felt = materialByName.get('warm-ivory-felt');
    const leather = materialByName.get('chestnut-leather');
    const skin = materialByName.get('light-olive-skin');
    const lips = materialByName.get('lip-color');
    const brass = materialByName.get('aged-brass');
    const steel = materialByName.get('brushed-steel');
    const wood = materialByName.get('walnut-wood');
    expect(wool.materialType).toBe('physical');
    expect(salvar.materialType).toBe('physical');
    expect(linen.materialType).toBe('physical');
    expect(felt.materialType).toBe('physical');
    expect(leather.materialType).toBe('physical');
    expect(skin.materialType).toBe('physical');
    expect(wood.materialType).toBe('physical');
    expect(wool.sheen).toBeGreaterThan(0);
    expect(salvar.sheen).toBeGreaterThan(0);
    expect(linen.sheen).toBeGreaterThan(0);
    expect(felt.sheen).toBeGreaterThan(0);
    expect(skin.sheen).toBeGreaterThan(0);
    expect(wool.roughness).toBeGreaterThanOrEqual(0.9);
    expect(felt.roughness).toBeGreaterThanOrEqual(0.95);
    expect(linen.roughness).toBeLessThan(wool.roughness);
    expect(leather.clearcoat).toBeGreaterThan(0);
    expect(leather.clearcoat).toBeLessThan(0.5);
    expect(wood.clearcoat).toBeGreaterThan(0);
    expect(brass.metalness).toBe(1);
    expect(steel.metalness).toBe(1);
    expect(steel.roughness).toBeLessThan(brass.roughness);
    expect(wood.metalness).toBe(0);
    expect(lips.color).not.toBe(skin.color);
    expect(lips.color).toBe('#9a4f45');
  });

  it('advances closed loft seam UVs by one radial step with matching duplicated seam normals', () => {
    const closedLoftNames = [
      'torso',
      'linen-collar',
      'kaftan-skirt',
      'waistband',
      'right-sleeve',
      'left-sleeve',
      'right-salvar-leg',
      'left-salvar-leg',
      'right-boot-shaft',
      'left-boot-shaft',
      'right-boot-foot',
      'left-boot-foot',
    ];
    const result = runSoldierScript();
    const lofted = loftedMeshMap(result);
    const sortNames = (names) => names.toSorted((left, right) => left.localeCompare(right));
    expect(sortNames([...lofted.keys()])).toEqual(sortNames([...closedLoftNames, 'linen-placket', 'kaftan-bodice']));
    for (const partName of closedLoftNames) {
      const geometry = lofted.get(partName).geometry;
      const sideTriangles = sideWallTriangles(geometry, capFanCenters(geometry));
      expect(sideTriangles.length, partName).toBeGreaterThan(0);
      const vertices = new Map(sideTriangles.flat().map((vertex) => [vertex.index, vertex]));
      const sideIndices = [...vertices.keys()];
      const uniqueU = [...new Set(sideIndices.map((vertexIndex) => vertices.get(vertexIndex).u))].toSorted((left, right) => left - right);
      expect(uniqueU[0], partName).toBe(0);
      expect(uniqueU.at(-1), partName).toBe(1);
      expect(uniqueU.length, partName).toBeGreaterThan(1);
      const step = 1 / (uniqueU.length - 1);
      for (const triangle of sideTriangles) {
        const uValues = triangle.map((vertex) => vertex.u);
        expect(Math.max(...uValues) - Math.min(...uValues), partName).toBeCloseTo(step, 10);
      }
      const firstColumn = sideIndices.filter((vertexIndex) => vertices.get(vertexIndex).u === 0);
      const seamColumn = sideIndices.filter((vertexIndex) => vertices.get(vertexIndex).u === 1);
      expect(seamColumn.length, partName).toBe(firstColumn.length);
      expect(seamColumn.length, partName).toBeGreaterThan(1);
      const normals = geometry.attributes.normal;
      expect(normals, partName).toBeDefined();
      for (const seamIndex of seamColumn) {
        const seamVertex = vertices.get(seamIndex);
        const firstIndex = firstColumn.find((vertexIndex) => positionsMatch(seamVertex, vertices.get(vertexIndex)));
        expect(firstIndex, partName).toBeDefined();
        expect(normals.getX(seamIndex), partName).toBeCloseTo(normals.getX(firstIndex), 6);
        expect(normals.getY(seamIndex), partName).toBeCloseTo(normals.getY(firstIndex), 6);
        expect(normals.getZ(seamIndex), partName).toBeCloseTo(normals.getZ(firstIndex), 6);
      }
    }
  });

  it('keeps open-arc and gapped loft UVs spanning the arc without seam duplication', () => {
    const result = runSoldierScript();
    const lofted = loftedMeshMap(result);
    for (const partName of ['linen-placket', 'kaftan-bodice']) {
      const geometry = lofted.get(partName).geometry;
      const sideTriangles = sideWallTriangles(geometry, []);
      expect(sideTriangles.length, partName).toBeGreaterThan(0);
      const vertices = new Map(sideTriangles.flat().map((vertex) => [vertex.index, vertex]));
      const sideIndices = [...vertices.keys()];
      const uniqueU = [...new Set(sideIndices.map((vertexIndex) => vertices.get(vertexIndex).u))].toSorted((left, right) => left - right);
      expect(uniqueU[0], partName).toBe(0);
      expect(uniqueU.at(-1), partName).toBe(1);
      expect(uniqueU.length, partName).toBeGreaterThan(1);
      const step = 1 / (uniqueU.length - 1);
      for (const triangle of sideTriangles) {
        const uValues = triangle.map((vertex) => vertex.u);
        expect(Math.max(...uValues) - Math.min(...uValues), partName).toBeCloseTo(step, 10);
      }
      const startIndices = sideIndices.filter((vertexIndex) => vertices.get(vertexIndex).u === 0);
      const endIndices = sideIndices.filter((vertexIndex) => vertices.get(vertexIndex).u === 1);
      expect(startIndices.length, partName).toBe(endIndices.length);
      const seamDuplicated = startIndices.some((startIndex) =>
        endIndices.some((endIndex) => positionsMatch(vertices.get(startIndex), vertices.get(endIndex))),
      );
      expect(seamDuplicated, partName).toBe(false);
    }
  });

  it('gives capped loft ends planar UV fans with finite nonzero area', () => {
    const cappedLofts = [
      ['torso', 2],
      ['right-sleeve', 2],
      ['left-sleeve', 2],
      ['right-salvar-leg', 1],
      ['left-salvar-leg', 1],
      ['right-boot-foot', 1],
      ['left-boot-foot', 1],
    ];
    const result = runSoldierScript();
    const lofted = loftedMeshMap(result);
    for (const [partName, expectedCaps] of cappedLofts) {
      const geometry = lofted.get(partName).geometry;
      const triangles = geometryTriangles(geometry);
      const centers = capFanCenters(geometry);
      expect(centers, partName).toHaveLength(expectedCaps);
      for (const center of centers) {
        const fanTriangles = triangles.filter((triangle) => triangle.some((vertex) => vertex.index === center));
        expect(fanTriangles.length, partName).toBeGreaterThanOrEqual(24);
        const uValues = [];
        const vValues = [];
        let area = 0;
        for (const triangle of fanTriangles) {
          for (const vertex of triangle) {
            expect(Number.isFinite(vertex.u), partName).toBe(true);
            expect(Number.isFinite(vertex.v), partName).toBe(true);
            expect(vertex.u, partName).toBeGreaterThanOrEqual(-1e-6);
            expect(vertex.u, partName).toBeLessThanOrEqual(1 + 1e-6);
            expect(vertex.v, partName).toBeGreaterThanOrEqual(-1e-6);
            expect(vertex.v, partName).toBeLessThanOrEqual(1 + 1e-6);
            uValues.push(vertex.u);
            vValues.push(vertex.v);
          }
          const [a, b, c] = triangle;
          area += Math.abs((b.u - a.u) * (c.v - a.v) - (b.v - a.v) * (c.u - a.u)) / 2;
        }
        expect(Math.max(...uValues) - Math.min(...uValues), partName).toBeGreaterThan(0.5);
        expect(Math.max(...vValues) - Math.min(...vValues), partName).toBeGreaterThan(0.5);
        expect(area, partName).toBeGreaterThan(0.1);
      }
    }
  });

  it('keeps capped closed loft cap rims aligned with their boundary-ring side-wall vertices', () => {
    const cappedClosedLofts = [
      ['torso', ['start', 'end']],
      ['right-sleeve', ['start', 'end']],
      ['left-sleeve', ['start', 'end']],
      ['right-salvar-leg', ['start']],
      ['left-salvar-leg', ['start']],
      ['right-boot-foot', ['end']],
      ['left-boot-foot', ['end']],
    ];
    const result = runSoldierScript();
    const lofted = loftedMeshMap(result);
    for (const [partName, capSides] of cappedClosedLofts) {
      const geometry = lofted.get(partName).geometry;
      const triangles = geometryTriangles(geometry);
      const centers = capFanCenters(geometry);
      expect(centers, partName).toHaveLength(capSides.length);
      const sideVertices = new Map(sideWallTriangles(geometry, centers).flat().map((vertex) => [vertex.index, vertex]));
      const sideIndices = [...sideVertices.keys()];
      const boundaryRing = (vValue) =>
        sideIndices
          .filter((vertexIndex) => sideVertices.get(vertexIndex).v === vValue)
          .toSorted((left, right) => left - right)
          .map((vertexIndex) => sideVertices.get(vertexIndex));
      const boundaryRings = { start: boundaryRing(0), end: boundaryRing(1) };
      for (const [capIndex, center] of centers.entries()) {
        const side = capSides[capIndex];
        const rimByIndex = new Map(
          triangles
            .filter((triangle) => triangle.some((vertex) => vertex.index === center))
            .flat()
            .filter((vertex) => vertex.index !== center)
            .map((vertex) => [vertex.index, vertex]),
        );
        const rimVertices = [...rimByIndex.keys()].toSorted((left, right) => left - right).map((vertexIndex) => rimByIndex.get(vertexIndex));
        const boundaryVertices = boundaryRings[side];
        expect(rimVertices, `${partName} ${side} rim`).toHaveLength(boundaryVertices.length);
        for (const [column, rimVertex] of rimVertices.entries()) {
          expect(positionsMatch(rimVertex, boundaryVertices[column]), `${partName} ${side} column ${column}`).toBe(true);
        }
      }
    }
  });

  it('gives every lofted cloth surface texture coordinates without removing its named parts', () => {
    const result = runSoldierScript();
    expect(result.scene).not.toBeNull();
    const nodes = collectRuntimeNodes(result.scene);
    const bufferGeometries = new Set(result.bufferGeometries);
    const lofted = nodes.filter((node) => node.geometry && bufferGeometries.has(node.geometry));
    expect(lofted.length).toBeGreaterThan(0);
    for (const node of lofted) {
      expect(node.geometry.attributes.uv, node.name).toBeDefined();
      expect(node.geometry.attributes.uv.itemSize).toBe(2);
      expect(node.geometry.attributes.uv.values.length).toBe((node.geometry.attributes.position.values.length / 3) * 2);
    }
  });

  it('still loads no texture or model from the network', () => {
    expect(SOLDIER_JS).not.toMatch(/\bfetch\s*\(/);
    expect(SOLDIER_JS).not.toContain('XMLHttpRequest');
    expect(SOLDIER_JS).not.toContain('TextureLoader');
    expect(SOLDIER_JS).not.toContain('GLTFLoader');
  });
});

describe('demo/janus studio lighting, measured camera, and turntable animation', { timeout: SCRIPT_TIMEOUT }, () => {
  const FIGURE_SIZE = { x: 0.8, y: 1.8, z: 0.5 };
  const BOUNDING_SPHERE_RADIUS = Math.hypot(FIGURE_SIZE.x, FIGURE_SIZE.y, FIGURE_SIZE.z) / 2;
  const RADIANS_PER_SECOND = (18 * Math.PI) / 180;

  function namedNode(result, nodeName) {
    return collectRuntimeNodes(result.scene).find((node) => node.name === nodeName);
  }

  function cameraOf(result) {
    return result.renderCalls[0][1];
  }

  it('configures the sRGB ACES renderer with high-performance preference, capped pixel ratio, and soft shadow maps', () => {
    const result = runSoldierScript();
    const renderer = result.renderers[0];
    expect(renderer.outputColorSpace).toBe('srgb');
    expect(renderer.toneMapping).toBe('aces-filmic');
    expect(renderer.toneMappingExposure).toBeGreaterThan(0);
    expect(renderer.toneMappingExposure).toBeLessThan(2);
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(renderer.shadowMap.type).toBe('pcf-soft');
    expect(result.pixelRatioCalls).toEqual([2]);
    expect(result.setSizeCalls[0]).toEqual([800, 600, false]);
  });

  it('prefilters RoomEnvironment through PMREMGenerator into the scene environment', () => {
    const result = runSoldierScript();
    expect(result.pmremGenerators).toHaveLength(1);
    const generator = result.pmremGenerators[0];
    expect(generator.fromSceneArgs[0].kind).toBe('room-environment');
    expect(generator.fromSceneArgs[1]).toBeGreaterThanOrEqual(0);
    expect(result.scene.environment).toBeDefined();
    expect(result.scene.environment.name).toBe('pmrem-environment-texture');
    expect(generator.disposed).toBe(true);
  });

  it('fits a 2048-pixel soft shadow camera around the measured figure bounds', () => {
    const result = runSoldierScript();
    const keyLight = namedNode(result, 'key-light');
    expect(keyLight).toBeDefined();
    expect(keyLight.castShadow).toBe(true);
    expect(keyLight.shadow.mapSize.width).toBe(2048);
    expect(keyLight.shadow.mapSize.height).toBe(2048);
    expect(keyLight.shadow.bias).toBeLessThan(0);
    expect(keyLight.shadow.normalBias).toBeGreaterThan(0);
    expect(keyLight.shadow.camera.projectionUpdates).toBeGreaterThan(0);
    expect(keyLight.shadow.camera.right).toBeGreaterThanOrEqual(BOUNDING_SPHERE_RADIUS);
    expect(keyLight.shadow.camera.top).toBeGreaterThanOrEqual(BOUNDING_SPHERE_RADIUS);
    expect(keyLight.shadow.camera.left).toBe(-keyLight.shadow.camera.right);
    expect(keyLight.shadow.camera.bottom).toBe(-keyLight.shadow.camera.top);
    expect(keyLight.shadow.camera.far).toBeGreaterThan(BOUNDING_SPHERE_RADIUS);
    expect(keyLight.target.position.y).toBeCloseTo(FIGURE_SIZE.y / 2, 10);
    expect(namedNode(result, 'rim-light')).toBeDefined();
    expect(namedNode(result, 'fill-light')).toBeDefined();
    expect(result.boxMeasurements).toHaveLength(1);
    expect(result.boxMeasurements[0].name).toBe('figure');
  });

  it('places the beveled turntable floor and contact shadow at the measured lowest point', () => {
    const result = runSoldierScript();
    const figure = namedNode(result, 'figure');
    const floor = namedNode(result, 'turntable-floor');
    expect(namedNode(result, 'turntable')).toBeDefined();
    expect(figure.position.y).toBeCloseTo(0, 10);
    expect(floor.receiveShadow).toBe(true);
    const [radiusTop, radiusBottom, thickness] = floor.geometry.args;
    const footprintRadius = Math.hypot(FIGURE_SIZE.x / 2, FIGURE_SIZE.z / 2);
    expect(radiusTop).toBeGreaterThan(footprintRadius);
    expect(radiusTop).toBeGreaterThan(radiusBottom * 0.9);
    expect(floor.position.y).toBeCloseTo(-thickness / 2, 10);
    for (const ringName of ['turntable-ring-inner', 'turntable-ring-outer']) {
      const ring = namedNode(result, ringName);
      expect(ring).toBeDefined();
      expect(ring.position.y).toBeGreaterThan(floor.position.y + thickness / 2);
      expect(ring.rotation.x).toBeCloseTo(-Math.PI / 2, 10);
    }
    const contact = namedNode(result, 'contact-shadow');
    expect(contact.position.y).toBeGreaterThan(0);
    expect(contact.position.y).toBeLessThan(0.01);
    expect(contact.material.transparent).toBe(true);
    expect(contact.material.depthWrite).toBe(false);
    expect(contact.material.map).toBeDefined();
  });

  it('frames the measured figure at waist-to-chest height from a three-quarter start', () => {
    const result = runSoldierScript();
    const camera = cameraOf(result);
    expect(camera.fov).toBeGreaterThanOrEqual(35);
    expect(camera.fov).toBeLessThanOrEqual(40);
    expect(camera.projectionUpdates).toBeGreaterThan(0);
    const [x, y, z] = camera.position.values;
    expect(y).toBeGreaterThan(FIGURE_SIZE.y * 0.5);
    expect(y).toBeLessThan(FIGURE_SIZE.y * 0.7);
    expect(x).toBeGreaterThan(0);
    expect(z).toBeGreaterThan(0);
    expect(camera.lookAtValues).toEqual([0, FIGURE_SIZE.y / 2, 0]);
    const expectedDistance = FIGURE_SIZE.y / (2 * 0.8 * Math.tan(((38 * Math.PI) / 180) / 2));
    expect(Math.hypot(x, z)).toBeCloseTo(expectedDistance, 1);
  });

  it('reframes through ResizeObserver on resize and keeps the figure uncropped in narrow portrait', () => {
    const result = runSoldierScript();
    expect(result.resizeObservers).toHaveLength(1);
    const observer = result.resizeObservers[0];
    expect(observer.observed).toEqual([result.canvas]);
    const camera = cameraOf(result);
    const landscapeDistance = Math.hypot(camera.position.values[0], camera.position.values[2]);
    result.window.innerWidth = 200;
    result.window.innerHeight = 800;
    observer.callback();
    expect(result.setSizeCalls.at(-1)).toEqual([200, 800, false]);
    expect(camera.aspect).toBe(0.25);
    const portraitDistance = Math.hypot(camera.position.values[0], camera.position.values[2]);
    expect(portraitDistance).toBeGreaterThan(landscapeDistance);
    expect(result.status.style.display).toBe('none');
  });

  it('falls back to a window resize listener when ResizeObserver is unavailable', () => {
    const result = runSoldierScript({ hasResizeObserver: false });
    expect(result.resizeObservers).toHaveLength(0);
    expect(result.windowResizeListeners).toHaveLength(1);
    const camera = cameraOf(result);
    const landscapeDistance = Math.hypot(camera.position.values[0], camera.position.values[2]);
    result.window.innerWidth = 200;
    result.window.innerHeight = 800;
    result.windowResizeListeners[0]();
    expect(result.setSizeCalls.at(-1)).toEqual([200, 800, false]);
    expect(camera.aspect).toBe(0.25);
    const portraitDistance = Math.hypot(camera.position.values[0], camera.position.values[2]);
    expect(portraitDistance).toBeGreaterThan(landscapeDistance);
    expect(result.status.style.display).toBe('none');
  });

  it('rotates only the figure at 18 degrees per second with the delta clamped to 0.1 seconds', () => {
    const result = runSoldierScript();
    const figure = namedNode(result, 'figure');
    const turntable = namedNode(result, 'turntable');
    const camera = cameraOf(result);
    const cameraBefore = [...camera.position.values];
    const animate = result.animationLoops[0].callback;
    animate(0);
    expect(figure.rotation.y).toBe(0);
    animate(100);
    expect(figure.rotation.y).toBeCloseTo(RADIANS_PER_SECOND * 0.1, 10);
    animate(5100);
    expect(figure.rotation.y).toBeCloseTo(RADIANS_PER_SECOND * 0.2, 10);
    expect(turntable.rotation.y).toBe(0);
    expect(camera.position.values).toEqual(cameraBefore);
    expect(result.status.style.display).toBe('none');
    expect(result.window.janusFirstFrameRendered).toBe(true);
    expect(result.timers).toHaveLength(1);
    expect(result.timers[0].document).toBeDefined();
  });

  it('creates no geometry, material, texture, or environment object while the turntable runs', () => {
    const result = runSoldierScript();
    const animate = result.animationLoops[0].callback;
    const counts = {
      geometries: result.bufferGeometries.length,
      materials: result.materials.length,
      textures: result.textures.length,
      environments: result.pmremGenerators.length,
      renders: result.renderCalls.length,
    };
    animate(0);
    animate(16);
    animate(32);
    expect(result.bufferGeometries).toHaveLength(counts.geometries);
    expect(result.materials).toHaveLength(counts.materials);
    expect(result.textures).toHaveLength(counts.textures);
    expect(result.pmremGenerators).toHaveLength(counts.environments);
    expect(result.renderCalls).toHaveLength(counts.renders + 3);
  });

  it('keeps the studio, measured framing, and turntable markers in the classic script', () => {
    for (const marker of [
      'setAnimationLoop',
      'THREE.Timer',
      'connect(document)',
      'Math.min(timer.getDelta(), 0.1)',
      'degToRad(18)',
      'ResizeObserver',
      'setSize(width, height, false)',
      'Box3',
      'PMREMGenerator',
      'RoomEnvironment',
      'scene.environment',
      'mapSize.set(2048, 2048)',
      'PCFSoftShadowMap',
      'ACESFilmicToneMapping',
      'Math.min(window.devicePixelRatio || 1, 2)',
      'powerPreference',
    ]) {
      expect(SOLDIER_JS).toContain(marker);
    }
  });
});
