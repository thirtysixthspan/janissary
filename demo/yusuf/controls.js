const TURN_PER_PIXEL = 0.5;
const TILT_PER_PIXEL = 0.2;
const TURN_RATE = 90;
const TILT_RATE = 45;
const TURN_MINIMUM = 4;
const TILT_MINIMUM = 2;
const GRABBING_CLASS = 'is-dragging';
const ARROWS = new Map([
  ['ArrowLeft', { axis: 'turn', sign: -1, rate: TURN_RATE, minimum: TURN_MINIMUM }],
  ['ArrowRight', { axis: 'turn', sign: 1, rate: TURN_RATE, minimum: TURN_MINIMUM }],
  ['ArrowUp', { axis: 'tilt', sign: 1, rate: TILT_RATE, minimum: TILT_MINIMUM }],
  ['ArrowDown', { axis: 'tilt', sign: -1, rate: TILT_RATE, minimum: TILT_MINIMUM }],
]);

export function createControls({ canvas, status, motion, cameraRig }) {
  let drag = null;
  let windowPointerListening = false;
  const held = new Map();
  let inputActive = false;
  let gateHeld = false;

  function applyPressDelta(config, delta) {
    if (delta === 0) return;
    if (config.axis === 'turn') motion.turnBy(config.sign * delta);
    else cameraRig.setTilt(cameraRig.getTilt() + config.sign * delta);
  }

  function advancePress(config, state, elapsed) {
    const heldSeconds = Math.max(0, elapsed - state.start);
    const target = Math.max(config.minimum, config.rate * heldSeconds);
    const delta = target - state.applied;
    if (delta <= 0) return;
    state.applied = target;
    applyPressDelta(config, delta);
  }

  function syncInputActive() {
    const active = drag !== null || held.size > 0;
    if (active === inputActive) return;
    inputActive = active;
    if (active) motion.beginTakeover();
    else motion.endTakeover();
  }

  function releasePointer(pointerId) {
    if (typeof canvas.releasePointerCapture !== 'function') return;
    try {
      canvas.releasePointerCapture(pointerId);
    } catch {
      return;
    }
  }

  function stopDrag(releaseCapture = true) {
    if (drag === null) return;
    const active = drag;
    drag = null;
    removeWindowPointerListeners();
    if (releaseCapture && active.captured) releasePointer(active.pointerId);
    canvas.classList.remove(GRABBING_CLASS);
    syncInputActive();
  }

  function addWindowPointerListeners() {
    addEventListener('pointermove', onPointerMove);
    addEventListener('pointerup', onPointerUp);
    addEventListener('pointercancel', onPointerUp);
    windowPointerListening = true;
  }

  function removeWindowPointerListeners() {
    if (!windowPointerListening) return;
    removeEventListener('pointermove', onPointerMove);
    removeEventListener('pointerup', onPointerUp);
    removeEventListener('pointercancel', onPointerUp);
    windowPointerListening = false;
  }

  function cancelAll() {
    stopDrag();
    held.clear();
    syncInputActive();
  }

  function capturePointer(pointerId) {
    if (typeof canvas.setPointerCapture !== 'function') return false;
    try {
      canvas.setPointerCapture(pointerId);
      return true;
    } catch {
      return false;
    }
  }

  function onPointerDown(event) {
    if (!status.isInputEnabled()) return;
    if (event.button !== 0 || drag !== null) return;
    event.preventDefault();
    const captured = capturePointer(event.pointerId);
    drag = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
      captured,
    };
    if (!captured) addWindowPointerListeners();
    canvas.classList.add(GRABBING_CLASS);
    syncInputActive();
  }

  function onPointerMove(event) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    if (dx === 0 && dy === 0) return;
    event.preventDefault();
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    if (dx !== 0) motion.turnBy(dx * TURN_PER_PIXEL);
    if (dy !== 0) cameraRig.setTilt(cameraRig.getTilt() + dy * TILT_PER_PIXEL);
  }

  function onPointerUp(event) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    stopDrag();
  }

  function onLostCapture(event) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    stopDrag(false);
  }

  function onKeyDown(event) {
    const config = ARROWS.get(event.key);
    if (config === undefined) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (!status.isInputEnabled()) return;
    event.preventDefault();
    if (event.repeat || held.has(event.key)) return;
    held.set(event.key, { config, start: motion.getElapsed(), applied: 0 });
    syncInputActive();
  }

  function onKeyUp(event) {
    const state = held.get(event.key);
    if (state === undefined) return;
    held.delete(event.key);
    advancePress(state.config, state, motion.getElapsed());
    syncInputActive();
  }

  function update() {
    if (held.size === 0) return;
    const elapsed = motion.getElapsed();
    for (const state of held.values()) {
      advancePress(state.config, state, elapsed);
    }
  }

  function onBlur() {
    cancelAll();
  }

  function onVisibilityChange() {
    if (document.hidden) cancelAll();
  }

  function onInputEnabledChange(enabled) {
    if (enabled) {
      if (!gateHeld) return;
      gateHeld = false;
      motion.setGateHeld(false);
      return;
    }
    gateHeld = true;
    motion.setGateHeld(true);
    cancelAll();
  }

  const unsubscribe = status.onInputEnabledChange(onInputEnabledChange);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('lostpointercapture', onLostCapture);
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);

  function dispose() {
    unsubscribe();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('lostpointercapture', onLostCapture);
    removeEventListener('keydown', onKeyDown);
    removeEventListener('keyup', onKeyUp);
    removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    cancelAll();
  }

  return { update, dispose };
}
