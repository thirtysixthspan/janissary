import { readFileSync } from 'node:fs';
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

it('keeps the nvm selector on 24 and documents the remote floor', () => {
  const nvmrc = readFileSync(new URL('../../.nvmrc', import.meta.url), 'utf8');
  expect(nvmrc.trim().split('\n', 1)[0]).toBe('24');
  expect(nvmrc).toContain('#');
  expect(nvmrc).toContain('24.10.0');
});
