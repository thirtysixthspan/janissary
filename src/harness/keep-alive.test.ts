import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { messageBus } from '../bus.js';
import { advanceKeepAliveDraft, type KeepAliveDraftState } from './keep-alive-keys.js';
import {
  createKeepAlive, KEEP_ALIVE_PROMPT, type KeepAliveCaptureFacts, type KeepAliveHandle,
} from './keep-alive.js';
import type { KeepAliveState } from './keep-alive-setting.js';
import type { WriteBoundary, WriteLease } from './write-boundary.js';

const NO_FACTS: KeepAliveCaptureFacts = { gate: false, parked: false, usageLimit: false };
const GATE: KeepAliveCaptureFacts = { gate: true, parked: false, usageLimit: false };
const USAGE: KeepAliveCaptureFacts = { gate: false, parked: false, usageLimit: true };
const PARKED: KeepAliveCaptureFacts = { gate: false, parked: true, usageLimit: false };

type Controls = {
  refusePrompt: boolean;
  refuseEnter: boolean;
  throwPrompt: boolean;
  question: boolean;
};

class FakeBoundary {
  heldBy: 'holder' | 'waiter' | undefined;
  dropped = false;
  queueWrites = false;
  private queuedStart: ((lease: WriteLease) => void) | undefined;

  hasWriter(): boolean { return this.heldBy !== undefined; }

  owns(): boolean { return true; }

  acquire(
    id: string,
    start: (lease: WriteLease) => void,
    dropped?: () => void,
  ): void {
    if (this.dropped) {
      dropped?.();
      return;
    }
    if (this.queueWrites) {
      this.queuedStart = start;
      return;
    }
    start({ ptyId: id, generation: 0, release: () => {} });
  }

  releaseQueued(id: string): void {
    const start = this.queuedStart;
    this.queuedStart = undefined;
    start?.({ ptyId: id, generation: 0, release: () => {} });
  }
}

function draftState(partial: Partial<KeepAliveDraftState> = {}): KeepAliveDraftState {
  return { hasDraft: false, inPaste: false, pendingEscape: '', ...partial };
}

