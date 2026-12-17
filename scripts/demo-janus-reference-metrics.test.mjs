import { describe, expect, it } from 'vitest';
import {
  PROFILE_HEIGHT,
  PROFILE_SAMPLES,
  deltaE2000,
  dominantPeriod,
  figureMask,
  luminanceSpread,
  maskBounds,
  maskIoU,
  normalizeMask,
  rowExtents,
  sampleExtents,
  srgbToLab,
} from './demo-janus-reference-metrics.mjs';

function image(width, height, paint) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue, alpha] = paint(x, y);
      data.set([red, green, blue, alpha], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

function solid(width, height, colour) {
  return image(width, height, () => colour);
}

function maskOf(width, height, isFigure) {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (isFigure(x, y)) data[y * width + x] = 1;
    }
  }
  return { width, height, data };
}

function trapezoidMask(size) {
  return maskOf(size, size, (x, y) => {
    const inset = Math.floor(y / 2);
    return x >= inset && x < size - inset;
  });
}

function expectClose(actual, expected, tolerance) {
  expect(actual).toHaveLength(expected.length);
  for (const [index, value] of actual.entries()) {
    expect(Math.abs(value - expected[index])).toBeLessThanOrEqual(tolerance);
  }
}

describe('figureMask', () => {
  it('keeps a filled rectangle on a green field as exactly the rectangle', () => {
    const picture = image(20, 10, (x, y) => (x >= 5 && x < 15 && y >= 2 && y < 8 ? [10, 10, 10, 255] : [0, 255, 0, 255]));
    const mask = figureMask(picture);
    expect(mask.width).toBe(20);
    expect(mask.height).toBe(10);
    for (let y = 0; y < 10; y += 1) {
      for (let x = 0; x < 20; x += 1) {
        const inside = x >= 5 && x < 15 && y >= 2 && y < 8;
        expect(mask.data[y * 20 + x]).toBe(inside ? 1 : 0);
      }
    }
  });

  it('keeps a white shape with a black outline on a near-white field, not the background', () => {
    const picture = image(30, 30, (x, y) => {
      if (x >= 10 && x < 20 && y >= 10 && y < 20) return [255, 255, 255, 255];
      if (x >= 9 && x < 21 && y >= 9 && y < 21) return [0, 0, 0, 255];
      return [250, 250, 250, 255];
    });
    const mask = figureMask(picture);
    expect(mask.data[15 * 30 + 15]).toBe(1);
    expect(mask.data[9 * 30 + 9]).toBe(1);
    expect(mask.data[0]).toBe(0);
    expect(mask.data[29 * 30 + 29]).toBe(0);
  });

  it('treats transparent pixels as background through alpha', () => {
    const picture = image(12, 12, (x, y) => (x >= 4 && x < 8 && y >= 4 && y < 8 ? [200, 30, 40, 255] : [200, 30, 40, 0]));
    const mask = figureMask(picture);
    const bounds = maskBounds(mask);
    expect(bounds).toEqual({ left: 4, top: 4, right: 8, bottom: 8 });
  });

  it('returns an error for a uniform buffer', () => {
    expect(figureMask(solid(8, 8, [120, 130, 140, 255])).error).toBeTypeOf('string');
  });

  it('returns an error for a malformed buffer', () => {
    expect(figureMask({ width: 2, height: 2, data: new Uint8ClampedArray(3) }).error).toBeTypeOf('string');
    expect(figureMask(null).error).toBeTypeOf('string');
  });
});

describe('maskBounds and normalizeMask', () => {
  it('reports half-open bounds and errors on an empty mask', () => {
    const mask = maskOf(6, 5, (x, y) => x >= 1 && x < 4 && y >= 2 && y < 5);
    expect(maskBounds(mask)).toEqual({ left: 1, top: 2, right: 4, bottom: 5 });
    expect(maskBounds(maskOf(4, 4, () => false)).error).toBeTypeOf('string');
    expect(normalizeMask(maskOf(4, 4, () => false)).error).toBeTypeOf('string');
  });

  it('scales to the profile height and preserves the aspect ratio', () => {
    const normalized = normalizeMask(maskOf(2, 4, () => true));
    expect(normalized.height).toBe(PROFILE_HEIGHT);
    expect(normalized.width).toBe(PROFILE_HEIGHT / 2);
  });

  it('centres the shape when a wider target width is given', () => {
    const normalized = normalizeMask(maskOf(2, 4, () => true), { width: PROFILE_HEIGHT });
    expect(normalized.width).toBe(PROFILE_HEIGHT);
    expect(maskBounds(normalized)).toEqual({
      left: PROFILE_HEIGHT / 4,
      top: 0,
      right: (PROFILE_HEIGHT * 3) / 4,
      bottom: PROFILE_HEIGHT,
    });
  });
});

