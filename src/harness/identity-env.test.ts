import { describe, it, expect } from 'vitest';
import { optionalModelAndEffort } from './identity-env.js';

describe('optionalModelAndEffort', () => {
  it('carries both the model and the effort when both are given', () => {
    expect(optionalModelAndEffort('claude-opus-5-5', 'high')).toEqual({ model: 'claude-opus-5-5', effort: 'high' });
  });

  it('has no effort key when only a model is given', () => {
    const result = optionalModelAndEffort('claude-opus-5-5', undefined);
    expect(result).toEqual({ model: 'claude-opus-5-5' });
    expect(Object.hasOwn(result, 'effort')).toBe(false);
  });

  it('has no model key when only an effort is given', () => {
    const result = optionalModelAndEffort(undefined, 'high');
    expect(result).toEqual({ effort: 'high' });
    expect(Object.hasOwn(result, 'model')).toBe(false);
  });

  it('has neither key when neither is given', () => {
    expect(Object.keys(optionalModelAndEffort(undefined, undefined))).toEqual([]);
  });
});
