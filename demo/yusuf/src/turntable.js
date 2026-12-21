export const AUTO_SPEED = (Math.PI * 2) / 20;
export const ARROW_SPEED = Math.PI / 2;
const RESUME_DELAY = 3;
const RESUME_EASE = 0.55;
const DRAG_RADIANS_PER_PIXEL = 0.0075;
const TAP_SECONDS = 0.06;
const TAP_STEP = 0.05;

export class Turntable {
  constructor(angle = 0.42) {
    this.angle = angle;
    this.speed = AUTO_SPEED;
    this.resumeAt = 0;
    this.arrow = 0;
    this.arrowStartedAt = 0;
  }

  hold(seconds) {
    this.resumeAt = seconds + RESUME_DELAY;
    this.speed = 0;
  }

  drag(deltaX, seconds) {
    this.angle += deltaX * DRAG_RADIANS_PER_PIXEL;
    this.hold(seconds);
  }

  press(direction, seconds) {
    this.arrow = direction;
    this.arrowStartedAt = seconds;
    this.hold(seconds);
  }

  release(direction, seconds) {
    if (this.arrow !== direction) {
      return;
    }
    if (seconds - this.arrowStartedAt < TAP_SECONDS) {
      this.angle += direction * TAP_STEP;
    }
    this.arrow = 0;
    this.hold(seconds);
  }

  update(dt, seconds) {
    if (this.arrow !== 0) {
      this.angle += this.arrow * ARROW_SPEED * dt;
      return;
    }
    if (seconds < this.resumeAt) {
      return;
    }
    this.speed += (AUTO_SPEED - this.speed) * (1 - Math.exp(-dt / RESUME_EASE));
    this.angle += this.speed * dt;
  }
}
