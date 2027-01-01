import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageBus } from '../../bus.js';
import type { Managers } from '../../managers.js';
import * as ptyModule from '../../pty.js';
import { PseudoterminalManager } from '../../pseudoterminal-manager.js';
import { QUESTION_CANCELLED } from '../../questions.js';
import type { LaunchCapabilities, RoleSnapshot } from './admission.js';
import { answerClarification, askCaller, beginClarification } from './caller-question.js';
import { CallerWrites } from './caller-writes.js';
import {
  createDelivery,
  DELIVERY_RETRY_MS,
  Delivery,
  enqueuePrompt,
  firstPrompt,
  READINESS_PROBE,
  runNote,
} from './delivery.js';
import { RunContinuation } from './continuation.js';
import { EventDelivery } from './events.js';
import { callerTerminalGone, startContinuation } from './local/delivery.js';
import { LocalLaunch } from './local/launch.js';
import { localLaunchOptionsFor } from './local/service.js';
import { RESUME_ENTRY_ID } from '../auto/resume.js';
import type { OpenCodeSession } from './opencode-session.js';
import { createRunRecord, type RunRecord } from './run/record.js';
import { pauseForUsageLimit, resumeFromUsageLimit } from './run/pause.js';
import { RunRegistry } from './run/registry.js';
import { RunService } from './run/service.js';
import { attachRunChild, setRunProgress, settleRun, transitionRun } from './run/settlement.js';
import { ENTER_DELAY_MS, typeIntoHarness } from '../input.js';
import type { ScreenCapture } from '../screen.js';
import { WriteBoundary } from '../write-boundary.js';

const caller = { label: 'caller', incarnation: 'caller-one' };
const NOW = '2026-01-01T00:00:00.000Z';

const CAPABILITIES: LaunchCapabilities = { isKnownModel: () => true };

const RUN_NOTE = 'Janissary delegated run ID: run-1. Report progress with the janissary harness tool\'s '
  + 'progress action and hand in your final answer with its complete action, passing runId "run-1".';
const LAUNCHED_TASK = `task\n\n${RUN_NOTE}`;

function claudePaste(text: string): string {
  return `\u{1B}[200~${text}\u{1B}[201~`;
}

function capture(text: string, capturedAt: number): ScreenCapture {
  return { text, capturedAt };
}

function runningRecord(prompts: string[] = []): RunRecord {
  const record = createRunRecord({ runId: 'run-1', caller, now: NOW });
  record.delivery = { prompts: [...prompts], inFlight: false };
  attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
  transitionRun(record, { status: 'running', now: NOW });
  return record;
}

type TerminalState = { ptyId: string; harnessName: string; busy: boolean; needsInput: boolean };

type Drain = {
  record: RunRecord;
  input: ReturnType<typeof vi.fn>;
  terminal: () => TerminalState | undefined;
  setTerminal: (value: TerminalState | undefined) => void;
  delivery: Delivery;
};

function drain(prompts: string[]): Drain {
  const record = runningRecord(prompts);
  const input = vi.fn();
  let terminal: TerminalState | undefined = {
    ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false,
  };
  const delivery = new Delivery(record, { pty: { input }, terminal: () => terminal });
  return {
    record,
    input,
    terminal: () => terminal,
    setTerminal: (value) => { terminal = value; },
    delivery,
  };
}

async function tick(times = 1): Promise<void> {
  await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS * times);
}

describe('first prompt', () => {
  it('carries the task, then its context, then the run note, in that order, once', () => {
    expect(firstPrompt('run-1', 'fix the tests', 'The suite is red.'))
      .toBe(`fix the tests\n\nThe suite is red.\n\n${RUN_NOTE}`);
    expect(createDelivery('run-1', 'task', 'context').prompts).toEqual([`task\n\ncontext\n\n${RUN_NOTE}`]);
  });

  it('follows the task directly with the run note when the context is blank or omitted', () => {
    expect(firstPrompt('run-1', 'fix the tests', ' '.repeat(3))).toBe(`fix the tests\n\n${RUN_NOTE}`);
    expect(firstPrompt('run-1', 'fix the tests')).toBe(`fix the tests\n\n${RUN_NOTE}`);
  });

  it('names the run ID and the progress and complete actions in the run note', () => {
    const note = runNote('run-7');
    expect(note).toContain('run ID: run-7.');
    expect(note).toContain('progress action');
    expect(note).toContain('complete action, passing runId "run-7"');
  });

  it('names the receipt run ID in the launched first prompt and queues follow-ups verbatim', () => {
    const service = new RunService({ newRunId: () => 'run-9', capabilities: CAPABILITIES });
    const outcome = service.launch(caller, { harness: 'claude', command: 'task', context: 'why' });
    assert('receipt' in outcome, 'Expected a receipt.');
    expect(service.send(outcome.receipt.runId, caller, 'more')).toHaveProperty('record');
    expect(service.get('run-9')?.delivery?.prompts).toEqual([`task\n\nwhy\n\n${runNote('run-9')}`, 'more']);
    service.dispose();
  });
});

describe('delivery loop', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the first prompt once through the shared input path', async () => {
    const { input, delivery } = drain(['task']);
    delivery.start();
    await tick();
    expect(input).toHaveBeenCalledTimes(1);
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('task'));
    await vi.advanceTimersByTimeAsync(50);
    expect(input).toHaveBeenLastCalledWith('pty-1', '\r');
  });

  it('submits a long first Claude task, context and run note as one paste with one Enter', async () => {
    const context = 'Review this change and report the result.\n'.repeat(2500);
    const { input, delivery } = drain(createDelivery('run-1', 'task', context).prompts);
    delivery.start();
    await tick();
    expect(written(input)).toEqual([claudePaste(`task\n\n${context}\n\n${RUN_NOTE}`)]);

    await tick(2);
    expect(written(input)).toEqual([claudePaste(`task\n\n${context}\n\n${RUN_NOTE}`), '\r']);
  });

  it('submits each queued prompt in order without a terminal capture', async () => {
    const { input, delivery } = drain(['task', 'second']);
    delivery.start();
    await tick();
    expect(written(input)).toEqual([claudePaste('task')]);
    await tick();
    expect(written(input)).toEqual([claudePaste('task'), '\r', claudePaste('second')]);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('task'), '\r', claudePaste('second'), '\r']);
  });

  it('keeps a prompt in flight while the boundary holds its paste and until Enter', async () => {
    const record = runningRecord(['task']);
    const input = vi.fn();
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const terminal: TerminalState = {
      ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false,
    };
    const delivery = new Delivery(record, { pty: { input, boundary }, terminal: () => terminal });
    delivery.start();

    // Another automated write takes the boundary just before the next delivery tick.
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS - 10);
    typeIntoHarness({ input, boundary }, 'pty-1', 'claude', 'holder');

    await vi.advanceTimersByTimeAsync(10);

    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('holder'));
    expect(record.delivery?.inFlight).toBe(true);
    expect(written(input)).toEqual([claudePaste('holder')]);

    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('holder'), '\r', claudePaste('task')]);
    expect(record.delivery?.inFlight).toBe(true);

    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('holder'), '\r', claudePaste('task'), '\r']);
    expect(record.delivery?.inFlight).toBe(false);
  });

  it('writes the next prompt after a queued delivery write is dropped by a PTY replacement', async () => {
    const record = runningRecord(['task', 'second']);
    const input = vi.fn();
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const terminal: TerminalState = {
      ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false,
    };
    const delivery = new Delivery(record, { pty: { input, boundary }, terminal: () => terminal });
    const writes = (): unknown[] => input.mock.calls.map((call) => call[1]);
    delivery.start();

    // Another automated write takes the boundary just before the next delivery tick.
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS - 10);
    typeIntoHarness({ input, boundary }, 'pty-1', 'claude', 'holder');
    await vi.advanceTimersByTimeAsync(10);
    expect(writes()).toEqual([claudePaste('holder')]);
    expect(record.delivery?.inFlight).toBe(true);

    // The replacement drops the queued delivery write, so the loop is free to take the next prompt.
    boundary.invalidate('pty-1');
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(writes()).toEqual([claudePaste('holder')]);
    expect(record.delivery?.inFlight).toBe(false);
    expect(record.delivery?.prompts).toEqual(['second']);

    await tick();
    expect(writes()).toEqual([claudePaste('holder'), claudePaste('second'), '\r']);
  });

  it('drops a failed write and keeps draining the prompt queue', async () => {
    const record = runningRecord(['task', 'second', 'third']);
    const input = vi.fn((_id: string, data: string) => {
      if (data === claudePaste('task') || data === '\r') throw new Error('write failed');
    });
    const terminal: TerminalState = {
      ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false,
    };
    const delivery = new Delivery(record, { pty: { input }, terminal: () => terminal });
    delivery.start();

    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('task'));
    expect(record.delivery?.inFlight).toBe(false);

    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('second'));
    expect(record.delivery?.inFlight).toBe(true);

    // The delayed submit fails; the failed write is dropped rather than wedging the loop.
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(record.delivery?.inFlight).toBe(false);

    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('third'));
  });

  it('queues follow-ups sent during provisioning behind the first prompt and delivers them in order', async () => {
    const { record, input, terminal, delivery } = drain(['task']);
    enqueuePrompt(record, 'second');
    enqueuePrompt(record, 'third');
    terminal()!.busy = true;
    delivery.start();
    await tick(2);
    expect(input).not.toHaveBeenCalled();

    terminal()!.busy = false;
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('task'));

    terminal()!.busy = true;
    await tick();
    expect(input).not.toHaveBeenCalledWith('pty-1', claudePaste('second'));

    terminal()!.busy = false;
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('second'));

    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('third'));
  });

  it('writes nothing while the terminal is not live', async () => {
    const { input, setTerminal, delivery } = drain(['task']);
    setTerminal(undefined);
    delivery.start();
    await tick(3);
    expect(input).not.toHaveBeenCalled();
  });

  it('stays blocked on a pending caller question even when the screen looks idle, then delivers once answered', async () => {
    const { record, input, delivery } = drain(['task']);
    const questionId = await beginClarification(
      record,
      { tab: 'child', kind: 'ask', question: 'Which port?' },
      () => {},
      new AbortController().signal,
      () => NOW,
    );
    expect(questionId).toBeDefined();
    expect(record.status).toBe('waiting_for_input');

    delivery.start();
    await tick(2);
    expect(input).not.toHaveBeenCalled();

    expect(answerClarification(record, questionId!, '3000', () => NOW)).toBe(true);
    expect(record.status).toBe('running');
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('task'));
  });

  it('stays blocked on a usage-limit pause whose screen looks idle until the resume clears', async () => {
    const service = new RunService({ newRunId: () => 'run-1', capabilities: CAPABILITIES });
    service.launch(caller, { harness: 'claude', command: 'task' });
    const record = service.get('run-1')!;
    attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    const input = vi.fn();
    const terminal: TerminalState = {
      ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false,
    };
    const delivery = new Delivery(record, { pty: { input }, terminal: () => terminal });

    expect(pauseForUsageLimit(record, '2026-01-01T01:00:00.000Z', NOW)).toBe(true);
    expect(record).toMatchObject({
      status: 'waiting_for_usage_limit', resumeAt: '2026-01-01T01:00:00.000Z',
    });
    delivery.start();
    await tick(2);
    expect(input).not.toHaveBeenCalled();

    expect(resumeFromUsageLimit(record, NOW)).toBe(true);
    expect(record.status).toBe('running');
    expect(record.resumeAt).toBeUndefined();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste(LAUNCHED_TASK));
    service.dispose();
  });

  it('writes nothing while an ordinary question is pending on the child tab, then delivers once cleared', async () => {
    const { record, input, terminal, delivery } = drain(['task']);
    terminal()!.needsInput = true;
    delivery.start();
    await tick(3);
    expect(input).not.toHaveBeenCalled();
    expect(record.status).toBe('running');

    terminal()!.needsInput = false;
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('task'));
    expect(record.status).toBe('running');
  });

  it('keeps a queued follow-up queued while a question panel is open', async () => {
    const { record, input, terminal, delivery } = drain(['task']);
    delivery.start();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('task'));

    await tick();
    enqueuePrompt(record, 'follow-up');
    terminal()!.needsInput = true;
    await tick(3);
    expect(input).not.toHaveBeenCalledWith('pty-1', claudePaste('follow-up'));
    expect(record.delivery?.prompts).toEqual(['follow-up']);

    terminal()!.needsInput = false;
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('follow-up'));
  });

  it('keeps a ready child running after its prompt until a terminal outcome', async () => {
    const { record, input, delivery } = drain(['task']);
    delivery.start();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste('task'));

    await tick();
    expect(record.status).toBe('running');

    settleRun(record, {
      status: 'completed', answer: 'done', now: NOW, from: { label: 'child', processId: 'pty-1' },
    });
    expect(record.status).toBe('completed');
  });
});

