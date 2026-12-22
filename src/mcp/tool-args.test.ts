import { describe, expect, it } from 'vitest';
import { givenString, hasAnyField } from './tool-args.js';

describe('hasAnyField', () => {
  it('finds a present key', () => {
    expect(hasAnyField({ action: 'text', path: 'notes.txt' }, ['path'])).toBe(true);
  });

  it('counts a present key holding undefined as present', () => {
    expect(hasAnyField({ action: 'text', path: undefined }, ['path'])).toBe(true);
  });

  it('finds none when every listed key is absent', () => {
    expect(hasAnyField({ action: 'text', text: 'Hello.' }, ['path', 'url'])).toBe(false);
  });

  it('finds none in an empty field list', () => {
    expect(hasAnyField({ action: 'text', path: 'notes.txt' }, [])).toBe(false);
  });
});

describe('givenString', () => {
  it.each(['Hello.', ''])('returns the string %j unchanged', (value) => {
    expect(givenString(value)).toBe(value);
  });

  it.each([3, undefined, { text: 'Hello.' }])('returns undefined for the non-string %j', (value) => {
    expect(givenString(value)).toBeUndefined();
  });
});
