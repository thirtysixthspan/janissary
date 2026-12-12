import overlap from 'talisman/metrics/overlap.js';

/**
 * Returns talisman's overlap coefficient for `first` and `second`, or `0` when either is empty:
 * talisman divides the intersection by the smaller set's size and yields `NaN` for empty input.
 */
export function talismanOverlap(first: string[], second: string[]): number {
  if (first.length === 0 || second.length === 0) {
    return 0;
  }

  return overlap(first, second);
}
