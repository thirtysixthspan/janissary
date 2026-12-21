const KEYS = ['az', 'tilt', 't', 'close'];
const CLOSE_TARGETS = new Set(['face', 'hands', 'banner']);
const MIN_TILT = -14;
const MAX_TILT = 40;

function parseNumber(raw) {
  if (raw === null || raw.trim() === '') {
    return null;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export function readInspection(search) {
  const params = new URLSearchParams(search);
  if (KEYS.every((key) => !params.has(key))) {
    return null;
  }
  const az = params.has('az') ? parseNumber(params.get('az')) : 0;
  if (az === null) {
    return null;
  }
  const tilt = params.has('tilt') ? parseNumber(params.get('tilt')) : 0;
  if (tilt === null || tilt < MIN_TILT || tilt > MAX_TILT) {
    return null;
  }
  const time = params.has('t') ? parseNumber(params.get('t')) : 0;
  if (time === null || time < 0) {
    return null;
  }
  const close = params.has('close') ? params.get('close') : null;
  if (close !== null && !CLOSE_TARGETS.has(close)) {
    return null;
  }
  return {
    az: (az * Math.PI) / 180,
    tilt: (tilt * Math.PI) / 180,
    time,
    close,
  };
}
