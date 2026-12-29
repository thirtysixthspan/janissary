export function nextFocus(at: number, length: number, backwards: boolean): number {
  if (at < 0) return 0;
  if (backwards) return (at - 1 + length) % length;
  return (at + 1) % length;
}