describe('advanceKeepAliveDraft', () => {
  it('drafts typed text and releases it on Enter, reporting the content before that Enter', () => {
    const typed = advanceKeepAliveDraft(draftState(), 'hello', false);
    expect(typed.state.hasDraft).toBe(true);
    expect(typed.enterOccurred).toBe(false);
    const entered = advanceKeepAliveDraft(typed.state, '\r', false);
    expect(entered.enterOccurred).toBe(true);
    expect(entered.contentBeforeEnter).toBe(true);
    expect(entered.state.hasDraft).toBe(false);
  });

  it('reports no content before a bare Enter', () => {
    const entered = advanceKeepAliveDraft(draftState(), '\r', false);
    expect(entered.enterOccurred).toBe(true);
    expect(entered.contentBeforeEnter).toBe(false);
    expect(entered.state.hasDraft).toBe(false);
  });

  it('holds a paste containing line breaks and does not release it on an Enter inside the paste', () => {
    const opened = advanceKeepAliveDraft(draftState(), '\u{1B}[200~a\nb\r', false);
    expect(opened.state.inPaste).toBe(true);
    expect(opened.state.hasDraft).toBe(true);
    expect(opened.enterOccurred).toBe(false);
    const closed = advanceKeepAliveDraft(opened.state, '\u{1B}[201~', false);
    expect(closed.state.inPaste).toBe(false);
    expect(closed.state.hasDraft).toBe(true);
    const entered = advanceKeepAliveDraft(closed.state, '\r', false);
    expect(entered.enterOccurred).toBe(true);
    expect(entered.state.hasDraft).toBe(false);
  });

  it('recognizes paste markers split across chunks', () => {
    const first = advanceKeepAliveDraft(draftState(), '\u{1B}[20', false);
    expect(first.state.pendingEscape).toBe('\u{1B}[20');
    const second = advanceKeepAliveDraft(first.state, '0~x', false);
    expect(second.state.inPaste).toBe(true);
    expect(second.state.hasDraft).toBe(true);
    const third = advanceKeepAliveDraft(second.state, '\u{1B}[201', false);
    expect(third.state.inPaste).toBe(true);
    const fourth = advanceKeepAliveDraft(third.state, '~', false);
    expect(fourth.state.inPaste).toBe(false);
    expect(fourth.state.hasDraft).toBe(true);
    expect(fourth.enterOccurred).toBe(false);
  });

  it('does not draft for an empty paste or a stray paste-end marker', () => {
    const empty = advanceKeepAliveDraft(draftState(), '\u{1B}[200~\u{1B}[201~', false);
    expect(empty.state.hasDraft).toBe(false);
    const stray = advanceKeepAliveDraft(draftState({ hasDraft: true }), '\u{1B}[201~', false);
    expect(stray.state.hasDraft).toBe(true);
    expect(stray.enterOccurred).toBe(false);
  });

  it('still drafts typed-then-deleted text, while backspace alone drafts nothing', () => {
    const typed = advanceKeepAliveDraft(draftState(), 'a\u{7F}\b', false);
    expect(typed.state.hasDraft).toBe(true);
    const alone = advanceKeepAliveDraft(draftState(), '\u{7F}\b', false);
    expect(alone.state.hasDraft).toBe(false);
  });

  it('treats tab as typed content and other control bytes as nothing', () => {
    expect(advanceKeepAliveDraft(draftState(), '\t', false).state.hasDraft).toBe(true);
    expect(advanceKeepAliveDraft(draftState(), '\u{1}\u{3}\u{4}', false).state.hasDraft).toBe(false);
  });

  it('changes nothing for complete escape sequences, including one split across chunks', () => {
    for (const sequence of ['\u{1B}[A', '\u{1B}OA', '\u{1B}[I', '\u{1B}[O', '\u{1B}[<0;10;5M']) {
      expect(advanceKeepAliveDraft(draftState(), sequence, false).state.hasDraft).toBe(false);
    }
    const first = advanceKeepAliveDraft(draftState(), '\u{1B}[', false);
    expect(first.state.pendingEscape).toBe('\u{1B}[');
    expect(first.state.hasDraft).toBe(false);
    const second = advanceKeepAliveDraft(first.state, 'A', false);
    expect(second.state.hasDraft).toBe(false);
    expect(second.state.pendingEscape).toBe('');
  });

  it('changes nothing for DCS, SOS, PM, and APC string escapes terminated by BEL or ESC-backslash', () => {
    for (const intro of ['P', 'X', '^', '_']) {
      for (const terminator of ['\u{7}', '\u{1B}\\']) {
        const result = advanceKeepAliveDraft(
          draftState(), `\u{1B}${intro}payload\rquery${terminator}`, false,
        );
        expect(result.state.hasDraft).toBe(false);
        expect(result.enterOccurred).toBe(false);
        expect(result.contentBeforeEnter).toBe(false);
        expect(result.state.pendingEscape).toBe('');
      }
    }
  });

  it('carries an unterminated string escape across chunks until its terminator', () => {
    const first = advanceKeepAliveDraft(draftState(), '\u{1B}^partial', false);
    expect(first.state.pendingEscape).toBe('\u{1B}^partial');
    expect(first.state.hasDraft).toBe(false);
    const belCompleted = advanceKeepAliveDraft(first.state, ' rest\u{7}', false);
    expect(belCompleted.state.pendingEscape).toBe('');
    expect(belCompleted.state.hasDraft).toBe(false);
    const reopened = advanceKeepAliveDraft(draftState(), '\u{1B}_partial\u{1B}', false);
    expect(reopened.state.pendingEscape).toBe('\u{1B}_partial\u{1B}');
    expect(reopened.state.hasDraft).toBe(false);
    const continued = advanceKeepAliveDraft(reopened.state, String.raw`\x`, false);
    expect(continued.state.pendingEscape).toBe('');
    expect(continued.state.hasDraft).toBe(true);
  });

  it('ends a string escape at an interior escape that a following CSI then parses on its own', () => {
    const aborted = advanceKeepAliveDraft(draftState(), '\u{1B}Ppayload\u{1B}[A', false);
    expect(aborted.state.hasDraft).toBe(false);
    expect(aborted.state.pendingEscape).toBe('');
    const continued = advanceKeepAliveDraft(aborted.state, 'x', false);
    expect(continued.state.hasDraft).toBe(true);
  });

  it('keeps a lone trailing escape pending and consumes a plain character after an escape', () => {
    const lone = advanceKeepAliveDraft(draftState(), '\u{1B}', false);
    expect(lone.state.pendingEscape).toBe('\u{1B}');
    expect(lone.state.hasDraft).toBe(false);
    const consumed = advanceKeepAliveDraft(lone.state, 'x', false);
    expect(consumed.state.hasDraft).toBe(false);
    expect(consumed.state.pendingEscape).toBe('');
  });

  it('counts a same-chunk carriage-return/line-feed pair as one Enter and ends the draft', () => {
    const entered = advanceKeepAliveDraft(draftState({ hasDraft: true }), '\r\n', false);
    expect(entered.enterOccurred).toBe(true);
    expect(entered.contentBeforeEnter).toBe(true);
    expect(entered.state.hasDraft).toBe(false);
  });

  it('drafts typed text and releases it on a bare line-feed, reporting the content before that line-feed', () => {
    const typed = advanceKeepAliveDraft(draftState(), 'hello', false);
    expect(typed.state.hasDraft).toBe(true);
    expect(typed.enterOccurred).toBe(false);
    const entered = advanceKeepAliveDraft(typed.state, '\n', false);
    expect(entered.enterOccurred).toBe(true);
    expect(entered.contentBeforeEnter).toBe(true);
    expect(entered.state.hasDraft).toBe(false);
  });

  it('reports no content before a bare line-feed', () => {
    const entered = advanceKeepAliveDraft(draftState(), '\n', false);
    expect(entered.enterOccurred).toBe(true);
    expect(entered.contentBeforeEnter).toBe(false);
    expect(entered.state.hasDraft).toBe(false);
  });

  it('returns the whole state unchanged at a permission prompt, with no Enter reported', () => {
    const before = draftState({ hasDraft: true, inPaste: true, pendingEscape: '\u{1B}[' });
    const result = advanceKeepAliveDraft(before, 'x\r\u{1B}[A', true);
    expect(result.state).toEqual(before);
    expect(result.enterOccurred).toBe(false);
    expect(result.contentBeforeEnter).toBe(false);
  });

  it('does not mutate the previous draft state', () => {
    const before = draftState({ hasDraft: true });
    advanceKeepAliveDraft(before, '\r', false);
    expect(before).toEqual({ hasDraft: true, inPaste: false, pendingEscape: '' });
  });
});

