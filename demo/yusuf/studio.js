import {
  CylinderGeometry, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, ShaderMaterial, Vector3,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function addLight(scene, color, intensity, position) {
  const light = new DirectionalLight(color, intensity);
  light.position.set(...position);
  light.target.position.set(0, 1.15, 0);
  scene.add(light, light.target);
  return light;
}

export function buildStudio(scene, renderer) {
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.05).texture;
  scene.environmentIntensity = 0.38;
  pmrem.dispose();
  room.dispose();
  scene.add(new HemisphereLight(0xdd_e7_ff, 0x62_50_43, 0.52));
  const key = addLight(scene, 0xff_ea_d0, 2.55, [-3.4, 5.3, 4.7]);
  addLight(scene, 0xad_bf_ff, 0.95, [4, 2.7, 2.9]);
  addLight(scene, 0xb3_ca_ff, 2, [1.1, 4.2, -3.9]);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -2, right: 2, top: 2.3, bottom: -2.3, near: 0.1, far: 11,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.013;
  key.shadow.radius = 3;
  key.shadow.intensity = 0.48;

  const floor = new Mesh(
    new CylinderGeometry(1.42, 1.43, 0.036, 128),
    new MeshStandardMaterial({ color: 0x19_18_18, roughness: 0.91, metalness: 0.025 }),
  );
  floor.position.y = -0.018;
  floor.receiveShadow = true;
  scene.add(floor);
}

export function addContactShadows(turntable) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 footprint;
      void main() {
        footprint = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 footprint;
      void main() {
        float opacity = 0.61 * pow(1.0 - smoothstep(0.03, 1.0, length(footprint)), 1.7);
        gl_FragColor = vec4(0.0, 0.0, 0.0, opacity);
      }
    `,
  });
  for (const [x, z, width, depth] of [
    [-0.207, 0.077, 0.52, 0.65],
    [0.207, 0.077, 0.52, 0.65],
    [-0.39, 0.435, 0.15, 0.15],
  ]) {
    const shadow = new Mesh(new PlaneGeometry(width, depth), material);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x, 0.002, z);
    turntable.add(shadow);
  }
}

export class StudioCamera {
  camera = new PerspectiveCamera(32, 1, 0.03, 120);
  aspect = 1;

  constructor({ rings, top }) {
    this.rings = rings;
    this.top = top;
  }

  fit(tilt) {
    const target = new Vector3(0, this.top * 0.49, 0);
    const tangent = Math.tan(this.camera.fov * Math.PI / 360);
    const sin = Math.sin(tilt);
    const cos = Math.cos(tilt);
    const vertical = tangent * 0.85;
    const horizontal = tangent * this.aspect * 0.9;
    const distance = Math.max(...this.rings.map(({ height, radius }) => {
      const y = height - target.y;
      return Math.max(
        y * sin + radius * Math.hypot(cos, 1 / horizontal),
        y * (sin + cos / vertical) + radius * Math.abs(cos - sin / vertical),
        y * (sin - cos / vertical) + radius * Math.abs(cos + sin / vertical),
      );
    }));
    const eyeHeight = Math.max(0.48, target.y + distance * sin);
    this.place(target, eyeHeight, distance * cos);
  }

  inspect(target, distance) {
    this.place(target, target.y + 0.08, target.z + distance);
  }

  place(target, eyeHeight, eyeDepth) {
    this.camera.aspect = this.aspect;
    this.camera.position.set(target.x, eyeHeight, eyeDepth);
    this.camera.lookAt(target);
    this.camera.updateProjectionMatrix();
  }
}