describe('send', () => {
  it('accepts a follow-up during provisioning and refuses one after settlement', () => {
    const service = new RunService({ newRunId: () => 'run-1', capabilities: CAPABILITIES });
    service.launch(caller, { harness: 'claude', command: 'task' });
    const record = service.get('run-1')!;

    expect(service.send('run-1', caller, 'during provisioning')).toHaveProperty('record');
    expect(record.delivery?.prompts).toEqual([LAUNCHED_TASK, 'during provisioning']);

    expect(pauseForUsageLimit(record, '2026-01-01T01:00:00.000Z', NOW)).toBe(true);
    expect(service.send('run-1', caller, 'during pause')).toHaveProperty('record');
    expect(record.delivery?.prompts).toEqual([LAUNCHED_TASK, 'during provisioning', 'during pause']);
    expect(resumeFromUsageLimit(record, NOW)).toBe(true);

    service.cancel('run-1');
    expect(service.send('run-1', caller, 'after settlement'))
      .toMatchObject({ refusal: { error: 'invalid_state' } });
    expect(record.delivery?.prompts).toEqual([]);
    service.dispose();
  });
});

describe('run continuation', () => {
  const CLAUDE_LIMIT = 'Claude usage limit reached. Your limit will reset at 1:20 PM.';
  const NATIVE = `${CLAUDE_LIMIT}\nWaiting for the limit to reset…`;
  const STOP = `${CLAUDE_LIMIT}\n❯ `;
  const STOP_OCCUPIED = `${CLAUDE_LIMIT}\n❯ half typed`;
  const STOP_NO_RESET = 'Claude usage limit reached. Try again later.\n❯ ';
  const PINNED = new Date('2026-10-03T12:00:00');
  const RESUME_AT = new Date('2026-10-03T13:21:00').getTime();
  const RESUME_AT_ISO = new Date(RESUME_AT).toISOString();

  function continuation(options: { harness?: string; parked?: boolean; entry?: number; committed?: boolean } = {}) {
    const record = runningRecord();
    const scheduled: number[] = [];
    let cancelled = 0;
    let settled: (() => void) | undefined;
    let parked = options.parked ?? false;
    let entry = options.entry;
    let now = PINNED;
    const reportLimit = vi.fn();
    const machine = new RunContinuation({
      record,
      harnessName: options.harness ?? 'claude',
      ...(options.committed !== undefined && { limit: { committed: () => options.committed === true, reportLimit } }),
      now: () => now,
      parked: () => parked,
      pending: () => (entry === undefined ? undefined : { nextRun: entry }),
      schedule: (resumeAt, onSettled) => { scheduled.push(resumeAt); settled = onSettled; },
      cancel: () => { cancelled++; settled?.(); },
    });
    return {
      record, machine, scheduled, reportLimit,
      cancelled: () => cancelled,
      settle: () => settled?.(),
      setParked: (value: boolean) => { parked = value; },
      setEntry: (value: number | undefined) => { entry = value; },
      setNow: (value: Date) => { now = value; },
    };
  }

  it('blocks a Claude native wait and schedules no fallback', () => {
    const { record, machine, scheduled } = continuation();
    machine.observe(capture(NATIVE, 1));
    expect(record).toMatchObject({ status: 'waiting_for_usage_limit', resumeAt: RESUME_AT_ISO });
    expect(record.continuation).toEqual({ kind: 'native', resumeAt: RESUME_AT_ISO });
    expect(scheduled).toEqual([]);
  });

  it('schedules exactly one fallback for a stopped Claude limit with a reset and pre-existing input text', () => {
    const { record, machine, scheduled } = continuation();
    machine.observe(capture(STOP_OCCUPIED, 1));
    machine.observe(capture(STOP_OCCUPIED, 2));
    expect(scheduled).toEqual([RESUME_AT]);
    expect(record.continuation).toEqual({ kind: 'scheduled', resumeAt: RESUME_AT_ISO });
    expect(record.status).toBe('waiting_for_usage_limit');
  });

  it('schedules exactly one fallback for a Claude notice whose reset has no trailing full stop', () => {
    const NO_PERIOD = "You've hit your limit · resets 3pm\n❯ ";
    const resumeAt = new Date('2026-10-03T15:01:00').getTime();
    const { record, machine, scheduled } = continuation();
    machine.observe(capture(NO_PERIOD, 1));
    machine.observe(capture(NO_PERIOD, 2));
    expect(scheduled).toEqual([resumeAt]);
    expect(record.continuation).toEqual({ kind: 'scheduled', resumeAt: new Date(resumeAt).toISOString() });
  });

  it('keeps one fallback for an unchanged Claude notice whose reset is behind the clock', () => {
    const PAST = 'Claude usage limit reached. Your limit will reset at 11:00 AM.\n❯ ';
    const { record, machine, scheduled, settle, setNow } = continuation();
    machine.observe(capture(PAST, 1));
    expect(scheduled).toEqual([new Date('2026-10-03T12:01:00').getTime()]);
    settle();
    setNow(new Date('2026-10-03T12:01:00'));
    machine.observe(capture(PAST, 2));
    expect(scheduled).toHaveLength(1);
    expect(record).toMatchObject({
      status: 'waiting_for_usage_limit',
      resumeAt: new Date('2026-10-03T12:02:00').toISOString(),
    });
  });

  it('arms a new fallback for a changed Claude notice', () => {
    const LATER = 'Claude usage limit reached. Your limit will reset at 2:20 PM.\n❯ ';
    const { machine, scheduled, settle } = continuation();
    machine.observe(capture(STOP, 1));
    settle();
    machine.observe(capture(LATER, 2));
    expect(scheduled).toHaveLength(2);
  });

  it('stays blocked and schedules nothing without a trusted reset', () => {
    const { record, machine, scheduled } = continuation();
    machine.observe(capture(STOP_NO_RESET, 1));
    expect(record.status).toBe('waiting_for_usage_limit');
    expect(scheduled).toEqual([]);
  });

  it('keeps the run running for output that mentions a limit and a reset', () => {
    const { record, machine, scheduled } = continuation();
    machine.observe(capture('The token bucket limit resets in 5 minutes.\n❯ ', 1));
    expect(record.status).toBe('running');
    expect(record.continuation).toBeUndefined();
    expect(scheduled).toEqual([]);
  });

  it('withdraws a scheduled fallback when a native wait appears', () => {
    const { record, machine, cancelled } = continuation();
    machine.observe(capture(STOP, 1));
    machine.observe(capture(NATIVE, 2));
    expect(cancelled()).toBe(1);
    expect(record.continuation).toEqual({ kind: 'native', resumeAt: RESUME_AT_ISO });
    expect(record.status).toBe('waiting_for_usage_limit');
  });

  it('withdraws the fallback and resumes when the limit clears first', () => {
    const { record, machine, cancelled } = continuation();
    machine.observe(capture(STOP, 1));
    machine.observe(capture('All done. Anything else?\n❯ ', 2));
    expect(cancelled()).toBe(1);
    expect(record.status).toBe('running');
    expect(record.events.entries.map((entry) => entry.event)).toEqual(['started', 'blocked', 'resumed']);
  });

  it('clears the block and queues one resumed event when the fallback settles', () => {
    const { record, machine, settle } = continuation();
    machine.observe(capture(STOP, 1));
    expect(record.events.entries.map((entry) => entry.event)).toEqual(['started', 'blocked']);
    settle();
    expect(record.status).toBe('running');
    expect(record.continuation).toBeUndefined();
    expect(record.events.entries.map((entry) => entry.event)).toEqual(['started', 'blocked', 'resumed']);
  });

  it('feeds the run continuation from the child terminal reader', () => {
    const record = runningRecord();
    const observers: Array<(capture: ScreenCapture) => void> = [];
    const add = vi.fn();
    const managers = {
      terminalRuntime: {
        get: () => ({
          reader: {
            observe: (observer: (capture: ScreenCapture) => void) => {
              observers.push(observer);
              return () => {};
            },
          },
          autoResumer: { isParked: false },
        }),
      },
      tab: { byLabel: () => ({ harness: { name: 'claude' } }) },
      schedule: { get: () => [], add, cancel: vi.fn() },
    } as unknown as Managers;
    const stop = startContinuation(record, managers);
    expect(stop).toBeDefined();
    observers[0]!(capture(STOP, 1));
    expect(record.status).toBe('waiting_for_usage_limit');
    expect(add).toHaveBeenCalledOnce();
    stop?.();
    expect(record.continuation).toBeUndefined();
  });

  it('withdraws a scheduled continuation when the run settles', () => {
    const record = runningRecord();
    const observers: Array<(capture: ScreenCapture) => void> = [];
    let removed: (() => void) | undefined;
    const cancel = vi.fn(() => { removed?.(); });
    const managers = {
      terminalRuntime: {
        get: () => ({
          reader: {
            observe: (observer: (capture: ScreenCapture) => void) => {
              observers.push(observer);
              return () => {};
            },
          },
          autoResumer: { isParked: false },
        }),
      },
      tab: { byLabel: () => ({ harness: { name: 'claude' } }) },
      schedule: {
        get: () => [],
        add: (_label: string, _entry: unknown, options: { removed?: () => void }) => { removed = options.removed; },
        cancel,
      },
    } as unknown as Managers;
    const stop = startContinuation(record, managers);
    expect(stop).toBeDefined();
    observers[0]!(capture(STOP, 1));
    expect(record.continuation?.kind).toBe('scheduled');

    expect(settleRun(record, {
      status: 'completed', answer: 'done', now: NOW, from: { label: 'child', processId: 'pty-1' },
    })).toBe(true);
    expect(cancel).toHaveBeenCalledOnce();
    expect(record.continuation).toBeUndefined();
    expect(record.status).toBe('completed');
    expect(record.events.entries.map((entry) => entry.event)).not.toContain('resumed');

    stop?.();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('mirrors a parked auto-resume for opencode and codex and resumes when its entry leaves', () => {
    const entry = new Date('2026-10-03T13:00:00').getTime();
    const entryIso = new Date(entry).toISOString();
    const { record, machine, setEntry } = continuation({ harness: 'codex', parked: true, entry });
    machine.observe(capture('anything', 1));
    expect(record).toMatchObject({ status: 'waiting_for_usage_limit', resumeAt: entryIso });
    expect(record.continuation).toEqual({ kind: 'scheduled', resumeAt: entryIso });

    setEntry(undefined);
    machine.observe(capture('anything', 2));
    expect(record.status).toBe('running');
    expect(record.events.entries.map((entry) => entry.event)).toEqual(['started', 'blocked', 'resumed']);
  });

  it.each([false, true])('honors the role attempt gate at an unscheduled Codex limit (committed: %s)', (committed) => {
    const { record, machine, scheduled, reportLimit } = continuation({ harness: 'codex', committed });
    const limit = '■ You’ve hit your usage limit. Try again later.';
    machine.observe(capture(limit, 1));
    machine.observe(capture(limit, 2));

    expect(reportLimit).toHaveBeenCalledTimes(committed ? 0 : 1);
    expect(record.status).toBe(committed ? 'waiting_for_usage_limit' : 'running');
    expect(record.continuation).toBeUndefined();
    expect(scheduled).toEqual([]);
    machine.observe(capture('Ready for work', 3));
    expect(record.status).toBe('running');
    expect(record.events.entries.map((entry) => entry.event))
      .toEqual(committed ? ['started', 'blocked', 'resumed'] : ['started']);
  });
});

// The delegated child reports its tab and PTY synchronously; a person closing the tab arrives as
// the harness manager's closed report, exactly as the local launch receives it.
function localLaunch(options: {
  harness?: string;
  busy?: boolean;
  screen?: () => ScreenCapture | undefined;
  openCodeSession?: (label: string) => OpenCodeSession | undefined;
  isRunningFor?: (ptyId: string, labels: readonly string[]) => boolean;
  roleSnapshot?: RoleSnapshot;
} = {}): {
  service: RunService;
  record: RunRecord;
  input: ReturnType<typeof vi.fn>;
  close: () => void;
  closeTab: ReturnType<typeof vi.fn>;
  setPending: (value: boolean) => void;
  launches: string[];
  fireContinuation: (text: string) => void;
  setParked: (value: boolean) => void;
  seedParkedEntry: (nextRun: number) => void;
  scheduleEntries: () => Array<{ id: string; nextRun: number }>;
} {
  const harness = options.harness ?? 'claude';
  const input = vi.fn();
  const launches: string[] = [];
  const scheduleByLabel = new Map<string, Array<{ id: string; nextRun: number }>>();
  let parked = false;
  const observers: Array<(capture: ScreenCapture) => void> = [];
  const closeTab = vi.fn(() => { scheduleByLabel.delete('child'); });
  const tab = { label: 'child', harness: { name: harness, status: 'running', ptyId: 'pty-1' } };
  let background: { report: (event: unknown) => void } | undefined;
  let pending = false;
  const runtime = {
    reader: {
      latestCapture: () => options.screen?.(),
      observe: (observer: (capture: ScreenCapture) => void) => {
        observers.push(observer);
        return () => {
          const index = observers.indexOf(observer);
          if (index !== -1) observers.splice(index, 1);
        };
      },
    },
    autoResumer: { get isParked() { return parked; } },
  };
  const managers = {
    pty: { input, terminalIdFor: () => 'pty-1', isRunningFor: options.isRunningFor ?? (() => true) },
    tab: { byLabel: () => tab, isBusy: () => options.busy ?? false, findIndex: () => 0, closeTab, cwdOf: () => '/workspace' },
    terminalRuntime: {
      get: () => runtime,
    },
    schedule: {
      get: (label: string) => scheduleByLabel.get(label) ?? [],
      add: (label: string, entry: { id: string; nextRun: number }) => {
        scheduleByLabel.set(label, [...(scheduleByLabel.get(label) ?? []), entry]);
      },
      cancel: (label: string, id: string) => {
        scheduleByLabel.set(label, (scheduleByLabel.get(label) ?? []).filter((entry) => entry.id !== id));
      },
    },
    questions: { pendingFor: () => pending ? { id: 'question-1' } : undefined },
    harness: {
      // An idle composer that has already echoed the readiness probe, so the first write proceeds.
      latestScreenText: () => capture(READINESS_PROBE, 1000),
      openDelegated: (launch: { name: string }, _invocation: unknown, report: { report: (event: unknown) => void }) => {
        launches.push(launch.name);
        tab.harness.name = launch.name;
        background = report;
        report.report({ type: 'tab', label: 'child' });
        report.report({ type: 'started', label: 'child', ptyId: 'pty-1' });
      },
    },
    workspace: { cancel: vi.fn() },
  } as unknown as Managers;
  const service = new RunService({
    newRunId: () => 'run-1',
    capabilities: options.roleSnapshot === undefined
      ? CAPABILITIES
      : { ...CAPABILITIES, resolveRole: () => options.roleSnapshot! },
    startRun: (record, launch, retireChild, snapshot, reporter, advance) => {
      if (snapshot !== undefined || options.roleSnapshot !== undefined) {
        const converted = localLaunchOptionsFor(launch, snapshot);
        new LocalLaunch(managers, retireChild, undefined, reporter, advance).start(record, {
          ...converted,
          ...(converted.harness === 'opencode' && converted.openCodeSession === undefined && {
            openCodeSession: options.openCodeSession ?? (() => ({
              apply: async () => true,
              measured: async () => ({
                model: converted.model!,
                ...(converted.effort !== undefined && { variant: converted.effort }),
              }),
            })),
          }),
        });
        return;
      }
      new LocalLaunch(managers, retireChild, undefined, reporter, advance).start(record, {
        harness,
        ...(harness === 'opencode' && { model: 'opencode-go/deepseek-v4-pro', effort: 'high' }),
        ...(options.openCodeSession !== undefined && { openCodeSession: options.openCodeSession }),
      });
    },
  });
  if (options.roleSnapshot === undefined) service.launch(caller, { harness, command: 'task' });
  else service.launch(caller, { role: 'Planning', command: 'task' });
  return {
    service,
    record: service.get('run-1')!,
    input,
    closeTab,
    close: () => { background!.report({ type: 'closed', label: 'child' }); },
    setPending: (value) => { pending = value; },
    launches,
    fireContinuation: (text: string) => { observers.at(-1)?.(capture(text, 1000)); },
    setParked: (value: boolean) => { parked = value; },
    seedParkedEntry: (nextRun: number) => {
      scheduleByLabel.set('child', [{ id: RESUME_ENTRY_ID, nextRun }]);
    },
    scheduleEntries: () => [...(scheduleByLabel.get('child') ?? [])],
  };
}

describe('tab close', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const signIn = 'Welcome to Codex\n> 1. Sign in with ChatGPT\nPress enter to continue';
  const reason = 'Codex requires sign-in on the host running this harness.';

  it('fails and closes a local Codex child at the sign-in menu before sending any prompts', async () => {
    const { service, record, input, closeTab, close } = localLaunch({
      harness: 'codex', busy: true, screen: () => capture(signIn, 1000),
    });
    enqueuePrompt(record, 'follow-up');
    await vi.advanceTimersByTimeAsync(0);
    await tick(3);

    expect(record).toMatchObject({ status: 'failed', reason });
    expect(closeTab).toHaveBeenCalledExactlyOnceWith(0);
    expect(record.delivery?.prompts).toEqual([]);
    expect(input).not.toHaveBeenCalled();
    close();
    expect(record).toMatchObject({ status: 'failed', reason });
    service.dispose();
  });

  it('continues delivering to a Codex child after the first prompt has started', async () => {
    let screen = capture('OpenAI Codex\n› ', 1000);
    const { service, record, input, closeTab } = localLaunch({ harness: 'codex', screen: () => screen });
    await vi.advanceTimersByTimeAsync(0);
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', expect.stringContaining(LAUNCHED_TASK));

    screen = capture(signIn, 2000);
    enqueuePrompt(record, 'follow-up');
    await tick(2);
    expect(input).toHaveBeenCalledWith('pty-1', expect.stringContaining('follow-up'));
    expect(record.status).toBe('running');
    expect(closeTab).not.toHaveBeenCalled();
    service.dispose();
  });

  it('discards the queue and leaves no pending write', async () => {
    const { service, record, input, close } = localLaunch();
    await vi.advanceTimersByTimeAsync(0);
    enqueuePrompt(record, 'follow-up');
    await tick();
    await vi.advanceTimersByTimeAsync(50);
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste(LAUNCHED_TASK));

    close();
    expect(record).toMatchObject({ status: 'cancelled', reason: 'Child tab closed.' });
    expect(record.delivery?.prompts).toEqual([]);

    input.mockClear();
    await tick(3);
    expect(input).not.toHaveBeenCalled();
    service.dispose();
  });
});

