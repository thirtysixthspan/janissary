import * as THREE from 'three';
import { ForegroundClock } from './foreground-clock.js';
import { Framing } from './framing.js';
import { ViewInput } from './input.js';
import { readInspection } from './inspection.js';
import { loadFigure } from './model.js';
import { buildStage, createRenderer } from './scene.js';
import { hideStatus, showLoading, showLoadFailure, showWebglFailure } from './status.js';
import { Turntable } from './turntable.js';
import { Tilt } from './tilt.js';

const START_ANGLE = 0.42;

export async function start() {
  const canvas = document.querySelector('#viewer');
  showLoading();
  let renderer;
  try {
    renderer = createRenderer(canvas);
  } catch {
    showWebglFailure();
    return;
  }
  const { scene, camera } = buildStage();
  let ready = false;
  let failed = false;
  let pendingRestore = false;
  let input = null;
  const isEnabled = () => ready && !failed;

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    failed = true;
    showWebglFailure();
    if (input) {
      input.cancel();
    }
  });
  canvas.addEventListener('webglcontextrestored', () => {
    pendingRestore = true;
  });

  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;

  let figure;
  try {
    figure = await loadFigure(scene);
  } catch {
    showLoadFailure();
    return;
  }

  const rig = new THREE.Group();
  rig.add(figure.model);
  scene.add(rig);
  rig.updateWorldMatrix(true, true);

  const mixer = new THREE.AnimationMixer(figure.model);
  const clip = figure.animations.find((animation) => /idle/i.test(animation.name)) ?? figure.animations[0];
  const action = clip ? mixer.clipAction(clip) : null;
  if (action) {
    action.play();
  }

  const turntable = new Turntable(START_ANGLE);
  const tilt = new Tilt();
  const framing = new Framing(camera, new THREE.Box3().setFromObject(rig));
  const inspection = readInspection(location.search);
  if (inspection) {
    turntable.angle = inspection.az;
    tilt.elevation = inspection.tilt;
    tilt.userAdjusted = true;
    framing.focus(inspection.close);
    if (action) {
      mixer.setTime(inspection.time);
      action.paused = true;
    }
  }

  input = new ViewInput({ canvas, turntable, tilt, isEnabled });

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    framing.apply(tilt, camera.aspect);
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(document.documentElement);
  resize();

  const clock = new ForegroundClock();
  function frame(now) {
    const dt = clock.tick(now);
    turntable.update(dt, now / 1000);
    input.update(dt);
    rig.rotation.y = turntable.angle;
    mixer.update(dt);
    framing.apply(tilt, camera.aspect);
    try {
      renderer.render(scene, camera);
    } catch {
      if (!ready) {
        failed = true;
        showWebglFailure();
      }
      return;
    }
    if (renderer.getContext().isContextLost()) {
      return;
    }
    if (pendingRestore) {
      pendingRestore = false;
      failed = false;
    }
    if (!failed) {
      ready = true;
      hideStatus();
    }
  }

  renderer.setAnimationLoop(frame);
}
