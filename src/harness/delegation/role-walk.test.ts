import { describe, expect, it } from 'vitest';
import { createRoleWalk, formatRoleExhaustion, type RoleWalkEntry } from './role-walk.js';

const first: RoleWalkEntry = { harness: 'claude', model: 'model-one' };
const second: RoleWalkEntry = { harness: 'codex', model: 'model-two', effort: 'low' };

describe('role walk', () => {
  it('rejects an empty entries list with a clear error instead of reading the first entry', () => {
    expect(() => createRoleWalk('Planning', [])).toThrow(new Error('The role snapshot has no entries.'));
    expect(() => createRoleWalk('Planning', [])).not.toThrow(TypeError);
  });

  it('shows the first attempt running with no servedBy and the current entry by position', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    expect(walk.role).toBe('Planning');
    expect(walk.attempts).toEqual([{ harness: 'claude', model: 'model-one', outcome: 'running' }]);
    expect(walk.attempts[0]).not.toHaveProperty('effort');
    expect(walk.attempts[0]).not.toHaveProperty('error');
    expect(walk).not.toHaveProperty('servedBy');
    expect(walk.servedBy).toBeUndefined();
    expect(walk.currentEntry()).toEqual(first);
  });

  it('copies the snapshot so later mutation of the source cannot change the walk', () => {
    const entry: RoleWalkEntry = { harness: 'claude', model: 'model-one' };
    const entries: RoleWalkEntry[] = [entry, second];
    const walk = createRoleWalk('Planning', entries);
    entry.harness = 'mutated';
    entry.model = 'mutated-model';
    entries.push({ harness: 'opencode', model: 'model-three' });
    expect(walk.currentEntry()).toEqual(first);
    expect(walk.report({ kind: 'sign-in', error: 'sign-in error' })).toEqual({ outcome: 'advance' });
    expect(walk.currentEntry()).toEqual(second);
    expect(walk.report({ kind: 'sign-in', error: 'second error' })).toEqual({ outcome: 'exhausted' });
    expect(walk.attempts).toHaveLength(2);
  });

  it('walks an exact repeat and an effort-only difference in order as separate attempts', () => {
    const repeat: RoleWalkEntry = { harness: 'claude', model: 'model-one' };
    const effortOnly: RoleWalkEntry = { harness: 'claude', model: 'model-one', effort: 'high' };
    const walk = createRoleWalk('Planning', [repeat, repeat, effortOnly]);
    expect(walk.report({ kind: 'sign-in', error: 'first failed' })).toEqual({ outcome: 'advance' });
    expect(walk.currentEntry()).toEqual(repeat);
    expect(walk.report({ kind: 'startup-refusal', error: 'second failed' })).toEqual({ outcome: 'advance' });
    expect(walk.currentEntry()).toEqual(effortOnly);
    expect(walk.report({ kind: 'progress' })).toEqual({ outcome: 'commit' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'first failed' },
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'second failed' },
      { harness: 'claude', model: 'model-one', effort: 'high', outcome: 'served' },
    ]);
    expect(walk.servedBy).toEqual(effortOnly);
  });

  it('latches a limit then advances on exit with the latched error recorded', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    expect(walk.report({ kind: 'usage-limit', error: 'Usage limit reached.' })).toEqual({ outcome: 'latched' });
    expect(walk.attempts).toEqual([{ harness: 'claude', model: 'model-one', outcome: 'running' }]);
    expect(walk.report({ kind: 'usage-limit', error: 'repeated limit' })).toEqual({ outcome: 'ignore' });
    expect(walk.report({ kind: 'exit', error: 'Child harness exited.' })).toEqual({ outcome: 'advance' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'Usage limit reached.' },
      { harness: 'codex', model: 'model-two', effort: 'low', outcome: 'running' },
    ]);
    expect(walk.currentEntry()).toEqual(second);
  });

  it('latches a limit then advances on sign-in with the sign-in error recorded', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    expect(walk.report({ kind: 'usage-limit', error: 'Usage limit reached.' })).toEqual({ outcome: 'latched' });
    expect(walk.report({ kind: 'sign-in', error: 'Codex requires sign-in.' })).toEqual({ outcome: 'advance' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'Codex requires sign-in.' },
      { harness: 'codex', model: 'model-two', effort: 'low', outcome: 'running' },
    ]);
    expect(walk.currentEntry()).toEqual(second);
  });

  it('latches a limit then advances on startup-refusal with the startup-refusal error recorded', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    expect(walk.report({ kind: 'usage-limit', error: 'Usage limit reached.' })).toEqual({ outcome: 'latched' });
    expect(walk.report({ kind: 'startup-refusal', error: 'Refused to start.' })).toEqual({ outcome: 'advance' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'Refused to start.' },
      { harness: 'codex', model: 'model-two', effort: 'low', outcome: 'running' },
    ]);
    expect(walk.currentEntry()).toEqual(second);
  });

  it('exhausts on a sign-in after a limit latched on the last entry with the sign-in error recorded', () => {
    const walk = createRoleWalk('Planning', [first]);
    expect(walk.report({ kind: 'usage-limit', error: 'Usage limit reached.' })).toEqual({ outcome: 'latched' });
    expect(walk.report({ kind: 'sign-in', error: 'Codex requires sign-in.' })).toEqual({ outcome: 'exhausted' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'failed', error: 'Codex requires sign-in.' },
    ]);
    expect(walk.currentEntry()).toBeUndefined();
  });

  it('exhausts on a startup-refusal after a limit latched on the last entry with the startup-refusal error recorded', () => {
    const walk = createRoleWalk('Planning', [first]);
    expect(walk.report({ kind: 'usage-limit', error: 'Usage limit reached.' })).toEqual({ outcome: 'latched' });
    expect(walk.report({ kind: 'startup-refusal', error: 'Refused to start.' })).toEqual({ outcome: 'exhausted' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'failed', error: 'Refused to start.' },
    ]);
    expect(walk.currentEntry()).toBeUndefined();
  });

  it('moves to served and sets servedBy once on each commit signal, omitting effort when none is stored', () => {
    for (const kind of ['progress', 'clarification', 'working'] as const) {
      const walk = createRoleWalk('Planning', [first, second]);
      expect(walk.report({ kind })).toEqual({ outcome: 'commit' });
      expect(walk.attempts).toEqual([{ harness: 'claude', model: 'model-one', outcome: 'served' }]);
      expect(walk.servedBy).toEqual(first);
      expect(walk.servedBy).not.toHaveProperty('effort');
      expect(walk.report({ kind: 'progress' })).toEqual({ outcome: 'ignore' });
      expect(walk.servedBy).toEqual(first);
    }
  });

  it('keeps servedBy in stored spelling with effort after a later failure settles', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    walk.report({ kind: 'sign-in', error: 'no auth' });
    expect(walk.report({ kind: 'working' })).toEqual({ outcome: 'commit' });
    expect(walk.report({ kind: 'failure', error: 'boom' })).toEqual({ outcome: 'settle' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'no auth' },
      { harness: 'codex', model: 'model-two', effort: 'low', outcome: 'failed', error: 'boom' },
    ]);
    expect(walk.servedBy).toEqual(second);
    expect(walk.currentEntry()).toBeUndefined();
  });

  it('settles a usage-limit reported after a commit without losing servedBy', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    walk.report({ kind: 'progress' });
    expect(walk.report({ kind: 'usage-limit', error: 'Usage limit reached.' })).toEqual({ outcome: 'settle' });
    expect(walk.attempts[0]).toEqual({
      harness: 'claude', model: 'model-one', outcome: 'failed', error: 'Usage limit reached.',
    });
    expect(walk.servedBy).toEqual(first);
    expect(walk.attempts).toHaveLength(1);
  });

  it('exhausts on an eligible ending on the last entry and ignores reports after settlement', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    walk.report({ kind: 'sign-in', error: 'first error' });
    expect(walk.report({ kind: 'startup-refusal', error: 'second error' })).toEqual({ outcome: 'exhausted' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'first error' },
      { harness: 'codex', model: 'model-two', effort: 'low', outcome: 'failed', error: 'second error' },
    ]);
    expect(walk.report({ kind: 'progress' })).toEqual({ outcome: 'ignore' });
    expect(walk.report({ kind: 'exit', error: 'late exit' })).toEqual({ outcome: 'ignore' });
    expect(walk.attempts).toHaveLength(2);
    expect(walk.servedBy).toBeUndefined();
  });

  it('settles a plain failure with no latch and ignores later reports', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    expect(walk.report({ kind: 'failure', error: 'plain failure' })).toEqual({ outcome: 'settle' });
    expect(walk.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'failed', error: 'plain failure' },
    ]);
    expect(walk.report({ kind: 'sign-in', error: 'late sign-in' })).toEqual({ outcome: 'ignore' });
    expect(walk.attempts).toHaveLength(1);
  });

  it('ignores a commit signal while a limit is latched, then advances through the latch', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    walk.report({ kind: 'usage-limit', error: 'Usage limit reached.' });
    expect(walk.report({ kind: 'progress' })).toEqual({ outcome: 'ignore' });
    expect(walk.attempts[0]?.outcome).toBe('running');
    expect(walk.servedBy).toBeUndefined();
    expect(walk.report({ kind: 'failure', error: 'child died' })).toEqual({ outcome: 'advance' });
    expect(walk.attempts[0]).toMatchObject({ outcome: 'advanced', error: 'Usage limit reached.' });
  });
});