describe('role walk delivery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const signIn = 'Welcome to Codex\n> 1. Sign in with ChatGPT\nPress enter to continue';
  const CLAUDE_LIMIT = 'Claude usage limit reached. Your limit will reset at 1:20 PM.';
  const NATIVE = `${CLAUDE_LIMIT}\nWaiting for the limit to reset…`;
  const STOP = `${CLAUDE_LIMIT}\n❯ `;

  it('advances a Codex attempt at its sign-in menu to the next entry without typing into the menu', async () => {
    const snapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model' },
      ],
    };
    const { service, record, input, closeTab, launches } = localLaunch({
      roleSnapshot: snapshot,
      screen: () => capture(signIn, 1000),
    });
    await vi.advanceTimersByTimeAsync(0);
    await tick(3);

    expect(launches).toEqual(['codex', 'claude']);
    expect(record.attempts).toEqual([
      { harness: 'codex', model: 'codex-model', outcome: 'advanced', error: 'Codex requires sign-in on the host running this harness.' },
      { harness: 'claude', model: 'claude-model', outcome: 'running' },
    ]);
    expect(record.status).toBe('running');
    expect(closeTab).toHaveBeenCalledTimes(1);
    expect(input.mock.calls.filter(([, data]) => data === claudePaste(LAUNCHED_TASK))).toHaveLength(1);
    service.dispose();
  });

  it('advances a Claude native limit on the observation without parking or scheduling a resume', async () => {
    const snapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    };
    const fixture = localLaunch({ roleSnapshot: snapshot });
    await vi.advanceTimersByTimeAsync(0);
    fixture.fireContinuation(NATIVE);
    await vi.advanceTimersByTimeAsync(0);

    expect(fixture.record.status).toBe('running');
    expect(fixture.record.continuation).toBeUndefined();
    expect(fixture.record.attempts).toEqual([
      { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'Usage limit reached.' },
      { harness: 'codex', model: 'codex-model', outcome: 'running' },
    ]);
    expect(fixture.launches).toEqual(['claude', 'codex']);
    expect(fixture.closeTab).toHaveBeenCalledTimes(1);
    expect(fixture.scheduleEntries()).toEqual([]);
    fixture.service.dispose();
  });

  it('advances a stopped Claude limit on the observation without parking or scheduling a resume', async () => {
    const snapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'claude', model: 'claude-model' },
        { harness: 'codex', model: 'codex-model' },
      ],
    };
    const fixture = localLaunch({ roleSnapshot: snapshot });
    await vi.advanceTimersByTimeAsync(0);
    fixture.fireContinuation(STOP);
    await vi.advanceTimersByTimeAsync(0);

    expect(fixture.record.status).toBe('running');
    expect(fixture.record.continuation).toBeUndefined();
    expect(fixture.record.attempts).toEqual([
      { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'Usage limit reached.' },
      { harness: 'codex', model: 'codex-model', outcome: 'running' },
    ]);
    expect(fixture.launches).toEqual(['claude', 'codex']);
    expect(fixture.scheduleEntries()).toEqual([]);
    fixture.service.dispose();
  });

  it('advances a parked Codex entry on the observation without parking the run', async () => {
    const snapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model' },
      ],
    };
    const fixture = localLaunch({ roleSnapshot: snapshot });
    await vi.advanceTimersByTimeAsync(0);
    fixture.seedParkedEntry(Date.now() + 3_600_000);
    fixture.setParked(true);
    fixture.fireContinuation('anything');
    await vi.advanceTimersByTimeAsync(0);

    expect(fixture.record.status).toBe('running');
    expect(fixture.record.continuation).toBeUndefined();
    expect(fixture.record.attempts).toEqual([
      { harness: 'codex', model: 'codex-model', outcome: 'advanced', error: 'Usage limit reached.' },
      { harness: 'claude', model: 'claude-model', outcome: 'running' },
    ]);
    expect(fixture.launches).toEqual(['codex', 'claude']);
    expect(fixture.scheduleEntries()).toEqual([]);
    fixture.service.dispose();
  });

  it('advances a parked OpenCode entry on the observation without parking the run', async () => {
    const snapshot: RoleSnapshot = {
      name: 'Planning',
      entries: [
        { harness: 'opencode', model: 'opencode-go/deepseek-v4-pro', effort: 'high' },
        { harness: 'claude', model: 'claude-model' },
      ],
    };
    const fixture = localLaunch({ roleSnapshot: snapshot });
    await vi.advanceTimersByTimeAsync(0);
    fixture.seedParkedEntry(Date.now() + 3_600_000);
    fixture.setParked(true);
    fixture.fireContinuation('anything');
    await vi.advanceTimersByTimeAsync(0);

    expect(fixture.record.status).toBe('running');
    expect(fixture.record.continuation).toBeUndefined();
    expect(fixture.record.attempts).toEqual([
      { harness: 'opencode', model: 'opencode-go/deepseek-v4-pro', effort: 'high', outcome: 'advanced', error: 'Usage limit reached.' },
      { harness: 'claude', model: 'claude-model', outcome: 'running' },
    ]);
    expect(fixture.launches).toEqual(['opencode', 'claude']);
    expect(fixture.scheduleEntries()).toEqual([]);
    fixture.service.dispose();
  });
});

