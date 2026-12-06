import { describe, expect, it } from 'vitest';
import {
  NON_TERMINAL_RUN_STATUSES,
  RUN_STATUSES,
  TERMINAL_RUN_STATUSES,
  type RunRecord,
} from './run-record.js';
import { RunRegistry } from './run-registry.js';
import {
  attachRunChild,
  settleRun,
  setRunClarification,
  setRunProgress,
  transitionRun,
} from './run-settlement.js';
import { isTerminalRunStatus, projectRunList, projectRunResult, projectRunStatus } from './run-status.js';

const caller = { label: 'caller', incarnation: 'caller-one' };
const child = { label: 'child', processId: 'pty-one' };

function clock(start = Date.UTC(2026, 0, 1)): () => string {
  let tick = 0;
  return () => new Date(start + tick++ * 1000).toISOString();
}

function running(registry: RunRegistry, now: () => string, runId = 'run-1'): RunRecord {
  const record = registry.publish({ runId, caller, now: now() });
  attachRunChild(record, child, now());
  transitionRun(record, { status: 'running', now: now() });
  return record;
}

describe('run records and settlement', () => {
  it('publishes a record before provisioning begins with provisioning as the initial status', () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = registry.publish({ runId: 'run-1', caller, now: now() });
    expect(projectRunStatus(record)).toEqual({
      runId: 'run-1',
      status: 'provisioning',
      reason: '',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(projectRunResult(record)).not.toHaveProperty('runLink');
  });

  it('projects an empty list as runs: [] and a populated entry with exactly the shared shape', () => {
    const now = clock();
    const registry = new RunRegistry();
    expect(projectRunList([])).toEqual({ runs: [] });
    expect(registry.list(caller)).toEqual({ runs: [] });
    const record = registry.publish({ runId: 'run-1', caller, now: now() });
    record.resumeAt = '2026-01-01T00:05:00.000Z';
    const [entry] = registry.list(caller).runs;
    expect(entry).toEqual({
      runId: 'run-1',
      status: 'provisioning',
      reason: '',
      updatedAt: '2026-01-01T00:00:00.000Z',
      resumeAt: '2026-01-01T00:05:00.000Z',
    });
    expect(Object.keys(entry!)).toEqual(['runId', 'status', 'reason', 'updatedAt', 'resumeAt']);
  });

  it('round-trips every status value through the projection unchanged', () => {
    const now = clock();
    const registry = new RunRegistry();
    for (const status of RUN_STATUSES) {
      const record = registry.publish({ runId: `run-${status}`, caller, now: now() });
      record.status = status;
      expect(projectRunStatus(record).status).toBe(status);
      expect(isTerminalRunStatus(status)).toBe((TERMINAL_RUN_STATUSES as readonly string[]).includes(status));
    }
  });

  it('classifies every status exactly once as terminal or non-terminal', () => {
    for (const status of RUN_STATUSES) {
      const terminal = (TERMINAL_RUN_STATUSES as readonly string[]).includes(status);
      const nonTerminal = (NON_TERMINAL_RUN_STATUSES as readonly string[]).includes(status);
      expect(terminal).not.toBe(nonTerminal);
    }
    expect(new Set(RUN_STATUSES).size).toBe(RUN_STATUSES.length);
  });

  it('transitions every non-terminal status and settles every terminal status', () => {
    const now = clock();
    const registry = new RunRegistry();
    for (const status of NON_TERMINAL_RUN_STATUSES) {
      const record = registry.publish({ runId: `run-transition-${status}`, caller, now: now() });
      expect(transitionRun(record, { status, now: now() })).toBe(true);
      expect(record.status).toBe(status);
      expect(record.terminalStatus).toBeUndefined();
    }
    for (const status of TERMINAL_RUN_STATUSES) {
      const record = registry.publish({ runId: `run-settle-${status}`, caller, now: now() });
      attachRunChild(record, child, now());
      expect(settleRun(record, { status, now: now(), from: child })).toBe(true);
      expect(record.status).toBe(status);
      expect(record.terminalStatus).toBe(status);
    }
  });

  it('settles a completion from the child and refuses one from another identity', () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = running(registry, now);
    expect(settleRun(record, {
      status: 'completed',
      answer: 'done',
      now: now(),
      from: { label: 'child', processId: 'another-pty' },
    })).toBe(false);
    expect(record.status).toBe('running');
    expect(settleRun(record, { status: 'completed', answer: 'done', now: now(), from: child })).toBe(true);
    expect(record.status).toBe('completed');
    expect(record.terminalStatus).toBe('completed');

    const unpublishedChild = registry.publish({ runId: 'run-2', caller, now: now() });
    expect(settleRun(unpublishedChild, { status: 'completed', now: now(), from: child })).toBe(false);
  });

  it('settles provisioning failure, early exit, cancellation, and deadline with their reasons', () => {
    const now = clock();
    const registry = new RunRegistry();
    const cases = [
      { status: 'failed', reason: 'Clone failed.' },
      { status: 'failed', reason: 'Child exited before completion.' },
      { status: 'cancelled', reason: 'Caller cancelled.' },
      { status: 'timed_out', reason: 'Deadline reached.' },
    ] as const;
    for (const [index, example] of cases.entries()) {
      const record = registry.publish({ runId: `run-${index}`, caller, now: now() });
      expect(settleRun(record, { ...example, now: now() })).toBe(true);
      expect(record.status).toBe(example.status);
      expect(projectRunStatus(record).reason).toBe(example.reason);
    }
  });

  it('keeps the first terminal outcome in every race and ignores the loser', () => {
    const now = clock();
    const registry = new RunRegistry();
    for (const first of TERMINAL_RUN_STATUSES) {
      for (const second of TERMINAL_RUN_STATUSES) {
        if (first === second) continue;
        const record = running(registry, now, `run-${first}-${second}`);
        const firstAnswer = first === 'completed' ? 'first answer' : undefined;
        expect(settleRun(record, {
          status: first,
          answer: firstAnswer,
          reason: `${first} reason`,
          now: now(),
          from: child,
        })).toBe(true);
        const settled = projectRunStatus(record);
        expect(settleRun(record, {
          status: second,
          answer: 'second answer',
          reason: `${second} reason`,
          now: now(),
          from: child,
        })).toBe(false);
        expect(projectRunStatus(record)).toEqual(settled);
        expect(record.answer).toBe(firstAnswer);
      }
    }
  });

  it('replaces progress with the latest update only', () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = running(registry, now);
    expect(setRunProgress(record, 'reading files', now())).toBe(true);
    expect(setRunProgress(record, 'writing tests', now())).toBe(true);
    expect(record.progress).toBe('writing tests');
  });

  it('returns empty and multiline answers exactly as submitted', () => {
    const now = clock();
    const registry = new RunRegistry();
    const empty = running(registry, now, 'run-empty');
    settleRun(empty, { status: 'completed', answer: '', now: now(), from: child });
    expect(projectRunResult(empty).answer).toBe('');
    const multiline = 'first line\nsecond line\n\nfourth line\n';
    const record = running(registry, now, 'run-multiline');
    settleRun(record, { status: 'completed', answer: multiline, now: now(), from: child });
    expect(projectRunResult(record).answer).toBe(multiline);
  });

  it('keeps the terminal snapshot and run link readable after the child tab closes', () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = running(registry, now);
    settleRun(record, { status: 'completed', answer: 'done', now: now(), from: child });
    const snapshot = projectRunResult(record);
    expect(snapshot).toMatchObject({ runLink: 'harness://runs/run-1', answer: 'done' });
    expect(registry.closeChildTab('run-1')).toBe(record);
    expect(projectRunResult(registry.get('run-1')!)).toEqual(snapshot);
  });

  it('discards records when the caller session ends and hides them from a reused label', () => {
    const now = clock();
    const registry = new RunRegistry();
    registry.publish({ runId: 'run-1', caller, now: now() });
    registry.publish({ runId: 'run-2', caller, now: now() });
    expect(registry.list(caller).runs).toHaveLength(2);
    expect(registry.discardCallerSession(caller)).toBe(2);
    expect(registry.get('run-1')).toBeUndefined();
    const reused = { label: caller.label, incarnation: 'caller-two' };
    expect(registry.list(reused)).toEqual({ runs: [] });
  });

  it('moves through the non-terminal statuses and ignores every transition after the latch', () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = registry.publish({ runId: 'run-1', caller, now: now() });
    const resumeAt = '2026-01-01T01:00:00.000Z';
    expect(transitionRun(record, { status: 'running', now: now() })).toBe(true);
    expect(transitionRun(record, {
      status: 'waiting_for_usage_limit',
      reason: 'Usage limit reached.',
      resumeAt,
      now: now(),
    })).toBe(true);
    expect(projectRunStatus(record)).toMatchObject({
      status: 'waiting_for_usage_limit',
      reason: 'Usage limit reached.',
      resumeAt,
    });
    expect(transitionRun(record, { status: 'running', now: now() })).toBe(true);
    expect(projectRunStatus(record)).not.toHaveProperty('resumeAt');
    expect(projectRunStatus(record).reason).toBe('');
    attachRunChild(record, child, now());
    settleRun(record, { status: 'cancelled', reason: 'Child tab closed.', now: now() });
    expect(transitionRun(record, { status: 'running', now: now() })).toBe(false);
    expect(projectRunStatus(record).status).toBe('cancelled');
  });

  it('clears a pending clarification when the run settles', () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = registry.publish({ runId: 'run-1', caller, now: now() });
    setRunClarification(record, { questionId: 'q-1', question: 'Which file?' }, now());
    expect(record.pendingClarification).toEqual({ questionId: 'q-1', question: 'Which file?' });
    settleRun(record, { status: 'cancelled', reason: 'Caller cancelled.', now: now() });
    expect(record.pendingClarification).toBeUndefined();
  });

  it('refuses a second record for the same run id', () => {
    const now = clock();
    const registry = new RunRegistry();
    registry.publish({ runId: 'run-1', caller, now: now() });
    expect(() => registry.publish({ runId: 'run-1', caller, now: now() })).toThrow('Run run-1 is already published.');
  });

});

// Never called: both assignments must stay type errors, and @ts-expect-error pins that.
function reassignIdentity(record: RunRecord): void {
  // @ts-expect-error A record's run id is its registry key and is fixed at publication.
  record.runId = 'run-2';
  // @ts-expect-error A record's caller owns it and is fixed at publication.
  record.caller = { label: 'other', incarnation: 'other-one' };
}
void reassignIdentity;

// Never called: a terminal outcome must stay a type error as a transition target.
function transitionToTerminal(record: RunRecord): void {
  // @ts-expect-error A terminal status is not a non-terminal transition target.
  transitionRun(record, { status: 'completed', now: '' });
}
void transitionToTerminal;
