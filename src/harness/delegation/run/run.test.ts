import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageBus } from '../../../bus.js';
import type { Managers } from '../../../managers.js';
import { QUESTION_CANCELLED, type QuestionAnswer } from '../../../questions.js';
import type { QuestionArgs } from '../../../mcp/question-tool.js';
import { HARNESS_NAMES, buildHarnessCommand } from '../../index.js';
import {
  admitLaunch,
  MAX_LAUNCH_TIMEOUT_MS,
  type LaunchCapabilities,
  type LaunchRequest,
  type NormalizedLaunch,
  type RoleResolution,
  type RoleSnapshot,
} from '../admission.js';
import { beginClarification, endClarification } from '../caller-question.js';
import { LocalLaunch } from '../local/launch.js';
import {
  REFUSAL_CODES,
  REFUSAL_MESSAGES,
  REMOTE_CALLER_DISCONNECTED_REASON,
  refusal,
  refusalText,
} from '../refusals.js';
import {
  createOpenCodeSession,
  openCodeSessionFor,
  selectOpenCodeSession,
  type OpenCodeSession,
  type OpenCodeSessionHost,
  type OpenCodeSessionSnapshot,
} from '../opencode-session.js';
import { runResourceResult } from './action.js';
import {
  NON_TERMINAL_RUN_STATUSES,
  RUN_STATUSES,
  TERMINAL_RUN_STATUSES,
  type RunRecord,
} from './record.js';
import { RunRegistry } from './registry.js';
import { awaitRunWorkspace, CALLER_SESSION_ENDED_REASON, RunLifecycle, type WorkspaceRequest } from './lifecycle.js';
import { RunService, type RunServiceOptions } from './service.js';
import {
  attachRunChild,
  settleRun,
  setRunClarification,
  setRunProgress,
  transitionRun,
} from './settlement.js';
import { isTerminalRunStatus, projectRunList, projectRunResult, projectRunStatus } from './status.js';
import { MAX_RESULT_WAIT_MS } from './wait.js';
import { createHarnessExecutor } from '../tool.js';
import { DELIVERY_RETRY_MS, READINESS_PROBE } from '../delivery.js';
import { localLaunchOptionsFor } from '../local/service.js';
import { RESUME_ENTRY_ID } from '../../auto/resume.js';
import type { KeepAliveSetting } from '../../keep/alive/setting.js';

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

  it('projects the latest progress and the pending clarification on every read until it clears', () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = running(registry, now);
    expect(projectRunStatus(record)).not.toHaveProperty('progress');
    expect(projectRunStatus(record)).not.toHaveProperty('questionId');
    expect(projectRunStatus(record)).not.toHaveProperty('question');
    setRunProgress(record, 'reading files', now());
    setRunProgress(record, 'writing tests', now());
    const request = { tab: 'child', kind: 'ask' as const, question: 'Which file?' };
    setRunClarification(record, { questionId: 'q-1', question: 'Which file?', arguments: request, resolve: () => {} }, now());
    const pending = { progress: 'writing tests', questionId: 'q-1', question: 'Which file?' };
    expect(projectRunStatus(record)).toMatchObject(pending);
    expect(projectRunResult(record)).toMatchObject(pending);
    expect(registry.list(caller).runs[0]).toMatchObject(pending);
    setRunClarification(record, undefined, now());
    const cleared = projectRunStatus(record);
    expect(cleared).toMatchObject({ progress: 'writing tests' });
    expect(cleared).not.toHaveProperty('questionId');
    expect(cleared).not.toHaveProperty('question');
  });

  it('keeps the same snapshots and actions for a run launched with events false', () => {
    const now = clock();
    const { service } = launchService({ now });
    const offOutcome = service.launch(caller, { harness: 'claude', command: 'off', events: false });
    const onOutcome = service.launch(caller, { harness: 'claude', command: 'on' });
    assert('receipt' in offOutcome && 'receipt' in onOutcome, 'Expected receipts.');
    const offRecord = service.get(offOutcome.receipt.runId)!;
    const onRecord = service.get(onOutcome.receipt.runId)!;
    const pending = { progress: 'writing tests', questionId: 'q-1', question: 'Which file?' };
    for (const record of [offRecord, onRecord]) {
      attachRunChild(record, child, now());
      transitionRun(record, { status: 'running', now: now() });
      setRunProgress(record, pending.progress, now());
      const request = { tab: 'child', kind: 'ask' as const, question: pending.question };
      setRunClarification(record, {
        questionId: pending.questionId, question: pending.question, arguments: request, resolve: () => {},
      }, now());
    }

    const statusOff = projectRunStatus(offRecord);
    const statusOn = projectRunStatus(onRecord);
    expect(Object.keys(statusOff)).toEqual(Object.keys(statusOn));
    expect(statusOff).toMatchObject(pending);
    expect(statusOff).not.toHaveProperty('events');
    expect(statusOff).not.toHaveProperty('eventsOff');

    const listed = service.list(caller).runs;
    const listOff = listed.find((entry) => entry.runId === offRecord.runId)!;
    const listOn = listed.find((entry) => entry.runId === onRecord.runId)!;
    expect(Object.keys(listOff)).toEqual(Object.keys(listOn));
    expect(listOff).toMatchObject(pending);
    expect(listOff).not.toHaveProperty('events');
    expect(listOff).not.toHaveProperty('eventsOff');

    const resultOff = projectRunResult(offRecord);
    expect(Object.keys(resultOff)).toEqual(Object.keys(projectRunResult(onRecord)));
    expect(resultOff).toMatchObject(pending);
    expect(resultOff).not.toHaveProperty('events');
    expect(resultOff).not.toHaveProperty('eventsOff');

    expect(service.send(offRecord.runId, caller, 'more')).toHaveProperty('record');
    expect(service.send(onRecord.runId, caller, 'more')).toHaveProperty('record');
    expect(offRecord.delivery?.prompts).toHaveLength(2);
    expect(onRecord.delivery?.prompts).toHaveLength(2);
    expect(offRecord.delivery?.prompts[1]).toBe(onRecord.delivery?.prompts[1]);
    expect(service.cancel(offRecord.runId)).toBe(service.cancel(onRecord.runId));
    expect(offRecord.status).toBe(onRecord.status);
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
    const request = { tab: 'child', kind: 'ask' as const, question: 'Which file?' };
    const heldAt = now();
    const pending = { questionId: 'q-1', question: 'Which file?', arguments: request, resolve: () => {} };
    setRunClarification(record, pending, heldAt);
    expect(record.pendingClarification).toEqual(pending);
    expect(record.updatedAt).toBe(heldAt);
    const settledAt = now();
    settleRun(record, { status: 'cancelled', reason: 'Caller cancelled.', now: settledAt });
    expect(record.pendingClarification).toBeUndefined();
    expect(record.updatedAt).toBe(settledAt);
    expect(
      setRunClarification(record, { questionId: 'q-2', question: 'Again?', arguments: request, resolve: () => {} }, now()),
    ).toBe(false);
    expect(record.pendingClarification).toBeUndefined();
  });

  it('holds and clears a caller question through the settlement helper', async () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = registry.publish({ runId: 'run-1', caller, now: now() });
    const publishedAt = record.updatedAt;
    const request = { tab: 'child', kind: 'ask' as const, question: 'Which file?' };
    const answers: string[] = [];
    const questionId = await beginClarification(
      record,
      request,
      (answer) => { answers.push(answer); },
      new AbortController().signal,
      now,
    );
    expect(questionId).toBeDefined();
    expect(record.pendingClarification)
      .toMatchObject({ questionId, question: 'Which file?', arguments: request });
    expect(record.updatedAt).not.toBe(publishedAt);
    const heldAt = record.updatedAt;
    endClarification(record, questionId!, 'the answer', now);
    expect(record.pendingClarification).toBeUndefined();
    expect(record.updatedAt).not.toBe(heldAt);
    expect(answers).toEqual(['the answer']);
  });

  it('queues a second caller question until the first clears', async () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = registry.publish({ runId: 'run-1', caller, now: now() });
    const signal = new AbortController().signal;
    const ask = (question: string): Promise<string | undefined> =>
      beginClarification(record, { tab: 'child', kind: 'ask', question }, () => {}, signal, now);
    const first = await ask('First?');
    const second = ask('Second?');
    expect(record.pendingClarification?.questionId).toBe(first);
    endClarification(record, first!, QUESTION_CANCELLED, now);
    const secondId = await second;
    expect(secondId).toBeDefined();
    expect(record.pendingClarification?.questionId).toBe(secondId);
    endClarification(record, secondId!, QUESTION_CANCELLED, now);
    expect(record.pendingClarification).toBeUndefined();
  });

  it('refuses to hold a caller question on a settled run', async () => {
    const now = clock();
    const registry = new RunRegistry();
    const record = registry.publish({ runId: 'run-1', caller, now: now() });
    settleRun(record, { status: 'cancelled', now: now() });
    const questionId = await beginClarification(
      record,
      { tab: 'child', kind: 'ask', question: 'Too late?' },
      () => {},
      new AbortController().signal,
      now,
    );
    expect(questionId).toBeUndefined();
    expect(record.pendingClarification).toBeUndefined();
  });

  it('refuses a second record for the same run id', () => {
    const now = clock();
    const registry = new RunRegistry();
    registry.publish({ runId: 'run-1', caller, now: now() });
    expect(() => registry.publish({ runId: 'run-1', caller, now: now() })).toThrow('Run run-1 is already published.');
  });

});

function idSequence(): () => string {
  let next = 0;
  return () => `run-${++next}`;
}

function launchService(overrides: Partial<RunServiceOptions> = {}): {
  service: RunService;
  workspaceRequests: RunRecord[];
} {
  const workspaceRequests: RunRecord[] = [];
  const service = new RunService({
    now: clock(),
    newRunId: idSequence(),
    startRun: (record) => { workspaceRequests.push(record); },
    capabilities: launchCapabilities(),
    ...overrides,
  });
  return { service, workspaceRequests };
}

function identityCaller(
  identity?: { sourceId: string; incarnation?: string },
): { label: string; incarnation: string } | undefined {
  return identity?.incarnation === undefined
    ? undefined
    : { label: identity.sourceId, incarnation: identity.incarnation };
}

describe('clarification answers', () => {
  async function waiting(
    now: () => string,
    request?: QuestionArgs,
  ): Promise<{ service: RunService; record: RunRecord; answers: QuestionAnswer[]; questionId: string }> {
    const { service } = launchService({ now });
    const outcome = service.launch(caller, { harness: 'claude', command: 'go' });
    if (!('receipt' in outcome)) throw new Error('Expected a receipt.');
    const record = service.get(outcome.receipt.runId)!;
    const answers: QuestionAnswer[] = [];
    const questionId = await beginClarification(
      record,
      request ?? { tab: 'child', kind: 'ask', question: 'Which port?' },
      (answer) => { answers.push(answer); },
      new AbortController().signal,
      now,
    );
    if (questionId === undefined) throw new Error('Expected a pending question.');
    return { service, record, answers, questionId };
  }

  it('settles the matching pending question with the caller answer', async () => {
    const now = clock();
    const { service, record, answers, questionId } = await waiting(now);

    expect(service.answer(record.runId, caller, questionId, '3000')).toHaveProperty('record');

    expect(answers).toEqual(['3000']);
    expect(record.pendingClarification).toBeUndefined();
  });

  it('refuses an answer for the wrong question id and leaves the question pending', async () => {
    const now = clock();
    const { service, record, answers, questionId } = await waiting(now);

    expect(service.answer(record.runId, caller, 'question-999', '3000'))
      .toMatchObject({ refusal: { error: 'invalid_state' } });
    expect(record.pendingClarification?.questionId).toBe(questionId);
    expect(answers).toEqual([]);

    endClarification(record, questionId, QUESTION_CANCELLED, now);
    expect(answers).toEqual([QUESTION_CANCELLED]);
  });

  it('refuses a second answer for the same question', async () => {
    const now = clock();
    const { service, record, answers, questionId } = await waiting(now);

    expect(service.answer(record.runId, caller, questionId, '3000')).toHaveProperty('record');
    expect(service.answer(record.runId, caller, questionId, '4000'))
      .toMatchObject({ refusal: { error: 'invalid_state' } });

    expect(answers).toEqual(['3000']);
  });

  it('refuses an invalid answer for the question kind and keeps it pending', async () => {
    const now = clock();
    const { service, record, answers, questionId } = await waiting(now, {
      tab: 'child',
      kind: 'approve',
      question: 'Deploy?',
      options: ['Staging'],
    });

    expect(service.answer(record.runId, caller, questionId, 'Production'))
      .toMatchObject({ refusal: { error: 'invalid_state' } });
    expect(record.pendingClarification?.questionId).toBe(questionId);

    expect(service.answer(record.runId, caller, questionId, 'Staging')).toHaveProperty('record');
    expect(answers).toEqual(['Staging']);
  });

  it('refuses an answer from a caller that does not own the run', async () => {
    const now = clock();
    const { service, record, questionId } = await waiting(now);

    expect(service.answer(record.runId, { label: caller.label, incarnation: 'other' }, questionId, '3000'))
      .toEqual({ refusal: refusal('run_not_found') });
    expect(record.pendingClarification?.questionId).toBe(questionId);

    endClarification(record, questionId, QUESTION_CANCELLED, now);
  });

  it('settles a batch only with a complete, valid id-keyed answer', async () => {
    const now = clock();
    const { service, record, answers, questionId } = await waiting(now, {
      tab: 'child',
      kind: 'batch',
      questions: [
        { id: 'release', kind: 'approve', question: 'Release?', options: ['Stable'] },
        { id: 'notes', kind: 'ask', question: 'Notes?' },
      ],
    });
    const invalid = [
      'not json',
      JSON.stringify({ release: 'Stable' }),
      JSON.stringify({ release: 'Stable', notes: 'ship it', extra: 'no' }),
      JSON.stringify({ release: 'Nightly', notes: 'ship it' }),
    ];
    for (const answer of invalid) {
      expect(service.answer(record.runId, caller, questionId, answer))
        .toMatchObject({ refusal: { error: 'invalid_state' } });
    }
    expect(record.pendingClarification?.questionId).toBe(questionId);

    const valid = { release: 'Stable', notes: 'ship it' };
    expect(service.answer(record.runId, caller, questionId, JSON.stringify(valid))).toHaveProperty('record');
    expect(answers).toEqual([valid]);
  });

  it('settles a batch whose id is a prototype key', async () => {
    const now = clock();
    const { service, record, answers, questionId } = await waiting(now, {
      tab: 'child',
      kind: 'batch',
      questions: [{ id: '__proto__', kind: 'ask', question: 'Value?' }],
    });

    expect(service.answer(record.runId, caller, questionId, '{"__proto__":"value","extra":"no"}'))
      .toMatchObject({ refusal: { error: 'invalid_state' } });
    expect(record.pendingClarification?.questionId).toBe(questionId);

    expect(service.answer(record.runId, caller, questionId, '{"__proto__":"value"}')).toHaveProperty('record');
    expect(record.pendingClarification).toBeUndefined();
    expect(answers).toHaveLength(1);
    const settled = answers[0];
    assert(typeof settled !== 'string' && !Array.isArray(settled), 'Expected a batch answer object.');
    expect(Object.hasOwn(settled, '__proto__')).toBe(true);
    expect(settled['__proto__']).toBe('value');
  });

  it('releases the waiting child when the run settles', async () => {
    const now = clock();
    const { record, answers } = await waiting(now);

    settleRun(record, { status: 'cancelled', reason: 'Caller cancelled.', now: now() });

    expect(answers).toEqual([QUESTION_CANCELLED]);
    expect(record.pendingClarification).toBeUndefined();
  });
});

