import { Group, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { createMotion } from './motion.js';
import { createStudio } from './studio.js';

export function createScene({ canvas, status }) {
  if (!supportsWebgl2()) {
    status.showWebglUnavailable();
    return null;
  }

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    status.showWebglUnavailable();
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 1.25, 5.5);
  camera.lookAt(0, 1.05, 0);

  const studio = createStudio(renderer, scene);

  let modelLoaded = false;
  let contextLost = false;
  let awaitingRunning = true;
  let motion = null;

  function frame(time) {
    if (!modelLoaded || contextLost) return;
    if (motion !== null) motion.update(time);
    renderer.render(scene, camera);
    if (awaitingRunning) {
      awaitingRunning = false;
      status.showRunning();
    }
  }

  function startLoop() {
    if (modelLoaded && !contextLost) renderer.setAnimationLoop(frame);
  }

  canvas.addEventListener('webglcontextlost', (contextEvent) => {
    contextEvent.preventDefault();
    contextLost = true;
    awaitingRunning = true;
    if (motion !== null) motion.suspendClock();
    renderer.setAnimationLoop(null);
    status.showContextLost();
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    studio.refreshEnvironment();
    startLoop();
  });

  return {
    setModel(gltf) {
      gltf.scene.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
      });
      const turntable = new Group();
      turntable.add(gltf.scene);
      scene.add(turntable);
      motion = createMotion({ model: gltf.scene, clips: gltf.animations ?? [], turntable });
      modelLoaded = true;
      startLoop();
      return motion;
    },
    getMotion() {
      return motion;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      if (motion !== null) motion.dispose();
      motion = null;
      modelLoaded = false;
      studio.dispose();
      renderer.dispose();
    },
  };
}

function supportsWebgl2() {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (gl === null) return false;
  const extension = gl.getExtension('WEBGL_lose_context');
  if (extension !== null) extension.loseContext();
  return true;
}
