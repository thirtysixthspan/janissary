import { AnimationMixer, LoopRepeat, Timer } from 'three';

const TURN_RATE = 18;
const PERIOD = 20;
const RESUME_DELAY = 3;
const RESUME_RAMP = 1.5;

function normalizeDegrees(degrees) {
  return ((degrees % 360) + 360) % 360;
}

function rampIntegral(seconds) {
  const u = Math.min(1, Math.max(0, seconds / RESUME_RAMP));
  return TURN_RATE * RESUME_RAMP * (u ** 3 - u ** 4 / 2);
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
  let takeover = false;
  let gateHeld = false;
  let resumeDelay = 0;
  let rampTime = RESUME_RAMP;

  function applyAngle() {
    turntable.rotation.y = (angle * Math.PI) / 180;
  }

  function applyAnimation() {
    const current = phaseOverride ?? ((elapsed % PERIOD) + PERIOD) % PERIOD;
    phase = current;
    mixer.setTime(current);
  }

  function advanceAuto(delta) {
    if (takeover || gateHeld) return 0;
    let remaining = delta;
    if (resumeDelay > 0) {
      const waited = Math.min(resumeDelay, remaining);
      resumeDelay -= waited;
      remaining -= waited;
      if (remaining <= 0) return 0;
    }
    let advance = 0;
    if (rampTime < RESUME_RAMP) {
      const before = rampTime;
      const ramped = Math.min(RESUME_RAMP - rampTime, remaining);
      rampTime += ramped;
      remaining -= ramped;
      advance += rampIntegral(rampTime) - rampIntegral(before);
    }
    if (remaining > 0) advance += remaining * TURN_RATE;
    return advance;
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
          const advance = advanceAuto(delta);
          if (advance > 0) {
            angle = normalizeDegrees(angle + advance);
            applyAngle();
          }
        }
      }
    }
    applyAnimation();
  }

  function beginTakeover() {
    takeover = true;
    resumeDelay = 0;
    rampTime = 0;
  }

  function endTakeover() {
    if (!takeover) return;
    takeover = false;
    if (gateHeld) {
      resumeDelay = 0;
      rampTime = 0;
      return;
    }
    resumeDelay = RESUME_DELAY;
    rampTime = 0;
  }

  function turnBy(degrees) {
    if (!Number.isFinite(degrees) || degrees === 0) return angle;
    angle = normalizeDegrees(angle + degrees);
    applyAngle();
    return angle;
  }

  function setGateHeld(held) {
    const next = Boolean(held);
    if (next === gateHeld) return;
    gateHeld = next;
    resumeDelay = 0;
    rampTime = 0;
    if (!gateHeld && !takeover) resumeDelay = RESUME_DELAY;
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
    beginTakeover,
    endTakeover,
    turnBy,
    setGateHeld,
    dispose,
  };
}