describe('rowExtents and sampleExtents', () => {
  it('reports one extent per row, null for an empty row', () => {
    const mask = maskOf(4, 3, (x, y) => y === 1 && x >= 1 && x < 3);
    expect(rowExtents(mask)).toEqual([null, { left: 1, right: 3 }, null]);
  });

  it('samples the middle row of each band of a known trapezoid', () => {
    const samples = sampleExtents(normalizeMask(trapezoidMask(64)));
    expect(samples).toHaveLength(PROFILE_SAMPLES);
    for (const [band, sample] of samples.entries()) {
      const inset = Math.floor(band / 2) / 64;
      expect(sample.left).toBeCloseTo(inset, 10);
      expect(sample.right).toBeCloseTo(1 - inset, 10);
    }
  });

  it('scales extents by the mask height for a non-profile-height mask', () => {
    const mask = maskOf(10, 32, (x) => x >= 2 && x < 5);
    const samples = sampleExtents(mask, 16);
    expect(samples).toHaveLength(16);
    for (const sample of samples) {
      expect(sample).toEqual({ left: 2 / 32, right: 5 / 32 });
    }
  });

  it('repeats the nearest non-empty band for an empty band', () => {
    const mask = maskOf(64, PROFILE_HEIGHT, (x, y) => {
      if (y < 16) return x >= 10 && x < 20;
      if (y < 48) return false;
      return x >= 30 && x < 40;
    });
    const samples = sampleExtents(mask);
    expect(samples[1]).toEqual(samples[0]);
    expect(samples[2]).toEqual(samples[3]);
    expect(samples[4]).toEqual(samples[3]);
    expect(samples[0]).toEqual({ left: 10 / PROFILE_HEIGHT, right: 20 / PROFILE_HEIGHT });
    expect(samples[3]).toEqual({ left: 30 / PROFILE_HEIGHT, right: 40 / PROFILE_HEIGHT });
  });
});

describe('maskIoU', () => {
  it('scores identical masks 1 and disjoint masks 0', () => {
    const mask = maskOf(4, 4, (x, y) => x === y);
    expect(maskIoU(mask, mask)).toBe(1);
    expect(maskIoU(maskOf(4, 4, (x, y) => x === 0 && y === 0), maskOf(4, 4, (x, y) => x === 3 && y === 3))).toBe(0);
  });

  it('scores half-overlapping rectangles 1/3', () => {
    const a = maskOf(4, 2, (x, y) => y === 0 && x < 2);
    const b = maskOf(4, 2, (x, y) => y === 0 && x >= 1 && x < 3);
    expect(maskIoU(a, b)).toBeCloseTo(1 / 3, 10);
  });

  it('ignores rows above the given row', () => {
    const a = maskOf(3, 3, (x, y) => y >= 1 && x === 1);
    const b = maskOf(3, 3, (x, y) => y >= 1 && x === 2);
    expect(maskIoU(a, b)).toBe(0);
    const aboveOnly = maskOf(3, 3, (x, y) => (y === 0 && x === 0) || (y >= 1 && x === 1));
    expect(maskIoU(aboveOnly, a)).toBeCloseTo(2 / 3, 10);
    expect(maskIoU(aboveOnly, a, 1)).toBe(1);
  });
});

describe('colour', () => {
  it('converts sRGB to CIELAB with a D65 white point', () => {
    expectClose(srgbToLab(255, 255, 255), [100, 0, 0], 0.01);
    expectClose(srgbToLab(255, 0, 0), [53.2408, 80.0925, 67.2032], 0.5);
    expectClose(srgbToLab(138, 18, 25), [29.1788, 47.9946, 30.0857], 0.5);
  });

  it('matches the published Sharma CIEDE2000 test pairs', () => {
    const pairs = [
      [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
      [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
      [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
      [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1],
      [[50, 0, 0], [50, -1, 2], 2.3669],
    ];
    for (const [lab1, lab2, expected] of pairs) {
      expect(deltaE2000(lab1, lab2)).toBeCloseTo(expected, 4);
      expect(deltaE2000(lab2, lab1)).toBeCloseTo(expected, 4);
    }
  });

  it('reports a flat swatch with zero spread', () => {
    const { meanLab, stdDevLab } = luminanceSpread(solid(4, 4, [138, 18, 25, 255]));
    expectClose(meanLab, srgbToLab(138, 18, 25), 10 ** -6);
    for (const spread of stdDevLab) expect(spread).toBeCloseTo(0, 6);
  });

  it('reports the per-channel standard deviation of a two-tone swatch', () => {
    const first = [10, 20, 30];
    const second = [200, 150, 100];
    const picture = image(4, 2, (x) => [...(x < 2 ? first : second), 255]);
    const { meanLab, stdDevLab } = luminanceSpread(picture);
    const labA = srgbToLab(...first);
    const labB = srgbToLab(...second);
    for (const channel of [0, 1, 2]) {
      expect(meanLab[channel]).toBeCloseTo((labA[channel] + labB[channel]) / 2, 6);
      expect(stdDevLab[channel]).toBeCloseTo(Math.abs(labA[channel] - labB[channel]) / 2, 6);
    }
  });
});

describe('dominantPeriod', () => {
  it('finds the period of vertical stripes', () => {
    const stripes = image(64, 4, (x) => (x % 8 < 4 ? [20, 30, 40, 255] : [240, 230, 220, 255]));
    expect(dominantPeriod(stripes)).toBe(8);
    const wider = image(64, 4, (x) => (x % 10 < 5 ? [20, 30, 40, 255] : [240, 230, 220, 255]));
    expect(dominantPeriod(wider)).toBe(10);
  });

  it('reports no period for uniform noise or a flat image', () => {
    let seed = 12_345;
    const noise = image(64, 8, () => {
      seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
      const value = seed >>> 24;
      return [value, (value * 7) % 256, (value * 13) % 256, 255];
    });
    expect(dominantPeriod(noise)).toBeNull();
    expect(dominantPeriod(solid(16, 4, [128, 128, 128, 255]))).toBeNull();
  });
});
