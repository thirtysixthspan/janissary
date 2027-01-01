import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageBus, type BusChannels, type Subscription } from '../../../bus.js';
import { ENTER_DELAY_MS } from '../../input.js';
import { WriteBoundary } from '../../write-boundary.js';
import { RunContinuation } from '../continuation.js';
import { DELIVERY_RETRY_MS, firstPrompt } from '../delivery.js';
import { EventDelivery } from '../events.js';
import { NON_TERMINAL_RUN_STATUSES, type RunRecord } from './record.js';
import { RunRegistry } from './registry.js';
import { RunService } from './service.js';
import { attachRunChild, settleRun, transitionRun } from './settlement.js';

const NOW = '2026-01-01T00:00:00.000Z';
const caller = { label: 'caller', incarnation: 'caller-one' };
const child = { label: 'child', incarnation: 'child-one', processId: 'child-pty' };
const ready = { ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false };
const change = { type: 'outstanding-changed', callerIncarnation: caller.incarnation };
const childChange = { ...change, childIncarnation: child.incarnation };
const RESET = '2026-01-01T01:01:00.000Z';
const LIMIT = 'Claude usage limit reached. Your limit will reset in 1 hour.';
const NATIVE = `${LIMIT}\nWaiting for the limit to reset…`;
const STOPPED_WITHOUT_RESET = 'Claude usage limit reached. Try again later.\n❯ ';

