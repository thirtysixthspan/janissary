export function measureFigure(box) {
  const xs = [box.min.x, box.max.x];
  const ys = [box.min.y, box.max.y];
  const zs = [box.min.z, box.max.z];
  let horizontal = 0;
  let low = Infinity;
  let high = -Infinity;
  for (const x of xs) {
    for (const y of ys) {
      for (const z of zs) {
        horizontal = Math.max(horizontal, Math.hypot(x, z));
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
  }
  return { horizontal, low, high };
}

const FOCUS_TARGETS = { face: [1.66, 0.42], hands: [1.16, 0.5], banner: [1.9, 0.6] };

export class Framing {
  constructor(camera, box) {
    const measured = measureFigure(box);
    this.camera = camera;
    this.targetY = (measured.low + measured.high) / 2;
    this.vertical = Math.max(this.targetY - measured.low, measured.high - this.targetY);
    this.horizontal = measured.horizontal;
    this.eyeHeight = null;
    this.distance = 1;
    this.focusScale = 1;
    this.focusY = null;
  }

  focus(mode) {
    if (!Object.hasOwn(FOCUS_TARGETS, mode)) {
      return;
    }
    const [y, scale] = FOCUS_TARGETS[mode];
    this.focusY = y;
    this.focusScale = scale;
  }

  fit(aspect) {
    const vFov = (this.camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const vertical = this.focusY === null ? this.vertical : Math.max(0.35, this.vertical * 0.5);
    const horizontal = this.focusY === null ? this.horizontal : Math.max(0.3, this.horizontal * 0.55);
    const dV = vertical / Math.tan(vFov / 2);
    const dH = horizontal / Math.tan(hFov / 2);
    this.distance = Math.max(dV, dH, 1.4) * 1.18 * this.focusScale;
    return this.distance;
  }

  apply(tilt, aspect) {
    this.fit(aspect);
    const targetY = this.focusY === null ? this.targetY : this.focusY;
    if (this.eyeHeight === null) {
      this.eyeHeight = targetY + this.distance * Math.sin(tilt.elevation);
    } else if (!tilt.userAdjusted) {
      tilt.settleToEyeHeight(this.eyeHeight, targetY, this.distance);
    }
    const elevation = tilt.elevation;
    this.camera.position.set(0, targetY + this.distance * Math.sin(elevation), this.distance * Math.cos(elevation));
    this.camera.lookAt(0, targetY, 0);
    this.camera.updateProjectionMatrix();
  }
}
