const arrows = new Map([
  ['ArrowLeft', [-1, 0]],
  ['ArrowRight', [1, 0]],
  ['ArrowUp', [0, 1]],
  ['ArrowDown', [0, -1]],
]);

export function connectControls(canvas, move) {
  const keys = new Set();
  let pointer = null;

  canvas.addEventListener('pointerdown', event => {
    if (!('ready' in canvas.dataset) || pointer || event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.dataset.dragging = '';
    move(0, 0);
  });

  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    move((event.clientX - pointer.x) * 0.008, (event.clientY - pointer.y) * 0.006);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });

  function endPointer(event) {
    if (pointer?.id !== event.pointerId) return;
    pointer = null;
    delete canvas.dataset.dragging;
    move(0, 0);
  }

  canvas.addEventListener('lostpointercapture', endPointer);
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  addEventListener('keydown', event => {
    if (!arrows.has(event.key) || !('ready' in canvas.dataset)) return;
    event.preventDefault();
    if (!keys.has(event.key)) {
      const [x, y] = arrows.get(event.key);
      move(x * 0.042, y * 0.031);
      keys.add(event.key);
    }
  });

  addEventListener('keyup', event => {
    if (keys.delete(event.key)) move(0, 0);
  });

  function reset() {
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    if (pointer || keys.size > 0) move(0, 0);
    pointer = null;
    keys.clear();
    delete canvas.dataset.dragging;
  }

  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) reset();
  });

  return {
    reset,
    step(dt) {
      if (pointer) move(0, 0);
      for (const key of keys) {
        const [x, y] = arrows.get(key);
        move(x * Math.PI * dt / 2, y * 0.95 * dt);
      }
    },
  };
}