describe('launch admission', () => {
  it('admits a command with no context and omits every absent optional field', () => {
    const admitted = admitLaunch({ harness: 'claude', command: 'fix it' });
    expect(admitted).toEqual({ launch: { harness: 'claude', command: 'fix it' } });
    assert('launch' in admitted, 'Expected an admitted launch.');
    expect(Object.keys(admitted.launch)).toEqual(['harness', 'command']);
  });

  it('admits a blank context and keeps a multiline context verbatim', () => {
    expect(admitLaunch({ harness: 'codex', command: 'go', context: '' }))
      .toEqual({ launch: { harness: 'codex', command: 'go', context: '' } });
    const multiline = '  first line\n\nsecond\tline  \n';
    const admitted = admitLaunch({ harness: 'codex', command: 'go', context: multiline });
    assert('launch' in admitted, 'Expected an admitted launch.');
    expect(admitted.launch.context).toBe(multiline);
  });

  it('accepts every catalog harness and refuses an unknown one', () => {
    for (const harness of HARNESS_NAMES) {
      expect(admitLaunch({ harness, command: 'go' })).toHaveProperty('launch');
    }
    for (const harness of ['Claude', 'other', '']) {
      expect(admitLaunch({ harness, command: 'go' }))
        .toMatchObject({ refusal: { error: 'invalid_request' } });
    }
  });

  it('refuses a blank or missing command', () => {
    for (const command of ['', '   \n\t ']) {
      expect(admitLaunch({ harness: 'claude', command }))
        .toMatchObject({ refusal: { error: 'invalid_request' } });
    }
    expect(admitLaunch({ harness: 'claude' } as LaunchRequest))
      .toMatchObject({ refusal: { error: 'invalid_request' } });
  });

  it('checks a supplied memory id with the memory store pattern', () => {
    const memoryId = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
    expect(admitLaunch({ harness: 'claude', command: 'go', memoryId })).toHaveProperty('launch');
    const malformed = ['not-a-uuid', memoryId.toUpperCase(), '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a4'];
    for (const bad of malformed) {
      expect(admitLaunch({ harness: 'claude', command: 'go', memoryId: bad }))
        .toMatchObject({ refusal: { error: 'invalid_request' } });
    }
  });

  it('admits a whole timeout up to 24 hours and refuses anything outside it', () => {
    for (const timeoutMs of [0, 1, MAX_LAUNCH_TIMEOUT_MS]) {
      expect(admitLaunch({ harness: 'claude', command: 'go', timeoutMs })).toHaveProperty('launch');
    }
    const outside = [-1, 1.5, MAX_LAUNCH_TIMEOUT_MS + 1, NaN, Infinity];
    for (const timeoutMs of outside) {
      expect(admitLaunch({ harness: 'claude', command: 'go', timeoutMs }))
        .toMatchObject({ refusal: { error: 'invalid_request' } });
    }
  });

  it('refuses a blank request id and admits a normal one', () => {
    expect(admitLaunch({ harness: 'claude', command: 'go', requestId: 'req-1' }))
      .toEqual({ launch: { harness: 'claude', command: 'go', requestId: 'req-1' } });
    for (const requestId of ['', '   \n\t ']) {
      expect(admitLaunch({ harness: 'claude', command: 'go', requestId }))
        .toMatchObject({ refusal: { error: 'invalid_request' } });
    }
  });

  it('keeps events false in the normalized launch and drops an explicit true', () => {
    expect(admitLaunch({ harness: 'claude', command: 'go', events: false }))
      .toEqual({ launch: { harness: 'claude', command: 'go', events: false } });
    expect(admitLaunch({ harness: 'claude', command: 'go', events: true }))
      .toEqual({ launch: { harness: 'claude', command: 'go' } });
  });

  it('refuses a non-boolean events with a bare invalid_request refusal', () => {
    for (const events of ['false', 0, null]) {
      expect(admitLaunch({
        harness: 'claude', command: 'go', events: events as unknown as boolean,
      })).toEqual({
        refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request },
      });
    }
  });

  it('normalizes a keep-alive pair into a setting object for harness and role launches', () => {
    expect(admitLaunch({ harness: 'claude', command: 'go', keepAlive: 5, keepAliveLimit: 20 }))
      .toEqual({ launch: { harness: 'claude', command: 'go', keepAlive: { minutes: 5, limitMinutes: 20 } } });
    const snapshot: RoleSnapshot = { name: 'planning', entries: [{ harness: 'claude', model: 'model-one' }] };
    const resolveRole = vi.fn((): RoleResolution => snapshot);
    const capabilities: LaunchCapabilities = { ...launchCapabilities(), resolveRole };
    expect(admitLaunch({ role: 'planning', command: 'go', keepAlive: 5, keepAliveLimit: 20 }, capabilities)).toEqual({
      launch: { role: 'planning', command: 'go', keepAlive: { minutes: 5, limitMinutes: 20 } },
      snapshot,
    });
    expect(resolveRole).toHaveBeenCalledWith('planning');
  });

  it('admits an interval alone without a limit and a limit equal to the interval', () => {
    expect(admitLaunch({ harness: 'claude', command: 'go', keepAlive: 5 }))
      .toEqual({ launch: { harness: 'claude', command: 'go', keepAlive: { minutes: 5 } } });
    expect(admitLaunch({ harness: 'claude', command: 'go', keepAlive: 5, keepAliveLimit: 5 }))
      .toEqual({ launch: { harness: 'claude', command: 'go', keepAlive: { minutes: 5, limitMinutes: 5 } } });
  });

  it('refuses each bad keep-alive rule with its exact reason for harness and role launches', () => {
    const intervalReason = 'keepAlive must be a whole number of minutes, 1 or more.';
    const limitReason = 'keepAliveLimit must be a whole number of minutes, 1 or more.';
    const badValues = [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '5' as unknown as number, null as unknown as number];
    const cases: Array<{ fields: Partial<LaunchRequest>; reason: string }> = [
      ...badValues.map((keepAlive) => ({ fields: { keepAlive }, reason: intervalReason })),
      ...badValues.map((keepAliveLimit) => ({ fields: { keepAlive: 5, keepAliveLimit }, reason: limitReason })),
      { fields: { keepAliveLimit: 0 }, reason: limitReason },
      { fields: { keepAliveLimit: 10 }, reason: 'keepAliveLimit requires keepAlive.' },
      { fields: { keepAlive: 10, keepAliveLimit: 5 }, reason: 'keepAliveLimit must be at least the keepAlive interval.' },
    ];
    for (const { fields, reason } of cases) {
      const expected = {
        refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request, reason },
      };
      expect(admitLaunch({ harness: 'claude', command: 'go', ...fields })).toEqual(expected);
      const resolveRole = vi.fn((): RoleResolution => ({
        name: 'planning', entries: [{ harness: 'claude', model: 'model-one' }],
      }));
      const capabilities: LaunchCapabilities = { ...launchCapabilities(), resolveRole };
      const refused = admitLaunch({ role: 'planning', command: 'go', ...fields }, capabilities);
      expect(refused).toEqual(expected);
      assert('refusal' in refused, 'Expected a refusal.');
      expect(refusalText(refused.refusal)).toBe(`Invalid harness request. ${reason}`);
      expect(resolveRole).not.toHaveBeenCalled();
    }
  });

  it('admits a role launch with its snapshot beside a verbatim supplied role and no harness', () => {
    const snapshot: RoleSnapshot = {
      name: 'planning',
      entries: [
        { harness: 'claude', model: 'model-one' },
        { harness: 'claude', model: 'model-one' },
        { harness: 'claude', model: 'model-one', effort: 'high' },
        { harness: 'codex', model: 'model-two', effort: 'low' },
      ],
    };
    const resolveRole = vi.fn((): RoleResolution => snapshot);
    const capabilities: LaunchCapabilities = { ...launchCapabilities(), resolveRole };
    expect(admitLaunch({ role: '  Planning  ', command: 'go' }, capabilities)).toEqual({
      launch: { role: '  Planning  ', command: 'go' },
      snapshot,
    });
    expect(resolveRole).toHaveBeenCalledWith('  Planning  ');
  });

  it('refuses a blank or non-string role with its reason and a role conflict bare', () => {
    const capabilities: LaunchCapabilities = {
      ...launchCapabilities(),
      resolveRole: () => ({ name: 'planning', entries: [{ harness: 'claude', model: 'model-one' }] }),
    };
    for (const role of ['', '  \n\t ', 7 as unknown as string, null as unknown as string]) {
      expect(admitLaunch({ role, command: 'go' }, capabilities)).toEqual({
        refusal: {
          error: 'invalid_request',
          message: REFUSAL_MESSAGES.invalid_request,
          reason: 'role must not be blank.',
        },
      });
    }
    const conflicts: LaunchRequest[] = [
      { role: 'planning', harness: 'claude', command: 'go' },
      { role: 'planning', harness: '', command: 'go' },
      { role: 'planning', model: 'model-one', command: 'go' },
      { role: 'planning', effort: 'high', command: 'go' },
    ];
    for (const request of conflicts) {
      expect(admitLaunch(request, capabilities)).toEqual({
        refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request },
      });
    }
    expect(admitLaunch({ command: 'go' }, capabilities)).toMatchObject({
      refusal: { error: 'invalid_request', reason: 'Unknown harness.' },
    });
  });

  it('refuses a role launch when the capabilities carry no role resolver', () => {
    for (const capabilities of [launchCapabilities(), undefined]) {
      expect(admitLaunch({ role: 'planning', command: 'go' }, capabilities)).toEqual({
        refusal: {
          error: 'invalid_request',
          message: REFUSAL_MESSAGES.invalid_request,
          reason: 'Cannot validate the requested role without harness capabilities.',
        },
      });
    }
  });

  it('refuses a model when no capabilities are supplied instead of skipping the catalog check', () => {
    const refused = admitLaunch({ harness: 'claude', command: 'go', model: 'missing' });
    expect(refused).toMatchObject({ refusal: { error: 'invalid_request' } });
    expect(refused).not.toHaveProperty('launch');
  });

  it('admits an OpenCode effort with a model without consulting a variant list', () => {
    const request = { harness: 'opencode', command: 'go', model: 'opencode-go/deepseek-v4-pro', effort: 'high' };
    expect(admitLaunch(request, { isKnownModel: () => true })).toEqual({ launch: request });
  });

  it('refuses only the model, never the OpenCode effort, when no capabilities are supplied', () => {
    const refused = admitLaunch({
      harness: 'opencode', command: 'go', model: 'opencode-go/deepseek-v4-pro', effort: 'high',
    });
    expect(refused).toMatchObject({
      refusal: { error: 'invalid_request', reason: expect.stringContaining('Cannot validate the requested model') },
    });
    expect(refused).not.toHaveProperty('launch');
  });

  it('refuses an OpenCode effort without a model, with or without capabilities', () => {
    const request = { harness: 'opencode', command: 'go', effort: 'high' };
    for (const capabilities of [undefined, { isKnownModel: () => true }]) {
      expect(admitLaunch(request, capabilities)).toMatchObject({
        refusal: { error: 'invalid_request', reason: expect.stringContaining('OpenCode effort is a model variant and requires a model.') },
      });
    }
  });

  it('admits a Claude or Codex effort without capabilities because it becomes a launch flag', () => {
    for (const harness of ['claude', 'codex']) {
      expect(admitLaunch({ harness, command: 'go', effort: 'high' })).toHaveProperty('launch');
    }
  });

  it('never echoes a supplied path or token in a launch refusal', () => {
    const capabilities = launchCapabilities();
    for (const model of ['/Users/me/secret', 'secret']) {
      const refused = admitLaunch({ harness: 'claude', command: 'go', model }, capabilities);
      if (!('refusal' in refused)) throw new Error('Expected a refusal.');
      expect(refused.refusal.error).toBe('invalid_request');
      expect(refused.refusal.message).toBe(REFUSAL_MESSAGES.invalid_request);
      expect(refused.refusal.reason).not.toContain(model);
    }
    const memory = admitLaunch({ harness: 'claude', command: 'go', memoryId: '/Users/me/secret' });
    assert('refusal' in memory, 'Expected a refusal.');
    expect(memory.refusal.reason).not.toContain('/Users/me/secret');
  });
});

describe('refusal contract', () => {
  it('maps each code to its exact default message in the documented order', () => {
    expect(REFUSAL_CODES).toEqual(['invalid_request', 'run_not_found', 'request_conflict', 'invalid_state']);
    expect(REFUSAL_CODES.map((code) => REFUSAL_MESSAGES[code])).toEqual([
      'Invalid harness request.',
      'Harness run not found.',
      'Harness launch request conflicts with an earlier request.',
      'Harness action is unavailable in the current state.',
    ]);
    for (const code of REFUSAL_CODES) {
      expect(refusal(code)).toEqual({ error: code, message: REFUSAL_MESSAGES[code] });
      expect(refusalText(refusal(code))).toBe(REFUSAL_MESSAGES[code]);
    }
  });

  it('shares one bare run_not_found refusal for a missing or inaccessible run', () => {
    expect(refusal('run_not_found')).not.toHaveProperty('reason');
    expect(refusalText(refusal('run_not_found'))).toBe(REFUSAL_MESSAGES.run_not_found);
  });

  it('keeps the exact disconnected reason beside invalid_state', () => {
    expect(refusal('invalid_state', REMOTE_CALLER_DISCONNECTED_REASON)).toEqual({
      error: 'invalid_state',
      message: REFUSAL_MESSAGES.invalid_state,
      reason: 'Remote caller is disconnected.',
    });
    expect(refusalText(refusal('invalid_state', REMOTE_CALLER_DISCONNECTED_REASON)))
      .toBe(`${REFUSAL_MESSAGES.invalid_state} Remote caller is disconnected.`);
  });

  it('drops an empty or multiline reason that is not safe to show', () => {
    for (const reason of ['', ' '.repeat(3), 'first line\nsecond line', 'tab\tseparated', 'first\u{2028}second', 'first\u{2029}second', 'nel\u{85}separated']) {
      expect(refusal('invalid_request', reason)).not.toHaveProperty('reason');
    }
  });

  it('keeps a printable non-ASCII reason', () => {
    expect(refusal('invalid_request', 'café ☕')).toHaveProperty('reason', 'café ☕');
  });
});

