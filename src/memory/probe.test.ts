import { describe, expect, it } from 'vitest';
import { isEngineNestingError, matchExceedsEngineDepth } from './probe.js';

describe('matchExceedsEngineDepth', () => {
  it('reports a match whose nesting overflows the engine parser stack', () => {
    expect(matchExceedsEngineDepth(`${'('.repeat(99)}"a"${')'.repeat(99)}`)).toBe(true);
  });

  it('reports a match the engine can parse as within its depth', () => {
    expect(matchExceedsEngineDepth('"a" AND ("b" OR "c")')).toBe(false);
    expect(matchExceedsEngineDepth(`${'('.repeat(97)}"a"${')'.repeat(97)}`)).toBe(false);
  });

  it('rethrows an engine error that is not about nesting', () => {
    expect(() => matchExceedsEngineDepth('(')).toThrow(/fts5: syntax error/);
  });
});

describe('isEngineNestingError', () => {
  it.each(['fts5: parser stack overflow', 'fts5 expression tree is too large (maximum depth 256)'])('accepts %s as a nesting error', (message) => {
    expect(isEngineNestingError(new Error(message))).toBe(true);
  });

  it('rejects other errors and non-errors', () => {
    expect(isEngineNestingError(new Error('fts5: syntax error near "("'))).toBe(false);
    expect(isEngineNestingError('parser stack overflow')).toBe(false);
  });
});