describe('question panel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('blocks the first delegated prompt while a question is pending on the child tab', async () => {
    const { service, input, setPending } = localLaunch();
    await vi.advanceTimersByTimeAsync(0);
    setPending(true);
    await tick(3);
    expect(input).not.toHaveBeenCalled();

    setPending(false);
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', claudePaste(LAUNCHED_TASK));
    service.dispose();
  });
});

describe('recorded child terminal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the queue and writes nothing when the recorded child terminal is no longer the tab terminal', async () => {
    const isRunningFor = vi.fn(() => false);
    const { service, record, input } = localLaunch({ isRunningFor });
    await vi.advanceTimersByTimeAsync(0);
    await tick(3);
    expect(isRunningFor).toHaveBeenCalledWith('pty-1', ['child']);
    expect(input).not.toHaveBeenCalled();
    expect(record.delivery?.prompts).toEqual([LAUNCHED_TASK]);
    service.dispose();
  });
});

type DeferredSession = {
  session: OpenCodeSession;
  allow: () => void;
  refuse: () => void;
};

// A session whose model switch stays pending until the test allows it, so delivery ordering is
// observable while the selection is in flight. A refused switch is a refusal, the same path the
// real adapter takes.
function deferredSession(): DeferredSession {
  const applied = Promise.withResolvers<boolean>();
  return {
    session: {
      apply: () => applied.promise,
      measured: async () => ({ model: 'opencode-go/deepseek-v4-pro', variant: 'high' }),
    },
    allow: () => { applied.resolve(true); },
    refuse: () => { applied.resolve(false); },
  };
}