describe('role exhaustion formatter', () => {
  it('emits the exact multi-line account in attempt order with stored spellings and no effort or prefix', () => {
    const walk = createRoleWalk('Planning', [first, second]);
    walk.report({ kind: 'sign-in', error: 'Codex requires sign-in.' });
    walk.report({ kind: 'usage-limit', error: 'Usage limit reached.' });
    walk.report({ kind: 'exit', error: 'Child harness exited.' });
    const text = formatRoleExhaustion(walk.role, walk.attempts);
    expect(text).toBe([
      'every model in the Planning role failed.',
      '- claude model-one: Codex requires sign-in.',
      '- codex model-two: Usage limit reached.',
    ].join('\n'));
    expect(text.endsWith('\n')).toBe(false);
    expect(text).not.toContain('ACP:');
    expect(text).not.toContain('low');
  });

  it('emits the header and one-entry line for a one-entry snapshot with no shortcut', () => {
    const walk = createRoleWalk('Solo', [{ harness: 'codex', model: 'model-two', effort: 'high' }]);
    expect(walk.report({ kind: 'startup-refusal', error: 'refused to start' })).toEqual({ outcome: 'exhausted' });
    expect(formatRoleExhaustion(walk.role, walk.attempts)).toBe(
      'every model in the Solo role failed.\n- codex model-two: refused to start',
    );
  });

  it('formats a supplied ledger as a pure function of role name and ledger', () => {
    expect(formatRoleExhaustion('Planning', [
      { harness: 'claude', model: 'model-one', effort: 'high', outcome: 'failed', error: 'one' },
      { harness: 'claude', model: 'model-one', outcome: 'failed', error: 'two' },
    ])).toBe('every model in the Planning role failed.\n- claude model-one: one\n- claude model-one: two');
  });
});
