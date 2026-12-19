import { AnimationMixer, LoopRepeat, Timer } from 'three';

const TURN_RATE = 18;
const PERIOD = 20;

function normalizeDegrees(degrees) {
  return ((degrees % 360) + 360) % 360;
}

export function createMotion({ model, clips, turntable }) {
  const timer = new Timer();
  timer.connect(document);
  const mixer = new AnimationMixer(model);
  for (const clip of clips) {
    const action = mixer.clipAction(clip);
    action.setLoop(LoopRepeat, Infinity);
    action.play();
  }
  const headBone = model.getObjectByName('head') ?? null;
  let started = false;
  let clockSuspended = false;
  let elapsed = 0;
  let angle = 0;
  let paused = false;
  let phase = 0;
  let phaseOverride = null;
  let captureSuppressed = false;

  function applyAngle() {
    turntable.rotation.y = (angle * Math.PI) / 180;
  }

  function applyAnimation() {
    const current = phaseOverride ?? ((elapsed % PERIOD) + PERIOD) % PERIOD;
    phase = current;
    mixer.setTime(current);
  }

  function update(timestamp) {
    if (!started) {
      timer.update(timestamp);
      started = true;
      applyAngle();
      applyAnimation();
      return;
    }
    timer.update(timestamp);
    if (clockSuspended) {
      clockSuspended = false;
    } else {
      const delta = timer.getDelta();
      if (delta > 0) {
        elapsed += delta;
        if (!paused && !captureSuppressed) {
          angle = normalizeDegrees(angle + delta * TURN_RATE);
          applyAngle();
        }
      }
    }
    applyAnimation();
  }

  function suspendClock() {
    clockSuspended = true;
  }

  function pause() {
    paused = true;
  }

  function resume() {
    paused = false;
  }

  function isPaused() {
    return paused;
  }

  function setAngle(degrees) {
    if (!Number.isFinite(degrees)) return angle;
    angle = normalizeDegrees(degrees);
    applyAngle();
    return angle;
  }

  function getAngle() {
    return angle;
  }

  function setAnimationPhase(seconds) {
    if (!Number.isFinite(seconds)) return phase;
    phaseOverride = ((seconds % PERIOD) + PERIOD) % PERIOD;
    applyAnimation();
    return phaseOverride;
  }

  function getAnimationPhase() {
    return phase;
  }

  function getElapsed() {
    return elapsed;
  }

  function getHeadBone() {
    return headBone;
  }

  function setCaptureSuppression(enabled) {
    captureSuppressed = Boolean(enabled);
  }

  function dispose() {
    timer.dispose();
    mixer.stopAllAction();
  }

  return {
    update,
    suspendClock,
    pause,
    resume,
    isPaused,
    setAngle,
    getAngle,
    setAnimationPhase,
    getAnimationPhase,
    getElapsed,
    getHeadBone,
    setCaptureSuppression,
    dispose,
  };
}
