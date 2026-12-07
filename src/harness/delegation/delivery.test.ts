import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../../managers.js';
import type { LaunchCapabilities } from './admission.js';
import { answerClarification, beginClarification } from './caller-question.js';
import {
  composerEmpty,
  createDelivery,
  DELIVERY_RETRY_MS,
  Delivery,
  enqueuePrompt,
  firstPrompt,
} from './delivery.js';
import { LocalLaunch } from './local-launch.js';
import type { OpenCodeSession } from './opencode-session.js';
import { createRunRecord, type RunRecord } from './run-record.js';
import { RunService } from './run-service.js';
import { attachRunChild, settleRun, transitionRun } from './run-settlement.js';
import type { ScreenCapture } from '../screen.js';

const caller = { label: 'caller', incarnation: 'caller-one' };
const NOW = '2026-01-01T00:00:00.000Z';

const CAPABILITIES: LaunchCapabilities = { isKnownModel: () => true, variantsFor: () => [] };

function capture(text: string, capturedAt: number, settled = false): ScreenCapture {
  return settled ? { text, capturedAt, settled: true } : { text, capturedAt };
}

function runningRecord(prompts: string[] = []): RunRecord {
  const record = createRunRecord({ runId: 'run-1', caller, now: NOW });
  record.delivery = { prompts: [...prompts], inFlight: false };
  attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
  transitionRun(record, { status: 'running', now: NOW });
  return record;
}

type TerminalState = { ptyId: string; harnessName: string; busy: boolean; needsInput: boolean; capture: ScreenCapture | undefined };

type Drain = {
  record: RunRecord;
  input: ReturnType<typeof vi.fn>;
  terminal: () => TerminalState | undefined;
  setTerminal: (value: TerminalState | undefined) => void;
  delivery: Delivery;
  advance: (ms: number) => void;
};

// A real Delivery over a fake terminal: the gate reads the same mutable state a harness tab would
// expose, the clock advances on demand so a capture's timestamp can be placed on either side of a
// write, and the shared writer records what would reach the PTY.
function drain(prompts: string[]): Drain {
  const record = runningRecord(prompts);
  const input = vi.fn();
  let now = 1000;
  let terminal: TerminalState | undefined = {
    ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
  };
  const delivery = new Delivery(record, { pty: { input }, terminal: () => terminal, now: () => now });
  return {
    record,
    input,
    terminal: () => terminal,
    setTerminal: (value) => { terminal = value; },
    delivery,
    advance: (ms) => { now += ms; },
  };
}

async function tick(times = 1): Promise<void> {
  await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS * times);
}

describe('first prompt', () => {
  it('carries the task and then its context, in that order, once', () => {
    expect(firstPrompt('fix the tests', 'The suite is red.')).toBe('fix the tests\n\nThe suite is red.');
    expect(firstPrompt('fix the tests', ' '.repeat(3))).toBe('fix the tests');
    expect(firstPrompt('fix the tests')).toBe('fix the tests');
    expect(createDelivery('task', 'context').prompts).toEqual(['task\n\ncontext']);
  });
});

