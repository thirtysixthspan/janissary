// A time-lapse is a stretch of the take, in real epoch milliseconds, that the finished video plays in
// `durationMs`. Frame timestamps stay real in the take, so assembly maps them onto the video's clock.

const FRAME_INTERVAL_MS = 500;

export function toVideoTime(timestamp, lapses) {
  let removed = 0;
  for (const lapse of lapses) {
    const realMs = lapse.end - lapse.start;
    if (timestamp >= lapse.end) {
      removed += realMs - lapse.durationMs;
    } else if (timestamp > lapse.start) {
      return lapse.start - removed + ((timestamp - lapse.start) * lapse.durationMs) / realMs;
    } else {
      break;
    }
  }
  return timestamp - removed;
}

export function readLapses(take, label) {
  if (take.lapses === undefined) return [];
  if (!Array.isArray(take.lapses)) throw new TypeError(`${label}: invalid time-lapses`);
  let previousEnd = take.start;
  return take.lapses.map((lapse, index) => {
    const usable = Number.isFinite(lapse?.start) && Number.isFinite(lapse.end) && Number.isFinite(lapse.durationMs)
      && lapse.start >= previousEnd && lapse.durationMs > 0 && lapse.end - lapse.start > lapse.durationMs;
    if (!usable) throw new Error(`${label}: time-lapse ${index + 1} is not usable`);
    previousEnd = lapse.end;
    return { start: lapse.start, end: lapse.end, durationMs: lapse.durationMs };
  });
}

// A long time-lapse would otherwise write every repaint to disk. The latest skipped frame is kept in
// hand and written when the time-lapse ends, so the picture that follows is never a stale one.
export function createFrameThinner(write) {
  let active = false;
  let lastWritten = null;
  let skipped = null;
  return {
    start() {
      active = true;
      lastWritten = null;
    },
    async stop() {
      active = false;
      const frame = skipped;
      skipped = null;
      if (frame !== null) await write(frame);
    },
    async frame(frame) {
      if (active && lastWritten !== null && frame.timestamp - lastWritten < FRAME_INTERVAL_MS) {
        skipped = frame;
        return;
      }
      skipped = null;
      lastWritten = frame.timestamp;
      await write(frame);
    },
  };
}
