import { afterEach, describe, expect, it } from 'vitest';
import { formatLocalDateTime } from './datetime.js';

const originalZone = process.env.TZ;

afterEach(() => {
  if (originalZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalZone;
});

describe('formatLocalDateTime', () => {
  it('prints a stored UTC string as local date and clock without milliseconds', () => {
    process.env.TZ = 'Asia/Tokyo';
    expect(formatLocalDateTime('2026-11-30T14:02:11.482Z')).toBe('2026-11-30 23:02:11');
    process.env.TZ = 'America/Los_Angeles';
    expect(formatLocalDateTime('2026-11-30T14:02:11.482Z')).toBe('2026-11-30 06:02:11');
  });

  it('returns undefined for a string that does not parse', () => {
    expect(formatLocalDateTime('not a date')).toBeUndefined();
    expect(formatLocalDateTime('')).toBeUndefined();
  });
});
