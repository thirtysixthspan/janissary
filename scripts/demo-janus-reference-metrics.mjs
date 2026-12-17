// Pure image maths for the Janus reference pipeline. Every function takes plain
// { width, height, data } RGBA pixel buffers or masks and returns plain values;
// failures come back as { error } instead of throwing.

export const PROFILE_HEIGHT = 1024;
export const PROFILE_SAMPLES = 64;

const ALPHA_THRESHOLD = 128;
const BACKGROUND_DISTANCE = 40;
const D65 = [0.95047, 1, 1.08883];

function isImage(image) {
  return Boolean(image)
    && Number.isSafeInteger(image.width) && image.width > 0
    && Number.isSafeInteger(image.height) && image.height > 0
    && image.data?.length === image.width * image.height * 4;
}

function isMask(mask) {
  return Boolean(mask)
    && Number.isSafeInteger(mask.width) && mask.width > 0
    && Number.isSafeInteger(mask.height) && mask.height > 0
    && mask.data?.length === mask.width * mask.height;
}

function borderMeanColor(image) {
  const { width, height, data } = image;
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;
  const add = (x, y) => {
    const offset = (y * width + x) * 4;
    if (data[offset + 3] < ALPHA_THRESHOLD) return;
    red += data[offset];
    green += data[offset + 1];
    blue += data[offset + 2];
    count += 1;
  };
  for (let x = 0; x < width; x += 1) {
    add(x, 0);
    if (height > 1) add(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    add(0, y);
    if (width > 1) add(width - 1, y);
  }
  if (count === 0) return [0, 0, 0];
  return [red / count, green / count, blue / count];
}

export function figureMask(image) {
  if (!isImage(image)) return { error: 'figureMask: expected a { width, height, data } RGBA pixel buffer' };
  const { width, height, data } = image;
  const border = borderMeanColor(image);
  const background = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isBackground = (index) => {
    const offset = index * 4;
    if (data[offset + 3] < ALPHA_THRESHOLD) return true;
    const red = data[offset] - border[0];
    const green = data[offset + 1] - border[1];
    const blue = data[offset + 2] - border[2];
    return red * red + green * green + blue * blue <= BACKGROUND_DISTANCE * BACKGROUND_DISTANCE;
  };

  const seed = (index) => {
    if (background[index] !== 0 || !isBackground(index)) return;
    background[index] = 1;
    queue[tail] = index;
    tail += 1;
  };

  for (let x = 0; x < width; x += 1) {
    seed(x);
    seed((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    seed(y * width);
    seed(y * width + width - 1);
  }
  while (head < tail) {
    const index = queue[head];
    head += 1;
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) seed(index - 1);
    if (x < width - 1) seed(index + 1);
    if (y > 0) seed(index - width);
    if (y < height - 1) seed(index + width);
  }

  const mask = new Uint8Array(width * height);
  let figure = 0;
  for (let index = 0; index < mask.length; index += 1) {
    if (background[index] !== 0) continue;
    mask[index] = 1;
    figure += 1;
  }
  if (figure === 0) return { error: 'figureMask: the image has no figure silhouette' };
  return { width, height, data: mask };
}

export function maskBounds(mask) {
  if (!isMask(mask)) return { error: 'maskBounds: expected a { width, height, data } mask' };
  let left = mask.width;
  let top = mask.height;
  let right = 0;
  let bottom = 0;
  for (let y = 0; y < mask.height; y += 1) {
    for (let x = 0; x < mask.width; x += 1) {
      if (mask.data[y * mask.width + x] === 0) continue;
      if (x < left) left = x;
      if (x + 1 > right) right = x + 1;
      if (y < top) top = y;
      if (y + 1 > bottom) bottom = y + 1;
    }
  }
  if (right === 0) return { error: 'maskBounds: the mask has no figure pixels' };
  return { left, top, right, bottom };
}

export function normalizeMask(mask, options = {}) {
  if (!isMask(mask)) return { error: 'normalizeMask: expected a { width, height, data } mask' };
  const bounds = options.bounds ?? maskBounds(mask);
  if (bounds.error) return bounds;
  const sourceWidth = bounds.right - bounds.left;
  const sourceHeight = bounds.bottom - bounds.top;
  const targetHeight = PROFILE_HEIGHT;
  const scaledWidth = Math.max(1, Math.round((sourceWidth * targetHeight) / sourceHeight));
  const targetWidth = options.width === undefined ? scaledWidth : Math.max(scaledWidth, options.width);
  const offset = Math.floor((targetWidth - scaledWidth) / 2);
  const out = new Uint8Array(targetWidth * targetHeight);
  for (let y = 0; y < targetHeight; y += 1) {
    const sourceY = bounds.top + Math.min(sourceHeight - 1, Math.floor((y * sourceHeight) / targetHeight));
    for (let x = 0; x < scaledWidth; x += 1) {
      const sourceX = bounds.left + Math.min(sourceWidth - 1, Math.floor((x * sourceWidth) / scaledWidth));
      if (mask.data[sourceY * mask.width + sourceX] !== 0) out[y * targetWidth + x + offset] = 1;
    }
  }
  return { width: targetWidth, height: targetHeight, data: out };
}

export function rowExtents(mask) {
  if (!isMask(mask)) return { error: 'rowExtents: expected a { width, height, data } mask' };
  const rows = [];
  for (let y = 0; y < mask.height; y += 1) {
    let left = -1;
    let right = -1;
    for (let x = 0; x < mask.width; x += 1) {
      if (mask.data[y * mask.width + x] === 0) continue;
      if (left === -1) left = x;
      right = x + 1;
    }
    rows.push(left === -1 ? null : { left, right });
  }
  return rows;
}

export function sampleExtents(mask, samples = PROFILE_SAMPLES) {
  if (!isMask(mask)) return { error: 'sampleExtents: expected a { width, height, data } mask' };
  if (!Number.isSafeInteger(samples) || samples <= 0 || samples > mask.height) {
    return { error: 'sampleExtents: samples must be a positive integer no larger than the mask height' };
  }
  const rows = rowExtents(mask);
  const bandHeight = mask.height / samples;
  const picked = [];
  for (let band = 0; band < samples; band += 1) {
    picked.push(rows[Math.floor(band * bandHeight + bandHeight / 2)]);
  }
  const extents = [];
  for (let index = 0; index < picked.length; index += 1) {
    if (picked[index] !== null) {
      extents.push(picked[index]);
      continue;
    }
    let nearest = null;
    for (let distance = 1; distance < picked.length && !nearest; distance += 1) {
      nearest = picked[index - distance] ?? picked[index + distance] ?? null;
    }
    if (!nearest) return { error: 'sampleExtents: the mask has no figure pixels to sample' };
    extents.push(nearest);
  }
  return extents.map(({ left, right }) => ({ left: left / PROFILE_HEIGHT, right: right / PROFILE_HEIGHT }));
}

export function maskIoU(a, b, fromRow = 0) {
  if (!isMask(a) || !isMask(b)) return { error: 'maskIoU: expected two { width, height, data } masks' };
  if (a.width !== b.width || a.height !== b.height) return { error: 'maskIoU: the masks must have the same dimensions' };
  if (!Number.isSafeInteger(fromRow) || fromRow < 0 || fromRow > a.height) {
    return { error: 'maskIoU: fromRow must be a whole row between 0 and the mask height' };
  }
  let intersection = 0;
  let union = 0;
  for (let index = fromRow * a.width; index < a.data.length; index += 1) {
    const inA = a.data[index] !== 0;
    const inB = b.data[index] !== 0;
    if (inA && inB) intersection += 1;
    if (inA || inB) union += 1;
  }
  return union === 0 ? 1 : intersection / union;
}

function srgbChannelToLinear(channel) {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function srgbToLab(red, green, blue) {
  const r = srgbChannelToLinear(red);
  const g = srgbChannelToLinear(green);
  const b = srgbChannelToLinear(blue);
  const xyz = [
    (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / D65[0],
    (0.2126729 * r + 0.7151522 * g + 0.072175 * b) / D65[1],
    (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / D65[2],
  ].map((value) => (value > 216 / 24_389 ? Math.cbrt(value) : (841 / 108) * value + 4 / 29));
  return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
}

function hueAngle(b, a) {
  const degrees = (Math.atan2(b, a) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

export function deltaE2000(lab1, lab2) {
  const [l1, a1, b1] = lab1;
  const [l2, a2, b2] = lab2;
  const c1 = Math.hypot(a1, b1);
  const c2 = Math.hypot(a2, b2);
  const cBar = (c1 + c2) / 2;
  const g = 0.5 * (1 - Math.sqrt(cBar ** 7 / (cBar ** 7 + 25 ** 7)));
  const a1p = (1 + g) * a1;
  const a2p = (1 + g) * a2;
  const c1p = Math.hypot(a1p, b1);
  const c2p = Math.hypot(a2p, b2);
  const h1p = hueAngle(b1, a1p);
  const h2p = hueAngle(b2, a2p);
  const deltaLp = l2 - l1;
  const deltaCp = c2p - c1p;
  let deltahp = 0;
  if (c1p * c2p !== 0) {
    deltahp = h2p - h1p;
    if (deltahp > 180) deltahp -= 360;
    else if (deltahp < -180) deltahp += 360;
  }
  const deltaHp = 2 * Math.sqrt(c1p * c2p) * Math.sin((deltahp * Math.PI) / 360);
  const lBarP = (l1 + l2) / 2;
  const cBarP = (c1p + c2p) / 2;
  let hBarP = h1p + h2p;
  if (c1p * c2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hBarP = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hBarP = (h1p + h2p + 360) / 2;
    else hBarP = (h1p + h2p - 360) / 2;
  }
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const t = 1
    - 0.17 * Math.cos(toRadians(hBarP - 30))
    + 0.24 * Math.cos(toRadians(2 * hBarP))
    + 0.32 * Math.cos(toRadians(3 * hBarP + 6))
    - 0.2 * Math.cos(toRadians(4 * hBarP - 63));
  const deltaTheta = 30 * Math.exp(-(((hBarP - 275) / 25) ** 2));
  const rc = 2 * Math.sqrt(cBarP ** 7 / (cBarP ** 7 + 25 ** 7));
  const sl = 1 + (0.015 * (lBarP - 50) ** 2) / Math.sqrt(20 + (lBarP - 50) ** 2);
  const sc = 1 + 0.045 * cBarP;
  const sh = 1 + 0.015 * cBarP * t;
  const rt = -Math.sin(toRadians(2 * deltaTheta)) * rc;
  return Math.sqrt(
    (deltaLp / sl) ** 2
    + (deltaCp / sc) ** 2
    + (deltaHp / sh) ** 2
    + rt * (deltaCp / sc) * (deltaHp / sh),
  );
}

export function luminanceSpread(image) {
  if (!isImage(image)) return { error: 'luminanceSpread: expected a { width, height, data } RGBA pixel buffer' };
  const count = image.width * image.height;
  const sums = [0, 0, 0];
  const squares = [0, 0, 0];
  for (let index = 0; index < count; index += 1) {
    const offset = index * 4;
    const lab = srgbToLab(image.data[offset], image.data[offset + 1], image.data[offset + 2]);
    for (let channel = 0; channel < 3; channel += 1) {
      sums[channel] += lab[channel];
      squares[channel] += lab[channel] * lab[channel];
    }
  }
  const meanLab = sums.map((sum) => sum / count);
  const stdDevLab = squares.map((square, channel) => Math.sqrt(Math.max(0, square / count - meanLab[channel] ** 2)));
  return { meanLab, stdDevLab };
}

export function dominantPeriod(image) {
  if (!isImage(image)) return { error: 'dominantPeriod: expected a { width, height, data } RGBA pixel buffer' };
  const signal = new Float64Array(image.width);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const offset = (y * image.width + x) * 4;
      signal[x] += srgbToLab(image.data[offset], image.data[offset + 1], image.data[offset + 2])[0];
    }
  }
  let mean = 0;
  for (const value of signal) mean += value;
  mean /= signal.length;
  let energy = 0;
  for (let x = 0; x < signal.length; x += 1) {
    signal[x] -= mean;
    energy += signal[x] * signal[x];
  }
  if (energy === 0) return null;
  const maxLag = Math.floor(signal.length / 2);
  const autocorrelation = new Float64Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag += 1) {
    let sum = 0;
    for (let x = 0; x + lag < signal.length; x += 1) sum += signal[x] * signal[x + lag];
    autocorrelation[lag] = sum / energy;
  }
  for (let lag = 2; lag < maxLag; lag += 1) {
    if (autocorrelation[lag] > autocorrelation[lag - 1]
      && autocorrelation[lag] > autocorrelation[lag + 1]
      && autocorrelation[lag] >= 0.5) return lag;
  }
  return null;
}