describe('run service launch and retries', () => {
  it('returns the receipt before starting the run', async () => {
    const { service, workspaceRequests } = launchService();
    const outcome = service.launch(caller, { harness: 'claude', command: 'go' });
    expect(workspaceRequests).toHaveLength(0);
    assert('receipt' in outcome, 'Expected a receipt.');
    expect(outcome.receipt).toEqual({ runId: 'run-1', status: 'provisioning' });
    expect(service.get('run-1')?.status).toBe('provisioning');
    await Promise.resolve();
    expect(workspaceRequests.map((record) => record.runId)).toEqual(['run-1']);
  });

  it('hands the admitted launch to startRun before the child starts', async () => {
    const starts: NormalizedLaunch[] = [];
    const service = new RunService({
      newRunId: idSequence(),
      capabilities: launchCapabilities(),
      startRun: (_record, launch) => { starts.push(launch); },
    });
    service.launch(caller, { harness: 'claude', command: 'go', context: 'why', timeoutMs: 1000 });
    expect(starts).toEqual([]);
    await Promise.resolve();
    expect(starts).toEqual([{ harness: 'claude', command: 'go', context: 'why', timeoutMs: 1000 }]);
    service.dispose();
  });

  it('refuses an invalid launch before a record exists or a workspace request is made', async () => {
    const { service, workspaceRequests } = launchService();
    const invalid: LaunchRequest[] = [
      { harness: 'unknown', command: 'go' },
      { harness: 'claude', command: '' },
      { harness: 'claude', command: 'go', memoryId: 'nope' },
      { harness: 'claude', command: 'go', timeoutMs: MAX_LAUNCH_TIMEOUT_MS + 1 },
    ];
    for (const request of invalid) {
      expect(service.launch(caller, request)).toMatchObject({
        refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request },
      });
    }
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(workspaceRequests).toHaveLength(0);
  });

  it('refuses a non-boolean events before a record exists or startRun is called', async () => {
    const startRun = vi.fn();
    const { service, workspaceRequests } = launchService({ startRun });
    const invalid: LaunchRequest = {
      harness: 'claude', command: 'go', events: 'false' as unknown as boolean, requestId: 'req-1',
    };
    expect(service.launch(caller, invalid)).toEqual({
      refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request },
    });
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(workspaceRequests).toHaveLength(0);
    expect(startRun).not.toHaveBeenCalled();
    expect(service.launch(caller, { harness: 'claude', command: 'go', requestId: 'req-1' }))
      .toHaveProperty('receipt');
    await Promise.resolve();
    expect(startRun).toHaveBeenCalledOnce();
    service.dispose();
  });

  it('refuses a bad keep-alive launch before a record, workspace, startRun, or retry entry exists', async () => {
    const startRun = vi.fn();
    const resolveRole = vi.fn((): RoleResolution => ({
      name: 'planning', entries: [{ harness: 'claude', model: 'model-one' }],
    }));
    const capabilities: LaunchCapabilities = { ...launchCapabilities(), resolveRole };
    const { service, workspaceRequests } = launchService({ startRun, capabilities });
    const refused: Array<{ request: LaunchRequest; reason: string }> = [
      {
        request: { harness: 'claude', command: 'go', keepAlive: '5' as unknown as number, requestId: 'req-interval' },
        reason: 'keepAlive must be a whole number of minutes, 1 or more.',
      },
      {
        request: { harness: 'claude', command: 'go', keepAlive: 0, requestId: 'req-interval-zero' },
        reason: 'keepAlive must be a whole number of minutes, 1 or more.',
      },
      {
        request: { role: 'planning', command: 'go', keepAliveLimit: 10, requestId: 'req-role-limit-alone' },
        reason: 'keepAliveLimit requires keepAlive.',
      },
      {
        request: { role: 'planning', command: 'go', keepAlive: 10, keepAliveLimit: 5, requestId: 'req-role-short' },
        reason: 'keepAliveLimit must be at least the keepAlive interval.',
      },
      {
        request: { role: 'planning', command: 'go', keepAliveLimit: null as unknown as number, requestId: 'req-role-limit-null' },
        reason: 'keepAliveLimit must be a whole number of minutes, 1 or more.',
      },
    ];
    for (const { request, reason } of refused) {
      expect(service.launch(caller, request)).toEqual({
        refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request, reason },
      });
    }
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(workspaceRequests).toHaveLength(0);
    expect(startRun).not.toHaveBeenCalled();
    expect(resolveRole).not.toHaveBeenCalled();
    expect(service.launch(caller, { harness: 'claude', command: 'go', requestId: 'req-interval' }))
      .toHaveProperty('receipt');
    await Promise.resolve();
    expect(startRun).toHaveBeenCalledOnce();
    service.dispose();
  });

  it('refuses an invalid role launch before a record, startRun, or retry entry exists', async () => {
    const startRun = vi.fn();
    const capabilities: LaunchCapabilities = {
      ...launchCapabilities(),
      resolveRole: () => ({ name: 'planning', entries: [{ harness: 'claude', model: 'model-one' }] }),
    };
    const { service, workspaceRequests } = launchService({ startRun, capabilities });
    const refused: Array<{ request: LaunchRequest; refusal: Record<string, unknown> }> = [
      {
        request: { role: '  ', command: 'go', requestId: 'req-blank' },
        refusal: { error: 'invalid_request', reason: 'role must not be blank.' },
      },
      {
        request: { role: 'planning', harness: 'claude', command: 'go', requestId: 'req-conflict' },
        refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request },
      },
      {
        request: { command: 'go', requestId: 'req-neither' },
        refusal: { error: 'invalid_request', reason: 'Unknown harness.' },
      },
    ];
    for (const { request, refusal: expected } of refused) {
      expect(service.launch(caller, request)).toMatchObject({ refusal: expected });
    }
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(workspaceRequests).toHaveLength(0);
    expect(startRun).not.toHaveBeenCalled();
    for (const { request } of refused) {
      const valid = service.launch(caller, { harness: 'claude', command: 'go', requestId: request.requestId });
      expect(valid).toHaveProperty('receipt');
    }
    await Promise.resolve();
    expect(startRun).toHaveBeenCalledTimes(3);
    service.dispose();
  });

  it('refuses a role launch without a resolver before a record or retry entry exists', async () => {
    const startRun = vi.fn();
    const { service, workspaceRequests } = launchService({ startRun, capabilities: launchCapabilities() });
    expect(service.launch(caller, { role: 'planning', command: 'go', requestId: 'req-1' })).toEqual({
      refusal: {
        error: 'invalid_request',
        message: REFUSAL_MESSAGES.invalid_request,
        reason: 'Cannot validate the requested role without harness capabilities.',
      },
    });
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(workspaceRequests).toHaveLength(0);
    expect(startRun).not.toHaveBeenCalled();
    expect(service.launch(caller, { harness: 'claude', command: 'go', requestId: 'req-1' }))
      .toHaveProperty('receipt');
    await Promise.resolve();
    expect(startRun).toHaveBeenCalledOnce();
    service.dispose();
  });

  it('refuses a role launch whose snapshot has no entries before a record, startRun, or retry entry exists', async () => {
    const startRun = vi.fn();
    const capabilities: LaunchCapabilities = {
      ...launchCapabilities(),
      resolveRole: () => ({ name: 'planning', entries: [] }),
    };
    const { service, workspaceRequests } = launchService({ startRun, capabilities });
    expect(service.launch(caller, { role: 'planning', command: 'go', requestId: 'req-1' })).toEqual({
      refusal: {
        error: 'invalid_request',
        message: REFUSAL_MESSAGES.invalid_request,
        reason: 'Role "planning" lists no models.',
      },
    });
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(service.get('run-1')).toBeUndefined();
    expect(workspaceRequests).toHaveLength(0);
    expect(startRun).not.toHaveBeenCalled();
    expect(service.launch(caller, { harness: 'claude', command: 'go', requestId: 'req-1' }))
      .toHaveProperty('receipt');
    await Promise.resolve();
    expect(startRun).toHaveBeenCalledOnce();
    service.dispose();
  });

  it('hands the role snapshot to startRun only on the new-record path and never fingerprints it', async () => {
    const firstSnapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'claude', model: 'model-one' },
        { harness: 'claude', model: 'model-one', effort: 'high' },
      ],
    };
    let snapshot: RoleSnapshot = firstSnapshot;
    const starts: Array<{ launch: NormalizedLaunch; snapshot: RoleSnapshot | undefined }> = [];
    const service = new RunService({
      newRunId: idSequence(),
      capabilities: { ...launchCapabilities(), resolveRole: () => snapshot },
      startRun: (_record, launch, _retireChild, startedSnapshot) => {
        starts.push({ launch, snapshot: startedSnapshot });
      },
    });
    const request: LaunchRequest = { role: 'planning', command: 'go', requestId: 'req-role' };
    const first = service.launch(caller, request);
    assert('receipt' in first, 'Expected a receipt.');
    await Promise.resolve();
    expect(starts).toEqual([
      { launch: { role: 'planning', command: 'go', requestId: 'req-role' }, snapshot: firstSnapshot },
    ]);
    snapshot = { name: 'PLANNING', entries: [{ harness: 'codex', model: 'model-two' }] };
    expect(service.launch(caller, { ...request })).toEqual(first);
    const conflict = {
      refusal: {
        error: 'request_conflict',
        message: REFUSAL_MESSAGES.request_conflict,
        reason: 'The same requestId was used with different launch arguments.',
      },
    };
    expect(service.launch(caller, { ...request, role: ' planning ' })).toEqual(conflict);
    expect(service.launch(caller, { ...request, command: 'two' })).toEqual(conflict);
    await Promise.resolve();
    expect(starts).toHaveLength(1);
    expect(service.list(caller).runs).toHaveLength(1);
    service.dispose();
  });

  it('projects attempts from publication and servedBy after a walker commit only on role runs', async () => {
    const snapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'claude', model: 'model-one' },
        { harness: 'codex', model: 'model-two', effort: 'low' },
      ],
    };
    const { service } = launchService({
      capabilities: { ...launchCapabilities(), resolveRole: () => snapshot },
    });
    const request: LaunchRequest = { role: ' planning ', command: 'go', requestId: 'req-role-projection' };
    const roleOutcome = service.launch(caller, request);
    assert('receipt' in roleOutcome, 'Expected a receipt.');
    const record = service.get(roleOutcome.receipt.runId)!;
    expect(record.roleWalk).toBeDefined();
    expect(record.attempts).toBe(record.roleWalk!.attempts);
    expect(record.roleWalk!.role).toBe('Planning');

    const runningAttempts = [{ harness: 'claude', model: 'model-one', outcome: 'running' }];
    expect(record.attempts).toEqual(runningAttempts);
    const statusBefore = projectRunStatus(record);
    expect(statusBefore.attempts).toEqual(runningAttempts);
    expect(statusBefore).not.toHaveProperty('servedBy');
    expect(projectRunResult(record).attempts).toEqual(runningAttempts);
    expect(projectRunResult(record)).not.toHaveProperty('servedBy');
    expect(service.list(caller).runs).toHaveLength(1);
    expect(service.list(caller).runs[0]?.attempts).toEqual(runningAttempts);
    expect(service.list(caller).runs[0]).not.toHaveProperty('servedBy');
    const resourceBefore = runResourceResult(service, caller, record.runId);
    expect(resourceBefore.structuredContent).toMatchObject({ attempts: runningAttempts });
    expect(resourceBefore.structuredContent).not.toHaveProperty('servedBy');
    const resultBefore = await service.result(record.runId);
    assert(resultBefore !== undefined && 'result' in resultBefore, 'Expected a result.');
    expect(resultBefore.result.attempts).toEqual(runningAttempts);
    expect(resultBefore.result).not.toHaveProperty('servedBy');

    const walkerBefore = record.roleWalk;
    expect(service.launch(caller, { ...request })).toEqual(roleOutcome);
    expect(record.roleWalk).toBe(walkerBefore);
    expect(record.attempts).toHaveLength(1);

    expect(record.roleWalk!.report({ kind: 'progress' })).toEqual({ outcome: 'commit' });
    const servedAttempts = [{ harness: 'claude', model: 'model-one', outcome: 'served' }];
    const servedBy = { harness: 'claude', model: 'model-one' };
    expect(projectRunStatus(record)).toMatchObject({ attempts: servedAttempts, servedBy });
    expect(projectRunResult(record)).toMatchObject({ attempts: servedAttempts, servedBy });
    expect(service.list(caller).runs[0]).toMatchObject({ attempts: servedAttempts, servedBy });
    expect(runResourceResult(service, caller, record.runId).structuredContent)
      .toMatchObject({ attempts: servedAttempts, servedBy });
    const resultAfter = await service.result(record.runId);
    assert(resultAfter !== undefined && 'result' in resultAfter, 'Expected a result.');
    expect(resultAfter.result).toMatchObject({ attempts: servedAttempts, servedBy });

    const explicitOutcome = service.launch(caller, { harness: 'claude', command: 'go' });
    assert('receipt' in explicitOutcome, 'Expected a receipt.');
    const explicit = service.get(explicitOutcome.receipt.runId)!;
    expect(explicit.roleWalk).toBeUndefined();
    expect(explicit).not.toHaveProperty('attempts');
    expect(projectRunStatus(explicit)).not.toHaveProperty('attempts');
    expect(projectRunStatus(explicit)).not.toHaveProperty('servedBy');
    expect(projectRunResult(explicit)).not.toHaveProperty('attempts');
    expect(projectRunResult(explicit)).not.toHaveProperty('servedBy');
    const listedExplicit = service.list(caller).runs.find((run) => run.runId === explicit.runId);
    expect(listedExplicit).not.toHaveProperty('attempts');
    expect(listedExplicit).not.toHaveProperty('servedBy');
    const explicitResource = runResourceResult(service, caller, explicit.runId);
    expect(explicitResource.structuredContent).not.toHaveProperty('attempts');
    expect(explicitResource.structuredContent).not.toHaveProperty('servedBy');
    const explicitResult = await service.result(explicit.runId);
    assert(explicitResult !== undefined && 'result' in explicitResult, 'Expected a result.');
    expect(explicitResult.result).not.toHaveProperty('attempts');
    expect(explicitResult.result).not.toHaveProperty('servedBy');
    service.dispose();
  });

  it('starts a distinct run for each launch without a request key', () => {
    const { service } = launchService();
    const first = service.launch(caller, { harness: 'claude', command: 'go' });
    const second = service.launch(caller, { harness: 'claude', command: 'go' });
    assert('receipt' in first && 'receipt' in second, 'Expected receipts.');
    expect(first.receipt.runId).not.toBe(second.receipt.runId);
    expect(service.list(caller).runs.map((run) => run.runId))
      .toEqual([first.receipt.runId, second.receipt.runId]);
  });

  it('returns the original receipt for a matching retry and publishes no second record', () => {
    const { service } = launchService();
    const request: LaunchRequest = { harness: 'claude', command: 'go', context: 'why', requestId: 'req-1' };
    const first = service.launch(caller, request);
    assert('receipt' in first, 'Expected a receipt.');
    transitionRun(service.get(first.receipt.runId)!, { status: 'running', now: 'later' });
    expect(service.launch(caller, { ...request })).toEqual(first);
    expect(service.list(caller).runs).toHaveLength(1);
  });

  it('treats an explicit events true like an omitted field but events false as a changed retry', () => {
    const { service } = launchService();
    const request: LaunchRequest = { harness: 'claude', command: 'go', requestId: 'req-2' };
    const first = service.launch(caller, request);
    assert('receipt' in first, 'Expected a receipt.');
    expect(service.launch(caller, { ...request, events: true })).toEqual(first);
    expect(service.launch(caller, { ...request, events: false })).toMatchObject({
      refusal: {
        error: 'request_conflict',
        message: REFUSAL_MESSAGES.request_conflict,
        reason: 'The same requestId was used with different launch arguments.',
      },
    });
    expect(service.list(caller).runs).toHaveLength(1);
  });

  it('returns the original receipt for a same-setting retry and conflicts on a changed keep-alive setting', () => {
    const { service } = launchService();
    const conflict = {
      refusal: {
        error: 'request_conflict',
        message: REFUSAL_MESSAGES.request_conflict,
        reason: 'The same requestId was used with different launch arguments.',
      },
    };
    const request: LaunchRequest = {
      harness: 'claude', command: 'go', keepAlive: 5, keepAliveLimit: 20, requestId: 'req-keep-alive',
    };
    const first = service.launch(caller, request);
    assert('receipt' in first, 'Expected a receipt.');
    expect(service.launch(caller, { ...request })).toEqual(first);
    expect(service.launch(caller, { ...request, keepAlive: 6 })).toEqual(conflict);
    expect(service.launch(caller, { ...request, keepAliveLimit: 30 })).toEqual(conflict);
    expect(service.launch(caller, { harness: 'claude', command: 'go', requestId: 'req-keep-alive' })).toEqual(conflict);
    expect(service.list(caller).runs).toHaveLength(1);
    const bare: LaunchRequest = { harness: 'claude', command: 'go', requestId: 'req-no-keep-alive' };
    const bareFirst = service.launch(caller, bare);
    assert('receipt' in bareFirst, 'Expected a receipt.');
    expect(service.launch(caller, { ...bare })).toEqual(bareFirst);
    expect(service.launch(caller, { ...bare, keepAlive: 5 })).toEqual(conflict);
    expect(service.list(caller).runs).toHaveLength(2);
  });

  it('returns a copy of a retried receipt so a caller cannot mutate the retry index through it', () => {
    const { service } = launchService();
    const request: LaunchRequest = { harness: 'claude', command: 'go', requestId: 'req-1' };
    const first = service.launch(caller, request);
    assert('receipt' in first, 'Expected a receipt.');
    const retry = service.launch(caller, request);
    assert('receipt' in retry, 'Expected a receipt.');
    Object.assign(retry.receipt, { runId: 'run-mutated', status: 'completed' });
    const again = service.launch(caller, request);
    assert('receipt' in again, 'Expected a receipt.');
    expect(again.receipt).toEqual(first.receipt);
  });

  it('refuses a retry whose arguments changed for the same session and request key', () => {
    const { service } = launchService();
    service.launch(caller, { harness: 'claude', command: 'one', requestId: 'req-1' });
    expect(service.launch(caller, { harness: 'claude', command: 'two', requestId: 'req-1' }))
      .toMatchObject({
        refusal: {
          error: 'request_conflict',
          message: REFUSAL_MESSAGES.request_conflict,
          reason: 'The same requestId was used with different launch arguments.',
        },
      });
    expect(service.list(caller).runs).toHaveLength(1);
  });

  it('starts a distinct run for the same request key in a different caller session', () => {
    const { service } = launchService();
    const first = service.launch(caller, { harness: 'claude', command: 'go', requestId: 'req-1' });
    const other = { label: caller.label, incarnation: 'caller-two' };
    const second = service.launch(other, { harness: 'claude', command: 'go', requestId: 'req-1' });
    assert('receipt' in first && 'receipt' in second, 'Expected receipts.');
    expect(second.receipt.runId).not.toBe(first.receipt.runId);
    expect(service.list(caller).runs).toHaveLength(1);
    expect(service.list(other).runs).toHaveLength(1);
  });

  it('discards a run record together with its retry entry when the caller session ends', () => {
    const { service } = launchService();
    const request: LaunchRequest = { harness: 'claude', command: 'go', requestId: 'req-1' };
    const first = service.launch(caller, request);
    assert('receipt' in first, 'Expected a receipt.');
    service.discardCallerSession(caller);
    expect(service.get(first.receipt.runId)).toBeUndefined();
    const again = service.launch(caller, request);
    assert('receipt' in again, 'Expected a receipt.');
    expect(again.receipt.runId).not.toBe(first.receipt.runId);
    expect(service.list(caller).runs).toHaveLength(1);
  });
});

