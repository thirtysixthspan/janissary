import { describe, it, expect } from 'vitest';
import { keepAliveLabel } from './keep-alive-label';

describe('keepAliveLabel', () => {
  it.each([
    ['active', 50, 240, 'Keep-alive: every 50 min, limit 240 min'],
    ['active', 50, undefined, 'Keep-alive: every 50 min'],
    ['waiting', 50, 240, 'Keep-alive (waiting for first turn): every 50 min, limit 240 min'],
    ['waiting', 50, undefined, 'Keep-alive (waiting for first turn): every 50 min'],
    ['paused', 50, 240, 'Keep-alive (paused): every 50 min, limit 240 min'],
    ['paused', 50, undefined, 'Keep-alive (paused): every 50 min'],
    ['ended', 50, 240, 'Keep-alive (limit reached): every 50 min, limit 240 min'],
    ['ended', 50, undefined, 'Keep-alive (limit reached): every 50 min'],
  ] as const)('reads %s with limit %s as its exact tooltip', (state, minutes, limitMinutes, expected) => {
    const setting = limitMinutes === undefined ? { minutes } : { minutes, limitMinutes };
    expect(keepAliveLabel({ setting, state })).toBe(expected);
  });

  it('reads a 1-minute interval as every 1 min, with no plural form', () => {
    expect(keepAliveLabel({
      setting: { minutes: 1, limitMinutes: 10 },
      state: 'waiting',
    })).toBe('Keep-alive (waiting for first turn): every 1 min, limit 10 min');
  });
});
