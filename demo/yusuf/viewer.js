import {
  AmbientLight, AnimationMixer, Group, NeutralToneMapping, PCFShadowMap,
  Scene, Timer, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { addContactShadows, buildStudio, lightEnvironment, StudioCamera } from './studio.js';
import { connectControls } from './view-controls.js';

const period = 20;
const turnRate = 2 * Math.PI / period;

function createRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

function findBounds(figure) {
  const layers = new Map();
  const point = new Vector3();
  const step = 0.2;
  let top = 0;
  figure.updateWorldMatrix(true, true);
  figure.traverse(object => {
    if (!object.isMesh) return;
    const positions = object.geometry.getAttribute('position');
    for (let index = 0; index < positions.count; index++) {
      point.fromBufferAttribute(positions, index).applyMatrix4(object.matrixWorld);
      const layer = Math.floor(point.y / step);
      const radius = Math.hypot(point.x, point.z) + 0.095;
      layers.set(layer, Math.max(layers.get(layer) ?? 0, radius));
      top = Math.max(top, point.y);
    }
  });
  return {
    top,
    rings: [...layers].flatMap(([index, radius]) => [
      { height: index * step - 0.035, radius },
      { height: (index + 1) * step + 0.035, radius },
    ]),
  };
}

function inspectionView() {
  const values = new URLSearchParams(location.search);
  if (values.get('view') !== 'inspect') return null;
  const number = key => {
    const raw = values.get(key);
    if (raw === null) return 0;
    return raw.trim() ? Number(raw) : NaN;
  };
  const angle = number('angle');
  const head = number('head');
  const time = number('time');
  if ([angle, head, time].some(value => !Number.isFinite(value)) || time < 0 || time > period) return null;
  const area = values.get('area') ?? 'full';
  if (!['full', 'face', 'hands', 'banner'].includes(area)) return null;
  return { angle: (angle % 360) * Math.PI / 180, time, area, head: (head % 360) * Math.PI / 180 };
}

function inspectPose(inspection, pose, group, figure) {
  group.rotation.y = inspection.angle;
  pose(inspection.time);
  const head = figure.getObjectByName('Head');
  if (head) head.rotateY(inspection.head);
  group.updateMatrixWorld(true);
  const node = {
    face: 'FaceFocus',
    hands: 'HandsFocus',
    banner: 'BannerFocus',
  }[inspection.area];
  return node && figure.getObjectByName(node)?.getWorldPosition(new Vector3());
}

export async function start(status) {
  const canvas = document.querySelector('canvas');
  let controls;
  let environment;
  const unavailable = () => {
    status.textContent = 'This demo requires WebGL, which is unavailable in this browser.';
    status.hidden = false;
    delete canvas.dataset.ready;
    controls?.reset();
  };
  let renderer;
  try {
    renderer = createRenderer(canvas);
  } catch {
    unavailable();
    return;
  }

  canvas.addEventListener('webglcontextlost', unavailable);
  canvas.addEventListener('webglcontextrestored', () => {
    environment?.dispose();
    environment = undefined;
  });
  let asset;
  try {
    asset = await new GLTFLoader().loadAsync('./yusuf.glb');
    const textures = await asset.parser.getDependencies('texture');
    if (textures.some(texture => !texture)) throw new Error('Embedded texture failed to load');
  } catch (error) {
    canvas.removeEventListener('webglcontextlost', unavailable);
    renderer.dispose();
    throw error;
  }

  const scene = new Scene();
  buildStudio(scene);
  scene.add(new AmbientLight(0xff_ed_db, 0.23));
  const group = new Group();
  const figure = asset.scene;
  group.add(figure);
  scene.add(group);
  figure.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    for (const material of [object.material].flat()) {
      if (material.map) material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    }
  });

  const mixer = new AnimationMixer(figure);
  for (const clip of asset.animations) mixer.clipAction(clip).play();
  const pose = time => mixer.setTime(time % period);
  const bounds = findBounds(figure);
  addContactShadows(group);
  const view = new StudioCamera(bounds);
  const inspection = inspectionView();
  const timer = new Timer();
  timer.connect(document);
  let elapsed = 0;
  let lastInput = -5;
  let rotation = -0.28;
  let tilt = 0;
  let width = 0;
  let height = 0;
  let pixelRatio = 0;
  const focus = inspection && inspectPose(inspection, pose, group, figure);
  controls = connectControls(canvas, (azimuth, elevation) => {
    if (inspection) return;
    rotation += azimuth;
    tilt = Math.max(-0.16, Math.min(40 * Math.PI / 180, tilt + elevation));
    lastInput = elapsed;
  });

  renderer.setAnimationLoop(timestamp => {
    timer.update(timestamp);
    if (renderer.getContext().isContextLost()) {
      unavailable();
      return;
    }
    environment ??= lightEnvironment(scene, renderer);
    const dt = 'ready' in canvas.dataset ? Math.max(0, timer.getDelta()) : 0;
    elapsed += dt;
    controls.step(dt);
    const canvasWidth = Math.max(1, canvas.clientWidth);
    const canvasHeight = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (width !== canvasWidth || height !== canvasHeight || pixelRatio !== ratio) {
      width = canvasWidth;
      height = canvasHeight;
      pixelRatio = ratio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      view.aspect = width / height;
    }

    if (inspection) {
      if (focus) view.inspect(focus, inspection.area === 'banner' ? 2 : 1.1);
      else view.fit(0);
    } else {
      const ramp = Math.max(0, Math.min(1, (elapsed - lastInput - 3) / 0.85));
      rotation = (rotation + dt * turnRate * ramp * ramp * (3 - 2 * ramp)) % (2 * Math.PI);
      group.rotation.y = rotation;
      pose(elapsed);
      view.fit(tilt);
    }

    renderer.render(scene, view.camera);
    if (renderer.getContext().isContextLost()) unavailable();
    else if (!status.hidden) {
      status.hidden = true;
      canvas.dataset.ready = '';
    }
  });
}