function fakeWorkspace(): {
  handle: WorkspaceRequest;
  state: { cancelled: number; released: number };
  resolve: () => void;
  reject: (error: unknown) => void;
} {
  const { promise: ready, resolve, reject } = Promise.withResolvers<void>();
  const state = { cancelled: 0, released: 0 };
  return {
    handle: {
      ready,
      cancel: () => { state.cancelled += 1; },
      release: () => { state.released += 1; },
    },
    state,
    resolve,
    reject,
  };
}

function lifecycleFixture(): { registry: RunRegistry; lifecycle: RunLifecycle } {
  const registry = new RunRegistry();
  return { registry, lifecycle: new RunLifecycle(registry, { now: clock() }) };
}

describe('run cancellation lifecycle', () => {
  it('installs the token before the workspace request and cancels it without spawning the child', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    const workspace = fakeWorkspace();
    let spawned = 0;
    let tokenAtRequest: AbortSignal | undefined;
    const provisioning = lifecycle.provision(record, {
      requestWorkspace: () => {
        tokenAtRequest = record.abortController.signal;
        return workspace.handle;
      },
      spawnChild: () => { spawned += 1; },
    });
    expect(tokenAtRequest).toBe(record.abortController.signal);
    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');
    expect(record.status).toBe('cancelled');
    expect(record.abortController.signal.aborted).toBe(true);
    expect(workspace.state.cancelled).toBe(1);
    workspace.resolve();
    await provisioning;
    expect(spawned).toBe(0);
    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');
    expect(workspace.state.cancelled).toBe(1);
  });

  it('settles the run and keeps cancelling others when the workspace cancel throws', () => {
    const { registry, lifecycle } = lifecycleFixture();
    const now = '2026-01-01T00:00:00.000Z';
    const first = registry.publish({ runId: 'run-1', caller, now });
    const second = registry.publish({ runId: 'run-2', caller, now });
    first.workspaceRequest = {
      cancel: () => { throw new Error('cancel failed'); },
      release: () => {},
    };
    const stopped: string[] = [];
    first.stopChild = () => { stopped.push(first.runId); };

    expect(() => lifecycle.cancelAll()).not.toThrow();

    expect(first.status).toBe('cancelled');
    expect(first.workspaceRequest).toBeUndefined();
    expect(stopped).toEqual(['run-1']);
    expect(second.status).toBe('cancelled');
  });

  it('releases a workspace that becomes ready after cancellation and creates no tab', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    const workspace = fakeWorkspace();
    let spawned = 0;
    const provisioning = lifecycle.provision(record, {
      requestWorkspace: () => workspace.handle,
      spawnChild: () => { spawned += 1; },
    });
    lifecycle.cancelRun('run-1');
    workspace.resolve();
    await provisioning;
    expect(workspace.state.released).toBe(1);
    expect(spawned).toBe(0);
  });

  it('spawns the child once the workspace is ready and stops it on a later cancel', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    const workspace = fakeWorkspace();
    const stopped: string[] = [];
    let spawned = 0;
    const provisioning = lifecycle.provision(record, {
      requestWorkspace: () => workspace.handle,
      spawnChild: (run) => {
        spawned += 1;
        run.stopChild = () => { stopped.push(run.runId); };
      },
    });
    workspace.resolve();
    await provisioning;
    expect(spawned).toBe(1);
    expect(record.stopChild).toBeDefined();
    expect(stopped).toEqual([]);
    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');
    expect(stopped).toEqual(['run-1']);
    expect(record.stopChild).toBeUndefined();
  });

  it('stops a child whose spawn finishes after the run was cancelled', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    const workspace = fakeWorkspace();
    const spawnStarted = Promise.withResolvers<void>();
    const spawnFinished = Promise.withResolvers<void>();
    const stopped: string[] = [];
    const provisioning = lifecycle.provision(record, {
      requestWorkspace: () => workspace.handle,
      spawnChild: async (run) => {
        spawnStarted.resolve();
        await spawnFinished.promise;
        run.stopChild = () => { stopped.push(run.runId); };
      },
    });
    workspace.resolve();
    await spawnStarted.promise;
    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');
    expect(stopped).toEqual([]);
    spawnFinished.resolve();
    await provisioning;
    expect(stopped).toEqual(['run-1']);
    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');
    expect(stopped).toEqual(['run-1']);
  });

  it('stops a child that registers its handle and then rejects after the run was cancelled', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    const workspace = fakeWorkspace();
    const spawnStarted = Promise.withResolvers<void>();
    const spawnFinished = Promise.withResolvers<void>();
    const stopped: string[] = [];
    const provisioning = lifecycle.provision(record, {
      requestWorkspace: () => workspace.handle,
      spawnChild: async (run) => {
        spawnStarted.resolve();
        await spawnFinished.promise;
        run.stopChild = () => { stopped.push(run.runId); };
        throw new Error('spawn failed');
      },
    });
    workspace.resolve();
    await spawnStarted.promise;
    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');
    expect(stopped).toEqual([]);
    spawnFinished.resolve();
    await expect(provisioning).resolves.toBe('cancelled');
    expect(record.status).toBe('cancelled');
    expect(record.reason).toBe('Caller cancelled.');
    expect(stopped).toEqual(['run-1']);
  });

  it('cancels a paused run and clears its pending resume', () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    transitionRun(record, {
      status: 'waiting_for_usage_limit',
      reason: 'Usage limit reached.',
      resumeAt: '2026-01-01T00:05:00.000Z',
      now: '2026-01-01T00:01:00.000Z',
    });
    expect(record.resumeAt).toBe('2026-01-01T00:05:00.000Z');
    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');
    expect(record.status).toBe('cancelled');
    expect(record.resumeAt).toBeUndefined();
  });

  it('closing the caller tab cancels its outstanding children, including a provisioning one', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const now = '2026-01-01T00:00:00.000Z';
    const runningRecord = registry.publish({ runId: 'run-1', caller, now });
    const provisioningRecord = registry.publish({ runId: 'run-2', caller, now });
    const otherRecord = registry.publish({
      runId: 'run-3',
      caller: { label: 'other', incarnation: 'other-one' },
      now,
    });
    const workspace = fakeWorkspace();
    let spawned = 0;
    const provisioning = lifecycle.provision(provisioningRecord, {
      requestWorkspace: () => workspace.handle,
      spawnChild: () => { spawned += 1; },
    });
    expect(lifecycle.cancelCaller(caller, CALLER_SESSION_ENDED_REASON)).toEqual(['cancelled', 'cancelled']);
    expect(runningRecord.status).toBe('cancelled');
    expect(workspace.state.cancelled).toBe(1);
    expect(otherRecord.status).toBe('provisioning');
    workspace.resolve();
    await provisioning;
    expect(spawned).toBe(0);
  });

  it('ending the caller session cancels its runs before discarding them', () => {
    const { service } = launchService();
    const outcome = service.launch(caller, { harness: 'claude', command: 'go' });
    assert('receipt' in outcome, 'Expected a receipt.');
    const record = service.get(outcome.receipt.runId)!;
    const observed: string[] = [];
    record.stopChild = () => {
      observed.push(`${record.runId}:${record.status}:${service.get(record.runId) === record}`);
    };
    service.discardCallerSession(caller);
    expect(observed).toEqual([`${record.runId}:cancelled:true`]);
    expect(service.get(record.runId)).toBeUndefined();
  });

  it('server shutdown cancels every outstanding run', () => {
    const { service } = launchService();
    const first = service.launch(caller, { harness: 'claude', command: 'one' });
    const second = service.launch(caller, { harness: 'claude', command: 'two' });
    assert('receipt' in first && 'receipt' in second, 'Expected receipts.');
    const records = [service.get(first.receipt.runId)!, service.get(second.receipt.runId)!];
    const stopped: string[] = [];
    for (const record of records) record.stopChild = () => { stopped.push(record.runId); };
    service.dispose();
    expect(records.map((record) => record.status)).toEqual(['cancelled', 'cancelled']);
    expect(stopped).toEqual(records.map((record) => record.runId));
  });

  it('closing a parent cancels its child and grandchild through direct caller links', () => {
    const { registry, lifecycle } = lifecycleFixture();
    const now = '2026-01-01T00:00:00.000Z';
    const parent = registry.publish({ runId: 'parent', caller, now });
    const child = registry.publish({
      runId: 'child',
      caller: { label: 'child-tab', incarnation: 'child-one' },
      callerRunId: 'parent',
      now,
    });
    const grandchild = registry.publish({
      runId: 'grandchild',
      caller: { label: 'grandchild-tab', incarnation: 'grandchild-one' },
      callerRunId: 'child',
      now,
    });
    const detached = registry.publish({
      runId: 'detached',
      caller: { label: 'detached-tab', incarnation: 'detached-one' },
      now,
    });
    const stopped: string[] = [];
    for (const record of [child, grandchild]) record.stopChild = () => { stopped.push(record.runId); };
    lifecycle.cancelRun('parent');
    expect([parent.status, child.status, grandchild.status]).toEqual(['cancelled', 'cancelled', 'cancelled']);
    expect(detached.status).toBe('provisioning');
    expect(stopped).toEqual(['child', 'grandchild']);
  });

  it('keeps the direct caller link on nested launches and cancels the whole branch', () => {
    const { service } = launchService();
    const parent = service.launch(caller, { harness: 'claude', command: 'parent' });
    assert('receipt' in parent, 'Expected a receipt.');
    const childCaller = { label: 'child-tab', incarnation: 'child-one' };
    const grandchildCaller = { label: 'grandchild-tab', incarnation: 'grandchild-one' };
    const child = service.launch(
      childCaller,
      { harness: 'claude', command: 'child' },
      { callerRunId: parent.receipt.runId },
    );
    assert('receipt' in child, 'Expected a receipt.');
    const grandchild = service.launch(
      grandchildCaller,
      { harness: 'claude', command: 'grandchild' },
      { callerRunId: child.receipt.runId },
    );
    assert('receipt' in grandchild, 'Expected a receipt.');
    expect(service.get(child.receipt.runId)?.callerRunId).toBe(parent.receipt.runId);
    expect(service.get(grandchild.receipt.runId)?.callerRunId).toBe(child.receipt.runId);
    service.cancel(parent.receipt.runId);
    for (const runId of [parent.receipt.runId, child.receipt.runId, grandchild.receipt.runId]) {
      expect(service.get(runId)?.status).toBe('cancelled');
    }
  });

  it('links a nested launch to the caller tab run and cancels it as a descendant without a tab close', async () => {
    const { service } = launchService();
    const parentOutcome = service.launch(caller, { harness: 'claude', command: 'parent', events: false });
    assert('receipt' in parentOutcome, 'Expected a receipt.');
    const parent = service.get(parentOutcome.receipt.runId)!;
    attachRunChild(
      parent,
      { label: 'child-tab', processId: 'pty-child', incarnation: 'child-one' },
      '2026-01-01T00:00:01.000Z',
    );
    const executor = createHarnessExecutor(service, identityCaller);

    const launched = await executor(
      'harness',
      { action: 'launch', launch: { harness: 'claude', command: 'child' } },
      new AbortController().signal,
      { sourceId: 'child-tab', incarnation: 'child-one' },
    );

    const childId = (launched.structuredContent as { runId: string }).runId;
    const childRecord = service.get(childId)!;
    expect(childRecord.callerRunId).toBe(parent.runId);
    expect(transitionRun(childRecord, { status: 'running', now: '2026-01-01T00:00:02.000Z' })).toBe(true);
    expect(childRecord.events.entries.map((entry) => entry.event)).toEqual(['started']);
    const stop = vi.fn();
    childRecord.stopChild = stop;
    expect(service.cancel(parent.runId)).toBe('cancelled');
    expect(childRecord.status).toBe('cancelled');
    expect(stop).toHaveBeenCalledTimes(1);
    expect(parent.status).toBe('cancelled');
  });

  it('launches from an ordinary caller tab without a direct caller run', async () => {
    const { service } = launchService();
    const executor = createHarnessExecutor(service, identityCaller);

    const launched = await executor(
      'harness',
      { action: 'launch', launch: { harness: 'claude', command: 'solo' } },
      new AbortController().signal,
      { sourceId: 'plain-tab', incarnation: 'plain-one' },
    );

    const runId = (launched.structuredContent as { runId: string }).runId;
    expect(service.get(runId)?.callerRunId).toBeUndefined();
  });

  it('does not link a launch from a new incarnation that reuses a child tab label', async () => {
    const { service } = launchService();
    const parentOutcome = service.launch(caller, { harness: 'claude', command: 'parent' });
    assert('receipt' in parentOutcome, 'Expected a receipt.');
    const parent = service.get(parentOutcome.receipt.runId)!;
    attachRunChild(
      parent,
      { label: 'child-tab', processId: 'pty-child', incarnation: 'child-one' },
      '2026-01-01T00:00:01.000Z',
    );
    const executor = createHarnessExecutor(service, identityCaller);

    const launched = await executor(
      'harness',
      { action: 'launch', launch: { harness: 'claude', command: 'impostor' } },
      new AbortController().signal,
      { sourceId: 'child-tab', incarnation: 'child-two' },
    );

    const runId = (launched.structuredContent as { runId: string }).runId;
    expect(service.get(runId)?.callerRunId).toBeUndefined();
  });

  it('returns the existing terminal status on a repeated cancel and leaves the result unchanged', () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    attachRunChild(record, child, '2026-01-01T00:00:01.000Z');
    settleRun(record, {
      status: 'completed',
      answer: 'the answer',
      now: '2026-01-01T00:00:02.000Z',
      from: child,
    });
    expect(lifecycle.cancelRun('run-1')).toBe('completed');
    expect(record.status).toBe('completed');
    expect(record.answer).toBe('the answer');
    expect(record.abortController.signal.aborted).toBe(false);
  });

  it('cancels only the run it names and leaves a sibling run live in the same registry', () => {
    const { registry, lifecycle } = lifecycleFixture();
    const now = '2026-01-01T00:00:00.000Z';
    const first = registry.publish({ runId: 'run-1', caller, now });
    const second = registry.publish({ runId: 'run-2', caller, now });

    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');

    expect(first.status).toBe('cancelled');
    expect(first.terminalStatus).toBe('cancelled');
    expect(first.abortController.signal.aborted).toBe(true);
    expect(second.status).toBe('provisioning');
    expect(second.terminalStatus).toBeUndefined();
    expect(second.abortController.signal.aborted).toBe(false);
  });

  it('settles failed with the error reason when the workspace request throws', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    let spawned = 0;
    const status = await lifecycle.provision(record, {
      requestWorkspace: () => { throw new Error('clone refused'); },
      spawnChild: () => { spawned += 1; },
    });
    expect(status).toBe('failed');
    expect(record.status).toBe('failed');
    expect(record.terminalStatus).toBe('failed');
    expect(record.reason).toBe('clone refused');
    expect(record.workspaceRequest).toBeUndefined();
    expect(spawned).toBe(0);
  });

  it('settles failed and clears the workspace request when readiness rejects', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    const workspace = fakeWorkspace();
    let spawned = 0;
    const provisioning = lifecycle.provision(record, {
      requestWorkspace: () => workspace.handle,
      spawnChild: () => { spawned += 1; },
    });
    expect(record.workspaceRequest).toBe(workspace.handle);
    workspace.reject(new Error('clone failed'));
    await expect(provisioning).resolves.toBe('failed');
    expect(record.status).toBe('failed');
    expect(record.terminalStatus).toBe('failed');
    expect(record.reason).toBe('clone failed');
    expect(record.workspaceRequest).toBeUndefined();
    expect(spawned).toBe(0);
  });

  it('settles failed and stops a registered child when the spawn rejects', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    const workspace = fakeWorkspace();
    const stopped: string[] = [];
    const provisioning = lifecycle.provision(record, {
      requestWorkspace: () => workspace.handle,
      spawnChild: async (run) => {
        run.stopChild = () => { stopped.push(run.runId); };
        throw new Error('spawn failed');
      },
    });
    workspace.resolve();
    await expect(provisioning).resolves.toBe('failed');
    expect(record.status).toBe('failed');
    expect(record.terminalStatus).toBe('failed');
    expect(record.reason).toBe('spawn failed');
    expect(stopped).toEqual(['run-1']);
  });

  it('contains a rejecting child stop during cancellation', async () => {
    const { registry, lifecycle } = lifecycleFixture();
    const record = registry.publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
    const stop = Promise.withResolvers<void>();
    record.stopChild = () => stop.promise;
    expect(lifecycle.cancelRun('run-1')).toBe('cancelled');
    expect(record.stopChild).toBeUndefined();
    stop.reject(new Error('stop failed'));
    await Promise.resolve();
    expect(record.status).toBe('cancelled');
    expect(record.terminalStatus).toBe('cancelled');
  });

  it('cancels only the descendants and leaves the parent live', () => {
    const { registry, lifecycle } = lifecycleFixture();
    const now = '2026-01-01T00:00:00.000Z';
    const parent = registry.publish({ runId: 'parent', caller, now });
    const child = registry.publish({
      runId: 'child',
      caller: { label: 'child-tab', incarnation: 'child-one' },
      callerRunId: 'parent',
      now,
    });
    const grandchild = registry.publish({
      runId: 'grandchild',
      caller: { label: 'grandchild-tab', incarnation: 'grandchild-one' },
      callerRunId: 'child',
      now,
    });
    expect(lifecycle.cancelDescendants('parent')).toEqual(['cancelled', 'cancelled']);
    expect(child.status).toBe('cancelled');
    expect(grandchild.status).toBe('cancelled');
    expect(parent.status).toBe('provisioning');
    expect(parent.terminalStatus).toBeUndefined();
    expect(parent.abortController.signal.aborted).toBe(false);
  });

  it('returns undefined for an unknown run id', () => {
    const { lifecycle } = lifecycleFixture();
    expect(lifecycle.cancelRun('missing')).toBeUndefined();
  });

  // The caller-prompt direction is not wired yet: the launch path does not thread the caller's
  // prompt controller into the run, so aborting it cannot be asserted against a run record.
});