describe('OpenCode selection ordering', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the first OpenCode prompt with pre-existing input text after the session selection resolves', async () => {
    const deferred = deferredSession();
    const { service, record, input } = localLaunch({
      harness: 'opencode', openCodeSession: () => deferred.session,
    });
    await vi.advanceTimersByTimeAsync(0);
    await tick(3);
    expect(input).not.toHaveBeenCalled();
    expect(record.delivery?.prompts).toEqual([LAUNCHED_TASK]);

    deferred.allow();
    await vi.advanceTimersByTimeAsync(0);
    await tick();
    expect(input).toHaveBeenCalledTimes(2);
    expect(input).toHaveBeenLastCalledWith('pty-1', LAUNCHED_TASK);
    service.dispose();
  });

  it('writes nothing and settles failed when the OpenCode selection is refused', async () => {
    const deferred = deferredSession();
    const { service, record, input } = localLaunch({
      harness: 'opencode', openCodeSession: () => deferred.session,
    });
    await vi.advanceTimersByTimeAsync(0);
    deferred.refuse();
    await vi.advanceTimersByTimeAsync(0);
    await tick(3);
    expect(input).not.toHaveBeenCalled();
    expect(record).toMatchObject({
      status: 'failed',
      reason: 'OpenCode refused model "opencode-go/deepseek-v4-pro" with effort "high".',
    });
    service.dispose();
  });

  it('writes the first prompt when the session reports the model with no variant back', async () => {
    const session: OpenCodeSession = {
      apply: async () => true,
      measured: async () => ({ model: 'opencode-go/deepseek-v4-pro' }),
    };
    const { service, record, input } = localLaunch({
      harness: 'opencode', openCodeSession: () => session,
    });
    await vi.advanceTimersByTimeAsync(0);
    await tick();
    expect(input).toHaveBeenLastCalledWith('pty-1', LAUNCHED_TASK);
    expect(record.status).toBe('running');
    service.dispose();
  });
});

type EventDrain = {
  record: RunRecord;
  input: ReturnType<typeof vi.fn>;
  caller: TerminalState;
  delivery: EventDelivery;
};

function eventDrain(options: { gone?: () => boolean } = {}): EventDrain {
  const record = runningRecord();
  const input = vi.fn();
  const caller: TerminalState = {
    ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false,
  };
  const delivery = new EventDelivery(record, {
    pty: { input },
    terminal: () => caller,
    ...(options.gone !== undefined && { gone: options.gone }),
  });
  return { record, input, caller, delivery };
}

// Only the prompt writes, without the delayed Enter each one also sends.
function writtenPrompts(input: ReturnType<typeof vi.fn>): string[] {
  return input.mock.calls.map((call) => call[1] as string).filter((data) => data !== '\r');
}

// A caller tab whose incarnation matches the launched caller, plus the child tab the local launch
// opens, so the local event adapter resolves a live terminal for the caller.
function callerManagers(
  input: ReturnType<typeof vi.fn>,
  captureOf: () => ScreenCapture | undefined = () => {},
): Managers {
  const callerTab = {
    label: 'caller',
    runtime: { incarnation: caller.incarnation },
    harness: { name: 'claude', status: 'running' },
  };
  const childTab = { label: 'child', harness: { name: 'claude', status: 'running' } };
  return {
    pty: {
      input,
      terminalIdFor: (label: string) => (label === 'caller' ? 'caller-pty' : 'pty-1'),
      isRunningFor: () => true,
    },
    tab: {
      byLabel: (label: string) => (label === 'caller' ? callerTab : childTab),
      isBusy: () => false,
      findIndex: () => 0,
      closeTab: vi.fn(),
      cwdOf: () => '/workspace',
    },
    questions: { pendingFor: () => {} },
    harness: {
      latestScreenText: captureOf,
      openDelegated: (_launch: unknown, _invocation: unknown, report: { report: (event: unknown) => void }) => {
        report.report({ type: 'tab', label: 'child' });
        report.report({ type: 'started', label: 'child', ptyId: 'pty-1' });
      },
    },
    workspace: { cancel: vi.fn() },
  } as unknown as Managers;
}

