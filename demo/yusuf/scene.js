import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';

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

  const ambient = new HemisphereLight('#ffffff', '#333333', 2);
  const key = new DirectionalLight('#ffffff', 2.5);
  key.position.set(2, 4, 3);
  scene.add(ambient, key);

  let modelLoaded = false;
  let contextLost = false;
  let awaitingRunning = true;

  function frame() {
    if (!modelLoaded || contextLost) return;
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
    renderer.setAnimationLoop(null);
    status.showContextLost();
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    startLoop();
  });

  return {
    setModel(model) {
      scene.add(model);
      modelLoaded = true;
      startLoop();
    },
    dispose() {
      renderer.setAnimationLoop(null);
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
