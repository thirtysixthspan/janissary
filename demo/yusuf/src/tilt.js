export const MIN_ELEVATION = (-14 * Math.PI) / 180;
export const MAX_ELEVATION = (40 * Math.PI) / 180;
export const START_ELEVATION = (-4 * Math.PI) / 180;
const TILT_SPEED = 0.55;

export class Tilt {
  constructor(elevation = START_ELEVATION) {
    this.elevation = elevation;
    this.userAdjusted = false;
  }

  clamp(value) {
    return Math.min(MAX_ELEVATION, Math.max(MIN_ELEVATION, value));
  }

  adjust(delta) {
    this.elevation = this.clamp(this.elevation + delta);
    this.userAdjusted = true;
  }

  hold(direction, dt) {
    this.adjust(direction * TILT_SPEED * dt);
  }

  settleToEyeHeight(eyeHeight, targetHeight, distance) {
    if (this.userAdjusted || distance <= 0) {
      return;
    }
    const ratio = (eyeHeight - targetHeight) / distance;
    this.elevation = this.clamp(Math.asin(Math.min(1, Math.max(-1, ratio))));
  }
}