describe('caller events', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function localService(input: ReturnType<typeof vi.fn>, newRunId: () => string): RunService {
    const managers = callerManagers(input);
    return new RunService({
      newRunId,
      capabilities: CAPABILITIES,
      startRun: (record, _launch, retireChild) => {
        new LocalLaunch(managers, retireChild).start(record, { harness: 'claude' });
      },
    });
  }

  async function settleLocal(service: RunService, runId: string): Promise<void> {
    await vi.advanceTimersByTimeAsync(0);
    await tick();
    service.cancel(runId);
    await tick();
  }

  function deliveredEvents(input: ReturnType<typeof vi.fn>): Array<string | undefined> {
    return writtenPrompts(input)
      .filter((prompt) => prompt.includes('"event":'))
      .map((prompt) => /"event":"(\w+)"/.exec(prompt)?.[1]);
  }

  it('delivers started, blocked, resumed, and terminal events in that order', async () => {
    const { record, input, delivery } = eventDrain();
    delivery.start();

    await tick();

    transitionRun(record, { status: 'waiting_for_input', now: NOW });
    await tick();

    transitionRun(record, { status: 'running', now: NOW });
    await tick();

    settleRun(record, { status: 'cancelled', now: NOW });
    await tick();

    expect(writtenPrompts(input).map((prompt) => /"event":"(\w+)"/.exec(prompt)?.[1]))
      .toEqual(['started', 'blocked', 'resumed', 'terminal']);
  });

  it('leaves only the later of two undelivered progress updates in the queue', () => {
    const { record, caller, delivery } = eventDrain();
    caller.busy = true;
    delivery.start();
    setRunProgress(record, 'first update', NOW);
    setRunProgress(record, 'second update', NOW);

    const progress = record.events.entries.filter((entry) => entry.event === 'progress');
    expect(progress).toHaveLength(1);
    expect(progress[0]!.prompt).toContain('second update');
    expect(progress[0]!.prompt).not.toContain('first update');
  });

  it('replaces the progress entry after an earlier event is delivered', async () => {
    const { record, delivery } = eventDrain();
    delivery.start();
    setRunProgress(record, 'first update', NOW);
    expect(record.events.progressIndex).toBe(1);

    await tick();
    expect(record.events.progressIndex).toBe(0);

    setRunProgress(record, 'second update', NOW);
    const progress = record.events.entries.filter((entry) => entry.event === 'progress');
    expect(progress).toHaveLength(1);
    expect(progress[0]!.prompt).toContain('second update');
    expect(progress[0]!.prompt).not.toContain('first update');
    expect(record.events.progressIndex).toBe(0);
  });

  it('appends a progress update after the progress entry itself is delivered', async () => {
    const { record, delivery } = eventDrain();
    delivery.start();
    await tick();
    setRunProgress(record, 'first update', NOW);
    expect(record.events.progressIndex).toBe(0);

    await tick();
    expect(record.events.progressIndex).toBeUndefined();

    transitionRun(record, { status: 'waiting_for_input', now: NOW });
    setRunProgress(record, 'second update', NOW);
    const entries = record.events.entries;
    expect(entries.map((entry) => entry.event)).toEqual(['blocked', 'progress']);
    expect(entries[1]!.prompt).toContain('second update');
    expect(record.events.progressIndex).toBe(1);
  });

  it('keeps one progress entry while the caller terminal is blocked', async () => {
    const { record, input, caller, delivery } = eventDrain();
    delivery.start();
    await tick();

    await tick();

    caller.busy = true;
    setRunProgress(record, 'first update', NOW);
    await tick();
    setRunProgress(record, 'second update', NOW);

    const progress = record.events.entries.filter((entry) => entry.event === 'progress');
    expect(progress).toHaveLength(1);
    expect(progress[0]!.prompt).toContain('second update');
    expect(progress[0]!.prompt).not.toContain('first update');

    caller.busy = false;

    await tick();
    const written = writtenPrompts(input).filter((prompt) => prompt.includes('"event":"progress"'));
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('second update');
  });

  it('delivers the terminal event once with the answer and run link', async () => {
    const { record, input, delivery } = eventDrain();
    delivery.start();
    settleRun(record, {
      status: 'completed',
      answer: 'the final answer',
      now: NOW,
      from: { label: 'child', processId: 'pty-1' },
    });
    expect(settleRun(record, { status: 'failed', now: NOW })).toBe(false);

    await tick();

    await tick();

    const terminals = writtenPrompts(input).filter((prompt) => prompt.includes('"event":"terminal"'));
    expect(terminals).toHaveLength(1);
    expect(terminals[0]).toContain('"answer":"the final answer"');
    expect(terminals[0]).toContain('"runLink":"harness://runs/run-1"');
  });

  it('names the run in a terminal event delivered after the child tab closed', async () => {
    const registry = new RunRegistry();
    const record = registry.publish({ runId: 'run-1', caller, now: NOW });
    attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    settleRun(record, {
      status: 'completed',
      answer: 'done',
      now: NOW,
      from: { label: 'child', processId: 'pty-1' },
    });
    registry.closeChildTab('run-1');

    const input = vi.fn();
      const callerTerminal: TerminalState = {
      ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false,
    };
    const delivery = new EventDelivery(record, {
      pty: { input }, terminal: () => callerTerminal,
    });
    delivery.start();
    await tick();

    await tick();

    const terminal = writtenPrompts(input).find((prompt) => prompt.includes('"event":"terminal"'));
    expect(terminal).toContain('"runId":"run-1"');
    expect(terminal).toContain('"answer":"done"');
    expect(terminal).toContain('harness://runs/run-1');
  });

  it('stops the drain and drops queued events when the caller terminal is gone for good', async () => {
    let gone = false;
    const { record, delivery } = eventDrain({ gone: () => gone });
    delivery.start();
    transitionRun(record, { status: 'waiting_for_input', now: NOW });
    expect(record.events.entries.length).toBeGreaterThan(0);

    gone = true;
    await tick();
    expect(record.events.entries).toEqual([]);
    expect(record.events.progressIndex).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('delivers local launch events despite unchanged input text', async () => {
    const input = vi.fn();
    const managers = callerManagers(input, () => capture('❯ pre-existing text', 1000));
    const service = new RunService({
      newRunId: () => 'run-1',
      capabilities: CAPABILITIES,
      startRun: (record, _launch, retireChild) => {
        new LocalLaunch(managers, retireChild).start(record, { harness: 'claude' });
      },
    });
    service.launch(caller, { harness: 'claude', command: 'task' });
    await vi.advanceTimersByTimeAsync(0);
    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', expect.stringContaining('"event":"started"'));

    service.cancel('run-1');
    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', expect.stringContaining('"event":"terminal"'));
    service.dispose();
  });

  it('queues no event and starts no drain for an opted-out run', () => {
    const service = new RunService({ newRunId: () => 'run-1', capabilities: CAPABILITIES });
    service.launch(caller, { harness: 'claude', command: 'task', events: false });
    const record = service.get('run-1')!;
    const input = vi.fn();
    const terminal: TerminalState = {
      ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false,
    };
    const delivery = new EventDelivery(record, { pty: { input }, terminal: () => terminal });
    delivery.start();

    transitionRun(record, { status: 'running', now: NOW });
    transitionRun(record, { status: 'waiting_for_input', now: NOW });
    transitionRun(record, { status: 'running', now: NOW });
    setRunProgress(record, 'update', NOW);
    settleRun(record, { status: 'cancelled', now: NOW });

    expect(record.events.entries).toEqual([]);
    expect(record.events.progressIndex).toBeUndefined();
    expect(record.eventLoop).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    service.dispose();
  });

  it('writes no event prompt for an opted-out local launch but still settles with a result', async () => {
    const input = vi.fn();
    const service = localService(input, () => 'run-1');
    service.launch(caller, { harness: 'claude', command: 'task', events: false });
    await settleLocal(service, 'run-1');

    expect(deliveredEvents(input)).toEqual([]);
    expect(input).not.toHaveBeenCalledWith('caller-pty', expect.stringContaining('"event":'));
    const outcome = await service.result('run-1');
    expect(outcome).toMatchObject({
      result: { runId: 'run-1', status: 'cancelled', runLink: 'harness://runs/run-1' },
    });
    service.dispose();
  });

  it('delivers started and terminal events with events true or omitted', async () => {
    for (const [index, events] of [true, undefined].entries()) {
      const input = vi.fn();
      const runId = `run-default-${index}`;
      const service = localService(input, () => runId);
      service.launch(caller, {
        harness: 'claude', command: 'task',
        ...(events !== undefined && { events }),
      });
      await settleLocal(service, runId);

      expect(deliveredEvents(input)).toEqual(['started', 'terminal']);
      service.dispose();
    }
  });

  it('silences only the opted-out run of one caller', async () => {
    const input = vi.fn();
    const ids = ['run-off', 'run-on'];
    let next = 0;
    const service = localService(input, () => ids[next++]!);
    service.launch(caller, { harness: 'claude', command: 'task', events: false });
    service.launch(caller, { harness: 'claude', command: 'task' });
    await settleLocal(service, 'run-off');
    await settleLocal(service, 'run-on');

    const runIds = writtenPrompts(input)
      .filter((prompt) => prompt.includes('"event":'))
      .map((prompt) => /"runId":"([^"]+)"/.exec(prompt)?.[1]);
    expect(runIds).toEqual(['run-on', 'run-on']);
    service.dispose();
  });

  it('drops queued events when the caller session is discarded', async () => {
    const service = new RunService({ newRunId: () => 'run-1', capabilities: CAPABILITIES });
    service.launch(caller, { harness: 'claude', command: 'task' });
    const record = service.get('run-1')!;
    attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    const input = vi.fn();
    const callerTerminal: TerminalState = {
      ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false,
    };
    const delivery = new EventDelivery(record, { pty: { input }, terminal: () => callerTerminal });
    delivery.start();
    expect(record.events.entries.length).toBeGreaterThan(0);

    service.discardCallerSession(caller);
    expect(record.eventLoop).toBeUndefined();
    await tick(3);
    expect(input).not.toHaveBeenCalled();
    service.dispose();
  });
});

describe('caller terminal permanence', () => {
  it('treats only a terminal that can never come back as gone', () => {
    const managers = callerManagers(vi.fn());
    const tab = managers.tab.byLabel('caller')!;
    expect(callerTerminalGone(caller, managers)).toBe(false);

    tab.harness!.status = 'provisioning';
    expect(callerTerminalGone(caller, managers)).toBe(false);

    delete tab.harness;
    expect(callerTerminalGone(caller, managers)).toBe(false);

    tab.harness = { name: 'claude', program: 'claude', ptyId: 'caller-pty', status: 'exited' };
    expect(callerTerminalGone(caller, managers)).toBe(true);

    tab.harness.status = 'running';
    tab.sessionTerminated = 'Remote session ended.';
    expect(callerTerminalGone(caller, managers)).toBe(true);

    tab.sessionTerminated = undefined;
    tab.runtime = { ...tab.runtime!, incarnation: 'caller-two' };
    expect(callerTerminalGone(caller, managers)).toBe(true);

    tab.runtime = { ...tab.runtime!, incarnation: caller.incarnation };
    vi.spyOn(managers.tab, 'byLabel').mockReturnValue(undefined);
    expect(callerTerminalGone(caller, managers)).toBe(true);
  });
});

