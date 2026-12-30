/** Finds the last entry before an offset. The entries are in offset order. */
export function lastBefore<T extends { offset: number }>(entries: readonly T[], offset: number): T | undefined {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (entries[middle].offset < offset) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return entries[low - 1];
}
