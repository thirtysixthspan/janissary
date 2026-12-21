const DRAG_TILT_PER_PIXEL = 0.004;

export class ViewInput {
  constructor({ canvas, turntable, tilt, isEnabled }) {
    this.canvas = canvas;
    this.turntable = turntable;
    this.tilt = tilt;
    this.isEnabled = isEnabled;
    this.dragging = false;
    this.pointer = null;
    this.last = [0, 0];
    this.tiltKeys = { up: false, down: false };
    this.bind();
  }

  now() {
    return performance.now() / 1000;
  }

  bind() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (event) => {
      if (!this.isEnabled()) {
        return;
      }
      this.dragging = true;
      this.pointer = event.pointerId;
      this.last = [event.clientX, event.clientY];
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!this.dragging || event.pointerId !== this.pointer) {
        return;
      }
      const dx = event.clientX - this.last[0];
      const dy = event.clientY - this.last[1];
      this.last = [event.clientX, event.clientY];
      this.turntable.drag(dx, this.now());
      if (dy !== 0) {
        this.tilt.adjust(dy * DRAG_TILT_PER_PIXEL);
      }
    });
    const end = (event) => {
      if (!this.dragging || event.pointerId !== this.pointer) {
        return;
      }
      this.dragging = false;
      this.pointer = null;
      canvas.classList.remove('dragging');
      this.turntable.hold(this.now());
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    addEventListener('keydown', (event) => {
      if (!this.isEnabled()) {
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        if (!event.repeat) {
          this.turntable.press(event.key === 'ArrowRight' ? 1 : -1, this.now());
        }
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        this.tiltKeys[event.key === 'ArrowUp' ? 'up' : 'down'] = true;
      }
    });
    addEventListener('keyup', (event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        this.turntable.release(event.key === 'ArrowRight' ? 1 : -1, this.now());
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        this.tiltKeys[event.key === 'ArrowUp' ? 'up' : 'down'] = false;
      }
    });
  }

  update(dt) {
    if (!this.isEnabled()) {
      return;
    }
    if (this.tiltKeys.up) {
      this.tilt.hold(1, dt);
    }
    if (this.tiltKeys.down) {
      this.tilt.hold(-1, dt);
    }
  }

  cancel() {
    this.dragging = false;
    this.pointer = null;
    this.tiltKeys.up = false;
    this.tiltKeys.down = false;
    this.canvas.classList.remove('dragging');
  }
}
