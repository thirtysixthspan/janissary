import { describe, it, expect } from 'vitest';
import { refuseOldNode } from './node-version.js';

describe('refuseOldNode', () => {
  it('refuses a release below the floor with the exact wording', () => {
    expect(refuseOldNode('24.9.0')).toBe('Remote Node.js is 24.9.0. Update it to 24.10.0 or later.');
  });

  it('accepts the floor itself', () => {
    expect(refuseOldNode('24.10.0')).toBeUndefined();
  });

  it.each(['24.10.1', '25.0.0'])('accepts %s, a release above the floor', (installed) => {
    expect(refuseOldNode(installed)).toBeUndefined();
  });
});
