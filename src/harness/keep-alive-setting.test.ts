import { describe, it, expect } from 'vitest';
import {
  KEEP_ALIVE_STATES,
  checkKeepAliveSetting,
  isKeepAliveSetting,
  readKeepAliveMinutes,
} from './keep-alive-setting.js';

describe('KEEP_ALIVE_STATES', () => {
  it('is exactly waiting, active, paused, and ended', () => {
    expect(KEEP_ALIVE_STATES).toEqual(['waiting', 'active', 'paused', 'ended']);
  });
});

describe('checkKeepAliveSetting', () => {
  it('accepts no setting, a bare interval, a limit, and a limit equal to the interval', () => {
    expect(checkKeepAliveSetting(undefined, undefined)).toBeUndefined();
    expect(checkKeepAliveSetting(1, undefined)).toBeUndefined();
    expect(checkKeepAliveSetting(5, 10)).toBeUndefined();
    expect(checkKeepAliveSetting(5, 5)).toBeUndefined();
    expect(checkKeepAliveSetting(Number.MAX_SAFE_INTEGER, undefined)).toBeUndefined();
    expect(checkKeepAliveSetting(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toBeUndefined();
    expect(checkKeepAliveSetting(5, Number.MAX_SAFE_INTEGER)).toBeUndefined();
  });

  it.each([0, 1.5, -1, Number.MAX_SAFE_INTEGER + 1, NaN])(
    'refuses %s as a bad interval',
    (minutes) => {
      expect(checkKeepAliveSetting(minutes, undefined)).toBe('bad-interval');
    },
  );

  it('refuses a bad limit beside a valid interval as a bad limit', () => {
    expect(checkKeepAliveSetting(5, 0)).toBe('bad-limit');
    expect(checkKeepAliveSetting(5, 2.5)).toBe('bad-limit');
    expect(checkKeepAliveSetting(5, Number.MAX_SAFE_INTEGER + 1)).toBe('bad-limit');
  });

  it('refuses a valid limit alone as limit-without-interval, and a bad limit alone as bad-limit', () => {
    expect(checkKeepAliveSetting(undefined, 5)).toBe('limit-without-interval');
    expect(checkKeepAliveSetting(undefined, 0)).toBe('bad-limit');
  });

  it('refuses a limit shorter than the interval, and a bad interval before a bad limit', () => {
    expect(checkKeepAliveSetting(10, 5)).toBe('limit-too-short');
    expect(checkKeepAliveSetting(0, 0)).toBe('bad-interval');
  });
});

describe('readKeepAliveMinutes', () => {
  it('reads plain digits, leading zeros, and surrounding whitespace', () => {
    expect(readKeepAliveMinutes('5')).toBe(5);
    expect(readKeepAliveMinutes('007')).toBe(7);
    expect(readKeepAliveMinutes('  12  ')).toBe(12);
    expect(readKeepAliveMinutes(String(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
  });

  it.each(['0', '00', '5m', '1e2', '+5', '-5', '5.0', '', ' '.repeat(3)])('refuses the typed value %j', (text) => {
    expect(readKeepAliveMinutes(text)).toBeUndefined();
  });

  it('refuses a digit string past the largest safe integer', () => {
    expect(readKeepAliveMinutes(String(Number.MAX_SAFE_INTEGER + 1))).toBeUndefined();
    expect(readKeepAliveMinutes('99999999999999999999')).toBeUndefined();
  });
});

describe('isKeepAliveSetting', () => {
  it('accepts a setting with and without a limit, and one carrying an extra key', () => {
    expect(isKeepAliveSetting({ minutes: 5 })).toBe(true);
    expect(isKeepAliveSetting({ minutes: 5, limitMinutes: 10 })).toBe(true);
    expect(isKeepAliveSetting({ minutes: 5, limitMinutes: 5 })).toBe(true);
    expect(isKeepAliveSetting({ minutes: 5, limitMinutes: undefined })).toBe(true);
    expect(isKeepAliveSetting({ minutes: 5, extra: 'ignored' })).toBe(true);
    expect(isKeepAliveSetting({ minutes: Number.MAX_SAFE_INTEGER })).toBe(true);
    expect(isKeepAliveSetting({ minutes: Number.MAX_SAFE_INTEGER, limitMinutes: Number.MAX_SAFE_INTEGER })).toBe(true);
    expect(isKeepAliveSetting({ minutes: 5, limitMinutes: Number.MAX_SAFE_INTEGER })).toBe(true);
  });

  it.each([
    null,
    [],
    [{ minutes: 5 }],
    {},
    { minutes: 1.5 },
    { minutes: '5' },
    { minutes: 0 },
    { minutes: -1 },
    { minutes: Number.MAX_SAFE_INTEGER + 1 },
    { minutes: 5, limitMinutes: 0 },
    { minutes: 5, limitMinutes: 2.5 },
    { minutes: 5, limitMinutes: Number.MAX_SAFE_INTEGER + 1 },
    { minutes: 5, limitMinutes: '10' },
    { minutes: 10, limitMinutes: 5 },
  ])('refuses the malformed setting %j', (value) => {
    expect(isKeepAliveSetting(value)).toBe(false);
  });
});