describe('caller writes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function flush(): Promise<void> {
    for (let index = 0; index < 5; index += 1) await Promise.resolve();
  }

  function callerRun(runId: string): RunRecord {
    const record = createRunRecord({ runId, caller, now: NOW });
    attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    return record;
  }

  function callerTerminalState(): TerminalState {
    return {
      ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false,
    };
  }

  function startedService(writes: CallerWrites, events?: boolean): { service: RunService; record: RunRecord } {
    let runCount = 0;
    const service = new RunService({
      newRunId: () => `run-${++runCount}`, capabilities: CAPABILITIES, callerWrites: writes,
    });
    service.launch(caller, {
      harness: 'claude', command: 'task',
      ...(events !== undefined && { events }),
    });
    const record = service.get('run-1')!;
    attachRunChild(record, { label: 'child', processId: 'pty-1', incarnation: 'child-one' }, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    return { service, record };
  }

  it('writes two runs of one caller as two distinct paste-and-Enter writes', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
      const terminal = callerTerminalState();
    const first = new EventDelivery(callerRun('run-a'), {
      pty: { input }, terminal: () => terminal, writes,
    });
    const second = new EventDelivery(callerRun('run-b'), {
      pty: { input }, terminal: () => terminal, writes,
    });
    first.start();
    second.start();
    await tick();

    // Only the first paste reaches the PTY before Enter.
    expect(writtenPrompts(input)).toHaveLength(1);
    expect(writtenPrompts(input)[0]).toContain('"runId":"run-a"');
    await vi.advanceTimersByTimeAsync(50);
    expect(input.mock.calls.map((call) => call[1])).toEqual([
      expect.stringContaining('"runId":"run-a"'),
      '\r',
    ]);

    await tick();
    expect(writtenPrompts(input)).toHaveLength(2);
    expect(writtenPrompts(input)[1]).toContain('"runId":"run-b"');
  });

  it("keeps a progress entry replaceable behind a second run's write in flight", async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
      const terminal = callerTerminalState();
    const record = callerRun('run-progress');
    const delivery = new EventDelivery(record, {
      pty: { input }, terminal: () => terminal, writes,
    });
    delivery.start();
    await tick();

    await tick();
    expect(record.events.entries).toEqual([]);

    const busy = new EventDelivery(callerRun('run-busy'), {
      pty: { input }, terminal: () => terminal, writes,
    });
    busy.start();
    setRunProgress(record, 'first update', NOW);
    await tick();
    expect(writtenPrompts(input)).toHaveLength(2);

    setRunProgress(record, 'second update', NOW);

    const progress = record.events.entries.filter((entry) => entry.event === 'progress');
    expect(progress).toHaveLength(1);
    expect(progress[0]!.prompt).toContain('second update');
    expect(progress[0]!.prompt).not.toContain('first update');

    await tick(3);
    const written = writtenPrompts(input).filter((prompt) => prompt.includes('"event":"progress"'));
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('second update');
  });

  it('keeps one progress entry while the caller write queue is paused', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
      const terminal = callerTerminalState();
    const record = callerRun('run-progress');
    const delivery = new EventDelivery(record, {
      pty: { input }, terminal: () => terminal, writes,
    });
    delivery.start();
    await tick();

    await tick();
    expect(record.events.entries).toEqual([]);

    writes.pause();
    setRunProgress(record, 'first update', NOW);
    setRunProgress(record, 'second update', NOW);
    await tick();

    const progress = record.events.entries.filter((entry) => entry.event === 'progress');
    expect(progress).toHaveLength(1);
    expect(progress[0]!.prompt).toContain('second update');
    expect(progress[0]!.prompt).not.toContain('first update');
    expect(writtenPrompts(input).filter((prompt) => prompt.includes('"event":"progress"'))).toHaveLength(0);

    writes.resume();
    await tick(3);
    const written = writtenPrompts(input).filter((prompt) => prompt.includes('"event":"progress"'));
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('second update');
  });

  it('never shares a write between a caller question and an event', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
      const terminal = callerTerminalState();
    const { service, record } = startedService(writes);
    const events = new EventDelivery(record, {
      pty: { input }, terminal: () => terminal, writes,
    });
    events.start();
    await tick();
    expect(writtenPrompts(input)).toHaveLength(1);

    const managers = callerManagers(input);
    const controller = new AbortController();
    const asked = askCaller(
      managers,
      service,
      { label: 'child', incarnation: 'child-one' },
      { tab: 'child', kind: 'ask', question: 'Which port?' },
      controller.signal,
    );
    await flush();
    // The question waits for the event’s Enter.
    expect(writtenPrompts(input)).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(50);

    await tick();
    const texts = input.mock.calls.map((call) => call[1] as string);
    expect(texts.indexOf('\r')).toBeLessThan(texts.findIndex((text) => text.includes('Delegated question')));
    expect(writtenPrompts(input).some((prompt) => prompt.includes('Delegated question'))).toBe(true);

    const questionId = record.pendingClarification!.questionId;
    expect(service.answer('run-1', caller, questionId, '3000')).toHaveProperty('record');
    await expect(asked).resolves.toEqual({ answer: '3000' });
    service.dispose();
  });

  it('still writes an opted-out run\'s caller question through the shared queue', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const terminal = callerTerminalState();
    const { service, record } = startedService(writes, false);
    const events = new EventDelivery(record, { pty: { input }, terminal: () => terminal, writes });
    events.start();
    await tick();
    expect(writtenPrompts(input)).toHaveLength(0);

    const managers = callerManagers(input);
    const controller = new AbortController();
    const asked = askCaller(
      managers,
      service,
      { label: 'child', incarnation: 'child-one' },
      { tab: 'child', kind: 'ask', question: 'Which port?' },
      controller.signal,
    );
    await flush();
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(written(input)).toEqual([expect.stringContaining('Delegated question'), '\r']);

    const questionId = record.pendingClarification!.questionId;
    expect(service.answer('run-1', caller, questionId, '3000')).toHaveProperty('record');
    await expect(asked).resolves.toEqual({ answer: '3000' });
    service.dispose();
  });

  it.each([
    [false, []],
    [true, [{ harness: 'claude', command: 'separate task', events: false }]],
  ])('holds an events-off question through delivery (other live run: %s)', async (otherRun, otherLaunches) => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const { service, record } = startedService(writes, false);
    const managers = callerManagers(input);
    const controller = new AbortController();
    for (const launch of otherLaunches) service.launch(caller, launch);
    const reads: Array<{ delivered: boolean | undefined; outstanding: boolean }> = [];
    const subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
      reads.push({ delivered: event.delivered, outstanding: service.isOutstanding(caller.incarnation) });
    });

    try {
      writes.pause();
      const asked = askCaller(
        managers,
        service,
        { label: 'child', incarnation: 'child-one' },
        { tab: 'child', kind: 'ask', question: 'Which port?' },
        controller.signal,
      );
      expect(record.status).toBe('waiting_for_input');
      expect(record.events.entries).toEqual([]);
      expect(input).not.toHaveBeenCalled();
      expect(reads).toEqual([{ delivered: undefined, outstanding: true }]);

      writes.resume();
      expect(written(input)).toEqual([expect.stringContaining('Delegated question')]);
      expect(service.isOutstanding(caller.incarnation)).toBe(true);
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(written(input)).toEqual([expect.stringContaining('Delegated question'), '\r']);
      expect(reads).toEqual([
        { delivered: undefined, outstanding: true },
        { delivered: true, outstanding: otherRun },
      ]);
      expect(service.isOutstanding(caller.incarnation)).toBe(otherRun);
      const questionId = record.pendingClarification?.questionId;
      if (questionId === undefined) throw new Error('Expected the delivered question to await an answer.');
      expect(service.answer(record.runId, caller, questionId, '3000')).toHaveProperty('record');
      await expect(asked).resolves.toEqual({ answer: '3000' });
    } finally {
      subscription.unsubscribe();
      controller.abort();
      service.dispose();
    }
  });

  it.each([
    ['paste', 'running', false, [expect.stringContaining('Which port?')]],
    ['Enter', 'waiting_for_input', true, [expect.stringContaining('Which port?'), '\r']],
  ])('releases an events-off question before notifying on local %s failure', async (stage, statusAfterPaste, pending, writesTried) => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const { service, record } = startedService(writes, false);
    const managers = callerManagers(input);
    managers.pty = new PseudoterminalManager(managers);
    const spawn = vi.spyOn(ptyModule, 'spawnPty').mockReturnValue({
      id: 'caller-pty', program: 'claude', write: input, resize: vi.fn(), kill: vi.fn(),
    });
    const controller = new AbortController();
    const reads: unknown[] = [];
    const subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
      reads.push({
        status: record.status,
        question: record.pendingClarification?.questionId,
        queued: writes.hasPendingWrites(caller.incarnation),
        outstanding: service.isOutstanding(caller.incarnation),
        delivered: event.delivered,
      });
    });

    try {
      managers.pty.spawn(caller.label, 'claude', 'claude', '/workspace');
      input.mockImplementation((data: string) => {
        if ((data === '\r') === (stage === 'Enter')) return false;
      });
      const asked = askCaller(
        managers, service, { label: 'child', incarnation: 'child-one' },
        { tab: 'child', kind: 'ask', question: 'Which port?', audience: 'caller' }, controller.signal,
      );
      expect(record.status).toBe(statusAfterPaste);
      expect(writes.hasPendingWrites(caller.incarnation)).toBe(pending);
      if (stage === 'Enter') reads.length = 0;
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);

      expect(input.mock.calls.map(([data]) => data)).toEqual(writesTried);
      expect(reads.length).toBeGreaterThan(0);
      for (const read of reads) {
        expect(read).toEqual({
          status: 'running', question: undefined, queued: false, outstanding: true, delivered: undefined,
        });
      }
      await expect(asked).resolves.toEqual({ error: 'The delegated caller is not reachable.' });
      expect(record.events.entries).toEqual([]);
    } finally {
      subscription.unsubscribe();
      controller.abort();
      service.dispose();
      managers.pty.closeAll();
      spawn.mockRestore();
    }
  });

  it('publishes no delivery when a local event Enter is rejected', async () => {
    const writes = new CallerWrites();
    const input = vi.fn((data: string) => (data === '\r' ? false : undefined));
    const managers = callerManagers(vi.fn());
    const pty = new PseudoterminalManager(managers);
    const spawn = vi.spyOn(ptyModule, 'spawnPty').mockReturnValue({
      id: 'caller-pty', program: 'claude', write: input, resize: vi.fn(), kill: vi.fn(),
    });
    const terminal = callerTerminalState();
    const delivered: unknown[] = [];
    const subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
      delivered.push(event.delivered);
    });

    try {
      pty.spawn(caller.label, 'claude', 'claude', '/workspace');
      new EventDelivery(callerRun('run-a'), { pty, terminal: () => terminal, writes }).start();
      await tick();
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);

      expect(input.mock.calls.map(([data]) => data)).toEqual([
        expect.stringContaining('"runId":"run-a"'), '\r',
      ]);
      expect(delivered.length).toBeGreaterThan(0);
      expect(delivered).not.toContain(true);
      expect(writes.hasPendingWrites(caller.incarnation)).toBe(false);
    } finally {
      subscription.unsubscribe();
      writes.dispose();
      pty.closeAll();
      spawn.mockRestore();
    }
  });

  it('keeps a replacement question pending when the aborted question’s Enter fails', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const { service, record } = startedService(writes, false);
    const managers = callerManagers(input);
    const child = { label: 'child', incarnation: 'child-one' };
    const first = new AbortController();
    const second = new AbortController();

    try {
      const cancelled = askCaller(managers, service, child,
        { tab: 'child', kind: 'ask', question: 'Which port?', audience: 'caller' }, first.signal);
      const firstId = record.pendingClarification?.questionId;
      expect(firstId).toBeDefined();
      await flush();
      first.abort();
      await expect(cancelled).resolves.toEqual({ answer: QUESTION_CANCELLED });

      const replacement = askCaller(managers, service, child,
        { tab: 'child', kind: 'ask', question: 'Which host?', audience: 'caller' }, second.signal);
      const next = record.pendingClarification;
      expect(next?.question).toBe('Which host?');
      expect(next?.questionId).not.toBe(firstId);
      input.mockImplementationOnce(() => { throw new Error('Enter failed'); });
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);

      expect(input).toHaveBeenLastCalledWith('caller-pty', '\r');
      expect(record.pendingClarification).toBe(next);
      expect(record.status).toBe('waiting_for_input');
      await tick(2);
      expect(written(input).slice(-2)).toEqual([expect.stringContaining('Which host?'), '\r']);
      expect(service.answer(record.runId, caller, next!.questionId, 'localhost')).toHaveProperty('record');
      await expect(replacement).resolves.toEqual({ answer: 'localhost' });
    } finally {
      first.abort();
      second.abort();
      service.dispose();
    }
  });

  it.each([
    {
      events: true,
      prompts: ['event started', 'Delegated question', 'event blocked'],
      signals: [[{ type: 'outstanding-changed', callerIncarnation: caller.incarnation }, true]],
      latePrompts: ['latest update'],
    },
    { events: false, prompts: ['Delegated question'], signals: [], latePrompts: [] },
  ])('signals progress queued after an unanswered question drains (events: $events)', async ({ events, prompts, signals, latePrompts }) => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const terminal = callerTerminalState();
    const { service, record } = startedService(writes, events);
    const delivery = new EventDelivery(record, { pty: { input }, terminal: () => terminal, writes });
    const controller = new AbortController();
    const child = { label: 'child', incarnation: 'child-one' };
    const observed = vi.fn();
    const subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
      observed(event, service.isOutstanding(caller.incarnation));
    });

    try {
      delivery.start();
      await tick(2);
      const asked = askCaller(
        callerManagers(input), service, child, { tab: 'child', kind: 'ask', question: 'Which port?' },
        controller.signal,
      );
      await tick(2);
      const questionId = record.pendingClarification?.questionId;
      if (questionId === undefined) throw new Error('Expected the delivered question to await an answer.');
      const delivered = writtenPrompts(input);
      expect(delivered).toEqual(prompts.map((text) => expect.stringContaining(text)));
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      observed.mockClear();
      terminal.busy = true;

      expect(service.progress(record.runId, child, 'first update')).toHaveProperty('record');
      expect(observed.mock.calls).toEqual(signals);
      expect(service.progress(record.runId, child, 'latest update')).toHaveProperty('record');
      await tick();

      expect(observed).toHaveBeenCalledTimes(signals.length);
      expect(service.isOutstanding(caller.incarnation)).toBe(events);
      expect(writtenPrompts(input)).toEqual(delivered);

      terminal.busy = false;
      await tick(2);
      expect(writtenPrompts(input)).toEqual([...delivered, ...latePrompts.map((text) => expect.stringContaining(text))]);
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      expect(service.answer(record.runId, caller, questionId, '3000')).toHaveProperty('record');
      await expect(asked).resolves.toEqual({ answer: '3000' });
    } finally {
      subscription.unsubscribe();
      controller.abort();
      service.dispose();
    }
  });

  it.each([false, true])('publishes only cleared state after caller-question registration fails (events: %s)', async (events) => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const { service, record } = startedService(writes, events);
    const managers = callerManagers(input);
    vi.spyOn(managers.pty, 'terminalIdFor').mockReturnValue(undefined);
    const reads: Array<{ outstanding: boolean; status: RunRecord['status']; hasQuestion: boolean }> = [];
    const subscription = messageBus.on('delegation', 'outstanding-changed', () => {
      reads.push({
        outstanding: service.isOutstanding(caller.incarnation),
        status: record.status,
        hasQuestion: record.pendingClarification !== undefined,
      });
    });

    try {
      const asked = askCaller(
        managers,
        service,
        { label: 'child', incarnation: 'child-one' },
        { tab: 'child', kind: 'ask', question: 'Which port?' },
        new AbortController().signal,
      );
      await expect(asked).resolves.toEqual({ error: 'The delegated caller is not reachable.' });
      expect(reads).toEqual([{ outstanding: true, status: 'running', hasQuestion: false }]);
      expect(record.events.entries.map((entry) => entry.event)).toEqual(
        events ? ['started', 'blocked', 'resumed'] : [],
      );
      expect(input).not.toHaveBeenCalled();
    } finally {
      subscription.unsubscribe();
      service.dispose();
    }
  });

  it('delivers a caller question despite pre-existing input text', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();

    const { service } = startedService(writes);
    const managers = callerManagers(input, () => capture('❯ pre-existing text', 1000));
    const controller = new AbortController();
    const asked = askCaller(
      managers,
      service,
      { label: 'child', incarnation: 'child-one' },
      { tab: 'child', kind: 'ask', question: 'Which port?' },
      controller.signal,
    );
    await flush();
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(written(input)).toEqual([expect.stringContaining('Delegated question'), '\r']);

    controller.abort();
    await expect(asked).resolves.toEqual({ answer: QUESTION_CANCELLED });
    service.dispose();
  });

  it('discards a queue with its caller incarnation and starts fresh for a reused label', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const terminal = callerTerminalState();
    terminal.busy = true;

    const enqueue = (who: { label: string; incarnation: string }): void => {
      writes.for(who, { pty: { input }, terminal: () => terminal }).enqueue('prompt');
    };

    enqueue(caller);
    writes.discard(caller);

    terminal.busy = false;
    await tick(2);
    expect(input).not.toHaveBeenCalled();

    enqueue({ label: caller.label, incarnation: 'caller-two' });
    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', claudePaste('prompt'));
  });

  it('starts the next prompt after a waiting caller write is dropped by a PTY replacement', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
      const terminal = callerTerminalState();
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const queue = writes.for(caller, { pty: { input, boundary }, terminal: () => terminal });

    typeIntoHarness({ input, boundary }, 'caller-pty', 'claude', 'holder');
    queue.enqueue('first');
    queue.enqueue('second');
    expect(input).toHaveBeenCalledWith('caller-pty', claudePaste('holder'));
    expect(input).not.toHaveBeenCalledWith('caller-pty', claudePaste('first'));

    boundary.invalidate('caller-pty');
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);

    await tick();

    expect(input.mock.calls.map((call) => call[1])).toEqual([claudePaste('holder'), claudePaste('second'), '\r']);
  });

  it('stops the queue and drops its write when the caller terminal is gone for good', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    let gone = false;
    const terminal = callerTerminalState();
    const queue = writes.for(caller, {
      pty: { input }, terminal: () => terminal, gone: () => gone,
    });
    queue.enqueue('prompt');
    terminal.busy = true;
    queue.enqueue('queued');
    await tick();
    expect(written(input)).toEqual([claudePaste('prompt'), '\r']);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    gone = true;
    terminal.busy = false;
    await tick();
    expect(vi.getTimerCount()).toBe(0);
    expect(written(input)).toEqual([claudePaste('prompt'), '\r']);
  });

  it('drops a failed caller write and starts the next prompt', async () => {
    const writes = new CallerWrites();
    const input = vi.fn((_id: string, data: string) => {
      if (data === claudePaste('first') || data === '\r') throw new Error('write failed');
    });
    const terminal = callerTerminalState();
    const queue = writes.for(caller, { pty: { input }, terminal: () => terminal });
    queue.enqueue('first');
    queue.enqueue('second');
    expect(input).toHaveBeenCalledWith('caller-pty', claudePaste('first'));

    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', claudePaste('second'));

    // The delayed submit fails; the failed write is dropped and a later prompt still starts.
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    queue.enqueue('third');
    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', claudePaste('third'));
  });
});

