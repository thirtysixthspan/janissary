import { describe, expect, it } from 'vitest';
import { contentType } from './content-type.js';

describe('contentType', () => {
  it('matches a table extension without regard to letter case', () => {
    expect(contentType('a.css')).toBe('text/css');
    expect(contentType('A.JPEG')).toBe('image/jpeg');
    expect(contentType('mod.Wasm')).toBe('application/wasm');
  });

  it('serves an unknown or missing extension as bytes', () => {
    expect(contentType('a.xyz')).toBe('application/octet-stream');
    expect(contentType('Makefile')).toBe('application/octet-stream');
    expect(contentType('a.constructor')).toBe('application/octet-stream');
  });
});
