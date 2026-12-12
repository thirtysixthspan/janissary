import { describe, expect, it } from 'vitest';
import { talismanOverlap } from './talisman-overlap.js';

describe('talismanOverlap', () => {
  it('returns 1 for identical arrays', () => {
    expect(talismanOverlap(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(1);
  });

  it('returns 0 for disjoint arrays', () => {
    expect(talismanOverlap(['a', 'b'], ['c', 'd'])).toBe(0);
  });

  it('returns the overlap coefficient talisman computes for partial overlap', () => {
    expect(talismanOverlap(['a', 'b', 'c'], ['b', 'c', 'd'])).toBe(2 / 3);
    expect(talismanOverlap(['a', 'b', 'c', 'd'], ['a', 'b'])).toBe(1);
  });

  it('treats duplicated entries with set semantics', () => {
    expect(talismanOverlap(['a', 'a', 'b'], ['a', 'c'])).toBe(0.5);
    expect(talismanOverlap(['a', 'a', 'a', 'b'], ['a', 'b'])).toBe(1);
  });

  it("returns 0 when either side is empty instead of talisman's NaN", () => {
    expect(talismanOverlap([], ['a'])).toBe(0);
    expect(talismanOverlap(['a'], [])).toBe(0);
    expect(talismanOverlap([], [])).toBe(0);
  });
});
