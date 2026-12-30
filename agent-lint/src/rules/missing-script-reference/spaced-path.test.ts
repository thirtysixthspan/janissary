import { describe, expect, it } from 'vitest';
import { createSpacedPath } from './spaced-path.js';

describe('createSpacedPath', () => {
  it('finds the whole path at an offset that goes backward', () => {
    const text = 'node "my dir/a.sh"; node "my dir/b.sh"';
    const spacedPath = createSpacedPath(text, true);
    expect(spacedPath(29, 37, -1)).toEqual({ path: 'my dir/b.sh', offset: 26, reading: 'path' });
    expect(spacedPath(9, 17, -1)).toEqual({ path: 'my dir/a.sh', offset: 6, reading: 'path' });
  });
});
