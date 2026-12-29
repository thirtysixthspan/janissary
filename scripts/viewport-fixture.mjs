// A stand-in for the browser's IntersectionObserver, which jsdom lacks. As in a browser, an observer
// hears about a target on the first look at it, then only when the visible share crosses one of its
// thresholds or the target enters or leaves view. A missing threshold means 0.

export function createViewport() {
  const observers = [];

  class IntersectionObserver {
    lastSeen = new Map();
    constructor(callback, { threshold = 0 } = {}) {
      this.callback = callback;
      this.thresholds = [threshold].flat();
      observers.push(this);
    }
    observe(target) { this.lastSeen.set(target, undefined); }
    disconnect() { this.lastSeen.clear(); }
    look(ratio) {
      const isIntersecting = ratio > 0;
      const reached = isIntersecting ? this.thresholds.filter((threshold) => ratio >= threshold).length : 0;
      const seen = `${isIntersecting} ${reached}`;
      const entries = [];
      for (const [target, last] of this.lastSeen) {
        if (last === seen) continue;
        this.lastSeen.set(target, seen);
        entries.push({ target, isIntersecting, intersectionRatio: ratio });
      }
      if (entries.length > 0) this.callback(entries);
    }
  }

  return {
    IntersectionObserver,
    // Puts this share of every observed element in view.
    scrollTo(ratio) {
      for (const observer of observers) observer.look(ratio);
    },
    isObserving: () => observers.some((observer) => observer.lastSeen.size > 0),
  };
}
