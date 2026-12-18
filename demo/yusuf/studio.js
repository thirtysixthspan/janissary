import {
  CylinderGeometry, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, ShaderMaterial, Vector3,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const floorRadius = 1.43;
const floorThickness = 0.036;

function addLight(scene, color, intensity, position) {
  const light = new DirectionalLight(color, intensity);
  light.position.set(...position);
  light.target.position.set(0, 1.15, 0);
  scene.add(light, light.target);
  return light;
}

export function lightEnvironment(scene, renderer) {
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.05);
  scene.environment = target.texture;
  scene.environmentIntensity = 0.38;
  pmrem.dispose();
  room.dispose();
  return target;
}

export function buildStudio(scene) {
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
    new CylinderGeometry(1.42, floorRadius, floorThickness, 128),
    new MeshStandardMaterial({ color: 0x19_18_18, roughness: 0.91, metalness: 0.025 }),
  );
  floor.position.y = -floorThickness / 2;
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
  camera = new PerspectiveCamera(32);
  aspect = 1;

  constructor({ rings, top }) {
    this.rings = rings;
    this.clipRings = [
      ...rings,
      { height: 0, radius: floorRadius },
      { height: -floorThickness, radius: floorRadius },
    ];
    this.top = top;
  }

  fit(tilt) {
    const target = new Vector3(0, this.top * 0.49, 0);
    const tangent = Math.tan(this.camera.fov * Math.PI / 360);
    const sin = Math.sin(tilt);
    const cos = Math.cos(tilt);
    const vertical = tangent * 0.85;

    const distance = Math.max(...this.rings.map(({ height, radius }) => {
      const y = height - target.y;
      return Math.max(
        y * (sin + cos / vertical) + radius * Math.abs(cos - sin / vertical),
        y * (sin - cos / vertical) + radius * Math.abs(cos + sin / vertical),
      );
    }));
    const eyeHeight = Math.max(0.48, target.y + distance * sin);
    const eyeDepth = distance * cos;
    const actualDistance = Math.hypot(eyeDepth, eyeHeight - target.y);
    const axisY = (eyeHeight - target.y) / actualDistance;
    const axisZ = eyeDepth / actualDistance;
    this.camera.zoom = Math.min(1, ...this.rings.map(({ height, radius }) => {
      const center = actualDistance - (height - target.y) * axisY;
      return 0.9 * tangent * this.aspect * Math.sqrt((center / radius) ** 2 - axisZ ** 2);
    }));
    this.place(target, eyeHeight, eyeDepth);
  }

  inspect(target, distance) {
    this.camera.zoom = 1;
    this.place(target, target.y + 0.08, target.z + distance);
  }

  place(target, eyeHeight, eyeDepth) {
    this.camera.aspect = this.aspect;
    this.camera.position.set(target.x, eyeHeight, eyeDepth);
    this.camera.lookAt(target);

    const axis = new Vector3(0, eyeHeight - target.y, eyeDepth - target.z).normalize();
    let nearest = Infinity;
    let farthest = -Infinity;
    for (const { height, radius } of this.clipRings) {
      const centerDepth = (eyeHeight - height) * axis.y + eyeDepth * axis.z;
      const depthRadius = radius * Math.abs(axis.z);
      nearest = Math.min(nearest, centerDepth - depthRadius);
      farthest = Math.max(farthest, centerDepth + depthRadius);
    }
    const depthMargin = 0.1;
    this.camera.near = Math.max(0.03, nearest - depthMargin);
    this.camera.far = farthest + depthMargin;
    this.camera.updateProjectionMatrix();
  }
}