describe('composer emptiness', () => {
  it('reads the last composer line of each harness shape', () => {
    expect(composerEmpty(capture('output\n❯ ', 1))).toBe(true);
    expect(composerEmpty(capture('output\n❯ half typed', 1))).toBe(false);
    expect(composerEmpty(capture('╭─╮\n│ >      │\n╰─╯\n  ⏎ send', 1))).toBe(true);
    expect(composerEmpty(capture('│ > hello │', 1))).toBe(false);
    expect(composerEmpty(capture('▌ > ', 1))).toBe(true);
  });

  it('is never empty without a capture or a composer line', () => {
    expect(composerEmpty(undefined)).toBe(false);
    expect(composerEmpty(capture('plain output only', 1))).toBe(false);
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
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
    await vi.advanceTimersByTimeAsync(50);
    expect(input).toHaveBeenLastCalledWith('pty-1', '\r');
  });

  it('keeps a write in flight when a settled empty capture predates its submit', async () => {
    const { record, input, terminal, delivery, advance } = drain(['task', 'second']);
    delivery.start();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'task');

    advance(10);
    terminal()!.capture = capture('❯ ', 1010, true);
    await tick();
    expect(input).not.toHaveBeenCalledWith('pty-1', 'second');
    expect(record.delivery?.inFlight).toBe(true);
    expect(record.delivery?.prompts).toEqual(['second']);
  });

  it('writes the next prompt only after a settled empty capture taken after the submit', async () => {
    const { input, terminal, delivery, advance } = drain(['task', 'second']);
    delivery.start();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'task');

    advance(50);
    terminal()!.capture = capture('❯ ', 1050, true);
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'second');
  });

  it('keeps a write in flight when an empty capture taken after the submit is not settled', async () => {
    const { record, input, terminal, delivery, advance } = drain(['task', 'second']);
    delivery.start();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'task');

    advance(50);
    terminal()!.capture = capture('❯ ', 1050);
    await tick();
    expect(record.delivery?.inFlight).toBe(true);
    expect(record.delivery?.prompts).toEqual(['second']);
    expect(input).not.toHaveBeenCalledWith('pty-1', 'second');

    terminal()!.capture = capture('❯ ', 1050, true);
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'second');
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
    expect(input).toHaveBeenCalledWith('pty-1', 'task');

    terminal()!.capture = capture('❯ ', 2000, true);
    terminal()!.busy = true;
    await tick();
    expect(input).not.toHaveBeenCalledWith('pty-1', 'second');

    terminal()!.busy = false;
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'second');

    terminal()!.capture = capture('❯ ', 3000, true);
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'third');
  });

  it('writes nothing while the composer is occupied', async () => {
    const { input, terminal, delivery } = drain(['task']);
    terminal()!.capture = capture('❯ human text', 1000);
    delivery.start();
    await tick(3);
    expect(input).not.toHaveBeenCalled();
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
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
  });

  it('stays blocked on a usage-limit pause whose screen looks idle until the resume clears', async () => {
    const service = new RunService({ newRunId: () => 'run-1', capabilities: CAPABILITIES });
    service.launch(caller, { harness: 'claude', command: 'task' });
    const record = service.get('run-1')!;
    attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    const input = vi.fn();
    const terminal: TerminalState = {
      ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
    };
    const delivery = new Delivery(record, { pty: { input }, terminal: () => terminal, now: () => 1000 });

    expect(service.pauseForUsageLimit('run-1', '2026-01-01T01:00:00.000Z')).toHaveProperty('record');
    expect(record).toMatchObject({
      status: 'waiting_for_usage_limit', resumeAt: '2026-01-01T01:00:00.000Z',
    });
    delivery.start();
    await tick(2);
    expect(input).not.toHaveBeenCalled();

    expect(service.resumeFromUsageLimit('run-1')).toHaveProperty('record');
    expect(record.status).toBe('running');
    expect(record.resumeAt).toBeUndefined();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
    service.dispose();
  });

  it('writes nothing while an ordinary question is pending on the child tab, then delivers once cleared', async () => {
    const { input, terminal, delivery } = drain(['task']);
    terminal()!.needsInput = true;
    delivery.start();
    await tick(3);
    expect(input).not.toHaveBeenCalled();

    terminal()!.needsInput = false;
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
  });

  it('keeps a queued follow-up queued while a question panel is open', async () => {
    const { record, input, terminal, delivery } = drain(['task']);
    delivery.start();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'task');

    terminal()!.capture = capture('❯ ', 2000, true);
    await tick();
    enqueuePrompt(record, 'follow-up');
    terminal()!.needsInput = true;
    await tick(3);
    expect(input).not.toHaveBeenCalledWith('pty-1', 'follow-up');
    expect(record.delivery?.prompts).toEqual(['follow-up']);

    terminal()!.needsInput = false;
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'follow-up');
  });

  it('keeps a ready child running after its prompt until a terminal outcome', async () => {
    const { record, input, terminal, delivery } = drain(['task']);
    delivery.start();
    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'task');

    terminal()!.capture = capture('❯ ', 2000, true);
    terminal()!.busy = false;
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
    expect(record.delivery?.prompts).toEqual(['task', 'during provisioning']);

    expect(service.pauseForUsageLimit('run-1', '2026-01-01T01:00:00.000Z')).toHaveProperty('record');
    expect(service.send('run-1', caller, 'during pause')).toHaveProperty('record');
    expect(record.delivery?.prompts).toEqual(['task', 'during provisioning', 'during pause']);
    expect(service.resumeFromUsageLimit('run-1')).toHaveProperty('record');

    service.cancel('run-1');
    expect(service.send('run-1', caller, 'after settlement'))
      .toMatchObject({ refusal: { error: 'invalid_state' } });
    expect(record.delivery?.prompts).toEqual([]);
    service.dispose();
  });
});

