import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../../managers.js';
import { QUESTION_CANCELLED } from '../../questions.js';
import type { LaunchCapabilities } from './admission.js';
import { answerClarification, askCaller, beginClarification } from './caller-question.js';
import { CallerWrites } from './caller-writes.js';
import {
  composerEmpty,
  createDelivery,
  DELIVERY_RETRY_MS,
  Delivery,
  enqueuePrompt,
  firstPrompt,
  runNote,
} from './delivery.js';
import { RunContinuation } from './continuation.js';
import { EventDelivery } from './events.js';
import { callerTerminalGone, startContinuation } from './local-delivery.js';
import { LocalLaunch } from './local-launch.js';
import type { OpenCodeSession } from './opencode-session.js';
import { createRunRecord, type RunRecord } from './run-record.js';
import { pauseForUsageLimit, resumeFromUsageLimit } from './run-pause.js';
import { RunRegistry } from './run-registry.js';
import { RunService } from './run-service.js';
import { attachRunChild, setRunProgress, settleRun, transitionRun } from './run-settlement.js';
import { ENTER_DELAY_MS, typeIntoHarness } from '../input.js';
import type { ScreenCapture } from '../screen.js';
import { WriteBoundary } from '../write-boundary.js';

const caller = { label: 'caller', incarnation: 'caller-one' };
const NOW = '2026-01-01T00:00:00.000Z';

const CAPABILITIES: LaunchCapabilities = { isKnownModel: () => true, variantsFor: () => [] };

const RUN_NOTE = 'Janissary delegated run ID: run-1. Report progress with the janissary harness tool\'s '
  + 'progress action and hand in your final answer with its complete action, passing runId "run-1".';
const LAUNCHED_TASK = `task\n\n${RUN_NOTE}`;

// An OpenCode 2.x screen with an empty composer: the transcript's own user-message box, then the
// composer's bare input row, its agent and model row, the rule, and the status row.
const OPENCODE_BOX = [
  '   ┃  Use a subagent / task tool to research the printing press.',
  '   ┃',
  '',
  "      I've launched a subagent to research the history of the printing press.",
  '',
  '   ┃',
  '   ┃  Build · Hy4 flash Free OpenCode Go · high',
  '   ╹▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀',
  '   …/workspace/opencode-2:master  12.0K (1%)  ctrl+p commands',
].join('\n');

// An OpenCode usage-limit notice box at a deeper indent above a three-row empty composer.
const OPENCODE_NOTICE_BOX = [
  '    ┃',
  '    ┃ OpenCode Go 5 hour usage limit reached',
  '    ┃',
  '',
  '     Build · Gemini 4 Argon · 11m 52s',
  '',
  '  ┃',
  '  ┃',
  '  ┃',
  '  ┃  Build · Gemini 4 Argon OpenCode Go · high',
  '  ╹▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀',
  '  …/janis…/.janissary/workspace/opencode-2:master  349.8K (33%)',
].join('\n');

// A fresh OpenCode 2.4.1 session: the logo, then an empty composer whose input row shows a
// suggestion placeholder above the agent and model row.
const OPENCODE_FRESH_BOX = [
  '                 █▀▀█ █▀▀█ █▀▀█ █▀▀▄',
  '',
  '   ┃',
  '   ┃  Ask anything… "Fix a TODO in the codebase"',
  '   ┃',
  '   ┃  Build · Hy4 flash Free OpenCode',
  '   ╹▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀',
  '                              tab agents  ctrl+p commands',
].join('\n');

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
    if (!('receipt' in outcome)) throw new Error('Expected a receipt.');
    expect(service.send(outcome.receipt.runId, caller, 'more')).toHaveProperty('record');
    expect(service.get('run-9')?.delivery?.prompts).toEqual([`task\n\nwhy\n\n${runNote('run-9')}`, 'more']);
    service.dispose();
  });
});

