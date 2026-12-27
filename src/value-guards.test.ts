import { describe, expect, it } from 'vitest';
import { isEmptyIntent, isIdIntent, isRecord, isRefreshIntent, isStringArray } from './value-guards.js';

describe('isRecord', () => {
  it.each([null, [], 'text', 42, true])('rejects %j as a record', (value) => {
    expect(isRecord(value)).toBe(false);
  });

  it('accepts a plain object', () => {
    expect(isRecord({ value: 'text' })).toBe(true);
  });
});

describe('isStringArray', () => {
  it.each([[['first', 'second']], [[]]])('accepts %j as a string array', (value) => {
    expect(isStringArray(value)).toBe(true);
  });

  it.each(['text', 42, null, [['first', 42]], [[null]]])('rejects %j as a string array', (value) => {
    expect(isStringArray(value)).toBe(false);
  });
});

describe('isEmptyIntent', () => {
  it('accepts only an empty plain object', () => {
    expect(isEmptyIntent({})).toBe(true);
  });

  it.each([[], null, 'text', 42, true, { extra: true }])('rejects %j as an empty intent', (value) => {
    expect(isEmptyIntent(value)).toBe(false);
  });
});

describe('isRefreshIntent', () => {
  it('accepts only an empty plain object', () => {
    expect(isRefreshIntent({})).toBe(true);
  });

  it.each([[], null, 'text', 42, true, { extra: true }])('rejects %j as a refresh intent', (value) => {
    expect(isRefreshIntent(value)).toBe(false);
  });
});

describe('isIdIntent', () => {
  it('accepts an object whose only key is a string id', () => {
    expect(isIdIntent({ id: 'first' })).toBe(true);
  });

  it.each([
    { id: 'first', extra: true }, { id: 42 }, {}, [], null, 'text',
  ])('rejects %j as an id intent', (value) => {
    expect(isIdIntent(value)).toBe(false);
  });
});