// The delegated child reports its tab and PTY synchronously; a person closing the tab arrives as
// the harness manager's closed report, exactly as the local launch receives it.
function localLaunch(options: {
  harness?: string;
  openCodeSession?: (label: string) => OpenCodeSession | undefined;
  isRunningFor?: (ptyId: string, labels: readonly string[]) => boolean;
} = {}): {
  service: RunService;
  record: RunRecord;
  input: ReturnType<typeof vi.fn>;
  close: () => void;
  setPending: (value: boolean) => void;
} {
  const harness = options.harness ?? 'claude';
  const input = vi.fn();
  const tab = { label: 'child', harness: { name: harness, status: 'running', ptyId: 'pty-1' } };
  let background: { report: (event: unknown) => void } | undefined;
  let pending = false;
  const managers = {
    pty: { input, terminalIdFor: () => 'pty-1', isRunningFor: options.isRunningFor ?? (() => true) },
    tab: { byLabel: () => tab, isBusy: () => false, findIndex: () => 0, closeTab: vi.fn(), cwdOf: () => '/workspace' },
    questions: { pendingFor: () => pending ? { id: 'question-1' } : undefined },
    harness: {
      latestScreenText: () => capture('❯ ', 1000),
      openDelegated: (_launch: unknown, _invocation: unknown, report: { report: (event: unknown) => void }) => {
        background = report;
        report.report({ type: 'tab', label: 'child' });
        report.report({ type: 'started', label: 'child', ptyId: 'pty-1' });
      },
    },
    workspace: { cancel: vi.fn() },
  } as unknown as Managers;
  const service = new RunService({
    newRunId: () => 'run-1',
    capabilities: CAPABILITIES,
    startRun: (record, _launch, retireChild) => {
      new LocalLaunch(managers, retireChild).start(record, {
        harness,
        ...(harness === 'opencode' && { model: 'opencode-go/deepseek-v4-pro', effort: 'high' }),
        ...(options.openCodeSession !== undefined && { openCodeSession: options.openCodeSession }),
      });
    },
  });
  service.launch(caller, { harness, command: 'task' });
  return {
    service,
    record: service.get('run-1')!,
    input,
    close: () => { background!.report({ type: 'closed', label: 'child' }); },
    setPending: (value) => { pending = value; },
  };
}

describe('tab close', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('discards the queue and leaves no pending write', async () => {
    const { service, record, input, close } = localLaunch();
    await vi.advanceTimersByTimeAsync(0);
    enqueuePrompt(record, 'follow-up');
    await tick();
    await vi.advanceTimersByTimeAsync(50);
    expect(input).toHaveBeenCalledWith('pty-1', 'task');

    close();
    expect(record).toMatchObject({ status: 'cancelled', reason: 'Child tab closed.' });
    expect(record.delivery?.prompts).toEqual([]);

    input.mockClear();
    await tick(3);
    expect(input).not.toHaveBeenCalled();
    service.dispose();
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
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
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
    expect(record.delivery?.prompts).toEqual(['task']);
    service.dispose();
  });
});

type DeferredSession = {
  session: OpenCodeSession;
  allow: (variants?: readonly string[]) => void;
};

// A session whose first call stays pending until the test allows it, so delivery ordering is
// observable while the selection is in flight. A resolved variant list that excludes the
// requested effort is a refusal, the same path the real adapter takes.
function deferredSession(): DeferredSession {
  const variants = Promise.withResolvers<readonly string[] | undefined>();
  return {
    session: {
      variantsFor: () => variants.promise,
      apply: async () => true,
      measured: async () => ({ model: 'opencode-go/deepseek-v4-pro', variant: 'high' }),
    },
    allow: (supported = ['high']) => { variants.resolve(supported); },
  };
}

describe('OpenCode selection ordering', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the first OpenCode prompt only after the session selection resolves', async () => {
    const deferred = deferredSession();
    const { service, record, input } = localLaunch({
      harness: 'opencode', openCodeSession: () => deferred.session,
    });
    await vi.advanceTimersByTimeAsync(0);
    await tick(3);
    expect(input).not.toHaveBeenCalled();
    expect(record.delivery?.prompts).toEqual(['task']);

    deferred.allow();
    await vi.advanceTimersByTimeAsync(0);
    await tick();
    expect(input).toHaveBeenCalledTimes(1);
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
    service.dispose();
  });

  it('writes nothing and settles failed when the OpenCode selection is refused', async () => {
    const deferred = deferredSession();
    const { service, record, input } = localLaunch({
      harness: 'opencode', openCodeSession: () => deferred.session,
    });
    await vi.advanceTimersByTimeAsync(0);
    deferred.allow([]);
    await vi.advanceTimersByTimeAsync(0);
    await tick(3);
    expect(input).not.toHaveBeenCalled();
    expect(record).toMatchObject({
      status: 'failed',
      reason: 'Unsupported variant "high" for model "opencode-go/deepseek-v4-pro".',
    });
    service.dispose();
  });
});
