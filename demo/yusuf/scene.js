import { Group, Scene, WebGLRenderer } from 'three';
import { createCameraRig } from './camera.js';
import { requestedYaw } from './capture.js';
import { CAMERA_VIEW_OFFSET } from './framing.js';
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
  const studio = createStudio(renderer, scene);

  let modelLoaded = false;
  let contextLost = false;
  let awaitingRunning = true;
  let motion = null;
  let cameraRig = null;
  let controls = null;

  function frame(time) {
    if (!modelLoaded || contextLost) return;
    if (motion !== null) motion.update(time);
    if (controls !== null) controls.update();
    if (cameraRig !== null) {
      cameraRig.applyHeadOverride();
      cameraRig.refreshTarget();
    }
    renderer.render(scene, cameraRig.camera);
    if (awaitingRunning) {
      awaitingRunning = false;
      status.showRunning();
    }
  }

  function startLoop() {
    if (modelLoaded && !contextLost) renderer.setAnimationLoop(frame);
  }

  function applyCapture(request) {
    const yaw = requestedYaw(request, CAMERA_VIEW_OFFSET);
    motion.setAngle(yaw - CAMERA_VIEW_OFFSET);
    motion.pause();
    motion.setAnimationPhase(request.time);
    motion.setCaptureSuppression(true);
    cameraRig.setArea(request.area ?? 'full');
    cameraRig.setHeadAngle(request.head);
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
    setModel(gltf, capture = null) {
      gltf.scene.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
      });
      const turntable = new Group();
      turntable.add(gltf.scene);
      scene.add(turntable);
      motion = createMotion({ model: gltf.scene, clips: gltf.animations ?? [], turntable });
      cameraRig = createCameraRig({
        model: gltf.scene,
        canvas,
        headBone: motion.getHeadBone(),
        onViewport: (width, height) => {
          renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
          renderer.setSize(width, height, false);
        },
      });
      if (capture !== null) applyCapture(capture);
      modelLoaded = true;
      startLoop();
      return motion;
    },
    getMotion() {
      return motion;
    },
    getCameraRig() {
      return cameraRig;
    },
    setControls(nextControls) {
      controls = nextControls;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      if (controls !== null) controls.dispose();
      controls = null;
      if (motion !== null) motion.dispose();
      if (cameraRig !== null) cameraRig.dispose();
      motion = null;
      cameraRig = null;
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
