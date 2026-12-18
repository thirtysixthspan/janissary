import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { createBanner } from './banner.js';
import { prepareMaterials } from './materials.js';

const MODEL_URL = new URL('../yusuf.glb', import.meta.url).href;
const DRACO_PATH = new URL('../vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href;

async function loadModel() {
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_PATH);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  try {
    return await loader.loadAsync(MODEL_URL);
  } finally {
    draco.dispose();
  }
}

function horizontalReach(object) {
  const point = new THREE.Vector3();
  let reach = 0;
  object.updateWorldMatrix(true, true);
  object.traverse((child) => {
    if (!child.isMesh || child.name === 'Banner') return;
    const position = child.geometry.attributes.position;
    for (let index = 0; index < position.count; index += 7) {
      point.fromBufferAttribute(position, index).applyMatrix4(child.matrixWorld);
      reach = Math.max(reach, Math.hypot(point.x, point.z));
    }
  });
  return reach;
}

// Loads Yusuf, wraps him in a turntable, and returns an update(time) that poses the idle
// clip and the banner for a time within the 20-second cycle.
export async function loadFigure(stage) {
  const gltf = await loadModel();
  const model = gltf.scene;
  prepareMaterials(model, stage.renderer);
  const turntable = new THREE.Group();
  turntable.add(model);
  stage.scene.add(turntable);
  const mixer = new THREE.AnimationMixer(model);
  const clip = gltf.animations.find((candidate) => candidate.name === 'Idle') ?? gltf.animations[0];
  if (clip) mixer.clipAction(clip).play();
  const banner = createBanner(model.getObjectByName('Banner'));
  mixer.setTime(0);
  banner.update(0);
  const box = new THREE.Box3().setFromObject(model);
  const bounds = {
    radius: Math.max(horizontalReach(model), banner.reach()) + 0.03,
    top: box.max.y + 0.02,
    bottom: -0.04,
  };
  return {
    turntable,
    bounds,
    update(time) {
      mixer.setTime(time);
      banner.update(time);
    },
  };
}
