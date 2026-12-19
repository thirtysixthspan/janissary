const CAPTURE_KEYS = new Set(['area', 'angle', 'head', 'time']);
const AREA_YAW = new Map([
  ['front', 0],
  ['profile', 90],
  ['rear', 180],
  ['closeup-face', 0],
  ['closeup-hand', 0],
  ['closeup-banner', 0],
]);
const DECIMAL = /^[+-]?[0-9]+(?:\.[0-9]+)?$/;

function parseDecimal(raw) {
  if (!DECIMAL.test(raw)) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function decodeQueryComponent(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function parseCapture(search) {
  const query = search.startsWith('?') ? search.slice(1) : search;
  if (query === '') return null;
  const values = {};
  for (const segment of query.split('&')) {
    if (segment === '') continue;
    const separator = segment.indexOf('=');
    const rawKey = separator === -1 ? segment : segment.slice(0, separator);
    const rawValue = separator === -1 ? '' : segment.slice(separator + 1);
    const key = decodeQueryComponent(rawKey);
    const value = decodeQueryComponent(rawValue);
    if (key === null || value === null) return null;
    if (!CAPTURE_KEYS.has(key) || Object.hasOwn(values, key)) return null;
    if (value === '') return null;
    values[key] = value;
  }
  if (Object.keys(values).length === 0) return null;
  let area = null;
  if (values.area !== undefined) {
    if (!AREA_YAW.has(values.area)) return null;
    area = values.area;
  }
  let angle = null;
  if (values.angle !== undefined) {
    angle = parseDecimal(values.angle);
    if (angle === null) return null;
  }
  if (area !== null && angle !== null) return null;
  let head = null;
  if (values.head !== undefined) {
    head = parseDecimal(values.head);
    if (head === null || head < -60 || head > 60) return null;
  }
  let time = 0;
  if (values.time !== undefined) {
    time = parseDecimal(values.time);
    if (time === null || time < 0 || time >= 20) return null;
  }
  return Object.freeze({ area, angle, head, time });
}

export function requestedYaw(request, defaultYaw) {
  if (request.area !== null) return AREA_YAW.get(request.area);
  if (request.angle !== null) return request.angle;
  return defaultYaw;
}