describe('shared workspace await', () => {
  function publishedRecord(): RunRecord {
    return new RunRegistry().publish({ runId: 'run-1', caller, now: '2026-01-01T00:00:00.000Z' });
  }

  it('answers ready on a live run with the request cleared and nothing released', async () => {
    const record = publishedRecord();
    const workspace = fakeWorkspace();
    const waiting = awaitRunWorkspace(record, workspace.handle);
    expect(record.workspaceRequest).toBe(workspace.handle);
    workspace.resolve();
    await expect(waiting).resolves.toEqual({ kind: 'ready' });
    expect(record.workspaceRequest).toBeUndefined();
    expect(workspace.state).toEqual({ cancelled: 0, released: 0 });
  });

  it('answers failed with the error and leaves a later request installed on the record', async () => {
    const record = publishedRecord();
    const workspace = fakeWorkspace();
    const later = fakeWorkspace();
    const waiting = awaitRunWorkspace(record, workspace.handle);
    record.workspaceRequest = later.handle;
    const error = new Error('clone failed');
    workspace.reject(error);
    await expect(waiting).resolves.toEqual({ kind: 'failed', error });
    expect(record.workspaceRequest).toBe(later.handle);
    expect(record.status).toBe('provisioning');
  });

  it('leaves a later request installed when this one becomes ready', async () => {
    const record = publishedRecord();
    const workspace = fakeWorkspace();
    const later = fakeWorkspace();
    const waiting = awaitRunWorkspace(record, workspace.handle);
    record.workspaceRequest = later.handle;
    workspace.resolve();
    await expect(waiting).resolves.toEqual({ kind: 'ready' });
    expect(record.workspaceRequest).toBe(later.handle);
  });

  it('releases a workspace that becomes ready after the run settled and answers settled', async () => {
    const record = publishedRecord();
    const workspace = fakeWorkspace();
    const waiting = awaitRunWorkspace(record, workspace.handle);
    settleRun(record, { status: 'failed', reason: 'gone', now: '2026-01-01T00:00:01.000Z' });
    workspace.resolve();
    await expect(waiting).resolves.toEqual({ kind: 'settled' });
    expect(record.workspaceRequest).toBeUndefined();
    expect(workspace.state).toEqual({ cancelled: 0, released: 1 });
    expect(record.status).toBe('failed');
  });
});

describe('run completion lifecycle', () => {
  const childIdentity = { label: child.label, incarnation: 'child-incarnation' };

  function completedRun(): {
    service: RunService;
    record: RunRecord;
    stopped: ReturnType<typeof vi.fn>;
  } {
    const { service } = launchService();
    const outcome = service.launch(caller, { harness: 'claude', command: 'go' });
    if (!('receipt' in outcome)) throw new Error('Expected a receipt.');
    const record = service.get(outcome.receipt.runId)!;
    attachRunChild(record, { ...child, incarnation: childIdentity.incarnation }, '2026-01-01T00:00:01.000Z');
    transitionRun(record, { status: 'running', now: '2026-01-01T00:00:02.000Z' });
    const stopped = vi.fn();
    record.stopChild = stopped;
    return { service, record, stopped };
  }

  it('stops the child once after a successful completion and keeps the result readable', async () => {
    const { service, record, stopped } = completedRun();

    expect(service.complete(record.runId, childIdentity, 'the answer')).toHaveProperty('record');
    expect(stopped).toHaveBeenCalledTimes(1);
    expect(record.stopChild).toBeUndefined();
    expect(record.status).toBe('completed');

    await expect(service.result(record.runId)).resolves.toMatchObject({
      result: {
        status: 'completed',
        answer: 'the answer',
        runLink: `harness://runs/${record.runId}`,
      },
    });

    expect(service.complete(record.runId, childIdentity, 'again'))
      .toMatchObject({ refusal: { error: 'invalid_state' } });
    expect(stopped).toHaveBeenCalledTimes(1);
    service.dispose();
  });

  it('keeps a completed run when the child stop throws', () => {
    const { service, record } = completedRun();
    record.stopChild = () => { throw new Error('stop failed'); };

    expect(service.complete(record.runId, childIdentity, 'kept')).toHaveProperty('record');
    expect(record.status).toBe('completed');
    expect(record.answer).toBe('kept');
    expect(record.stopChild).toBeUndefined();
    service.dispose();
  });
});

