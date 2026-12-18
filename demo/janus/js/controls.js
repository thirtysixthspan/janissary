// Visitor input: dragging or the arrow keys turn Yusuf on the turntable and tilt the camera.
// While input is active the automatic turn stops; about 3 seconds after the last input it
// eases back up to its usual pace from wherever the visitor left him.

const DEG = Math.PI / 180;
const KEY_TURN_SPEED = 90 * DEG;
const KEY_TILT_SPEED = 45 * DEG;
const KEY_NUDGE = 3 * DEG;
const DRAG_TURN = 0.6 * DEG;
const DRAG_TILT = 0.3 * DEG;
const RESUME_DELAY = 3;
const RESUME_EASE = 1.6;
// A single press nudges by a few degrees before the held-key speed takes over.
const NUDGES = new Map([
  ['ArrowRight', [KEY_NUDGE, 0]],
  ['ArrowLeft', [-KEY_NUDGE, 0]],
  ['ArrowUp', [0, KEY_NUDGE / 2]],
  ['ArrowDown', [0, -KEY_NUDGE / 2]],
]);

export function createControls(canvas, target = globalThis) {
  const held = new Set();
  let enabled = false;
  let drag = null;
  let pendingTurn = 0;
  let pendingTilt = 0;
  let idle = Infinity;

  function touch() {
    idle = 0;
  }

  function onPointerDown(event) {
    if (!enabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('is-dragging');
    touch();
  }

  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.id) return;
    pendingTurn += (event.clientX - drag.x) * DRAG_TURN;
    pendingTilt += (event.clientY - drag.y) * DRAG_TILT;
    drag.x = event.clientX;
    drag.y = event.clientY;
    touch();
  }

  function onPointerUp(event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    canvas.classList.remove('is-dragging');
    touch();
  }

  function onKeyDown(event) {
    const nudge = NUDGES.get(event.key);
    if (!enabled || !nudge || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (!event.repeat && !held.has(event.key)) {
      pendingTurn += nudge[0];
      pendingTilt += nudge[1];
    }
    held.add(event.key);
    touch();
  }

  function onKeyUp(event) {
    if (held.delete(event.key)) touch();
  }

  function onBlur() {
    held.clear();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  return {
    enable() {
      enabled = true;
    },
    // Advances input by dt seconds: returns the turn and tilt to apply and how much of the
    // automatic turn's pace to keep (0 while the visitor is in control, easing back to 1).
    update(dt) {
      const direction = (key) => (held.has(key) ? 1 : 0);
      let turn = pendingTurn + (direction('ArrowRight') - direction('ArrowLeft')) * KEY_TURN_SPEED * dt;
      let tilt = pendingTilt + (direction('ArrowUp') - direction('ArrowDown')) * KEY_TILT_SPEED * dt;
      pendingTurn = 0;
      pendingTilt = 0;
      if (!enabled) turn = tilt = 0;
      if (drag || held.size > 0) idle = 0;
      else idle += dt;
      const resume = Math.min(Math.max((idle - RESUME_DELAY) / RESUME_EASE, 0), 1);
      return { turn, tilt, pace: resume * resume * (3 - 2 * resume) };
    },
  };
}
