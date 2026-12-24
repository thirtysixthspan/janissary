import { describe, expect, it } from 'vitest';
import type { NormalizedLaunch } from '../harness/delegation/admission.js';
import { remoteEntryAdmissionRefusal } from './serve-delegation-roles.js';

const entryLaunch: NormalizedLaunch = {
  harness: 'claude', command: 'go', model: 'model-one',
};

describe('remoteEntryAdmissionRefusal', () => {
  it('admits a known model when the normalized launch carries a keep-alive setting', () => {
    expect(remoteEntryAdmissionRefusal(
      { ...entryLaunch, keepAlive: { minutes: 5, limitMinutes: 20 } },
      () => true,
    )).toBeUndefined();
    expect(remoteEntryAdmissionRefusal(
      { ...entryLaunch, keepAlive: { minutes: 5 } },
      () => true,
    )).toBeUndefined();
  });

  it('refuses a malformed setting with the bare reason fragment and no prefix', () => {
    const badInterval = remoteEntryAdmissionRefusal(
      { ...entryLaunch, keepAlive: { minutes: 0, limitMinutes: 20 } },
      () => true,
    );
    expect(badInterval).toBe('keepAlive must be a whole number of minutes, 1 or more.');
    expect(badInterval).not.toContain('Invalid harness request.');
    const tooShort = remoteEntryAdmissionRefusal(
      { ...entryLaunch, keepAlive: { minutes: 10, limitMinutes: 5 } },
      () => true,
    );
    expect(tooShort).toBe('keepAliveLimit must be at least the keepAlive interval.');
    expect(tooShort).not.toContain('Invalid harness request.');
  });
});
