import {
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FLOOR_RADIUS = 1.25;
const FLOOR_HEIGHT = 0.04;
const FLOOR_TOP = 0;
const SHADOW_SIZE = 2048;

export function createStudio(renderer, scene) {
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 0.97;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0x00_00_00, 0);
  scene.background = null;

  let environment = createEnvironment(renderer, scene);
  const floor = createFloor();
  const contactShadow = createContactShadow();
  const lights = createLights();
  scene.add(floor, contactShadow, ...lights);

  function refreshEnvironment() {
    scene.environment = null;
    environment.dispose();
    environment = createEnvironment(renderer, scene);
  }

  function dispose() {
    scene.remove(floor, contactShadow, ...lights);
    floor.geometry.dispose();
    floor.material.dispose();
    contactShadow.geometry.dispose();
    contactShadow.material.map.dispose();
    contactShadow.material.dispose();
    for (const light of lights) {
      if (light.shadow) light.shadow.dispose();
    }
    scene.environment = null;
    environment.dispose();
  }

  return { refreshEnvironment, dispose };
}

function createEnvironment(renderer, scene) {
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = target.texture;
  scene.environmentIntensity = 0.3;
  return target;
}

function createFloor() {
  const geometry = new CylinderGeometry(FLOOR_RADIUS, FLOOR_RADIUS, FLOOR_HEIGHT, 96);
  const material = new MeshPhysicalMaterial({
    color: 0x2d_2b_29,
    roughness: 0.9,
    metalness: 0,
    specularIntensity: 0.3,
    envMapIntensity: 0.28,
  });
  const floor = new Mesh(geometry, material);
  floor.position.y = FLOOR_TOP - FLOOR_HEIGHT / 2;
  floor.receiveShadow = true;
  return floor;
}

function createContactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  gradient.addColorStop(0.42, 'rgba(0, 0, 0, 0.44)');
  gradient.addColorStop(0.72, 'rgba(0, 0, 0, 0.16)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const texture = new CanvasTexture(canvas);
  const geometry = new PlaneGeometry(1.08, 0.68);
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new Mesh(geometry, material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, FLOOR_TOP + 0.003, 0.075);
  shadow.renderOrder = 1;
  return shadow;
}

function createLights() {
  const key = new DirectionalLight(0xff_e5_cc, 3);
  key.position.set(2.4, 4.2, 4.8);
  key.target.position.set(0, 1.15, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  key.shadow.camera.left = -2.4;
  key.shadow.camera.right = 2.4;
  key.shadow.camera.top = 2.4;
  key.shadow.camera.bottom = -2.4;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 16;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;

  const fill = new DirectionalLight(0xcb_dc_ff, 0.72);
  fill.position.set(-3.4, 2.4, 3.8);
  fill.target.position.set(0, 1.05, 0);

  const rimLeft = new DirectionalLight(0xd0_e0_ff, 3.4);
  rimLeft.position.set(-3.6, 3, -2.4);
  rimLeft.target.position.set(0, 1.35, 0);

  const rimRight = new DirectionalLight(0xcb_dc_ff, 3.2);
  rimRight.position.set(3.6, 2.8, -2.4);
  rimRight.target.position.set(0, 1.25, 0);

  return [key, key.target, fill, fill.target, rimLeft, rimLeft.target, rimRight, rimRight.target];
}
