import {
  AmbientLight, AnimationMixer, Group, NeutralToneMapping, PCFShadowMap,
  Scene, Timer, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { addContactShadows, buildStudio, StudioCamera } from './studio.js';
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
  const angle = Number(values.get('angle'));
  const time = Number(values.get('time'));
  if (!Number.isFinite(angle) || !Number.isFinite(time) || time < 0 || time > period) return null;
  const area = values.get('area') ?? 'full';
  if (!['full', 'face', 'hands', 'banner'].includes(area)) return null;
  return { angle: angle * Math.PI / 180, time, area, head: Number(values.get('head') ?? 0) };
}

function inspectPose(inspection, pose, group, figure, camera) {
  group.rotation.y = inspection.angle;
  pose(inspection.time);
  const head = figure.getObjectByName('Head');
  if (head && Number.isFinite(inspection.head)) head.rotateY(inspection.head * Math.PI / 180);
  group.updateMatrixWorld(true);
  const node = {
    face: 'FaceFocus',
    hands: 'HandsFocus',
    banner: 'BannerFocus',
  }[inspection.area];
  if (node) {
    const target = figure.getObjectByName(node)?.getWorldPosition(new Vector3());
    if (target) camera.inspect(target, inspection.area === 'banner' ? 2 : 1.1);
  } else {
    camera.fit(0.03);
  }
}

export async function start(status) {
  const canvas = document.querySelector('canvas');
  let renderer;
  try {
    renderer = createRenderer(canvas);
  } catch {
    status.textContent = 'This demo requires WebGL, which is unavailable in this browser.';
    status.hidden = false;
    return;
  }

  let asset;
  try {
    asset = await new GLTFLoader().loadAsync('./yusuf.glb');
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  const scene = new Scene();
  buildStudio(scene, renderer);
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
  let tilt = 0.09;
  let width = 0;
  let height = 0;
  let pixelRatio = 0;
  const controls = connectControls(canvas, (azimuth, elevation) => {
    if (inspection) return;
    rotation += azimuth;
    tilt = Math.max(-0.16, Math.min(40 * Math.PI / 180, tilt + elevation));
    lastInput = elapsed;
  });

  renderer.setAnimationLoop(timestamp => {
    timer.update(timestamp);
    const dt = Math.min(0.05, timer.getDelta());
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
      inspectPose(inspection, pose, group, figure, view);
    } else {
      const ramp = Math.max(0, Math.min(1, (elapsed - lastInput - 3) / 0.85));
      rotation = (rotation + dt * turnRate * ramp * ramp * (3 - 2 * ramp)) % (2 * Math.PI);
      group.rotation.y = rotation;
      pose(elapsed);
      view.fit(tilt);
    }

    renderer.render(scene, view.camera);
    if (!status.hidden) {
      status.hidden = true;
      canvas.dataset.ready = '';
    }
  });
}
