import overlap from 'talisman/metrics/overlap.js';

export function talismanOverlap(first: string[], second: string[]): number {
  return overlap(first, second);
}
