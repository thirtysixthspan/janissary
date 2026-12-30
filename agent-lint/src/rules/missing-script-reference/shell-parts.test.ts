import { describe, expect, it } from 'vitest';
import { createShellScanner } from './shell-parts.js';

describe('createShellScanner', () => {
  it('finds the open part at offsets that go backward, on both sides of a two-character step', () => {
    const scanner = createShellScanner('$(pwd) x', true);
    expect(scanner.partAt(8)).toMatchObject({ opener: '', wordStart: 7 });
    expect(scanner.partAt(2)).toMatchObject({ opener: '(', wordStart: 2 });
    expect(scanner.partAt(1)).toMatchObject({ opener: '(', wordStart: 2 });
    expect(scanner.partAt(0)).toMatchObject({ opener: '', wordStart: 0 });
  });

  it('goes back no further than the offset it starts at', () => {
    const scanner = createShellScanner('"a b" c', true, 1);
    expect(scanner.partAt(4)).toMatchObject({ start: 1, wordStart: 3 });
    expect(scanner.partAt(1)).toMatchObject({ start: 1, wordStart: 1 });
  });
});
