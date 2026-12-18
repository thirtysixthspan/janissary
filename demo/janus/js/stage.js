import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// The dark museum studio: renderer, image-based fill, a warm key, cool rims on both sides
// of the turn, and a fixed circular floor with a soft contact shadow.

function radialTexture(stops, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, colour] of stops) gradient.addColorStop(offset, colour);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createFloor() {
  const floor = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 96),
    new THREE.MeshLambertMaterial({
      color: 0x2a_2a_2a,
      transparent: true,
      alphaMap: radialTexture([
        [0, '#ffffff'],
        [0.72, '#ffffff'],
        [1, '#000000'],
      ]),
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.receiveShadow = true;
  floor.add(disc);
  const contact = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 64),
    new THREE.MeshBasicMaterial({
      map: radialTexture([
        [0, 'rgba(0,0,0,0.62)'],
        [0.45, 'rgba(0,0,0,0.38)'],
        [1, 'rgba(0,0,0,0)'],
      ]),
      transparent: true,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.002;
  contact.scale.set(1, 0.78, 1);
  floor.add(contact);
  return floor;
}

function createLights() {
  const lights = new THREE.Group();
  const key = new THREE.DirectionalLight(0xff_ef_e0, 3.5);
  key.position.set(-1.6, 4.2, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -1.4;
  key.shadow.camera.right = 1.4;
  key.shadow.camera.top = 1.8;
  key.shadow.camera.bottom = -1.4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 12;
  key.shadow.radius = 6;
  key.shadow.blurSamples = 20;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  key.target.position.set(0, 1.1, 0);
  lights.add(key, key.target);
  const rimLeft = new THREE.DirectionalLight(0xc9_d8_f2, 2.4);
  rimLeft.position.set(-3.6, 2.6, -3);
  const rimRight = new THREE.DirectionalLight(0xc2_d2_ee, 2.1);
  rimRight.position.set(3.8, 2.4, -2.6);
  const fill = new THREE.DirectionalLight(0xdf_e5_f0, 0.7);
  fill.position.set(3.4, 1.4, 3);
  lights.add(rimLeft, rimRight, fill);
  for (const light of [rimLeft, rimRight, fill]) light.target.position.set(0, 1.1, 0);
  lights.add(rimLeft.target, rimRight.target, fill.target);
  return lights;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x00_00_00, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.38;
  room.dispose();
  pmrem.dispose();
  scene.add(createLights(), createFloor());
  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 60);
  return { renderer, scene, camera };
}