describe('run host outstanding delegation', () => {
  let service: RunService;
  let retireChild: (() => void) | undefined;
  let subscription: Subscription | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    let runCount = 0;
    service = new RunService({
      now: () => NOW,
      newRunId: () => `run-${++runCount}`,
      capabilities: { isKnownModel: () => true },
      startRun: (_record, _launch, retire) => { retireChild = retire; },
    });
  });

  afterEach(() => {
    subscription?.unsubscribe();
    subscription = undefined;
    service.dispose();
    retireChild = undefined;
    vi.useRealTimers();
  });

  function launch(owner = caller, events = false, callerRunId?: string): RunRecord {
    const outcome = service.launch(
      owner, { harness: 'claude', command: 'task', events },
      callerRunId === undefined ? {} : { callerRunId },
    );
    if (!('receipt' in outcome)) throw new Error('Expected a launch receipt.');
    const record = service.get(outcome.receipt.runId);
    if (record === undefined) throw new Error('Expected a run record.');
    return record;
  }

  function observe() {
    const samples: Array<{
      event: BusChannels['delegation'];
      callerOutstanding: boolean;
      childOutstanding: boolean;
    }> = [];
    subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
      samples.push({
        event,
        callerOutstanding: service.isOutstanding(caller.incarnation),
        childOutstanding: service.isOutstanding(child.incarnation),
      });
    });
    return samples;
  }

  function continuation(record: RunRecord, harnessName = 'claude', entry?: number) {
    const schedule = vi.fn();
    const machine = new RunContinuation({
      record,
      harnessName,
      now: () => new Date(NOW),
      parked: () => entry !== undefined,
      pending: () => entry === undefined ? undefined : { nextRun: entry },
      schedule,
      cancel: vi.fn(),
    });
    return { machine, schedule };
  }

  it('counts a direct caller run in provisioning', () => {
    expect(launch().status).toBe('provisioning');
    expect(service.isOutstanding(caller.incarnation)).toBe(true);
  });

  it.each(NON_TERMINAL_RUN_STATUSES.filter((status) => status !== 'provisioning'))('counts a direct caller run in %s', (status) => {
    const record = launch();
    transitionRun(record, { status, now: NOW });
    expect(service.isOutstanding(caller.incarnation)).toBe(true);
  });

  it.each([true, false])('notifies before child startup with events: %s', async (events) => {
    const samples = observe();
    expect(service.isOutstanding(caller.incarnation)).toBe(false);

    const record = launch(caller, events);

    expect(record.status).toBe('provisioning');
    expect(retireChild).toBeUndefined();
    expect(samples).toEqual([{ event: change, callerOutstanding: true, childOutstanding: false }]);
    await Promise.resolve();
    expect(retireChild).toBeTypeOf('function');
    expect(samples).toHaveLength(1);
  });

  it('exposes the initialized run and original receipt to a retry inside the notification', () => {
    const request = { harness: 'claude', command: 'task', requestId: 'retry-1' };
    const retry = vi.fn(() => service.launch(caller, request));
    const notifications = vi.fn();
    let prompts: string[] | undefined;
    let deadlineArmed = false;
    subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
      notifications(event);
      if (retry.mock.calls.length > 0) return;
      const record = service.get('run-1');
      prompts = record?.delivery?.prompts.slice();
      deadlineArmed = record?.deadlineTimer !== undefined;
      retry();
    });

    const outcome = service.launch(caller, request);

    expect(outcome).toEqual({ receipt: { runId: 'run-1', status: 'provisioning' } });
    expect(notifications).toHaveBeenCalledExactlyOnceWith(change);
    expect(prompts).toEqual([firstPrompt('run-1', request.command)]);
    expect(deadlineArmed).toBe(true);
    expect(retry).toHaveReturnedWith(outcome);
    expect(service.list(caller).runs).toHaveLength(1);
  });

  it('emits no provisioning notification for a refused launch', () => {
    const samples = observe();

    expect(service.launch(caller, { harness: 'claude', command: '' }))
      .toMatchObject({ refusal: { error: 'invalid_request' } });
    expect(samples).toEqual([]);
    expect(service.isOutstanding(caller.incarnation)).toBe(false);
  });

  it('emits no new provisioning notification for a conflicting retry', () => {
    const samples = observe();
    const request = { harness: 'claude', command: 'task', requestId: 'retry-1' };
    expect(service.launch(caller, request)).toHaveProperty('receipt');

    expect(service.launch(caller, { ...request, command: 'different task' }))
      .toMatchObject({ refusal: { error: 'request_conflict' } });
    expect(samples).toEqual([{ event: change, callerOutstanding: true, childOutstanding: false }]);
    expect(service.list(caller).runs).toHaveLength(1);
  });

  it('counts a running child through its own run', () => {
    const record = launch();
    attachRunChild(record, child, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    expect(service.isOutstanding(child.incarnation)).toBe(true);
  });

  it.each(['native', 'scheduled'] as const)('counts a limited child only with its %s continuation', (kind) => {
    const record = launch();
    attachRunChild(record, child, NOW);
    transitionRun(record, { status: 'waiting_for_usage_limit', now: NOW });
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    record.continuation = { kind, resumeAt: '2026-01-01T01:00:00.000Z' };
    expect(service.isOutstanding(child.incarnation)).toBe(true);
  });

  it.each([
    { name: 'Claude native wait', harness: 'claude', text: NATIVE, kind: 'native', scheduleCount: 0 },
    { name: 'Claude fallback', harness: 'claude', text: `${LIMIT}\n❯ `, kind: 'scheduled', scheduleCount: 1 },
    { name: 'Codex parked resume', harness: 'codex', text: '', kind: 'scheduled', scheduleCount: 0 },
  ])('publishes outstanding work with the initial $name', ({ harness, text, kind, scheduleCount }) => {
    const record = launch(caller, true);
    attachRunChild(record, child, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    const { machine, schedule } = continuation(record, harness, harness === 'codex' ? Date.parse(RESET) : undefined);
    const samples = observe();

    machine.observe({ text, capturedAt: 1 });
    machine.observe({ text, capturedAt: 2 });

    expect(samples).toEqual([{ event: childChange, callerOutstanding: true, childOutstanding: true }]);
    expect(record.continuation).toEqual({ kind, resumeAt: RESET });
    expect(schedule).toHaveBeenCalledTimes(scheduleCount);
    expect(record.events.entries.map(({ event }) => event)).toEqual(['started', 'blocked']);
  });

  it('publishes a continuation added to a wait with the same reset time', () => {
    const record = launch(caller, true);
    attachRunChild(record, child, NOW);
    transitionRun(record, { status: 'waiting_for_usage_limit', now: NOW, resumeAt: RESET });
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    const samples = observe();
    const { machine, schedule } = continuation(record);

    machine.observe({ text: NATIVE, capturedAt: 1 });

    expect(record).toMatchObject({
      status: 'waiting_for_usage_limit',
      resumeAt: RESET,
      continuation: { kind: 'native', resumeAt: RESET },
    });
    expect(samples).toEqual([{ event: childChange, callerOutstanding: true, childOutstanding: true }]);
    expect(schedule).not.toHaveBeenCalled();
    expect(record.events.entries.map(({ event }) => event)).toEqual(['blocked']);
  });

  it('publishes when a native wait stops without a resume or reset time', () => {
    const record = launch(caller, true);
    attachRunChild(record, child, NOW);
    const { machine, schedule } = continuation(record);
    machine.observe({ text: `${STOPPED_WITHOUT_RESET}\nWaiting for the limit to reset…`, capturedAt: 1 });
    expect(service.isOutstanding(child.incarnation)).toBe(true);
    expect(record.resumeAt).toBeUndefined();
    const samples = observe();

    machine.observe({ text: STOPPED_WITHOUT_RESET, capturedAt: 2 });

    expect(record.status).toBe('waiting_for_usage_limit');
    expect(record.continuation).toBeUndefined();
    expect(samples).toEqual([{ event: childChange, callerOutstanding: true, childOutstanding: false }]);
    expect(schedule).not.toHaveBeenCalled();
    expect(record.events.entries.map(({ event }) => event)).toEqual(['blocked']);
  });

  it('counts a nested caller independently of its own ineligible child run', () => {
    const parent = launch();
    attachRunChild(parent, child, NOW);
    transitionRun(parent, { status: 'waiting_for_usage_limit', now: NOW });
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    const nested = launch(child, false, parent.runId);
    expect(service.isOutstanding(child.incarnation)).toBe(true);
    service.cancel(nested.runId);
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    expect(service.isOutstanding(caller.incarnation)).toBe(true);
  });

  it('ignores unknown, retired, discarded and reused incarnations until they own work', async () => {
    const record = launch();
    attachRunChild(record, child, NOW);
    const replacement = { ...caller, incarnation: 'caller-two' };
    expect(service.isOutstanding('unknown')).toBe(false);
    expect(service.isOutstanding(replacement.incarnation)).toBe(false);
    expect(service.isOutstanding(child.incarnation)).toBe(true);
    await Promise.resolve();
    assert(retireChild !== undefined, 'Expected a child retirement callback.');
    retireChild();
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    service.discardCallerSession(caller);
    expect(service.get(record.runId)).toBeUndefined();
    expect(service.isOutstanding(caller.incarnation)).toBe(false);
    expect(service.isOutstanding(replacement.incarnation)).toBe(false);
    launch(replacement);
    expect(service.isOutstanding(replacement.incarnation)).toBe(true);
    expect(service.isOutstanding(caller.incarnation)).toBe(false);
  });

  it('reports accepted transitions and settlement after the new state is readable', () => {
    const record = launch();
    attachRunChild(record, child, NOW);
    const samples = observe();
    const event = { ...change, childIncarnation: child.incarnation };

    transitionRun(record, { status: 'waiting_for_usage_limit', now: NOW });
    expect(samples).toEqual([{ event, callerOutstanding: true, childOutstanding: false }]);

    expect(service.complete(record.runId, child, 'done')).toHaveProperty('record');
    expect(record.terminalStatus).toBe('completed');
    expect(record.events.entries).toEqual([]);
    expect(samples.at(-1)).toEqual({ event, callerOutstanding: false, childOutstanding: false });
    expect(settleRun(record, { status: 'failed', now: NOW })).toBe(false);
    expect(transitionRun(record, { status: 'running', now: NOW })).toBe(false);
    expect(samples).toHaveLength(2);
  });

  it('keeps a settled caller outstanding through terminal event handoff and successful Enter', () => {
    const record = launch(caller, true);
    attachRunChild(record, child, NOW);
    const input = vi.fn();
    const boundary = new WriteBoundary(input);
    const delivery = new EventDelivery(record, {
      pty: { input, boundary }, terminal: () => ready, writes: service.callerWrites,
    });
    delivery.start();
    const samples = observe();

    expect(service.complete(record.runId, child, 'done')).toHaveProperty('record');
    expect(record.events.entries.map(({ event }) => event)).toEqual(['terminal']);
    expect(samples).toEqual([{
      event: { ...change, childIncarnation: child.incarnation },
      callerOutstanding: true,
      childOutstanding: false,
    }]);

    vi.advanceTimersByTime(DELIVERY_RETRY_MS);
    expect(record.events.entries).toEqual([]);
    expect(input).toHaveBeenCalledExactlyOnceWith(ready.ptyId, expect.stringContaining('event terminal'));
    expect(service.isOutstanding(caller.incarnation)).toBe(true);
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    expect(samples).toHaveLength(1);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(input).toHaveBeenLastCalledWith(ready.ptyId, '\r');
    expect(samples.at(-1)).toEqual({
      event: { ...change, delivered: true }, callerOutstanding: false, childOutstanding: false,
    });
    expect(samples).toHaveLength(2);
  });

  it('counts a shared pending write before its paste starts', () => {
    const input = vi.fn();
    const terminal = { ...ready, busy: true };
    service.callerWrites.for(caller, { pty: { input }, terminal: () => terminal }).enqueue('event');
    expect(input).not.toHaveBeenCalled();
    expect(service.isOutstanding(caller.incarnation)).toBe(true);

    terminal.busy = false;
    vi.advanceTimersByTime(DELIVERY_RETRY_MS);
    expect(input).toHaveBeenCalledExactlyOnceWith(ready.ptyId, '\u{1B}[200~event\u{1B}[201~');
    expect(service.isOutstanding(caller.incarnation)).toBe(true);
    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(service.isOutstanding(caller.incarnation)).toBe(false);
  });

  it.each([
    { failure: 'synchronous paste', rejectedInput: '\u{1B}[200~event\u{1B}[201~', holds: [] },
    { failure: 'waiting paste', rejectedInput: '\u{1B}[200~event\u{1B}[201~', holds: [ENTER_DELAY_MS] },
    { failure: 'delayed Enter', rejectedInput: '\r', holds: [] },
  ])('reports a failed $failure after clearing the write slot', ({ rejectedInput, holds }) => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === rejectedInput) throw new Error('write failed');
    });
    const boundary = new WriteBoundary(input);
    const queue = service.callerWrites.for(caller, { pty: { input, boundary }, terminal: () => ready });
    const samples = observe();
    for (const hold of holds) boundary.acquire(ready.ptyId, (lease) => { setTimeout(lease.release, hold); });

    queue.enqueue('event');
    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(input).toHaveBeenLastCalledWith(ready.ptyId, rejectedInput);
    expect(samples).toEqual([{ event: change, callerOutstanding: false, childOutstanding: false }]);
    expect(boundary.hold(ready.ptyId, 'later')).toBe(false);
  });

  it('reads only the incarnation\'s own records without copying the registry', () => {
    for (let index = 0; index < 5; index += 1) {
      const other = launch({ label: `other-${index}`, incarnation: `other-${index}` });
      settleRun(other, { status: 'completed', now: NOW });
    }
    const all = vi.spyOn(RunRegistry.prototype, 'all');
    const children = vi.spyOn(RunRegistry.prototype, 'directChildren');

    expect(service.isOutstanding(caller.incarnation)).toBe(false);
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    const record = launch();
    attachRunChild(record, child, NOW);
    expect(service.isOutstanding(caller.incarnation)).toBe(true);
    expect(service.isOutstanding(child.incarnation)).toBe(true);

    expect(all).not.toHaveBeenCalled();
    expect(children).not.toHaveBeenCalled();
    all.mockRestore();
    children.mockRestore();
  });

  it('keeps a caller outstanding only through a settled run\'s undelivered event', () => {
    const live = launch({ label: 'other', incarnation: 'other-one' });
    const record = launch(caller, true);
    attachRunChild(record, child, NOW);

    expect(service.complete(record.runId, child, 'done')).toHaveProperty('record');

    expect(record.terminalStatus).toBe('completed');
    expect(record.events.entries.map(({ event }) => event)).toEqual(['terminal']);
    expect(service.isOutstanding(caller.incarnation)).toBe(true);
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    record.events.entries.length = 0;
    expect(service.isOutstanding(caller.incarnation)).toBe(false);
    expect(service.isOutstanding(live.caller.incarnation)).toBe(true);
  });

  it('follows a role attempt that replaces the child incarnation', async () => {
    const record = launch();
    const next = { ...child, incarnation: 'child-two', processId: 'child-two-pty' };
    attachRunChild(record, child, NOW);
    await Promise.resolve();
    assert(retireChild !== undefined, 'Expected a child retirement callback.');

    retireChild();
    attachRunChild(record, next, NOW);

    expect(service.isOutstanding(child.incarnation)).toBe(false);
    expect(service.isOutstanding(next.incarnation)).toBe(true);
    attachRunChild(record, { ...next, incarnation: 'child-three' }, NOW);
    expect(service.isOutstanding(next.incarnation)).toBe(false);
    expect(service.isOutstanding('child-three')).toBe(true);
  });

  it('forgets a discarded caller\'s live child and keeps other callers', () => {
    const record = launch();
    const sibling = launch();
    const other = { label: 'caller', incarnation: 'caller-two' };
    const kept = launch(other);
    attachRunChild(record, child, NOW);

    service.discardCallerSession(caller);

    expect(service.get(record.runId)).toBeUndefined();
    expect(service.get(sibling.runId)).toBeUndefined();
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    expect(service.isOutstanding(caller.incarnation)).toBe(false);
    expect(service.isOutstanding(other.incarnation)).toBe(true);
    attachRunChild(record, { ...child, incarnation: 'child-late' }, NOW);
    expect(service.isOutstanding('child-late')).toBe(false);
    expect(service.list(other).runs.map(({ runId }) => runId)).toEqual([kept.runId]);
  });

  it('forgets every record on disposal', () => {
    const record = launch();
    attachRunChild(record, child, NOW);

    service.dispose();

    expect(service.isOutstanding(caller.incarnation)).toBe(false);
    expect(service.isOutstanding(child.incarnation)).toBe(false);
    attachRunChild(record, { ...child, incarnation: 'child-late' }, NOW);
    expect(service.isOutstanding('child-late')).toBe(false);
  });

  it('ignores a completion after its caller queue is discarded', () => {
    const input = vi.fn();
    const boundary = new WriteBoundary(input);
    const deps = { pty: { input, boundary }, terminal: () => ready };
    const samples = observe();
    service.callerWrites.for(caller, deps).enqueue('obsolete');
    expect(service.isOutstanding(caller.incarnation)).toBe(true);
    service.discardCallerSession(caller);
    expect(service.isOutstanding(caller.incarnation)).toBe(false);
    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(input).toHaveBeenLastCalledWith(ready.ptyId, '\r');
    expect(samples).toEqual([]);
  });
});
