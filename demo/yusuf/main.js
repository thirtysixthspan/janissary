import { parseCapture } from './capture.js';
import { createControls } from './controls.js';
import { createScene } from './scene.js';
import { createStatusController } from './status.js';
import { loadModel } from './viewer.js';

function showLoadFailure() {
  const slot = document.querySelector('#status');
  if (slot === null) return;
  createStatusController(slot).showLoadFailure();
}

try {
  const slot = document.querySelector('#status');
  const canvas = document.querySelector('#scene');
  if (slot === null || canvas === null) throw new Error('Viewer markup is incomplete');
  const status = createStatusController(slot);
  dispatchEvent(new Event('janissary-demo-booted'));
  const capture = parseCapture(location.search);
  const scene = createScene({ canvas, status });
  if (scene !== null) {
    const gltf = await loadModel();
    const motion = scene.setModel(gltf, capture);
    const controls = createControls({
      canvas,
      status,
      motion,
      cameraRig: scene.getCameraRig(),
    });
    scene.setControls(controls);
  }
} catch {
  showLoadFailure();
}
