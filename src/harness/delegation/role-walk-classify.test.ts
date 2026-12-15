import { describe, expect, it } from 'vitest';
import {
  classifyRoleSignal,
  type RoleAttemptSignalState,
  type RoleSignalKind,
} from './role-walk-classify.js';

const fresh: RoleAttemptSignalState = { committed: false };
const committed: RoleAttemptSignalState = { committed: true };
const latchedLimit: RoleAttemptSignalState = { committed: false, latchedKind: 'usage-limit' };

function classify(kind: RoleSignalKind, state: RoleAttemptSignalState) {
  return classifyRoleSignal({ kind, error: `${kind} error` }, state);
}

describe('role walk classifier', () => {
  it('advances on sign-in, usage-limit before any commit, and startup-refusal', () => {
    expect(classify('sign-in', fresh)).toBe('advance');
    expect(classify('usage-limit', fresh)).toBe('advance');
    expect(classify('startup-refusal', fresh)).toBe('advance');
  });

  it('advances on usage-limit after the task was typed but before any commit', () => {
    expect(classify('usage-limit', { committed: false })).toBe('advance');
  });

  it('commits on progress, clarification, and working', () => {
    for (const kind of ['progress', 'clarification', 'working'] as const) {
      expect(classify(kind, fresh)).toBe('commit');
    }
  });

  it('advances an exit or failure ending when a limit was latched first', () => {
    expect(classify('exit', latchedLimit)).toBe('advance');
    expect(classify('failure', latchedLimit)).toBe('advance');
  });

  it('advances on sign-in and startup-refusal when a limit was latched first', () => {
    expect(classify('sign-in', latchedLimit)).toBe('advance');
    expect(classify('startup-refusal', latchedLimit)).toBe('advance');
  });

  it('settles an unexplained exit and a plain failure with no latch', () => {
    expect(classify('exit', fresh)).toBe('settle');
    expect(classify('failure', fresh)).toBe('settle');
  });

  it('settles every eligible signal and every ending after a commit', () => {
    for (const kind of ['sign-in', 'usage-limit', 'startup-refusal', 'exit', 'failure'] as const) {
      expect(classify(kind, committed)).toBe('settle');
    }
  });

  it('ignores repeats of the latched kind and further commit signals after a commit', () => {
    expect(classify('usage-limit', latchedLimit)).toBe('ignore');
    for (const kind of ['progress', 'clarification', 'working'] as const) {
      expect(classify(kind, committed)).toBe('ignore');
    }
  });

  it('ignores a commit signal after an eligible signal latched', () => {
    for (const kind of ['progress', 'clarification', 'working'] as const) {
      expect(classify(kind, latchedLimit)).toBe('ignore');
    }
  });
});