describe('run deadlines and result waits', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => {
    try {
      expectNoTimersLeft();
    } finally {
      vi.useRealTimers();
    }
  });

  // A settled run cancels its deadline, and a finished wait its timeout.
  function expectNoTimersLeft(): void {
    expect(vi.getTimerCount()).toBe(0);
  }

  function launched(timeoutMs?: number): { service: RunService; record: RunRecord; receivedAt: string } {
    const service = new RunService({ newRunId: idSequence(), capabilities: launchCapabilities() });
    const receivedAt = new Date().toISOString();
    const outcome = service.launch(caller, {
      harness: 'claude',
      command: 'go',
      ...(timeoutMs !== undefined && { timeoutMs }),
    });
    if (!('receipt' in outcome)) throw new Error('Expected a receipt.');
    return { service, record: service.get(outcome.receipt.runId)!, receivedAt };
  }

  it('defaults a run deadline to 24 hours from its receipt time', () => {
    const { service, record, receivedAt } = launched();
    expect(record.deadlineAt).toBe(new Date(Date.parse(receivedAt) + MAX_LAUNCH_TIMEOUT_MS).toISOString());
    expect(record.deadlineTimer).toBeDefined();
    service.cancel(record.runId);
  });

  it('settles timed_out at the deadline and stops the child', () => {
    const { record, receivedAt } = launched(5000);
    expect(record.deadlineAt).toBe(new Date(Date.parse(receivedAt) + 5000).toISOString());
    const stopped = vi.fn();
    record.stopChild = stopped;
    vi.advanceTimersByTime(4999);
    expect(record.status).toBe('provisioning');
    expect(stopped).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(record.status).toBe('timed_out');
    expect(record.terminalStatus).toBe('timed_out');
    expect(record.reason).toBe('Deadline reached.');
    expect(record.abortController.signal.aborted).toBe(true);
    expect(record.deadlineTimer).toBeUndefined();
    expect(stopped).toHaveBeenCalledTimes(1);
  });

  it('cascades a deadline expiry to nested runs through direct caller links', () => {
    const { service, record: parent } = launched(5000);
    const nested = service.launch(
      { label: 'child-tab', incarnation: 'child-one' },
      { harness: 'claude', command: 'child' },
      { callerRunId: parent.runId },
    );
    assert('receipt' in nested, 'Expected a receipt.');
    const deeper = service.launch(
      { label: 'grandchild-tab', incarnation: 'grandchild-one' },
      { harness: 'claude', command: 'grandchild' },
      { callerRunId: nested.receipt.runId },
    );
    assert('receipt' in deeper, 'Expected a receipt.');
    const descendants = [service.get(nested.receipt.runId)!, service.get(deeper.receipt.runId)!];
    vi.advanceTimersByTime(5000);
    expect(parent.status).toBe('timed_out');
    expect(parent.reason).toBe('Deadline reached.');
    expect(descendants.map((record) => [record.status, record.reason])).toEqual([
      ['cancelled', 'Caller run ended.'],
      ['cancelled', 'Caller run ended.'],
    ]);
  });

  it('keeps the original deadline through input and usage-limit pauses', () => {
    const { record } = launched(5000);
    const deadlineAt = record.deadlineAt;
    transitionRun(record, { status: 'waiting_for_input', now: new Date().toISOString() });
    setRunClarification(
      record,
      {
        questionId: 'q-1',
        question: 'Which?',
        arguments: { tab: 'child', kind: 'ask', question: 'Which?' },
        resolve: () => {},
      },
      new Date().toISOString(),
    );
    vi.advanceTimersByTime(2000);
    transitionRun(record, {
      status: 'waiting_for_usage_limit',
      reason: 'Usage limit reached.',
      resumeAt: '2026-01-01T01:00:00.000Z',
      now: new Date().toISOString(),
    });
    expect(record.deadlineAt).toBe(deadlineAt);
    vi.advanceTimersByTime(3000);
    expect(record.status).toBe('timed_out');
    expect(record.resumeAt).toBeUndefined();
    expect(record.pendingClarification).toBeUndefined();
  });

  it('returns the current status when a result wait expires and leaves the run live', async () => {
    const { service, record } = launched();
    transitionRun(record, { status: 'running', now: new Date().toISOString() });
    const pending = service.result(record.runId, 1000);
    expect(vi.getTimerCount()).toBe(2);
    vi.advanceTimersByTime(1000);
    const outcome = await pending;
    assert(outcome !== undefined && 'result' in outcome, 'Expected a result.');
    expect(outcome.result).toMatchObject({ runId: record.runId, status: 'running' });
    expect(outcome.result).not.toHaveProperty('runLink');
    expect(record.terminalStatus).toBeUndefined();
    expect(record.deadlineTimer).toBeDefined();
    attachRunChild(record, child, new Date().toISOString());
    settleRun(record, {
      status: 'completed',
      answer: 'later answer',
      now: new Date().toISOString(),
      from: child,
    });
    await expect(service.result(record.runId)).resolves.toMatchObject({
      result: { status: 'completed', answer: 'later answer' },
    });
  });

  it('resolves a result wait with the terminal status, answer, and link', async () => {
    const { service, record } = launched();
    attachRunChild(record, child, new Date().toISOString());
    const pending = service.result(record.runId, MAX_RESULT_WAIT_MS);
    expect(vi.getTimerCount()).toBe(2);
    settleRun(record, { status: 'completed', answer: 'done', now: new Date().toISOString(), from: child });
    await expect(pending).resolves.toEqual({
      result: {
        runId: record.runId,
        status: 'completed',
        reason: '',
        updatedAt: expect.any(String),
        runLink: `harness://runs/${record.runId}`,
        answer: 'done',
      },
    });
  });

  it('returns immediately for a zero wait and for an already settled run', async () => {
    const { service, record } = launched();
    await expect(service.result(record.runId)).resolves.toMatchObject({
      result: { status: 'provisioning' },
    });
    expect(vi.getTimerCount()).toBe(1);
    service.cancel(record.runId);
    await expect(service.result(record.runId, MAX_RESULT_WAIT_MS)).resolves.toMatchObject({
      result: { status: 'cancelled' },
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('refuses a negative, fractional, or oversized wait without creating a wait timer', async () => {
    const { service, record } = launched();
    for (const waitMs of [-1, 1.5, MAX_RESULT_WAIT_MS + 1, NaN]) {
      await expect(service.result(record.runId, waitMs)).resolves.toMatchObject({
        refusal: { error: 'invalid_request' },
      });
    }
    expect(vi.getTimerCount()).toBe(1);
    service.cancel(record.runId);
  });

  it('aborting a result wait removes its waiter and leaves the run and deadline intact', async () => {
    const { service, record } = launched();
    const controller = new AbortController();
    const pending = service.result(record.runId, MAX_RESULT_WAIT_MS, controller.signal);
    expect(vi.getTimerCount()).toBe(2);
    controller.abort();
    await expect(pending).resolves.toMatchObject({ result: { status: 'provisioning' } });
    expect(vi.getTimerCount()).toBe(1);
    expect(record.terminalStatus).toBeUndefined();
    expect(record.deadlineTimer).toBeDefined();
    service.cancel(record.runId);
  });

  it('releases an expired and an aborted wait from the settlement waiters', async () => {
    const { service, record } = launched();
    const expired = service.result(record.runId, 1000);
    expect(record.settlementWaiters.size).toBe(1);
    vi.advanceTimersByTime(1000);
    await expect(expired).resolves.toMatchObject({ result: { status: 'provisioning' } });
    expect(record.settlementWaiters.size).toBe(0);
    expect(record.deadlineTimer).toBeDefined();
    const controller = new AbortController();
    const aborted = service.result(record.runId, MAX_RESULT_WAIT_MS, controller.signal);
    expect(record.settlementWaiters.size).toBe(1);
    controller.abort();
    await expect(aborted).resolves.toMatchObject({ result: { status: 'provisioning' } });
    expect(record.settlementWaiters.size).toBe(0);
    expect(record.deadlineTimer).toBeDefined();
    service.cancel(record.runId);
  });

  it('clears the settlement waiters when settlement resolves a pending wait', async () => {
    const { service, record } = launched();
    attachRunChild(record, child, new Date().toISOString());
    const pending = service.result(record.runId, MAX_RESULT_WAIT_MS);
    expect(record.settlementWaiters.size).toBe(1);
    settleRun(record, { status: 'completed', answer: 'done', now: new Date().toISOString(), from: child });
    expect(record.settlementWaiters.size).toBe(0);
    await expect(pending).resolves.toMatchObject({
      result: { status: 'completed', answer: 'done', runLink: `harness://runs/${record.runId}` },
    });
  });

  it('reads a settled result without any terminal event delivery', async () => {
    const { service, record } = launched();
    attachRunChild(record, child, new Date().toISOString());
    settleRun(record, { status: 'completed', answer: 'ready', now: new Date().toISOString(), from: child });
    await expect(service.result(record.runId)).resolves.toMatchObject({
      result: {
        status: 'completed',
        answer: 'ready',
        runLink: `harness://runs/${record.runId}`,
      },
    });
  });

  it('returns no outcome for an unknown run id', async () => {
    const service = new RunService({ capabilities: launchCapabilities() });
    await expect(service.result('missing')).resolves.toBeUndefined();
  });
});

describe('run resource', () => {
  it('refuses an existing run when no caller identity resolves', () => {
    const { service } = launchService();
    const outcome = service.launch(caller, { harness: 'claude', command: 'go' });
    assert('receipt' in outcome, 'Expected a receipt.');
    const runId = outcome.receipt.runId;

    expect(runResourceResult(service, caller, runId)).toMatchObject({
      isError: false,
      structuredContent: { runId },
    });
    expect(runResourceResult(service, undefined, runId)).toEqual({
      text: REFUSAL_MESSAGES.run_not_found,
      isError: true,
    });
    expect(runResourceResult(service, { label: caller.label, incarnation: 'other' }, runId)).toEqual({
      text: REFUSAL_MESSAGES.run_not_found,
      isError: true,
    });
  });
});

const CATALOG: ReadonlySet<string> = new Set([
  'claude:claude-sonnet',
  'codex:gpt-5',
  'opencode:opencode-go/deepseek-v4-pro',
]);

function launchCapabilities(): LaunchCapabilities {
  return {
    isKnownModel: (harness, model) => CATALOG.has(`${harness}:${model}`),
  };
}

describe('delegated model and effort selection', () => {
  it('admits a known model with a supported effort for each harness', () => {
    const { service } = launchService({ capabilities: launchCapabilities() });
    for (const [harness, model] of [
      ['claude', 'claude-sonnet'],
      ['codex', 'gpt-5'],
      ['opencode', 'opencode-go/deepseek-v4-pro'],
    ] as const) {
      expect(service.launch(caller, { harness, command: 'go', model, effort: 'high' })).toHaveProperty('receipt');
    }
    service.dispose();
  });

  it('refuses an unknown model before a record or workspace request exists', async () => {
    const { service, workspaceRequests } = launchService({ capabilities: launchCapabilities() });
    expect(service.launch(caller, { harness: 'claude', command: 'go', model: 'missing' }))
      .toMatchObject({ refusal: { error: 'invalid_request', reason: expect.stringContaining('Unknown model') } });
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(workspaceRequests).toHaveLength(0);
    service.dispose();
  });

  it('refuses an effort a harness cannot express', () => {
    const { service } = launchService({ capabilities: launchCapabilities() });
    expect(service.launch(caller, { harness: 'opencode', command: 'go', effort: 'high' }))
      .toMatchObject({ refusal: { error: 'invalid_request', reason: expect.stringContaining('requires a model') } });
    service.dispose();
  });

  it('admits an OpenCode effort the model does not list, leaving the variant to OpenCode', () => {
    const { service } = launchService({ capabilities: launchCapabilities() });
    expect(service.launch(caller, {
      harness: 'opencode', command: 'go', model: 'opencode-go/deepseek-v4-pro', effort: 'max',
    })).toHaveProperty('receipt');
    service.dispose();
  });

  it('refuses a relaunch of a refused OpenCode effort as invalid_request, not a request conflict', async () => {
    const { service, workspaceRequests } = launchService({ capabilities: launchCapabilities() });
    const request: LaunchRequest = {
      harness: 'opencode', command: 'one', effort: 'high', requestId: 'req-1',
    };
    const refused = { refusal: { error: 'invalid_request', reason: expect.stringContaining('requires a model') } };
    expect(service.launch(caller, request)).toMatchObject(refused);
    expect(service.launch(caller, { ...request, command: 'two' })).toMatchObject(refused);
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(workspaceRequests).toHaveLength(0);
    service.dispose();
  });

  it('refuses a model, with or without an OpenCode effort, when the service has no capabilities', async () => {
    const { service, workspaceRequests } = launchService({ capabilities: undefined });
    const invalid: LaunchRequest[] = [
      { harness: 'claude', command: 'go', model: 'claude-sonnet' },
      { harness: 'opencode', command: 'go', model: 'opencode-go/deepseek-v4-pro', effort: 'high' },
    ];
    for (const request of invalid) {
      expect(service.launch(caller, request)).toMatchObject({
        refusal: { error: 'invalid_request', reason: expect.stringContaining('Cannot validate the requested model') },
      });
    }
    await Promise.resolve();
    expect(service.list(caller)).toEqual({ runs: [] });
    expect(workspaceRequests).toHaveLength(0);
    service.dispose();
  });
});

function fakeSession(
  snapshot: OpenCodeSessionSnapshot | undefined,
  applied: [string, string | undefined][] = [],
): OpenCodeSession {
  return {
    apply: async (model, variant) => { applied.push([model, variant]); return true; },
    measured: async () => snapshot,
  };
}

function flush(): Promise<void> {
  return new Promise((resolve) => { setImmediate(resolve); });
}

// A real RunService and LocalLaunch over a fake Managers: the delegated child reports its tab and
// PTY synchronously, so the OpenCode selection runs exactly where the real launch would run it.
function openCodeLocalLaunch(
  session: OpenCodeSession | undefined,
  startedSessionId?: string,
): { service: RunService; closeTab: ReturnType<typeof vi.fn>; providerSessionIds: Array<string | undefined> } {
  const closeTab = vi.fn();
  const providerSessionIds: Array<string | undefined> = [];
  const managers = {
    pty: { isRunningFor: () => true },
    tab: { cwdOf: () => '/workspace/opencode', findIndex: () => 0, closeTab, byLabel: vi.fn() },
    workspace: { cancel: vi.fn() },
    harness: {
      openDelegated: (
        _launch: unknown,
        _invocation: unknown,
        background: { report: (event: { type: string; label: string; ptyId?: string }) => void },
      ) => {
        background.report({ type: 'tab', label: 'opencode-child' });
        background.report({
          type: 'started', label: 'opencode-child', ptyId: 'pty-opencode',
          ...(startedSessionId !== undefined && { sessionId: startedSessionId }),
        });
        return;
      },
    },
  } as unknown as Managers;
  const service = new RunService({
    newRunId: () => 'run-opencode',
    capabilities: launchCapabilities(),
    startRun: (record, _launch, retireChild) => {
      new LocalLaunch(managers, retireChild).start(record, {
        harness: 'opencode',
        model: 'opencode-go/deepseek-v4-pro',
        effort: 'high',
        openCodeSession: (_label, sessionId) => { providerSessionIds.push(sessionId); return session; },
      });
    },
  });
  service.launch(caller, { harness: 'opencode', command: 'go' });
  return { service, closeTab, providerSessionIds };
}

describe('OpenCode effort conversion', () => {
  it('hands an admitted OpenCode effort to the child launch, whose command names it as the model variant', async () => {
    const opened: Array<{ name: string; model?: string; effort?: string }> = [];
    const managers = {
      pty: { isRunningFor: () => true },
      tab: { cwdOf: () => '/workspace/opencode', findIndex: () => 0, closeTab: vi.fn(), byLabel: vi.fn() },
      workspace: { cancel: vi.fn() },
      harness: {
        openDelegated: (launch: { name: string; model?: string; effort?: string }) => {
          opened.push(launch);
          return 'not started';
        },
      },
    } as unknown as Managers;
    const service = new RunService({
      newRunId: () => 'run-opencode-effort',
      capabilities: launchCapabilities(),
      startRun: (record, launch, retireChild) => {
        new LocalLaunch(managers, retireChild).start(record, {
          harness: launch.harness!,
          ...(launch.model !== undefined && { model: launch.model }),
          ...(launch.effort !== undefined && { effort: launch.effort }),
          ...(launch.memoryId !== undefined && { memoryId: launch.memoryId }),
        });
      },
    });
    const model = 'opencode-go/deepseek-v4-pro';
    expect(service.launch(caller, { harness: 'opencode', command: 'go', model, effort: 'high' })).toHaveProperty('receipt');
    await flush();
    expect(opened).toEqual([expect.objectContaining({ name: 'opencode', model, effort: 'high' })]);
    expect(buildHarnessCommand('opencode', model, 'high', { mcp: true, delegated: true })).toContain(`${model}#high`);
    service.dispose();
  });
});

describe('OpenCode session selection', () => {
  it('applies the model and variant before the first prompt and keeps the child running', async () => {
    const applied: [string, string | undefined][] = [];
    const { service } = openCodeLocalLaunch(fakeSession(
      { model: 'opencode-go/deepseek-v4-pro', variant: 'high' }, applied,
    ));
    await flush();
    expect(applied).toEqual([['opencode-go/deepseek-v4-pro', 'high']]);
    expect(service.get('run-opencode')?.status).toBe('running');
    service.dispose();
    messageBus.emit('pty', { type: 'exit', id: 'pty-opencode', exitCode: 0 });
  });

  it('keeps the child running when the session reports a different variant back', async () => {
    const applied: [string, string | undefined][] = [];
    const { service, closeTab } = openCodeLocalLaunch(fakeSession(
      { model: 'opencode-go/deepseek-v4-pro', variant: 'low' }, applied,
    ));
    await flush();
    expect(applied).toEqual([['opencode-go/deepseek-v4-pro', 'high']]);
    expect(service.get('run-opencode')?.status).toBe('running');
    expect(closeTab).not.toHaveBeenCalled();
    service.dispose();
    messageBus.emit('pty', { type: 'exit', id: 'pty-opencode', exitCode: 0 });
  });

  it('keeps the child running when the session reports the model with no variant back', async () => {
    const { service, closeTab } = openCodeLocalLaunch({
      apply: async () => true,
      measured: async () => ({ model: 'opencode-go/deepseek-v4-pro' }),
    });
    await flush();
    expect(service.get('run-opencode')?.status).toBe('running');
    expect(closeTab).not.toHaveBeenCalled();
    service.dispose();
    messageBus.emit('pty', { type: 'exit', id: 'pty-opencode', exitCode: 0 });
  });

  it('settles the child as failed when the session reports a different model back', async () => {
    const { service, closeTab } = openCodeLocalLaunch(fakeSession(
      { model: 'opencode-go/other-model', variant: 'high' },
    ));
    await flush();
    expect(service.get('run-opencode')).toMatchObject({
      status: 'failed', reason: 'OpenCode did not apply the requested model "opencode-go/deepseek-v4-pro".',
    });
    expect(closeTab).toHaveBeenCalledWith(0);
    service.dispose();
  });

  it('settles the child as failed when the session reports no model back', async () => {
    const { service, closeTab } = openCodeLocalLaunch(fakeSession(undefined));
    await flush();
    expect(service.get('run-opencode')).toMatchObject({
      status: 'failed', reason: 'OpenCode did not apply the requested model "opencode-go/deepseek-v4-pro".',
    });
    expect(closeTab).toHaveBeenCalledWith(0);
    service.dispose();
  });

  it('settles the child as failed with the refused model and effort when OpenCode refuses them', async () => {
    const { service, closeTab } = openCodeLocalLaunch({
      apply: async () => false,
      measured: async () => ({ model: 'opencode-go/deepseek-v4-pro' }),
    });
    await flush();
    expect(service.get('run-opencode')).toMatchObject({
      status: 'failed', reason: 'OpenCode refused model "opencode-go/deepseek-v4-pro" with effort "high".',
    });
    expect(closeTab).toHaveBeenCalledWith(0);
    service.dispose();
  });

  it('names only the model when OpenCode refuses a switch with no effort requested', async () => {
    const session: OpenCodeSession = {
      apply: async () => false,
      measured: async () => ({ model: 'opencode-go/deepseek-v4-pro' }),
    };
    await expect(selectOpenCodeSession(session, 'opencode-go/deepseek-v4-pro', undefined)).resolves.toMatchObject({
      refusal: { reason: 'OpenCode refused model "opencode-go/deepseek-v4-pro".' },
    });
  });

  it('discovers the private session through the tab terminal and applies the variant in order', async () => {
    const calls: string[] = [];
    const run = async (args: readonly string[]) => {
      calls.push(args[0]!);
      if (args[0] === 'session.list') {
        return {
          ok: true,
          data: {
            data: [
              { id: 'older', location: { directory: '/workspace/opencode' }, time: { created: 1 } },
              { id: 'ses-1', location: { directory: '/workspace/opencode' }, time: { created: 2 } },
            ],
          },
        };
      }
      if (args[0] === 'session.get') {
        return { ok: true, data: { data: { model: { id: 'deepseek-v4-pro', providerID: 'opencode-go', variant: 'high' } } } };
      }
      return { ok: true };
    };
    const host = discoveryManagers();
    const noTerminal = { ...host, terminalIdFor: () => {} };
    await expect(openCodeSessionFor(noTerminal, 'child', run)).resolves.toBeUndefined();
    const session = await openCodeSessionFor(host, 'child', run, { since: 0 });
    expect(session).toBeDefined();
    await expect(selectOpenCodeSession(session!, 'opencode-go/deepseek-v4-pro', 'high'))
      .resolves.toEqual({ selection: { model: 'opencode-go/deepseek-v4-pro', variant: 'high' } });
    expect(calls).toEqual(['session.list', 'session.switchModel', 'session.get']);
  });

  // The installed OpenCode 2.4.1 answers model.list with an empty data list even against a live
  // TUI session, while session.switchModel and session.get work on that session. Selection must
  // not gate on the enumeration: the switch and the read-back are the evidence.
  it('selects the model when the installed OpenCode lists no models at all', async () => {
    const calls: string[] = [];
    const run = async (args: readonly string[]) => {
      calls.push(args[0]!);
      if (args[0] === 'session.list') {
        return {
          ok: true,
          data: {
            data: [
              { id: 'ses-1', location: { directory: '/workspace/opencode' }, time: { created: 2 } },
            ],
          },
        };
      }
      if (args[0] === 'model.list') {
        return { ok: true, data: { location: { directory: '/workspace/opencode' }, data: [] } };
      }
      if (args[0] === 'session.get') {
        return { ok: true, data: { data: { model: { id: 'deepseek-v4-pro', providerID: 'opencode-go', variant: 'high' } } } };
      }
      return { ok: true };
    };
    const session = await openCodeSessionFor(discoveryManagers(), 'child', run, { since: 0 });
    await expect(selectOpenCodeSession(session!, 'opencode-go/deepseek-v4-pro', 'high'))
      .resolves.toEqual({ selection: { model: 'opencode-go/deepseek-v4-pro', variant: 'high' } });
    expect(calls).toEqual(['session.list', 'session.switchModel', 'session.get']);
  });

  it('creates the child session through the API runner and answers undefined on failure', async () => {
    const calls: string[][] = [];
    const run = async (args: readonly string[]) => {
      calls.push([...args]);
      return { ok: true, data: { data: { id: 'ses-created-1', location: { directory: '/workspace/opencode' } } } };
    };
    await expect(createOpenCodeSession(run, '/workspace/opencode')).resolves.toBe('ses-created-1');
    expect(calls).toEqual([['session.create', '--data', '{}']]);
    await expect(createOpenCodeSession(async () => ({ ok: false }), '/workspace/opencode')).resolves.toBeUndefined();
  });

  it('addresses a known session id directly without probing the session list', async () => {
    const calls: string[][] = [];
    const run = async (args: readonly string[]) => {
      calls.push([...args]);
      if (args[0] === 'session.get') {
        return { ok: true, data: { data: { model: { id: 'deepseek-v4-pro', providerID: 'opencode-go', variant: 'high' } } } };
      }
      return { ok: true, data: { data: [] } };
    };
    const session = await openCodeSessionFor(discoveryManagers(), 'child', run, { since: 0, sessionId: 'ses-known' });
    await expect(selectOpenCodeSession(session!, 'opencode-go/deepseek-v4-pro', 'high'))
      .resolves.toEqual({ selection: { model: 'opencode-go/deepseek-v4-pro', variant: 'high' } });
    expect(calls.some((args) => args[0] === 'session.list')).toBe(false);
    expect(calls.some((args) => args.includes('sessionID=ses-known'))).toBe(true);
  });

  it('hands the started edge session id to selection', async () => {
    const { service, providerSessionIds } = openCodeLocalLaunch(
      fakeSession({ model: 'opencode-go/deepseek-v4-pro', variant: 'high' }),
      'ses-known',
    );
    await flush();
    expect(providerSessionIds).toEqual(['ses-known']);
    expect(service.get('run-opencode')?.status).toBe('running');
    service.dispose();
    messageBus.emit('pty', { type: 'exit', id: 'pty-opencode', exitCode: 0 });
  });

  it('waits for the child session to appear after several probes', async () => {
    let attempts = 0;
    const run = async (args: readonly string[]) => {
      if (args[0] !== 'session.list') return { ok: true };
      attempts += 1;
      return attempts < 4
        ? { ok: true, data: { data: [] } }
        : { ok: true, data: { data: [topLevelSession('ses-1', 5)] } };
    };
    const slept: number[] = [];
    const session = await openCodeSessionFor(discoveryManagers(), 'child', run, {
      since: 0,
      deadlineMs: 1000,
      intervalMs: 25,
      sleep: async (ms) => { slept.push(ms); },
    });
    expect(session).toBeDefined();
    expect(attempts).toBe(4);
    expect(slept).toEqual([25, 25, 25]);
  });

  it('stops waiting when the run is cancelled during the wait', async () => {
    const controller = new AbortController();
    let probes = 0;
    const signals: (AbortSignal | undefined)[] = [];
    const run = async (_args: readonly string[], _cwd: string, signal?: AbortSignal) => {
      probes += 1;
      signals.push(signal);
      return { ok: true, data: { data: [] } };
    };
    const sleep = vi.fn(async () => { controller.abort(); });
    const session = await openCodeSessionFor(discoveryManagers(), 'child', run, {
      since: 0,
      signal: controller.signal,
      sleep,
      intervalMs: 25,
      deadlineMs: 1000,
    });
    expect(session).toBeUndefined();
    expect(probes).toBe(1);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(signals).toEqual([controller.signal]);
  });

  it('ignores an older session and a subagent session when selecting', async () => {
    const calls: string[][] = [];
    const run = async (args: readonly string[]) => {
      calls.push([...args]);
      if (args[0] === 'session.list') {
        return {
          ok: true,
          data: {
            data: [
              topLevelSession('older', 5),
              { id: 'subagent', parentID: 'ses-parent', location: { directory: '/workspace/opencode' }, time: { created: 30 } },
              topLevelSession('mine', 20),
            ],
          },
        };
      }
      return { ok: true };
    };
    const session = await openCodeSessionFor(discoveryManagers(), 'child', run, { since: 10 });
    expect(session).toBeDefined();
    await session!.apply('opencode-go/deepseek-v4-pro', 'high');
    expect(calls.some((args) => args.includes('sessionID=mine'))).toBe(true);
  });

  it('stops at the bounded deadline when no session ever appears', async () => {
    let probes = 0;
    let time = 0;
    const run = async () => {
      probes += 1;
      return { ok: true, data: { data: [] } };
    };
    const session = await openCodeSessionFor(discoveryManagers(), 'child', run, {
      since: 0,
      now: () => time,
      sleep: async (ms) => { time += ms; },
      intervalMs: 25,
      deadlineMs: 100,
    });
    expect(session).toBeUndefined();
    expect(probes).toBe(5);
  });

  it('does not delay another message-bus event while a session call is pending', async () => {
    const applyStarted = Promise.withResolvers<void>();
    const pendingApply = Promise.withResolvers<boolean>();
    const { service } = openCodeLocalLaunch({
      apply: () => { applyStarted.resolve(); return pendingApply.promise; },
      measured: async () => ({ model: 'opencode-go/deepseek-v4-pro', variant: 'high' }),
    });
    await applyStarted.promise;

    const delivered: string[] = [];
    const subscription = messageBus.on('pty', 'exit', (event) => {
      if (event.type === 'exit') delivered.push(event.id);
    });
    messageBus.emit('pty', { type: 'exit', id: 'another-pty', exitCode: 0 });
    expect(delivered).toEqual(['another-pty']);
    subscription.unsubscribe();

    pendingApply.resolve(true);
    await flush();
    expect(service.get('run-opencode')?.status).toBe('running');
    service.dispose();
  });

  it('ignores a selection result that arrives after the run settled', async () => {
    const measuredStarted = Promise.withResolvers<void>();
    const pendingMeasured = Promise.withResolvers<OpenCodeSessionSnapshot | undefined>();
    const { service, closeTab } = openCodeLocalLaunch({
      apply: async () => true,
      measured: () => { measuredStarted.resolve(); return pendingMeasured.promise; },
    });
    await measuredStarted.promise;
    expect(service.get('run-opencode')?.status).toBe('running');
    expect(service.cancel('run-opencode')).toBe('cancelled');
    const settled = service.get('run-opencode')!;
    expect(settled.abortController.signal.aborted).toBe(true);
    const outcome = { status: settled.status, reason: settled.reason };
    const closes = closeTab.mock.calls.length;

    pendingMeasured.resolve(undefined);
    await flush();

    expect({ status: settled.status, reason: settled.reason }).toEqual(outcome);
    expect(outcome).toEqual({ status: 'cancelled', reason: 'Caller cancelled.' });
    expect(closeTab).toHaveBeenCalledTimes(closes);
    service.dispose();
  });

  it('settles the child as failed and closes its tab when session selection rejects', async () => {
    const { service, closeTab } = openCodeLocalLaunch({
      apply: async () => { throw new Error('session provider unavailable'); },
      measured: async () => {},
    });
    await flush();
    expect(service.get('run-opencode')).toMatchObject({
      status: 'failed',
      reason: 'session provider unavailable',
    });
    expect(closeTab).toHaveBeenCalledTimes(1);
    expect(closeTab).toHaveBeenCalledWith(0);
    service.dispose();
  });

  it('ignores a selection rejection that arrives after the run was cancelled', async () => {
    const applyStarted = Promise.withResolvers<void>();
    const pendingApply = Promise.withResolvers<boolean>();
    const { service, closeTab } = openCodeLocalLaunch({
      apply: () => { applyStarted.resolve(); return pendingApply.promise; },
      measured: async () => {},
    });
    await applyStarted.promise;
    expect(service.cancel('run-opencode')).toBe('cancelled');
    const settled = service.get('run-opencode')!;
    const outcome = { status: settled.status, reason: settled.reason };
    const closes = closeTab.mock.calls.length;

    pendingApply.reject(new Error('late failure'));
    await flush();

    expect({ status: settled.status, reason: settled.reason }).toEqual(outcome);
    expect(outcome).toEqual({ status: 'cancelled', reason: 'Caller cancelled.' });
    expect(closeTab).toHaveBeenCalledTimes(closes);
    service.dispose();
  });

  it('settles the child as failed and closes its tab when the session is unavailable', async () => {
    const { service, closeTab } = openCodeLocalLaunch(undefined);
    await flush();
    expect(service.get('run-opencode')).toMatchObject({
      status: 'failed',
      reason: 'The OpenCode session for the child is unavailable.',
    });
    expect(closeTab).toHaveBeenCalledWith(0);
    service.dispose();
  });
});

function discoveryManagers(): OpenCodeSessionHost {
  return {
    terminalIdFor: () => 'pty-opencode',
    cwdOf: () => '/workspace/opencode',
  };
}

function topLevelSession(id: string, created: number): Record<string, unknown> {
  return { id, location: { directory: '/workspace/opencode' }, time: { created } };
}

type RoleScript = {
  open?: 'started' | 'refused' | 'provisioning-error' | 'throw';
  message?: string;
  screen?: string;
  busy?: boolean;
  session?: OpenCodeSession;
  parked?: boolean;
  parkedEntry?: number;
};

// A real RunService and LocalLaunch over fake managers, with one scripted outcome per attempt: the
// child tabs and PTYs report synchronously, the close promise can be held open to expose the
// release gap, and the continuation observer and schedule are captured per attempt.
function roleWalkFixture(scripts: readonly RoleScript[], entries: RoleSnapshot['entries']) {
  const launches: Array<{ name: string; model?: string; effort?: string; memoryId?: string; keepAlive?: KeepAliveSetting }> = [];
  const input = vi.fn();
  const backgrounds: Array<{ report: (event: unknown) => void }> = [];
  const observers: Array<{ ptyId: string; cb: (capture: { text: string; capturedAt: number }) => void }> = [];
  const scheduleByLabel = new Map<string, Array<{ id: string; nextRun: number }>>();
  const closeDeferreds: Array<{ resolve: () => void }> = [];
  let attempt = 0;
  let current: { label: string; ptyId: string; harnessName: string } | undefined;
  let closed = false;
  let busy = false;
  let deferNextClose = false;
  const closeTab = vi.fn((_index: number) => {
    if (current !== undefined) scheduleByLabel.delete(current.label);
    closed = true;
    if (deferNextClose) {
      deferNextClose = false;
      const deferred = Promise.withResolvers<void>();
      closeDeferreds.push(deferred);
      return deferred.promise;
    }
    return Promise.resolve();
  });
  const runtimes = new Map<string, {
    reader: {
      latestCapture: () => { text: string; capturedAt: number };
      observe: (cb: (capture: { text: string; capturedAt: number }) => void) => () => void;
    };
    autoResumer: { isParked: boolean };
  }>();
  function runtimeFor(ptyId: string) {
    const existing = runtimes.get(ptyId);
    if (existing !== undefined) return existing;
    const script = scripts[Number(ptyId.split('-', 2)[1]) - 1] ?? {};
    const runtime = {
      reader: {
        latestCapture: () => ({ text: script.screen ?? '', capturedAt: 1000 }),
        observe: (cb: (capture: { text: string; capturedAt: number }) => void) => {
          observers.push({ ptyId, cb });
          return () => {
            const index = observers.findIndex((o) => o.ptyId === ptyId && o.cb === cb);
            if (index !== -1) observers.splice(index, 1);
          };
        },
      },
      autoResumer: { get isParked() { return script.parked ?? false; } },
    };
    runtimes.set(ptyId, runtime);
    return runtime;
  }
  const managers = {
    models: { isKnownModel: () => true },
    pty: {
      input,
      isRunningFor: (ptyId: string) => current?.ptyId === ptyId && !closed,
      terminalIdFor: (label: string) => (label === current?.label ? current.ptyId : undefined),
    },
    tab: {
      cwdOf: () => '/workspace',
      byLabel: (label: string) => (current !== undefined && !closed && current.label === label
        ? { label, harness: { name: current.harnessName, status: 'running', ptyId: current.ptyId } }
        : undefined),
      isBusy: () => busy,
      findIndex: (label: string) => (current !== undefined && !closed && current.label === label ? 0 : -1),
      closeTab,
    },
    terminalRuntime: { get: (ptyId: string) => runtimeFor(ptyId) },
    schedule: {
      get: (label: string) => scheduleByLabel.get(label) ?? [],
      add: (label: string, entry: { id: string; nextRun: number }) => {
        scheduleByLabel.set(label, [...(scheduleByLabel.get(label) ?? []), entry]);
      },
      cancel: (label: string, id: string) => {
        scheduleByLabel.set(label, (scheduleByLabel.get(label) ?? []).filter((e) => e.id !== id));
      },
    },
    questions: { pendingFor: () => {} },
    harness: {
      latestScreenText: () => ({ text: READINESS_PROBE, capturedAt: 1000 }),
      openDelegated: (
        launch: { name: string; model?: string; effort?: string; memoryId?: string; keepAlive?: KeepAliveSetting },
        _invocation: unknown,
        report: { report: (event: unknown) => void },
      ) => {
        launches.push({
          name: launch.name,
          ...(launch.model !== undefined && { model: launch.model }),
          ...(launch.effort !== undefined && { effort: launch.effort }),
          ...(launch.memoryId !== undefined && { memoryId: launch.memoryId }),
          ...(launch.keepAlive !== undefined && { keepAlive: launch.keepAlive }),
        });
        const index = attempt++;
        const script = scripts[index] ?? {};
        backgrounds[index] = report;
        busy = script.busy ?? false;
        const label = `child-${index + 1}`;
        const ptyId = `pty-${index + 1}`;
        if (script.parkedEntry !== undefined) {
          scheduleByLabel.set(label, [{ id: RESUME_ENTRY_ID, nextRun: script.parkedEntry }]);
        }
        if (script.open === 'refused') {
          report.report({ type: 'refused', message: script.message ?? 'refused to start' });
          return;
        }
        current = { label, ptyId, harnessName: launch.name };
        closed = false;
        report.report({ type: 'tab', label });
        if (script.open === 'throw') throw new Error(script.message ?? 'boom');
        report.report({ type: 'started', label, ptyId });
        if (script.open === 'provisioning-error') return script.message ?? 'clone failed';

      },
    },
    workspace: { cancel: vi.fn() },
  } as unknown as Managers;
  const snapshot: RoleSnapshot = { name: 'Planning', entries };
  const service = new RunService({
    newRunId: () => 'run-role',
    capabilities: { isKnownModel: () => true, resolveRole: () => snapshot },
    startRun: (record, launch, retireChild, startedSnapshot, reporter, advance) => {
      const script = scripts[attempt] ?? {};
      const converted = localLaunchOptionsFor(launch, startedSnapshot);
      new LocalLaunch(managers, retireChild, undefined, reporter, advance).start(record, {
        ...converted,
        ...(converted.harness === 'opencode' && {
          openCodeSession: () => script.session ?? ({
            apply: async () => true,
            measured: async () => ({
              model: converted.model!,
              ...(converted.effort !== undefined && { variant: converted.effort }),
            }),
          }),
        }),
      });
    },
  });
  return {
    service,
    launches,
    input,
    closeTab,
    start: (overrides: Partial<LaunchRequest> = {}) => {
      const outcome = service.launch(caller, { role: ' planning ', command: 'task', context: 'why', ...overrides });
      if (!('receipt' in outcome)) throw new Error('Expected a receipt.');
      return service.get(outcome.receipt.runId)!;
    },
    flush: async () => { await vi.advanceTimersByTimeAsync(0); },
    tick: async (times = 1) => { await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS * times); },
    fireLimit: (text: string) => {
      const observer = observers.at(-1);
      if (observer === undefined) throw new Error('No continuation observer registered.');
      observer.cb({ text, capturedAt: 1000 });
    },
    reportBackground: (index: number, event: unknown) => { backgrounds[index]?.report(event); },
    setBusy: (value: boolean) => { busy = value; },
    deferNextClose: () => { deferNextClose = true; },
    resolveNextClose: () => { closeDeferreds.shift()?.resolve(); },
    writtenTo: (ptyId: string) => input.mock.calls.filter(([id]) => id === ptyId).map(([, data]) => data as string),
    scheduleFor: (label: string) => [...(scheduleByLabel.get(label) ?? [])],
  };
}

describe('local role walk', () => {
  const SIGN_IN = 'Welcome to Codex\n> 1. Sign in with ChatGPT\nPress enter to continue';
  const CLAUDE_STOP = 'Claude usage limit reached. Your limit will reset at 1:20 PM.\n❯ ';
  const CLAUDE_NATIVE = 'Claude usage limit reached. Your limit will reset at 1:20 PM.\nWaiting for the limit to reset…';
  const SIGN_IN_ERROR = 'Codex requires sign-in on the host running this harness.';

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('advances past a sign-in menu without typing into it and carries context and memory to the next entry', async () => {
    const memoryId = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
    const fx = roleWalkFixture(
      [{ screen: SIGN_IN }, {}],
      [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model' },
      ],
    );
    const record = fx.start({ memoryId });
    await fx.flush();
    await fx.tick(3);

    expect(fx.launches).toEqual([
      { name: 'codex', model: 'codex-model', memoryId },
      { name: 'claude', model: 'claude-model', memoryId },
    ]);
    expect(record.attempts).toEqual([
      { harness: 'codex', model: 'codex-model', outcome: 'advanced', error: SIGN_IN_ERROR },
      { harness: 'claude', model: 'claude-model', outcome: 'running' },
    ]);
    expect(record.status).toBe('running');
    expect(projectRunStatus(record)).not.toHaveProperty('servedBy');
    expect(fx.writtenTo('pty-1')).toEqual([]);
    expect(fx.writtenTo('pty-2').filter((d) => d.includes('task\n\nwhy\n\nJanissary delegated run ID: run-role.'))).toHaveLength(1);
    expect(fx.closeTab).toHaveBeenCalledTimes(1);
    fx.service.dispose();
  });

  it('opens every attempt of a role run with the caller keep-alive setting', async () => {
    const fx = roleWalkFixture(
      [{ open: 'refused', message: 'Harness refused.' }, {}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start({ keepAlive: 5, keepAliveLimit: 20 });
    await fx.flush();
    await fx.tick(1);

    expect(fx.launches).toEqual([
      { name: 'claude', model: 'claude-model', keepAlive: { minutes: 5, limitMinutes: 20 } },
      { name: 'codex', model: 'codex-model', keepAlive: { minutes: 5, limitMinutes: 20 } },
    ]);
    expect(record.status).toBe('running');
    fx.service.dispose();
  });

  it('advances on a refused startup before any prompt', async () => {
    const fx = roleWalkFixture(
      [{ open: 'refused', message: 'Harness refused.' }, {}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);

    expect(fx.launches.map((l) => l.name)).toEqual(['claude', 'codex']);
    expect(record.attempts).toEqual([
      { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'Harness refused.' },
      { harness: 'codex', model: 'codex-model', outcome: 'running' },
    ]);
    expect(record.status).toBe('running');
    fx.service.dispose();
  });

  it('advances on a provisioning failure before any prompt', async () => {
    const fx = roleWalkFixture(
      [{ open: 'provisioning-error', message: 'Clone failed.' }, {}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);

    expect(fx.launches.map((l) => l.name)).toEqual(['claude', 'codex']);
    expect(record.attempts).toEqual([
      { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'Clone failed.' },
      { harness: 'codex', model: 'codex-model', outcome: 'running' },
    ]);
    expect(fx.closeTab).toHaveBeenCalledTimes(1);
    fx.service.dispose();
  });

  it('advances when the launch throws after its tab appeared', async () => {
    const fx = roleWalkFixture(
      [{ open: 'throw', message: 'spawn exploded' }, {}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);

    expect(fx.launches.map((l) => l.name)).toEqual(['claude', 'codex']);
    expect(record.attempts).toEqual([
      { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'spawn exploded' },
      { harness: 'codex', model: 'codex-model', outcome: 'running' },
    ]);
    expect(fx.closeTab).toHaveBeenCalledTimes(1);
    fx.service.dispose();
  });

  it('advances on an OpenCode session-selection refusal before any prompt', async () => {
    const fx = roleWalkFixture(
      [{
        session: {
          apply: async () => false,
          measured: async () => ({ model: 'opencode-go/deepseek-v4-pro' }),
        },
      }, {}],
      [
        { harness: 'opencode', model: 'opencode-go/deepseek-v4-pro', effort: 'high' },
        { harness: 'claude', model: 'claude-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);
    await fx.flush();

    expect(fx.launches.map((l) => l.name)).toEqual(['opencode', 'claude']);
    expect(record.attempts).toEqual([
      {
        harness: 'opencode', model: 'opencode-go/deepseek-v4-pro', effort: 'high',
        outcome: 'advanced', error: 'OpenCode refused model "opencode-go/deepseek-v4-pro" with effort "high".',
      },
      { harness: 'claude', model: 'claude-model', outcome: 'running' },
    ]);
    expect(fx.writtenTo('pty-1')).toEqual([]);
    fx.service.dispose();
  });

  it('settles with no fallback on an unexplained exit with no eligible signal', async () => {
    const fx = roleWalkFixture(
      [{}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    fx.reportBackground(0, { type: 'exited', label: 'child-1' });
    await fx.flush();

    expect(record).toMatchObject({ status: 'failed', reason: 'Child harness exited.' });
    expect(record.attempts).toEqual([
      { harness: 'claude', model: 'claude-model', outcome: 'failed', error: 'Child harness exited.' },
    ]);
    expect(projectRunStatus(record)).not.toHaveProperty('servedBy');
    expect(fx.launches).toHaveLength(1);
    fx.service.dispose();
  });

  it('settles with no fallback on a failure after a progress report, keeping servedBy', async () => {
    const fx = roleWalkFixture(
      [{}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    const identity = { label: record.childLabel!, incarnation: record.childIncarnation! };
    expect(fx.service.progress(record.runId, identity, 'working on it')).toHaveProperty('record');
    expect(projectRunStatus(record).servedBy).toEqual({ harness: 'claude', model: 'claude-model' });
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'served' }]);

    fx.reportBackground(0, { type: 'exited', label: 'child-1' });
    await fx.flush();

    expect(record).toMatchObject({ status: 'failed', reason: 'Child harness exited.' });
    expect(record.attempts).toEqual([
      { harness: 'claude', model: 'claude-model', outcome: 'failed', error: 'Child harness exited.' },
    ]);
    expect(projectRunStatus(record).servedBy).toEqual({ harness: 'claude', model: 'claude-model' });
    expect(fx.launches).toHaveLength(1);
    fx.service.dispose();
  });

  it('shows the serving entry in the progress event queued by the first progress report on a role run', async () => {
    const snapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    };
    const { service } = launchService({
      capabilities: { ...launchCapabilities(), resolveRole: () => snapshot },
    });
    const outcome = service.launch(caller, { role: ' planning ', command: 'go' });
    assert('receipt' in outcome, 'Expected a receipt.');
    const record = service.get(outcome.receipt.runId)!;
    attachRunChild(record, { ...child, incarnation: 'child-incarnation' }, '2026-01-01T00:00:01.000Z');
    transitionRun(record, { status: 'running', now: '2026-01-01T00:00:02.000Z' });
    const identity = { label: child.label, incarnation: 'child-incarnation' };

    expect(service.progress(record.runId, identity, 'working on it')).toHaveProperty('record');

    const progress = record.events.entries.filter((entry) => entry.event === 'progress');
    expect(progress).toHaveLength(1);
    const prompt = progress[0]!.prompt;
    const view = JSON.parse(prompt.slice(prompt.indexOf('\n') + 1)) as Record<string, unknown>;
    expect(view).toMatchObject({
      event: 'progress',
      progress: 'working on it',
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'served' }],
      servedBy: { harness: 'claude', model: 'claude-model' },
    });
    service.dispose();
  });

  it('commits nothing and queues no progress event when a settled role run reports progress', async () => {
    const snapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    };
    const { service } = launchService({
      capabilities: { ...launchCapabilities(), resolveRole: () => snapshot },
    });
    const outcome = service.launch(caller, { role: ' planning ', command: 'go' });
    assert('receipt' in outcome, 'Expected a receipt.');
    const record = service.get(outcome.receipt.runId)!;
    attachRunChild(record, { ...child, incarnation: 'child-incarnation' }, '2026-01-01T00:00:01.000Z');
    transitionRun(record, { status: 'running', now: '2026-01-01T00:00:02.000Z' });
    expect(settleRun(record, { status: 'cancelled', now: '2026-01-01T00:00:03.000Z' })).toBe(true);
    const identity = { label: child.label, incarnation: 'child-incarnation' };

    expect(service.progress(record.runId, identity, 'working on it'))
      .toEqual({ refusal: refusal('invalid_state') });
    expect(record).not.toHaveProperty('progress');
    expect(projectRunStatus(record)).not.toHaveProperty('servedBy');
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'running' }]);
    expect(record.events.entries.filter((entry) => entry.event === 'progress')).toHaveLength(0);
    service.dispose();
  });

  it('parks the same child on a limit first observed after a progress report, with no fallback', async () => {
    const fx = roleWalkFixture(
      [{}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    const identity = { label: record.childLabel!, incarnation: record.childIncarnation! };
    expect(fx.service.progress(record.runId, identity, 'working on it')).toHaveProperty('record');

    fx.fireLimit(CLAUDE_STOP);
    await fx.flush();

    expect(record.status).toBe('waiting_for_usage_limit');
    expect(record.continuation?.kind).toBe('scheduled');
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'served' }]);
    expect(projectRunStatus(record).servedBy).toEqual({ harness: 'claude', model: 'claude-model' });
    expect(fx.launches).toHaveLength(1);
    expect(fx.closeTab).not.toHaveBeenCalled();
    expect(fx.scheduleFor('child-1')).toHaveLength(1);
    fx.service.dispose();
  });

  it('commits on a busy terminal after the first prompt and then parks a later native limit', async () => {
    const fx = roleWalkFixture(
      [{}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);
    expect(fx.writtenTo('pty-1').filter((d) => d.includes('task\n\nwhy'))).toHaveLength(1);
    expect(projectRunStatus(record)).not.toHaveProperty('servedBy');

    expect(fx.service.send(record.runId, caller, 'follow-up')).toHaveProperty('record');
    fx.setBusy(true);
    await fx.tick(1);
    expect(projectRunStatus(record).servedBy).toEqual({ harness: 'claude', model: 'claude-model' });
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'served' }]);

    fx.fireLimit(CLAUDE_NATIVE);
    await fx.flush();
    expect(record.status).toBe('waiting_for_usage_limit');
    expect(record.continuation?.kind).toBe('native');
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'served' }]);
    expect(fx.launches).toHaveLength(1);
    expect(fx.closeTab).not.toHaveBeenCalled();
    fx.service.dispose();
  });

  it('commits on a held clarification and then parks a later limit for the same child', async () => {
    const fx = roleWalkFixture(
      [{}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    const questionId = await beginClarification(
      record,
      { tab: 'child-1', kind: 'ask', question: 'Which port?' },
      () => {},
      new AbortController().signal,
    );
    expect(questionId).toBeDefined();
    expect(projectRunStatus(record).servedBy).toEqual({ harness: 'claude', model: 'claude-model' });
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'served' }]);

    fx.fireLimit(CLAUDE_STOP);
    await fx.flush();
    expect(record.status).toBe('waiting_for_usage_limit');
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'served' }]);
    expect(fx.launches).toHaveLength(1);
    fx.service.dispose();
  });

  it('tries an exact repeat and an effort-only difference again after limit endings', async () => {
    const fx = roleWalkFixture(
      [{}, {}, {}],
      [
        { harness: 'claude', model: 'model-one' },
        { harness: 'claude', model: 'model-one' },
        { harness: 'claude', model: 'model-one', effort: 'high' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);
    expect(fx.writtenTo('pty-1').filter((d) => d.includes('task\n\nwhy'))).toHaveLength(1);
    expect(projectRunStatus(record)).not.toHaveProperty('servedBy');
    fx.fireLimit(CLAUDE_STOP);
    await fx.flush();
    fx.fireLimit(CLAUDE_STOP);
    await fx.flush();
    await fx.tick(2);

    expect(fx.launches).toEqual([
      { name: 'claude', model: 'model-one' },
      { name: 'claude', model: 'model-one' },
      { name: 'claude', model: 'model-one', effort: 'high' },
    ]);
    expect(record.attempts).toEqual([
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'Usage limit reached.' },
      { harness: 'claude', model: 'model-one', outcome: 'advanced', error: 'Usage limit reached.' },
      { harness: 'claude', model: 'model-one', effort: 'high', outcome: 'running' },
    ]);
    expect(fx.writtenTo('pty-3').filter((d) => d.includes('task\n\nwhy'))).toHaveLength(1);
    fx.service.dispose();
  });

  it('delivers follow-ups sent during an attempt and during the release gap once, behind the fresh first prompt', async () => {
    const fx = roleWalkFixture(
      [{ screen: SIGN_IN }, {}],
      [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model' },
      ],
    );
    fx.deferNextClose();
    const record = fx.start();
    await fx.flush();
    expect(fx.service.send(record.runId, caller, 'followup-one')).toHaveProperty('record');
    await fx.tick(1);
    expect(fx.launches.map((l) => l.name)).toEqual(['codex']);
    const eventLoop = record.eventLoop;
    expect(eventLoop).toBeDefined();
    expect(fx.service.send(record.runId, caller, 'followup-two')).toHaveProperty('record');

    fx.resolveNextClose();
    await fx.flush();
    expect(fx.launches.map((l) => l.name)).toEqual(['codex', 'claude']);
    expect(record.eventLoop).toBe(eventLoop);
    await fx.tick(6);

    const writes = fx.writtenTo('pty-2');
    const taskAt = writes.findIndex((d) => d.includes('task\n\nwhy'));
    const oneAt = writes.indexOf('\u{1B}[200~followup-one\u{1B}[201~');
    const twoAt = writes.indexOf('\u{1B}[200~followup-two\u{1B}[201~');
    expect(taskAt).toBeGreaterThanOrEqual(0);
    expect(oneAt).toBeGreaterThan(taskAt);
    expect(twoAt).toBeGreaterThan(oneAt);
    expect(writes.filter((d) => d === '\u{1B}[200~followup-one\u{1B}[201~')).toHaveLength(1);
    expect(writes.filter((d) => d === '\u{1B}[200~followup-two\u{1B}[201~')).toHaveLength(1);
    expect(fx.writtenTo('pty-1')).toEqual([]);
    fx.service.dispose();
  });

  it('starts no next entry when cancelled during an attempt', async () => {
    const fx = roleWalkFixture(
      [{}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    expect(fx.service.cancel(record.runId)).toBe('cancelled');
    await fx.tick(2);

    expect(record).toMatchObject({ status: 'cancelled', reason: 'Caller cancelled.' });
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'running' }]);
    expect(fx.launches).toHaveLength(1);
    fx.service.dispose();
  });

  it('starts no next entry when cancelled during the release gap', async () => {
    const fx = roleWalkFixture(
      [{ screen: SIGN_IN }, {}],
      [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model' },
      ],
    );
    fx.deferNextClose();
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);
    expect(fx.launches).toHaveLength(1);

    expect(fx.service.cancel(record.runId)).toBe('cancelled');
    fx.resolveNextClose();
    await fx.flush();
    await fx.tick(2);

    expect(record.status).toBe('cancelled');
    expect(fx.launches).toHaveLength(1);
    fx.service.dispose();
  });

  it('settles cancelled with no next entry when a person closes the child tab during an attempt', async () => {
    const fx = roleWalkFixture(
      [{}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    fx.reportBackground(0, { type: 'closed', label: 'child-1' });
    await fx.flush();

    expect(record).toMatchObject({ status: 'cancelled', reason: 'Child tab closed.' });
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'running' }]);
    expect(fx.launches).toHaveLength(1);
    fx.service.dispose();
  });

  it('does not read its own advance close, reported during the gap, as a person closing the tab', async () => {
    const fx = roleWalkFixture(
      [{ screen: SIGN_IN }, {}],
      [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model' },
      ],
    );
    fx.deferNextClose();
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);
    fx.reportBackground(0, { type: 'closed', label: 'child-1' });
    expect(record.terminalStatus).toBeUndefined();

    fx.resolveNextClose();
    await fx.flush();

    expect(record.status).toBe('running');
    expect(fx.launches.map((l) => l.name)).toEqual(['codex', 'claude']);
    fx.service.dispose();
  });

  it('settles timed_out at the receipt deadline during an attempt and records no ending for it', async () => {
    const fx = roleWalkFixture(
      [{}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start({ timeoutMs: 1000 });
    await fx.flush();
    await vi.advanceTimersByTimeAsync(1000);

    expect(record).toMatchObject({ status: 'timed_out', reason: 'Deadline reached.' });
    expect(record.attempts).toEqual([{ harness: 'claude', model: 'claude-model', outcome: 'running' }]);
    expect(fx.launches).toHaveLength(1);
    fx.service.dispose();
  });

  it('starts no next entry when the deadline expires during the release gap', async () => {
    const fx = roleWalkFixture(
      [{ screen: SIGN_IN }, {}],
      [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model' },
      ],
    );
    fx.deferNextClose();
    const record = fx.start({ timeoutMs: 5000 });
    await fx.flush();
    await fx.tick(1);
    expect(fx.launches).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(5000);
    expect(record).toMatchObject({ status: 'timed_out', reason: 'Deadline reached.' });

    fx.resolveNextClose();
    await fx.flush();
    expect(fx.launches).toHaveLength(1);
    fx.service.dispose();
  });

  it('returns the original receipt for a same-arguments retry mid-walk and conflicts on changed arguments', async () => {
    const fx = roleWalkFixture(
      [{}, {}],
      [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    );
    const record = fx.start({ requestId: 'req-role-walk' });
    await fx.flush();

    const retry = fx.service.launch(caller, {
      role: ' planning ', command: 'task', context: 'why', requestId: 'req-role-walk',
    });
    expect(retry).toEqual({ receipt: { runId: 'run-role', status: 'provisioning' } });
    await fx.flush();
    expect(fx.launches).toHaveLength(1);

    fx.fireLimit(CLAUDE_STOP);
    await fx.flush();
    expect(fx.launches.map((l) => l.name)).toEqual(['claude', 'codex']);

    const again = fx.service.launch(caller, {
      role: ' planning ', command: 'task', context: 'why', requestId: 'req-role-walk',
    });
    expect(again).toEqual({ receipt: { runId: 'run-role', status: 'provisioning' } });
    expect(fx.service.launch(caller, {
      role: ' planning ', command: 'changed', context: 'why', requestId: 'req-role-walk',
    })).toEqual({
      refusal: {
        error: 'request_conflict',
        message: REFUSAL_MESSAGES.request_conflict,
        reason: 'The same requestId was used with different launch arguments.',
      },
    });
    await fx.flush();
    expect(record.runId).toBe('run-role');
    expect(fx.launches).toHaveLength(2);
    fx.service.dispose();
  });

  it('settles exhausted with the exact multi-line reason after mixed eligible endings', async () => {
    const fx = roleWalkFixture(
      [
        { screen: SIGN_IN },
        {},
        {
          session: {
            apply: async () => false,
            measured: async () => ({ model: 'opencode-model' }),
          },
        },
      ],
      [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model' },
        { harness: 'opencode', model: 'opencode-model', effort: 'high' },
      ],
    );
    const record = fx.start();
    await fx.flush();
    await fx.tick(1);
    expect(fx.launches.map((l) => l.name)).toEqual(['codex', 'claude']);

    fx.fireLimit(CLAUDE_STOP);
    await fx.flush();
    await fx.tick(1);
    await fx.flush();

    expect(fx.launches.map((l) => l.name)).toEqual(['codex', 'claude', 'opencode']);
    expect(record).toMatchObject({
      status: 'failed',
      reason: [
        'every model in the Planning role failed.',
        `- codex codex-model: ${SIGN_IN_ERROR}`,
        '- claude claude-model: Usage limit reached.',
        '- opencode opencode-model: OpenCode refused model "opencode-model" with effort "high".',
      ].join('\n'),
    });
    expect(record.attempts).toEqual([
      { harness: 'codex', model: 'codex-model', outcome: 'advanced', error: SIGN_IN_ERROR },
      { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'Usage limit reached.' },
      {
        harness: 'opencode', model: 'opencode-model', effort: 'high',
        outcome: 'failed', error: 'OpenCode refused model "opencode-model" with effort "high".',
      },
    ]);
    expect(projectRunStatus(record)).not.toHaveProperty('servedBy');
    expect(fx.closeTab).toHaveBeenCalledTimes(3);
    fx.service.dispose();
  });
});