describe('createKeepAlive', () => {
  let handles: KeepAliveHandle[];

  beforeEach(() => {
    vi.useFakeTimers();
    messageBus.clear();
    handles = [];
  });

  afterEach(() => {
    for (const handle of handles) handle.dispose();
    handles = [];
    messageBus.clear();
    vi.useRealTimers();
  });

  function make(options: {
    harnessName?: string;
    minutes?: number;
    limitMinutes?: number;
    boundary?: FakeBoundary;
  } = {}) {
    const states: KeepAliveState[] = [];
    const controls: Controls = {
      refusePrompt: false, refuseEnter: false, throwPrompt: false, question: false,
    };
    const input = vi.fn((id: string, data: string) => {
      if (controls.throwPrompt && data.includes(KEEP_ALIVE_PROMPT)) throw new Error('paste failed');
      if (controls.refusePrompt && data.includes(KEEP_ALIVE_PROMPT)) return false;
      if (controls.refuseEnter && data === '\r') return false;
      void id;
    });
    const pty = options.boundary === undefined
      ? { input }
      : { input, boundary: options.boundary as unknown as WriteBoundary };
    const handle = createKeepAlive({
      setting: {
        minutes: options.minutes ?? 1,
        ...(options.limitMinutes !== undefined && { limitMinutes: options.limitMinutes }),
      },
      harnessName: options.harnessName ?? 'claude',
      ptyId: 'p1',
      pty,
      hasQuestion: () => controls.question,
      onState: (state) => { states.push(state); },
    });
    handles.push(handle);
    return { handle, states, controls, input };
  }

  function emitHuman(data: string, id = 'p1'): void {
    messageBus.emit('pty', { type: 'human-input', id, data });
  }

  function emitSubmitted(id = 'p1'): void {
    messageBus.emit('pty', { type: 'prompt-submitted', id });
  }

  function promptCalls(input: { mock: { calls: unknown[][] } }): unknown[][] {
    return input.mock.calls.filter((call) => String(call[1]).includes(KEEP_ALIVE_PROMPT));
  }

  function activate(handle: KeepAliveHandle): void {
    emitHuman('x\r');
    handle.onCommittedBusy(false);
  }

  function advance(ms: number): void {
    vi.advanceTimersByTime(ms);
  }

  it('exports the exact prompt and reports waiting once on construction', () => {
    expect(KEEP_ALIVE_PROMPT).toBe('Keep-alive ping. Do no work and use no tools. Reply with exactly: OK');
    const { handle, states } = make();
    expect(states).toEqual(['waiting']);
    expect(handle.state()).toBe('waiting');
  });

  it('sends the plain prompt at the due tick, not one second before, followed by the delayed Enter', () => {
    const { handle, input } = make();
    activate(handle);
    advance(59_000);
    expect(promptCalls(input)).toHaveLength(0);
    advance(1000);
    expect(input).toHaveBeenCalledWith('p1', KEEP_ALIVE_PROMPT);
    expect(promptCalls(input)).toHaveLength(1);
    advance(50);
    expect(input).toHaveBeenCalledWith('p1', '\r');
  });

  it('sends the prompt paste-framed for codex', () => {
    const { handle, input } = make({ harnessName: 'codex' });
    activate(handle);
    advance(60_000);
    expect(input).toHaveBeenCalledWith('p1', `\u{1B}[200~${KEEP_ALIVE_PROMPT}\u{1B}[201~`);
    advance(50);
    expect(input).toHaveBeenCalledWith('p1', '\r');
  });

  it('restarts the countdown when a real turn ends before the due tick', () => {
    const { handle, input } = make();
    activate(handle);
    advance(30_000);
    handle.onCommittedBusy(true);
    handle.onCommittedBusy(false);
    advance(30_000);
    expect(promptCalls(input)).toHaveLength(0);
    advance(30_000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('sends nothing through several intervals after startup with no turn end', () => {
    const { handle, input, states } = make();
    advance(300_000);
    expect(promptCalls(input)).toHaveLength(0);
    expect(states).toEqual(['waiting']);
    expect(handle.state()).toBe('waiting');
  });

  it('stays in waiting when the startup stretch ends with no counted submission', () => {
    const { handle, input, states } = make();
    handle.onCommittedBusy(false);
    advance(180_000);
    expect(promptCalls(input)).toHaveLength(0);
    expect(states).toEqual(['waiting']);
  });

  it('does not count a bare Enter before the ready latch, but counts typed text plus Enter before it', () => {
    const bare = make();
    emitHuman('\r');
    bare.handle.onCommittedBusy(false);
    expect(bare.states).toEqual(['waiting']);
    const typed = make();
    emitHuman('x\r');
    typed.handle.onCommittedBusy(false);
    expect(typed.states).toEqual(['waiting', 'active']);
  });

  it('counts a bare Enter after the ready latch is set by a not-busy feed', () => {
    const { handle, states } = make();
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting']);
    emitHuman('\r');
    handle.onCommittedBusy(true);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active']);
  });

  it('does not start on a parked fact alone, and a parked fact sets the ready latch for a bare Enter', () => {
    const parkedOnly = make();
    parkedOnly.handle.onCapture(PARKED);
    expect(parkedOnly.states).toEqual(['waiting']);
    emitHuman('\r');
    parkedOnly.handle.onCommittedBusy(false);
    expect(parkedOnly.states).toEqual(['waiting', 'active']);
  });

  it('a gate fact sets the ready latch for a bare Enter once the gate clears', () => {
    const { handle, states } = make();
    handle.onCapture(GATE);
    expect(states).toEqual(['waiting']);
    handle.onCapture(NO_FACTS);
    emitHuman('\r');
    expect(states).toEqual(['waiting']);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active']);
  });

  it('a usage-limit fact sets the ready latch for a bare Enter once the limit clears', () => {
    const { handle, states } = make();
    handle.onCapture(USAGE);
    expect(states).toEqual(['waiting']);
    handle.onCapture(NO_FACTS);
    emitHuman('\r');
    expect(states).toEqual(['waiting']);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active']);
  });

  it('ignores repeated feeds of the same committed busy value', () => {
    const { handle, input, states } = make();
    activate(handle);
    advance(30_000);
    handle.onCommittedBusy(false);
    handle.onCommittedBusy(false);
    advance(30_000);
    expect(promptCalls(input)).toHaveLength(1);
    advance(50);
    handle.onCommittedBusy(true);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(true);
    expect(states).toEqual(['waiting', 'active']);
  });

  it('sends nothing and stays waiting when never fed committed-busy, until a limit tick ends it', () => {
    const { handle, input, states } = make({ limitMinutes: 3 });
    emitSubmitted();
    handle.onCapture(GATE);
    advance(120_000);
    expect(promptCalls(input)).toHaveLength(0);
    expect(states).toEqual(['waiting']);
    advance(60_000);
    expect(states).toEqual(['waiting', 'ended']);
    expect(promptCalls(input)).toHaveLength(0);
  });

  it('starts the countdown from waiting on a gate or usage-limit fact after a counted submission while not busy', () => {
    for (const facts of [GATE, USAGE]) {
      const { handle, input, states } = make();
      handle.onCommittedBusy(false);
      emitHuman('\r');
      handle.onCapture(facts);
      expect(states).toEqual(['waiting', 'active']);
      advance(60_000);
      expect(promptCalls(input)).toHaveLength(0);
      handle.onCapture(NO_FACTS);
      advance(1000);
      expect(promptCalls(input)).toHaveLength(1);
    }
  });

  it('does not start on a gate first seen while busy; the following real turn end starts it instead', () => {
    const { handle, states } = make();
    emitHuman('x\r');
    handle.onCapture(GATE);
    expect(states).toEqual(['waiting']);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active']);
  });

  it('does not start on a gate with no counted submission', () => {
    const { handle, input, states } = make();
    handle.onCommittedBusy(false);
    handle.onCapture(GATE);
    advance(120_000);
    expect(states).toEqual(['waiting']);
    expect(promptCalls(input)).toHaveLength(0);
  });

  it('does not slide the due time on repeated gate facts', () => {
    const { handle, input } = make();
    handle.onCommittedBusy(false);
    emitHuman('\r');
    handle.onCapture(GATE);
    advance(30_000);
    handle.onCapture(GATE);
    advance(30_000);
    handle.onCapture(NO_FACTS);
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('restarts nothing from gate or usage-limit facts while paused', () => {
    const { handle, input, states } = make();
    activate(handle);
    emitHuman('hello');
    advance(121_000);
    expect(states).toEqual(['waiting', 'active', 'paused']);
    handle.onCapture(GATE);
    handle.onCapture(USAGE);
    advance(120_000);
    expect(states).toEqual(['waiting', 'active', 'paused']);
    expect(promptCalls(input)).toHaveLength(0);
  });

  it('reactivates a paused countdown when a submitted real turn ends with no busy feed', () => {
    const { handle, input, states } = make();
    activate(handle);
    emitHuman('hello');
    advance(121_000);
    expect(states).toEqual(['waiting', 'active', 'paused']);
    emitHuman('\r');
    handle.onCommittedBusy(false);
    expect(handle.state()).toBe('paused');
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active', 'paused', 'active']);
    advance(59_000);
    expect(promptCalls(input)).toHaveLength(0);
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('does not count not-busy feeds under gate facts toward ending an unobserved real turn', () => {
    const { handle, states } = make();
    activate(handle);
    emitHuman('hello');
    advance(121_000);
    expect(handle.state()).toBe('paused');
    emitHuman('\r');
    handle.onCapture(GATE);
    handle.onCommittedBusy(false);
    handle.onCommittedBusy(false);
    expect(handle.state()).toBe('paused');
    handle.onCapture(NO_FACTS);
    handle.onCommittedBusy(false);
    expect(handle.state()).toBe('paused');
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active', 'paused', 'active']);
  });

  it('holds a due prompt for typed draft text and sends on the tick after its Enter', () => {
    const { handle, input } = make();
    activate(handle);
    emitHuman('hello');
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(0);
    emitHuman('\r');
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('holds a due prompt for a multi-line paste until an Enter after the paste end', () => {
    const { handle, input } = make();
    activate(handle);
    emitHuman('\u{1B}[200~a\nb\r');
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(0);
    emitHuman('\u{1B}[201~');
    advance(1000);
    expect(promptCalls(input)).toHaveLength(0);
    emitHuman('\r');
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('creates no draft and no submission from keys at a permission prompt', () => {
    const { handle, input } = make();
    activate(handle);
    handle.onCapture(GATE);
    emitHuman('hello\r');
    handle.onCapture(NO_FACTS);
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('still creates a draft from keys under a usage-limit fact', () => {
    const { handle, input } = make();
    activate(handle);
    handle.onCapture(USAGE);
    emitHuman('hello');
    handle.onCapture(NO_FACTS);
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(0);
    emitHuman('\r');
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('sends nothing while committed busy, at a usage limit, or parked alone, then sends when each clears', () => {
    const busy = make();
    activate(busy.handle);
    busy.handle.onCommittedBusy(true);
    advance(119_000);
    expect(promptCalls(busy.input)).toHaveLength(0);
    const usage = make();
    activate(usage.handle);
    usage.handle.onCapture(USAGE);
    advance(60_000);
    expect(promptCalls(usage.input)).toHaveLength(0);
    usage.handle.onCapture(NO_FACTS);
    advance(1000);
    expect(promptCalls(usage.input)).toHaveLength(1);
    const parked = make();
    activate(parked.handle);
    parked.handle.onCapture(PARKED);
    advance(60_000);
    expect(promptCalls(parked.input)).toHaveLength(0);
    parked.handle.onCapture(NO_FACTS);
    advance(1000);
    expect(promptCalls(parked.input)).toHaveLength(1);
  });

  it('asks the question check afresh at each tick with no capture in between', () => {
    const { handle, input, controls } = make();
    activate(handle);
    controls.question = true;
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(0);
    controls.question = false;
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('is blocked by a writer holding the boundary, and separately by a writer waiting behind a holder', () => {
    for (const heldBy of ['holder', 'waiter'] as const) {
      const boundary = new FakeBoundary();
      const { handle, input } = make({ boundary });
      activate(handle);
      boundary.heldBy = heldBy;
      advance(60_000);
      expect(promptCalls(input)).toHaveLength(0);
      boundary.heldBy = undefined;
      advance(1000);
      expect(promptCalls(input)).toHaveLength(1);
    }
  });

  it('ignores human-input and prompt-submitted events for another PTY id', () => {
    const { handle, input, states } = make();
    emitSubmitted('other');
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting']);
    emitHuman('x\r');
    handle.onCommittedBusy(true);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active']);
    emitHuman('hello', 'other');
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('keeps a draft-held prompt active at exactly one minute after due, then pauses with the draft untouched', () => {
    const { handle, input, states } = make();
    activate(handle);
    emitHuman('hello');
    advance(120_000);
    expect(handle.state()).toBe('active');
    advance(1000);
    expect(states).toEqual(['waiting', 'active', 'paused']);
    expect(promptCalls(input)).toHaveLength(0);
    emitHuman('\r', 'other');
    handle.onCommittedBusy(true);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active', 'paused', 'active']);
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(0);
    emitHuman('\r');
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('drops instead of sending a catch-up prompt after a wall-clock jump past the drop instant', () => {
    const { handle, input, states } = make();
    activate(handle);
    vi.setSystemTime(Date.now() + 121_000);
    advance(1000);
    expect(states).toEqual(['waiting', 'active', 'paused']);
    expect(promptCalls(input)).toHaveLength(0);
  });

  it('drops a sent prompt with no busy stretch, clears its pending classification, and a late real turn restarts a paused countdown', () => {
    const { handle, input, states } = make();
    activate(handle);
    advance(60_000);
    advance(50);
    advance(60_000);
    expect(handle.state()).toBe('active');
    advance(1000);
    expect(states).toEqual(['waiting', 'active', 'paused']);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(false);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active', 'paused', 'active']);
    advance(61_000);
    expect(promptCalls(input)).toHaveLength(2);
  });

  it('retries a refused paste on the next tick and succeeds inside the same window', () => {
    const { handle, input, controls } = make();
    activate(handle);
    controls.refusePrompt = true;
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(1);
    controls.refusePrompt = false;
    advance(1000);
    expect(promptCalls(input)).toHaveLength(2);
    advance(50);
    expect(input).toHaveBeenCalledWith('p1', '\r');
  });

  it('retries a refused Enter on the next tick and succeeds inside the same window', () => {
    const { handle, input, controls } = make();
    activate(handle);
    controls.refuseEnter = true;
    advance(60_000);
    advance(50);
    expect(promptCalls(input)).toHaveLength(1);
    controls.refuseEnter = false;
    advance(1000);
    expect(promptCalls(input)).toHaveLength(2);
  });

  it('contains a synchronous paste throw at the sending tick and retries it the same way', () => {
    const { handle, input, controls } = make();
    activate(handle);
    controls.throwPrompt = true;
    expect(() => { advance(60_000); }).not.toThrow();
    expect(promptCalls(input)).toHaveLength(1);
    controls.throwPrompt = false;
    advance(1000);
    expect(promptCalls(input)).toHaveLength(2);
  });

  it('retries a boundary-dropped write on the next tick', () => {
    const boundary = new FakeBoundary();
    const { handle, input } = make({ boundary });
    activate(handle);
    boundary.dropped = true;
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(0);
    boundary.dropped = false;
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('ignores a submitted callback that resolves after its attempt window dropped it to paused', () => {
    const boundary = new FakeBoundary();
    boundary.queueWrites = true;
    const { handle, input, states } = make({ boundary });
    activate(handle);
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(0);
    advance(61_000);
    expect(states).toEqual(['waiting', 'active', 'paused']);
    boundary.releaseQueued('p1');
    advance(50);
    expect(promptCalls(input)).toHaveLength(1);
    expect(states).toEqual(['waiting', 'active', 'paused']);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(false);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active', 'paused', 'active']);
  });

  it('classifies stretches: false before and between, true through a keep-alive stretch, false for the next unsent stretch', () => {
    const { handle } = make();
    activate(handle);
    expect(handle.isKeepAliveTurn()).toBe(false);
    advance(60_000);
    advance(50);
    expect(handle.isKeepAliveTurn()).toBe(false);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(true);
    handle.onCommittedBusy(false);
    expect(handle.isKeepAliveTurn()).toBe(false);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(false);
  });

  it('reclassifies a keep-alive stretch as real at once on a human Enter during it', () => {
    const { handle } = make();
    activate(handle);
    advance(60_000);
    advance(50);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(true);
    emitHuman('\r');
    expect(handle.isKeepAliveTurn()).toBe(false);
  });

  it('reclassifies a keep-alive stretch as real at once on another automated submission during it', () => {
    const { handle } = make();
    activate(handle);
    advance(60_000);
    advance(50);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(true);
    emitSubmitted();
    expect(handle.isKeepAliveTurn()).toBe(false);
  });

  it('makes the stretch real from its first capture when another submission lands between send and busy', () => {
    const { handle } = make();
    activate(handle);
    advance(60_000);
    advance(50);
    emitSubmitted();
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(false);
  });

  it('classifies a second send as keep-alive after another submission made the first stretch real', () => {
    const { handle, input } = make();
    activate(handle);
    advance(60_000);
    advance(50);
    emitSubmitted();
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(false);
    handle.onCommittedBusy(false);
    advance(61_000);
    expect(promptCalls(input)).toHaveLength(2);
    advance(50);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(true);
  });

  it('does not treat a true submitted callback with no own prompt-submitted event as its own submission', () => {
    const { handle } = make();
    activate(handle);
    advance(60_000);
    messageBus.clear();
    advance(50);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(false);
  });

  it('ends at the limit from waiting, from paused, and while counting down with the limit winning a due send', () => {
    const waiting = make({ limitMinutes: 2 });
    advance(119_000);
    expect(waiting.handle.state()).toBe('waiting');
    advance(1000);
    expect(waiting.states).toEqual(['waiting', 'ended']);
    const paused = make({ limitMinutes: 3 });
    activate(paused.handle);
    emitHuman('hello');
    advance(121_000);
    expect(paused.handle.state()).toBe('paused');
    advance(59_000);
    expect(paused.states).toEqual(['waiting', 'active', 'paused', 'ended']);
    const counting = make({ limitMinutes: 1 });
    activate(counting.handle);
    advance(60_000);
    expect(counting.states).toEqual(['waiting', 'active', 'ended']);
    expect(promptCalls(counting.input)).toHaveLength(0);
  });

  it('reports ended during a keep-alive turn while classification stays true until that turn ends', () => {
    const { handle, input, states } = make({ limitMinutes: 2 });
    activate(handle);
    advance(60_000);
    advance(50);
    handle.onCommittedBusy(true);
    expect(handle.isKeepAliveTurn()).toBe(true);
    advance(60_000);
    expect(states).toEqual(['waiting', 'active', 'ended']);
    expect(handle.isKeepAliveTurn()).toBe(true);
    handle.onCommittedBusy(false);
    expect(handle.isKeepAliveTurn()).toBe(false);
    expect(states).toEqual(['waiting', 'active', 'ended']);
    advance(120_000);
    expect(promptCalls(input)).toHaveLength(1);
  });

  it('does not fire a very long interval early after a jump before its due time, and fires after a jump past it', () => {
    const { handle, input } = make({ minutes: 40_000 });
    const startedAt = Date.now();
    emitHuman('x\r');
    handle.onCommittedBusy(false);
    vi.setSystemTime(startedAt + 10 * 86_400_000);
    advance(1000);
    expect(promptCalls(input)).toHaveLength(0);
    vi.setSystemTime(startedAt + 40_000 * 60_000 + 1000);
    advance(1000);
    expect(promptCalls(input)).toHaveLength(1);
    expect(handle.state()).toBe('active');
  });

  it('reports each state once with no repeats across restarts that keep the state', () => {
    const { handle, states } = make();
    activate(handle);
    handle.onCommittedBusy(true);
    handle.onCommittedBusy(false);
    handle.onCommittedBusy(true);
    handle.onCommittedBusy(false);
    advance(60_000);
    advance(50);
    handle.onCommittedBusy(true);
    handle.onCommittedBusy(false);
    expect(states).toEqual(['waiting', 'active']);
    emitHuman('hello');
    advance(121_000);
    expect(states).toEqual(['waiting', 'active', 'paused']);
  });

  it('writes, ticks, reports, and reacts to nothing after disposal, and a second disposal is harmless', () => {
    const { handle, input, states } = make();
    activate(handle);
    handle.dispose();
    expect(() => { handle.dispose(); }).not.toThrow();
    emitHuman('hello');
    emitSubmitted();
    advance(180_000);
    expect(promptCalls(input)).toHaveLength(0);
    expect(states).toEqual(['waiting', 'active']);
    expect(handle.state()).toBe('active');
  });

  it('ignores a late submitted callback after disposal during an outstanding send and sends no second prompt', () => {
    const { handle, input, states } = make();
    activate(handle);
    advance(60_000);
    expect(promptCalls(input)).toHaveLength(1);
    handle.dispose();
    advance(50);
    advance(180_000);
    expect(promptCalls(input)).toHaveLength(1);
    expect(states).toEqual(['waiting', 'active']);
  });
});
