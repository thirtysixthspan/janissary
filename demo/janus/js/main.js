import * as THREE from 'three';

import { readAuthoring } from './authoring.js';
import { createControls } from './controls.js';
import { loadFigure } from './figure.js';
import { createFraming } from './framing.js';
import { createStage } from './stage.js';

const PERIOD = 20;
const TURN_RATE = (Math.PI * 2) / PERIOD;
const MAX_STEP = 0.1;

function viewportAspect(canvas) {
  return canvas.clientWidth / Math.max(canvas.clientHeight, 1);
}

export async function start({ canvas, onReady, onWebGLFailure, onLoadFailure }) {
  let stage;
  try {
    stage = createStage(canvas);
  } catch {
    onWebGLFailure();
    return;
  }
  let figure;
  try {
    figure = await loadFigure(stage);
  } catch {
    stage.renderer.dispose();
    onLoadFailure();
    return;
  }
  const authoring = readAuthoring(location.search);
  const framing = createFraming(stage.camera, figure.bounds);
  const controls = createControls(canvas);
  const timer = new THREE.Timer();
  timer.connect(document);
  let elapsed = authoring.time ?? 0;
  let yaw = authoring.yaw ?? 0;
  let tilt = framing.clampTilt(authoring.tilt ?? 0);
  let ready = false;

  // The canvas fills the viewport, so its size tracks the window.
  new ResizeObserver(() => {
    stage.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    framing.apply(viewportAspect(canvas), tilt);
    tilt = framing.clampTilt(tilt);
  }).observe(canvas);

  stage.renderer.setAnimationLoop((timestamp) => {
    timer.update(timestamp);
    const dt = Math.min(timer.getDelta(), MAX_STEP);
    const input = controls.update(dt);
    if (authoring.time === null) elapsed = (elapsed + dt) % PERIOD;
    if (authoring.yaw === null) yaw += input.turn + input.pace * TURN_RATE * dt;
    if (input.tilt !== 0) tilt = framing.clampTilt(tilt + input.tilt);
    figure.turntable.rotation.y = yaw % (Math.PI * 2);
    figure.update(elapsed);
    framing.apply(viewportAspect(canvas), tilt);
    if (authoring.zoom) framing.closeUp(authoring.zoom, authoring.focus);
    stage.renderer.render(stage.scene, stage.camera);
    if (!ready) {
      ready = true;
      controls.enable();
      onReady();
    }
  });
}