// A prompt writer over the boundary, as the live PTY manager provides it: the mock is the raw PTY
// write and the boundary decides who may write and what happens to held human input.
function boundaryPty(): {
  pty: { input: ReturnType<typeof vi.fn>; boundary: WriteBoundary };
  input: ReturnType<typeof vi.fn>;
  boundary: WriteBoundary;
} {
  const input = vi.fn();
  const boundary = new WriteBoundary((id, data) => { input(id, data); });
  return { pty: { input, boundary }, input, boundary };
}

function written(input: ReturnType<typeof vi.fn>): string[] {
  return input.mock.calls.map((call) => call[1] as string);
}

describe('input serialization', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('holds human input typed during a paste and replays it in order after the Enter', () => {
    const { pty, input, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'task');
    expect(boundary.hold('pty-1', 'hel')).toBe(true);
    expect(boundary.hold('pty-1', 'lo')).toBe(true);
    expect(written(input)).toEqual([claudePaste('task')]);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('task'), '\r', 'hel', 'lo']);
  });

  it('does not interleave two automated writes; the second waits for the first', () => {
    const { pty, input } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'first');
    typeIntoHarness(pty, 'pty-1', 'claude', 'second');
    expect(written(input)).toEqual([claudePaste('first')]);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('first'), '\r', claudePaste('second')]);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('first'), '\r', claudePaste('second'), '\r']);
  });

  it('drops the held buffer when the PTY closes during the paste', () => {
    const { pty, input, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'task');
    boundary.hold('pty-1', 'typed');
    boundary.invalidate('pty-1');
    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('task')]);
  });

  it('drops the held buffer when the PTY is replaced, and the replay never reaches the replacement', () => {
    const { pty, input, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'task');
    boundary.hold('pty-1', 'typed');
    boundary.invalidate('pty-1');
    typeIntoHarness(pty, 'pty-1', 'claude', 'replacement');

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('task'), claudePaste('replacement')]);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('task'), claudePaste('replacement'), '\r']);
  });

  it('drops the waiting write when the PTY is replaced while another write waits', () => {
    const { pty, input, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'first');
    typeIntoHarness(pty, 'pty-1', 'claude', 'stale');
    boundary.invalidate('pty-1');
    typeIntoHarness(pty, 'pty-1', 'claude', 'replacement');

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('first'), claudePaste('replacement')]);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual([claudePaste('first'), claudePaste('replacement'), '\r']);
  });

  it('writes input straight through after the boundary is released', () => {
    const { pty, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'task');
    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(boundary.hold('pty-1', 'later')).toBe(false);
  });
});