describe('composer emptiness', () => {
  it('reads the last composer line of each harness shape', () => {
    expect(composerEmpty(capture('output\n❯ ', 1), 'claude')).toBe(true);
    expect(composerEmpty(capture('output\n❯ half typed', 1), 'claude')).toBe(false);
    expect(composerEmpty(capture('╭─╮\n│ >      │\n╰─╯\n  ⏎ send', 1), 'codex')).toBe(true);
    expect(composerEmpty(capture('│ > hello │', 1), 'codex')).toBe(false);
    expect(composerEmpty(capture('▌ > ', 1), 'codex')).toBe(true);
  });

  it('is never empty without a capture or a composer line', () => {
    expect(composerEmpty(undefined, 'claude')).toBe(false);
    expect(composerEmpty(capture('plain output only', 1), 'claude')).toBe(false);
    expect(composerEmpty(capture('plain output only', 1), 'opencode')).toBe(false);
  });

  it('reads an empty OpenCode bordered composer as empty', () => {
    expect(composerEmpty(capture(OPENCODE_BOX, 1), 'opencode')).toBe(true);
    expect(composerEmpty(capture(OPENCODE_NOTICE_BOX, 1), 'opencode')).toBe(true);
  });

  it('reads an OpenCode composer holding text as not empty', () => {
    const typed = OPENCODE_BOX.replace('   ┃\n   ┃  Build', '   ┃  hello\n   ┃  Build');
    expect(composerEmpty(capture(typed, 1), 'opencode')).toBe(false);
  });

  it('reads a fresh OpenCode composer showing only its suggestion placeholder as empty', () => {
    expect(composerEmpty(capture(OPENCODE_FRESH_BOX, 1), 'opencode')).toBe(true);
  });

  it('reads text typed beside or instead of the placeholder as not empty', () => {
    const typed = OPENCODE_FRESH_BOX.replace('Ask anything… "Fix a TODO in the codebase"', 'Ask anything about this');
    const extra = OPENCODE_FRESH_BOX.replace('   ┃\n   ┃  Build', '   ┃  hello\n   ┃  Build');
    expect(composerEmpty(capture(typed, 1), 'opencode')).toBe(false);
    expect(composerEmpty(capture(extra, 1), 'opencode')).toBe(false);
  });

  it('reads an OpenCode rule without its agent row or input rows as not empty', () => {
    const noAgentRow = ['   ┃', '', '   ╹▀▀▀▀▀▀▀▀'].join('\n');
    const noInputRows = ['', '   ┃  Build · Hy4 flash Free OpenCode Go · high', '   ╹▀▀▀▀▀▀▀▀'].join('\n');
    expect(composerEmpty(capture(noAgentRow, 1), 'opencode')).toBe(false);
    expect(composerEmpty(capture(noInputRows, 1), 'opencode')).toBe(false);
  });

  it('falls back to the marker for an older OpenCode frame and keeps other harnesses on the marker', () => {
    expect(composerEmpty(capture(' > \n\n tab agents  ctrl+p commands', 1), 'opencode')).toBe(true);
    expect(composerEmpty(capture(OPENCODE_BOX, 1), 'claude')).toBe(false);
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

  it('writes the first prompt into an OpenCode terminal showing its empty bordered composer', async () => {
    const { record, input, setTerminal, delivery } = drain(['task']);
    setTerminal({
      ptyId: 'pty-1', harnessName: 'opencode', busy: false, needsInput: false, capture: capture(OPENCODE_BOX, 1000),
    });
    delivery.start();
    await tick();
    expect(record.delivery?.gate?.composerEmpty).toBe(true);
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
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

  it('does not mark a queued prompt landed before the boundary writes it', async () => {
    const record = runningRecord(['task']);
    const input = vi.fn();
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    let now = 1000;
    const terminal: TerminalState = {
      ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
    };
    const delivery = new Delivery(record, { pty: { input, boundary }, terminal: () => terminal, now: () => now });
    delivery.start();

    // Another automated write takes the boundary just before the next delivery tick.
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS - 10);
    typeIntoHarness({ input, boundary }, 'pty-1', 'claude', 'holder');

    now = 1100;
    terminal.capture = capture('❯ ', 1100, true);
    await vi.advanceTimersByTimeAsync(10);

    expect(input).toHaveBeenCalledWith('pty-1', 'holder');
    expect(record.delivery?.inFlight).toBe(true);
    expect(record.delivery?.writtenAt).toBeUndefined();

    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(record.delivery?.writtenAt).toBe(1100);
  });

  it('writes the next prompt after a queued delivery write is dropped by a PTY replacement', async () => {
    const record = runningRecord(['task', 'second']);
    const input = vi.fn();
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    let now = 1000;
    const terminal: TerminalState = {
      ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
    };
    const delivery = new Delivery(record, { pty: { input, boundary }, terminal: () => terminal, now: () => now });
    const writes = (): unknown[] => input.mock.calls.map((call) => call[1]);
    delivery.start();

    // Another automated write takes the boundary just before the next delivery tick.
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS - 10);
    typeIntoHarness({ input, boundary }, 'pty-1', 'claude', 'holder');
    await vi.advanceTimersByTimeAsync(10);
    expect(writes()).toEqual(['holder']);
    expect(record.delivery?.inFlight).toBe(true);

    // The replacement drops the queued delivery write, so the loop is free to take the next prompt.
    boundary.invalidate('pty-1');
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(writes()).toEqual(['holder']);
    expect(record.delivery?.inFlight).toBe(false);
    expect(record.delivery?.prompts).toEqual(['second']);

    now = 1200;
    terminal.capture = capture('❯ ', 1200, true);
    await tick();
    expect(writes()).toEqual(['holder', 'second', '\r']);
  });

  it('drops a failed write and keeps draining the prompt queue', async () => {
    const record = runningRecord(['task', 'second', 'third']);
    const input = vi.fn((_id: string, data: string) => {
      if (data === 'task' || data === '\r') throw new Error('write failed');
    });
    const terminal: TerminalState = {
      ptyId: 'pty-1', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
    };
    const delivery = new Delivery(record, { pty: { input }, terminal: () => terminal, now: () => 1000 });
    delivery.start();

    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
    expect(record.delivery?.inFlight).toBe(false);

    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'second');
    expect(record.delivery?.inFlight).toBe(true);

    // The delayed submit fails; the failed write is dropped rather than wedging the loop.
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(record.delivery?.inFlight).toBe(false);

    await tick();
    expect(input).toHaveBeenCalledWith('pty-1', 'third');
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
    expect(input).toHaveBeenCalledWith('pty-1', LAUNCHED_TASK);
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
    expect(input).toHaveBeenCalledWith('pty-1', 'task');
    expect(record.status).toBe('running');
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

  function continuation(options: { harness?: string; parked?: boolean; entry?: number } = {}) {
    const record = runningRecord();
    const scheduled: number[] = [];
    let cancelled = 0;
    let settled: (() => void) | undefined;
    let parked = options.parked ?? false;
    let entry = options.entry;
    let now = PINNED;
    const machine = new RunContinuation({
      record,
      harnessName: options.harness ?? 'claude',
      now: () => now,
      parked: () => parked,
      pending: () => (entry === undefined ? undefined : { nextRun: entry }),
      schedule: (resumeAt, onSettled) => { scheduled.push(resumeAt); settled = onSettled; },
      cancel: () => { cancelled++; settled?.(); },
    });
    return {
      record, machine, scheduled,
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

  it('schedules exactly one fallback for a stopped Claude limit with a reset and an empty composer', () => {
    const { record, machine, scheduled } = continuation();
    machine.observe(capture(STOP, 1));
    machine.observe(capture(STOP, 2));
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

  it('stays blocked and schedules nothing without a trusted reset or a safe resume action', () => {
    for (const text of [STOP_NO_RESET, STOP_OCCUPIED]) {
      const { record, machine, scheduled } = continuation();
      machine.observe(capture(text, 1));
      expect(record.status).toBe('waiting_for_usage_limit');
      expect(scheduled).toEqual([]);
    }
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
      latestScreenText: () => capture(harness === 'opencode' ? OPENCODE_BOX : '❯ ', 1000),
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
    expect(input).toHaveBeenCalledWith('pty-1', LAUNCHED_TASK);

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
    expect(input).toHaveBeenCalledWith('pty-1', LAUNCHED_TASK);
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
    expect(record.delivery?.prompts).toEqual([LAUNCHED_TASK]);

    deferred.allow();
    await vi.advanceTimersByTimeAsync(0);
    await tick();
    expect(input).toHaveBeenCalledTimes(1);
    expect(input).toHaveBeenCalledWith('pty-1', LAUNCHED_TASK);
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

type EventDrain = {
  record: RunRecord;
  input: ReturnType<typeof vi.fn>;
  caller: TerminalState;
  delivery: EventDelivery;
  advance: (ms: number) => void;
};

// A real EventDelivery over a fake caller terminal: the composer, busy state, and capture are
// mutable and the clock advances on demand, so a capture can be placed after the write it proves.
function eventDrain(options: { gone?: () => boolean } = {}): EventDrain {
  const record = runningRecord();
  const input = vi.fn();
  let now = 1000;
  const caller: TerminalState = {
    ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
  };
  const delivery = new EventDelivery(record, {
    pty: { input },
    terminal: () => caller,
    now: () => now,
    ...(options.gone !== undefined && { gone: options.gone }),
  });
  return { record, input, caller, delivery, advance: (ms) => { now += ms; } };
}

// Only the prompt writes, without the delayed Enter each one also sends.
function writtenPrompts(input: ReturnType<typeof vi.fn>): string[] {
  return input.mock.calls.map((call) => call[1] as string).filter((data) => data !== '\r');
}

// A caller tab whose incarnation matches the launched caller, plus the child tab the local launch
// opens, so the local event adapter resolves a live terminal for the caller.
function callerManagers(
  input: ReturnType<typeof vi.fn>,
  captureOf: () => ScreenCapture | undefined,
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

  it('delivers started, blocked, resumed, and terminal events in that order', async () => {
    const { record, input, caller, delivery, advance } = eventDrain();
    delivery.start();

    await tick();
    advance(100);
    caller.capture = capture('❯ ', 1100, true);
    transitionRun(record, { status: 'waiting_for_input', now: NOW });
    await tick();
    advance(100);
    caller.capture = capture('❯ ', 1200, true);
    transitionRun(record, { status: 'running', now: NOW });
    await tick();
    advance(100);
    caller.capture = capture('❯ ', 1300, true);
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
    const { record, caller, delivery, advance } = eventDrain();
    delivery.start();
    await tick();
    setRunProgress(record, 'first update', NOW);
    expect(record.events.progressIndex).toBe(0);

    advance(100);
    caller.capture = capture('❯ ', 1100, true);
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
    const { record, input, caller, delivery, advance } = eventDrain();
    delivery.start();
    await tick();
    advance(100);
    caller.capture = capture('❯ ', 1100, true);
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
    caller.capture = capture('❯ ', 2000, true);
    await tick();
    const written = writtenPrompts(input).filter((prompt) => prompt.includes('"event":"progress"'));
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('second update');
  });

  it('delivers the terminal event once with the answer and run link', async () => {
    const { record, input, caller, delivery, advance } = eventDrain();
    delivery.start();
    settleRun(record, {
      status: 'completed',
      answer: 'the final answer',
      now: NOW,
      from: { label: 'child', processId: 'pty-1' },
    });
    expect(settleRun(record, { status: 'failed', now: NOW })).toBe(false);

    await tick();
    advance(100);
    caller.capture = capture('❯ ', 1100, true);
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
    let now = 1000;
    const callerTerminal: TerminalState = {
      ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
    };
    const delivery = new EventDelivery(record, {
      pty: { input }, terminal: () => callerTerminal, now: () => now,
    });
    delivery.start();
    await tick();
    now = 1100;
    callerTerminal.capture = capture('❯ ', 1100, true);
    await tick();

    const terminal = writtenPrompts(input).find((prompt) => prompt.includes('"event":"terminal"'));
    expect(terminal).toContain('"runId":"run-1"');
    expect(terminal).toContain('"answer":"done"');
    expect(terminal).toContain('harness://runs/run-1');
  });

  it('holds every event while the caller composer is occupied', async () => {
    const { input, caller, delivery } = eventDrain();
    caller.capture = capture('❯ half typed', 1000);
    delivery.start();
    await tick(3);
    expect(input).not.toHaveBeenCalledWith('caller-pty', expect.stringContaining('"event":"started"'));

    caller.capture = capture('❯ ', 2000, true);
    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', expect.stringContaining('"event":"started"'));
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

  it('starts the caller drain with the local launch and reports the terminal event', async () => {
    const input = vi.fn();
    const callerCapture = capture('❯ ', Date.now() + 60_000, true);
    const managers = callerManagers(input, () => callerCapture);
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

  it('drops queued events when the caller session is discarded', async () => {
    const service = new RunService({ newRunId: () => 'run-1', capabilities: CAPABILITIES });
    service.launch(caller, { harness: 'claude', command: 'task' });
    const record = service.get('run-1')!;
    attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    const input = vi.fn();
    const callerTerminal: TerminalState = {
      ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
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
    const managers = callerManagers(vi.fn(), () => capture('❯ ', 1000));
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
      ptyId: 'caller-pty', harnessName: 'claude', busy: false, needsInput: false, capture: capture('❯ ', 1000),
    };
  }

  function startedService(writes: CallerWrites): { service: RunService; record: RunRecord } {
    const service = new RunService({ newRunId: () => 'run-1', capabilities: CAPABILITIES, callerWrites: writes });
    service.launch(caller, { harness: 'claude', command: 'task' });
    const record = service.get('run-1')!;
    attachRunChild(record, { label: 'child', processId: 'pty-1', incarnation: 'child-one' }, NOW);
    transitionRun(record, { status: 'running', now: NOW });
    return { service, record };
  }

  it('writes two runs of one caller as two distinct paste-and-Enter writes', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    let now = 1000;
    const terminal = callerTerminalState();
    const first = new EventDelivery(callerRun('run-a'), {
      pty: { input }, terminal: () => terminal, now: () => now, writes,
    });
    const second = new EventDelivery(callerRun('run-b'), {
      pty: { input }, terminal: () => terminal, now: () => now, writes,
    });
    first.start();
    second.start();
    await tick();

    // One paste only: the second run sees the same pre-write empty composer but must wait.
    expect(writtenPrompts(input)).toHaveLength(1);
    expect(writtenPrompts(input)[0]).toContain('"runId":"run-a"');
    await vi.advanceTimersByTimeAsync(50);
    expect(input.mock.calls.map((call) => call[1])).toEqual([
      expect.stringContaining('"runId":"run-a"'),
      '\r',
    ]);

    now += 100;
    terminal.capture = capture('❯ ', 1100, true);
    await tick();
    expect(writtenPrompts(input)).toHaveLength(2);
    expect(writtenPrompts(input)[1]).toContain('"runId":"run-b"');
  });

  it("keeps a progress entry replaceable behind a second run's write in flight", async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    let now = 1000;
    const terminal = callerTerminalState();
    const record = callerRun('run-progress');
    const delivery = new EventDelivery(record, {
      pty: { input }, terminal: () => terminal, now: () => now, writes,
    });
    delivery.start();
    await tick();
    now += 100;
    terminal.capture = capture('❯ ', 1100, true);
    await tick();
    expect(record.events.entries).toEqual([]);

    const busy = new EventDelivery(callerRun('run-busy'), {
      pty: { input }, terminal: () => terminal, now: () => now, writes,
    });
    busy.start();
    await tick();
    expect(writtenPrompts(input)).toHaveLength(2);

    terminal.capture = capture('❯ ', 1100);
    setRunProgress(record, 'first update', NOW);
    await tick();
    setRunProgress(record, 'second update', NOW);

    const progress = record.events.entries.filter((entry) => entry.event === 'progress');
    expect(progress).toHaveLength(1);
    expect(progress[0]!.prompt).toContain('second update');
    expect(progress[0]!.prompt).not.toContain('first update');

    terminal.capture = capture('❯ ', 2000, true);
    await tick(3);
    const written = writtenPrompts(input).filter((prompt) => prompt.includes('"event":"progress"'));
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('second update');
  });

  it('keeps one progress entry while the caller write queue is paused', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    let now = 1000;
    const terminal = callerTerminalState();
    const record = callerRun('run-progress');
    const delivery = new EventDelivery(record, {
      pty: { input }, terminal: () => terminal, now: () => now, writes,
    });
    delivery.start();
    await tick();
    now += 100;
    terminal.capture = capture('❯ ', 1100, true);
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
    let now = 1000;
    const terminal = callerTerminalState();
    const { service, record } = startedService(writes);
    const events = new EventDelivery(record, {
      pty: { input }, terminal: () => terminal, now: () => now, writes,
    });
    events.start();
    await tick();
    expect(writtenPrompts(input)).toHaveLength(1);

    const managers = callerManagers(input, () => terminal.capture);
    const controller = new AbortController();
    const asked = askCaller(
      managers,
      service,
      { label: 'child', incarnation: 'child-one' },
      { tab: 'child', kind: 'ask', question: 'Which port?' },
      controller.signal,
    );
    await flush();
    // The question waits behind the event write even though the composer still looks empty.
    expect(writtenPrompts(input)).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(50);
    now += 100;
    terminal.capture = capture('❯ ', 1100, true);
    await tick();
    const texts = input.mock.calls.map((call) => call[1] as string);
    expect(texts.indexOf('\r')).toBeLessThan(texts.findIndex((text) => text.includes('Delegated question')));
    expect(writtenPrompts(input).some((prompt) => prompt.includes('Delegated question'))).toBe(true);

    const questionId = record.pendingClarification!.questionId;
    expect(service.answer('run-1', caller, questionId, '3000')).toHaveProperty('record');
    await expect(asked).resolves.toEqual({ answer: '3000' });
    service.dispose();
  });

  it('holds a caller question while the caller composer is occupied', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const terminal = callerTerminalState();
    terminal.capture = capture('❯ half typed', 1000);
    const { service } = startedService(writes);
    const managers = callerManagers(input, () => terminal.capture);
    const controller = new AbortController();
    const asked = askCaller(
      managers,
      service,
      { label: 'child', incarnation: 'child-one' },
      { tab: 'child', kind: 'ask', question: 'Which port?' },
      controller.signal,
    );
    await flush();
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS * 2);
    expect(input).not.toHaveBeenCalled();

    terminal.capture = capture('❯ ', 3000, true);
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS);
    expect(input).toHaveBeenCalledWith('caller-pty', expect.stringContaining('Delegated question'));

    controller.abort();
    await expect(asked).resolves.toEqual({ answer: QUESTION_CANCELLED });
    service.dispose();
  });

  it('discards a queue with its caller incarnation and starts fresh for a reused label', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    const terminal = callerTerminalState();
    terminal.capture = capture('❯ half typed', 1000);
    const enqueue = (who: { label: string; incarnation: string }): void => {
      writes.for(who, { pty: { input }, terminal: () => terminal }).enqueue('prompt');
    };

    enqueue(caller);
    writes.discard(caller);
    terminal.capture = capture('❯ ', 2000, true);
    await tick(2);
    expect(input).not.toHaveBeenCalled();

    enqueue({ label: caller.label, incarnation: 'caller-two' });
    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', 'prompt');
  });

  it('starts the next prompt after a waiting caller write is dropped by a PTY replacement', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    let now = 1000;
    const terminal = callerTerminalState();
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const queue = writes.for(caller, { pty: { input, boundary }, terminal: () => terminal, now: () => now });

    typeIntoHarness({ input, boundary }, 'caller-pty', 'claude', 'holder');
    queue.enqueue('first');
    queue.enqueue('second');
    expect(input).toHaveBeenCalledWith('caller-pty', 'holder');
    expect(input).not.toHaveBeenCalledWith('caller-pty', 'first');

    boundary.invalidate('caller-pty');
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    now += 100;
    terminal.capture = capture('❯ ', 1100, true);
    await tick();

    expect(input.mock.calls.map((call) => call[1])).toEqual(['holder', 'second', '\r']);
  });

  it('stops the queue and drops its write when the caller terminal is gone for good', async () => {
    const writes = new CallerWrites();
    const input = vi.fn();
    let gone = false;
    const terminal = callerTerminalState();
    writes.for(caller, {
      pty: { input }, terminal: () => terminal, gone: () => gone,
    }).enqueue('prompt');
    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', 'prompt');
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    gone = true;
    await tick();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('drops a failed caller write and starts the next prompt', async () => {
    const writes = new CallerWrites();
    const input = vi.fn((_id: string, data: string) => {
      if (data === 'first' || data === '\r') throw new Error('write failed');
    });
    const terminal = callerTerminalState();
    const queue = writes.for(caller, { pty: { input }, terminal: () => terminal, now: () => 1000 });
    queue.enqueue('first');
    queue.enqueue('second');
    expect(input).toHaveBeenCalledWith('caller-pty', 'first');

    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', 'second');

    // The delayed submit fails; the failed write is dropped and a later prompt still starts.
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    queue.enqueue('third');
    await tick();
    expect(input).toHaveBeenCalledWith('caller-pty', 'third');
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
    expect(written(input)).toEqual(['task']);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual(['task', '\r', 'hel', 'lo']);
  });

  it('does not interleave two automated writes; the second waits for the first', () => {
    const { pty, input } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'first');
    typeIntoHarness(pty, 'pty-1', 'claude', 'second');
    expect(written(input)).toEqual(['first']);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual(['first', '\r', 'second']);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual(['first', '\r', 'second', '\r']);
  });

  it('drops the held buffer when the PTY closes during the paste', () => {
    const { pty, input, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'task');
    boundary.hold('pty-1', 'typed');
    boundary.invalidate('pty-1');
    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual(['task']);
  });

  it('drops the held buffer when the PTY is replaced, and the replay never reaches the replacement', () => {
    const { pty, input, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'task');
    boundary.hold('pty-1', 'typed');
    boundary.invalidate('pty-1');
    typeIntoHarness(pty, 'pty-1', 'claude', 'replacement');

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual(['task', 'replacement']);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual(['task', 'replacement', '\r']);
  });

  it('drops the waiting write when the PTY is replaced while another write waits', () => {
    const { pty, input, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'first');
    typeIntoHarness(pty, 'pty-1', 'claude', 'stale');
    boundary.invalidate('pty-1');
    typeIntoHarness(pty, 'pty-1', 'claude', 'replacement');

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual(['first', 'replacement']);

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(written(input)).toEqual(['first', 'replacement', '\r']);
  });

  it('writes input straight through after the boundary is released', () => {
    const { pty, boundary } = boundaryPty();
    typeIntoHarness(pty, 'pty-1', 'claude', 'task');
    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(boundary.hold('pty-1', 'later')).toBe(false);
  });
});
