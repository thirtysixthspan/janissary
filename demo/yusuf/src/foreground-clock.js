const MAX_STEP = 0.5;

export class ForegroundClock {
  constructor(now = performance.now()) {
    this.last = now;
    document.addEventListener('visibilitychange', () => {
      this.last = performance.now();
    });
  }

  tick(now = performance.now()) {
    const step = Math.min(Math.max((now - this.last) / 1000, 0), MAX_STEP);
    this.last = now;
    return step;
  }
}
