import * as THREE from 'three';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

function contactShadowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
  gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0.3)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addLights(scene) {
  const hemi = new THREE.HemisphereLight(0x46_50_6a, 0x14_10_0c, 1.7);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xff_d8_b0, 4.4);
  key.position.set(-2.2, 3.4, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -3;
  key.shadow.camera.right = 3;
  key.shadow.camera.top = 3.5;
  key.shadow.camera.bottom = -1;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 12;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9f_c0_ff, 3.2);
  rim.position.set(2.8, 2.4, -2.4);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xd6_dc_ff, 1.3);
  fill.position.set(2.6, 1.4, 3.2);
  scene.add(fill);
}

function addFloor(scene) {
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(2.8, 96),
    new THREE.MeshStandardMaterial({ color: 0x12_12_14, roughness: 0.92, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.02, 96),
    new THREE.MeshStandardMaterial({ color: 0x1a_1a_1e, roughness: 0.8, metalness: 0.1 }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.002;
  disc.receiveShadow = true;
  scene.add(disc);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.02, 1.045, 96),
    new THREE.MeshStandardMaterial({ color: 0x33_33_3a, roughness: 0.55, metalness: 0.3 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.003;
  scene.add(ring);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.004;
  scene.add(blob);
}

export function buildStage() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  addLights(scene);
  addFloor(scene);
  return { scene, camera };
}
