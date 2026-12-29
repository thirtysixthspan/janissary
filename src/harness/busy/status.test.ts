import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyBusyTransition, busyStatusHandler, BusyTracker } from './status.js';
import { endsWithRecap, classifyBusy } from './classify.js';
import { HarnessScreenReader, type ScreenCapture } from '../screen.js';
import { HarnessAutoApprover } from '../auto/approve.js';
import type { HarnessAutoResumer } from '../auto/resume.js';
import { detectCapture, type CaptureObservation } from '../capture/detect.js';
import { captureWiring } from '../capture/wire.js';
import { HARNESS_IDLE_ESCALATION_MS, disposeHarnessIdleEscalations } from '../idle-notification.js';
import { NotificationQueue } from '../../notifications/queue.js';
import { fakeNotificationsHost } from '../../notifications/tab-test-fixture.js';
import { clearUnreadTab, markUnreadTab } from '../../tab/transcript/events.js';
import { makeTab } from '../../tab/index.js';
import type { Tab } from '../../tab/types.js';
import type { Managers } from '../../managers.js';
import { messageBus, type Subscription } from '../../bus.js';
import { tabIncarnation, tabRuntime } from '../../tab/runtime.js';
import { disposeHarnessDelegation } from './delegation.js';
import { localDelegationService } from '../delegation/local/service.js';
import { askCaller } from '../delegation/caller-question.js';
import { DELIVERY_RETRY_MS } from '../delegation/delivery.js';
import { startContinuation } from '../delegation/local/delivery.js';
import { pauseForUsageLimit } from '../delegation/run/pause.js';
import { attachRunChild, settleRun, transitionRun } from '../delegation/run/settlement.js';
import { ENTER_DELAY_MS } from '../input.js';
import { UNSCHEDULED_LIMITS } from '../usage-limit-test-fixture.js';
import { createKeepAlive, type KeepAliveHandle } from '../keep/alive/index.js';

// Title fixtures from the live spot-checks (claude 2.1.210, codex-cli 0.144.4).
const CLAUDE_BUSY_TITLE = '⠂ Write a haiku about the sea';
const CLAUDE_IDLE_TITLE = '✳ Claude Code';
const CODEX_SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const CODEX_IDLE_TITLE = 'scratchpad';
// claude 2.1.282 alternates two half-circle glyphs while working instead of a Braille spinner.
const CLAUDE_2_1_282_BUSY_TITLES = ['◐ Claude Code', '◑ Claude Code'];

const CLAUDE_PROMPT_BOX = [
  ' Some earlier output',
  '',
  ' ❯',
  '',
  ' ? for shortcuts',
].join('\n');

const CLAUDE_GENERATING = [
  ' ✻ Deliberating…',
  '',
  ' esc to interrupt',
].join('\n');

// Frames from the live opencode 1.17.18 spot-check: a progress bar while working, an
// `esc interrupt` footer (no "to"), and the idle input box with its command footer.
const OPENCODE_PROGRESS = 'Working on it\n⬝⬝⬝⬝■■■■\n';
const OPENCODE_INTERRUPT = 'Working on it\nesc interrupt\n';
const OPENCODE_IDLE = [
  ' > ',
  '',
  ' tab agents  ctrl+p commands',
].join('\n');

// Frame from the live opencode 2.4.1 spot-check: the parent has finished its message but a launched
// subagent is still working, so the footer drops the progress bar and `esc interrupt` and reports
// only `↓ 1 subagent`. This is work in flight, not an idle prompt.
const OPENCODE_SUBAGENT = [
  '   ┃  Use a subagent / task tool to research the printing press.',
  '   ┃',
  '',
  '      + 1 thought',
  '',
  "      I've launched a subagent to research the history of the printing press.",
  '',
  '      Build · Hy4 flash Free · 9.0s · 160.7 tok/s',
  '',
  '   ┃',
  '   ┃  Build auto · Hy4 flash Free OpenCode Go · high',
  '   ╹▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀',
  '   …/workspace/opencode-2:master  ↓ 1 subagent · 12.0K (1%)  ctrl+p commands',
].join('\n');

const OPENCODE_SUBAGENTS = OPENCODE_SUBAGENT.replace('↓ 1 subagent', '↓ 2 subagents');

function capture(text: string, title?: string): ScreenCapture {
  return { text, capturedAt: Date.now(), title };
}

describe('classifyBusy — claude', () => {
  it('is busy when the title leads with a Braille spinner glyph', () => {
    expect(classifyBusy(capture('anything', CLAUDE_BUSY_TITLE), 'claude')).toBe('busy');
  });

  for (const title of CLAUDE_2_1_282_BUSY_TITLES) {
    it(`is busy when the title leads with claude 2.1.282's ${title.slice(0, 1)} spinner glyph`, () => {
      expect(classifyBusy(capture('anything', title), 'claude')).toBe('busy');
    });
  }

  it('is ready when the title leads with the ✳ idle marker', () => {
    expect(classifyBusy(capture('anything', CLAUDE_IDLE_TITLE), 'claude')).toBe('ready');
  });

  it('is ready for a live prompt box when no title is present', () => {
    expect(classifyBusy(capture(CLAUDE_PROMPT_BOX), 'claude')).toBe('ready');
  });

  it('is busy for a generating frame when no title is present', () => {
    expect(classifyBusy(capture(CLAUDE_GENERATING), 'claude')).toBe('busy');
  });

  it('does not read the gate\'s highlighted `❯ 1. Yes` option as a prompt box', () => {
    const gate = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';
    expect(classifyBusy(capture(gate), 'claude')).toBe('busy');
  });
});

describe('classifyBusy — codex', () => {
  for (const frame of CODEX_SPINNER_FRAMES) {
    it(`is busy for the ${frame} spinner frame leading the title`, () => {
      expect(classifyBusy(capture('anything', `${frame} scratchpad`), 'codex')).toBe('busy');
    });
  }

  it('is ready for a non-Braille title such as the bare cwd basename', () => {
    expect(classifyBusy(capture('anything', CODEX_IDLE_TITLE), 'codex')).toBe('ready');
  });

  it('stays busy before any title has arrived', () => {
    expect(classifyBusy(capture('anything'), 'codex')).toBe('busy');
  });

  it('agrees with claude on the shared leading-spinner title rule', () => {
    for (const title of [CLAUDE_BUSY_TITLE, ...CLAUDE_2_1_282_BUSY_TITLES, `${CODEX_SPINNER_FRAMES[0]} scratchpad`, CLAUDE_IDLE_TITLE, CODEX_IDLE_TITLE]) {
      expect(classifyBusy(capture('anything', title), 'codex')).toBe(classifyBusy(capture('anything', title), 'claude'));
    }
  });
});

describe('classifyBusy — opencode', () => {
  it('is busy for a progress-bar run of block/dot glyphs', () => {
    expect(classifyBusy(capture(OPENCODE_PROGRESS), 'opencode')).toBe('busy');
  });

  it('is busy for the interrupt-hint footer', () => {
    expect(classifyBusy(capture(OPENCODE_INTERRUPT), 'opencode')).toBe('busy');
  });

  it('is ready for the idle input-box frame', () => {
    expect(classifyBusy(capture(OPENCODE_IDLE), 'opencode')).toBe('ready');
  });

  it('is busy for a footer reporting a running subagent, with no bar or interrupt hint', () => {
    expect(classifyBusy(capture(OPENCODE_SUBAGENT), 'opencode')).toBe('busy');
  });

  it('is busy for a footer reporting several running subagents', () => {
    expect(classifyBusy(capture(OPENCODE_SUBAGENTS), 'opencode')).toBe('busy');
  });

  it('stays ready when subagent is only mentioned in prose, without the footer indicator', () => {
    const prose = OPENCODE_SUBAGENT.replace('↓ 1 subagent', '1 subagent');
    expect(classifyBusy(capture(prose), 'opencode')).toBe('ready');
  });

  it('ignores the static OpenCode title entirely', () => {
    expect(classifyBusy(capture(OPENCODE_PROGRESS, 'OpenCode'), 'opencode')).toBe('busy');
    expect(classifyBusy(capture(OPENCODE_IDLE, 'OpenCode'), 'opencode')).toBe('ready');
  });
});

describe('classifyBusy — unknown harness', () => {
  it('returns undefined regardless of input', () => {
    expect(classifyBusy(capture(OPENCODE_PROGRESS, CLAUDE_BUSY_TITLE), 'mystery')).toBeUndefined();
    expect(classifyBusy(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'mystery')).toBeUndefined();
  });
});

const CLAUDE_RECAP_PROMPT_BOX = [
  ' recap: fixed the thing',
  '',
  ' ❯',
  '',
  ' ? for shortcuts',
].join('\n');

describe('endsWithRecap', () => {
  it('is true when the last content line above the prompt is recap:-prefixed', () => {
    expect(endsWithRecap(CLAUDE_RECAP_PROMPT_BOX)).toBe(true);
  });

  it('is true case-insensitively', () => {
    expect(endsWithRecap(' Recap: done\n\n ❯\n')).toBe(true);
    expect(endsWithRecap(' RECAP: done\n\n ❯\n')).toBe(true);
  });

  it('is false when the last content line is ordinary completion text', () => {
    expect(endsWithRecap(CLAUDE_PROMPT_BOX)).toBe(false);
  });

  it('is false for a generating frame with no prompt box present', () => {
    expect(endsWithRecap(CLAUDE_GENERATING)).toBe(false);
  });
});

// The far side's counterpart of `busyStatusHandler` reuses this class directly — see
// `src/remote/serve/processes-detect.ts` — so its own behavior is covered here independent of the
// `Managers`-backed wrapper, and `busyStatusHandler`'s tests below exercise the same logic again
// through that wrapper's surface.
describe('BusyTracker', () => {
  function observeReady(tracker: BusyTracker, delegating = false, text = CLAUDE_PROMPT_BOX) {
    return tracker.observe(capture(text, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, delegating });
  }

  it('starts busy, matching a freshly spawned tab\'s initial busy state', () => {
    expect(new BusyTracker().current()).toBe(true);
  });

  it('reports a parked tab as not-busy and never unread, whatever the stuck flag says', () => {
    const parked = 'waiting';
    const tracker = new BusyTracker();
    expect(tracker.observe(capture(parked), 'claude', { stuck: true, parked: true })).toEqual({ busy: false, unread: false });
    expect(tracker.current()).toBe(false);
    // Unparked on the same screen, the ordinary debounced path takes over again.
    tracker.observe(capture(parked, CLAUDE_BUSY_TITLE), 'claude', { stuck: false, parked: false });
    expect(tracker.current()).toBe(true);
  });

  it('reports a gate as not-busy with unread following the `stuck` flag it is given', () => {
    const gate = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';
    expect(new BusyTracker().observe(capture(gate), 'claude', { stuck: true })).toEqual({ busy: false, unread: true });
    expect(new BusyTracker().observe(capture(gate), 'claude', { stuck: false })).toEqual({ busy: false, unread: false });
  });

  it('reports busy immediately and updates current()', () => {
    const tracker = new BusyTracker();
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false })).toEqual({ busy: true, unread: false });
    expect(tracker.current()).toBe(true);
  });

  it('suppresses a repeated busy decision', () => {
    const tracker = new BusyTracker();
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false })).toEqual({ busy: true, unread: false });
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false })).toBeUndefined();
  });

  it('debounces ready to two consecutive captures before reporting it, then updates current()', () => {
    const tracker = new BusyTracker();
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false });
    expect(tracker.observe(capture('anything', CLAUDE_IDLE_TITLE), 'claude', { stuck: false })).toBeUndefined();
    expect(tracker.current()).toBe(true);
    expect(tracker.observe(capture('anything', CLAUDE_IDLE_TITLE), 'claude', { stuck: false })).toEqual({ busy: false, unread: true });
    expect(tracker.current()).toBe(false);
  });

  it('resets its reported baseline to a snapshot, so a later decision equal to one from before the snapshot is reported again', () => {
    const tracker = new BusyTracker();
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false });
    tracker.observe(capture(CLAUDE_PROMPT_BOX), 'claude', { stuck: false });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX), 'claude', { stuck: true })).toEqual({ busy: false, unread: true });
    // A caller (an attach) sends { busy: false, unread: false } on the tracker's behalf, without
    // an observe() call — the tracker must treat that as what was actually reported from now on.
    expect(tracker.snapshot()).toEqual({ busy: false, unread: false });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false });
    tracker.observe(capture(CLAUDE_PROMPT_BOX), 'claude', { stuck: false });
    // The same { busy: false, unread: true } decision as before the snapshot recurs. Without the
    // snapshot resetting `reported`, this would be wrongly suppressed as a repeat of the pre-attach
    // decision the client was never actually sent.
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX), 'claude', { stuck: true })).toEqual({ busy: false, unread: true });
  });

  it('exempts a claude recap from unread on the ready transition, matching busyStatusHandler', () => {
    const tracker = new BusyTracker();
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false });
    tracker.observe(capture(CLAUDE_RECAP_PROMPT_BOX), 'claude', { stuck: false });
    expect(tracker.observe(capture(CLAUDE_RECAP_PROMPT_BOX), 'claude', { stuck: false })).toEqual({ busy: false, unread: false });
  });

  it('clears busy without unread while delegating and reports unread on a later eligible capture', () => {
    const tracker = new BusyTracker();
    expect(observeReady(tracker, true)).toBeUndefined();
    expect(tracker.current()).toBe(true);
    expect(observeReady(tracker, true)).toEqual({ busy: false, unread: false });
    expect(tracker.current()).toBe(false);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
  });

  it('reports unread immediately for an unanswered permission gate during delegation', () => {
    const tracker = new BusyTracker();
    const gate = capture(' Do you want to proceed?\n ❯ 1. Yes\n   2. No');
    expect(tracker.observe(gate, 'claude', { stuck: true, delegating: true })).toEqual({ busy: false, unread: true });
  });

  it('reports a returning gate after one intervening post-delivery ready capture', () => {
    const tracker = new BusyTracker();
    const gate = capture(' Do you want to proceed?\n ❯ 1. Yes\n   2. No');
    expect(tracker.observe(gate, 'claude', { stuck: true })).toEqual({ busy: false, unread: true });
    expect(tracker.recheck(false, true)).toBeUndefined();
    expect(tracker.observe(gate, 'claude', { stuck: true, hasUnread: false })).toBeUndefined();
    expect(observeReady(tracker)).toBeUndefined();
    expect(tracker.observe(gate, 'claude', { stuck: true, hasUnread: false })).toEqual({ busy: false, unread: true });
  });

  it('reports newly eligible unread once when delegation clears at a committed prompt', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    expect(tracker.recheck(false, false)).toBeUndefined();
    observeReady(tracker, true);
    expect(tracker.recheck(true, false)).toBeUndefined();
    expect(tracker.recheck(false, false)).toEqual({ busy: false, unread: true });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('leaves the reported unread decision in place when rechecked during delegation', () => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    expect(tracker.recheck(true, false)).toBeUndefined();
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it.each(['recheck', 'capture'] as const)('deduplicates a ready capture during delegation when %s comes first afterward', (first) => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    const duringDelegation = observeReady(tracker, true);

    const afterDelegation = {
      recheck: () => tracker.recheck(false, false),
      capture: () => observeReady(tracker),
    };
    expect(afterDelegation[first]()).toBeUndefined();
    expect(afterDelegation[first === 'recheck' ? 'capture' : 'recheck']()).toBeUndefined();
    expect(duringDelegation).toBeUndefined();
  });

  it('deduplicates against a reconnect snapshot after a delegated ready capture', () => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    expect(tracker.snapshot()).toEqual({ busy: false, unread: false });
    expect(observeReady(tracker, true)).toBeUndefined();
    expect(tracker.recheck(false, false)).toEqual({ busy: false, unread: true });
    expect(observeReady(tracker)).toBeUndefined();
  });

  it('commits fresh ready without unread during delegation after delivery resets an already reported prompt', () => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    expect(tracker.recheck(true, true)).toBeUndefined();
    expect(observeReady(tracker, true)).toBeUndefined();
    expect(tracker.recheck(false, false)).toBeUndefined();
    expect(observeReady(tracker, true)).toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toEqual({ busy: false, unread: true });
  });

  it('accepts a recap replacing an already reported ordinary prompt during delegation', () => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    expect(observeReady(tracker, true, CLAUDE_RECAP_PROMPT_BOX)).toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it.each([
    { state: 'busy', frame: capture(CLAUDE_GENERATING, CLAUDE_BUSY_TITLE), observation: { stuck: false } },
    { state: 'an approved gate', frame: capture(' Do you want to proceed?\n ❯ 1. Yes\n   2. No'), observation: { stuck: false } },
    { state: 'parked', frame: capture('waiting'), observation: { stuck: false, parked: true } },
  ])('invalidates committed readiness after observing $state', ({ frame, observation }) => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    observeReady(tracker, true);
    tracker.observe(frame, 'claude', { ...observation, delegating: true });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it.each([
    { prompt: 'a recap', previous: CLAUDE_PROMPT_BOX, next: CLAUDE_RECAP_PROMPT_BOX, expected: undefined },
    { prompt: 'an ordinary prompt', previous: CLAUDE_RECAP_PROMPT_BOX, next: CLAUDE_PROMPT_BOX, expected: { busy: false, unread: true } },
  ])('uses $prompt from the newest committed capture even when the output deduplicates', ({ previous, next, expected }) => {
    const tracker = new BusyTracker();
    observeReady(tracker, true, previous);
    expect(observeReady(tracker, true, previous)).toEqual({ busy: false, unread: false });
    expect(observeReady(tracker, true, next)).toBeUndefined();
    expect(tracker.recheck(false, false)).toEqual(expected);
  });

  it.each([
    { state: 'a staged capture', captures: 1, busy: true },
    { state: 'a committed prompt', captures: 2, busy: false },
  ])('requires two fresh ready captures after a write is delivered from $state', ({ captures, busy }) => {
    const tracker = new BusyTracker();
    for (let seen = 0; seen < captures; seen += 1) observeReady(tracker, true);
    expect(tracker.recheck(false, true)).toBeUndefined();
    expect(tracker.current()).toBe(busy);
    expect(tracker.recheck(false, false)).toBeUndefined();
    expect(observeReady(tracker)).toBeUndefined();
    expect(tracker.recheck(false, false)).toBeUndefined();
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
  });

  it('restarts the fresh debounce if a busy capture follows the first ready capture after delivery', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    observeReady(tracker, true);
    expect(tracker.recheck(false, true)).toBeUndefined();
    expect(observeReady(tracker)).toBeUndefined();
    expect(tracker.observe(capture(CLAUDE_GENERATING, CLAUDE_BUSY_TITLE), 'claude', { stuck: false }))
      .toEqual({ busy: true, unread: false });
    expect(observeReady(tracker)).toBeUndefined();
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
  });

  it('preserves the unread deduplication baseline when a write is delivered', () => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    expect(tracker.recheck(true, true)).toBeUndefined();
    expect(observeReady(tracker)).toBeUndefined();
    expect(observeReady(tracker)).toBeUndefined();
  });

  it('retains the committed prompt for recheck after taking a snapshot', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    observeReady(tracker, true);
    expect(tracker.snapshot()).toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toEqual({ busy: false, unread: true });
  });

  it('marks a keep-alive busy capture, suppresses its repeat, and emits on a plain-to-quiet-to-plain flip', () => {
    const tracker = new BusyTracker();
    const busy = (keepAliveTurn: boolean) => tracker.observe(
      capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn });
    expect(busy(true)).toEqual({ busy: true, unread: false, keepUnread: true });
    expect(tracker.current()).toBe(true);
    expect(busy(true)).toBeUndefined();
    expect(busy(false)).toEqual({ busy: true, unread: false });
    expect(busy(true)).toEqual({ busy: true, unread: false, keepUnread: true });
    expect(busy(false)).toEqual({ busy: true, unread: false });
  });

  it('decides gate and parked captures inside a keep-alive turn exactly as today, with no marker', () => {
    const gate = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';
    const afterQuietBusy = () => {
      const tracker = new BusyTracker();
      expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
        .toEqual({ busy: true, unread: false, keepUnread: true });
      return tracker;
    };
    expect(afterQuietBusy().observe(capture(gate), 'claude', { stuck: true, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: true });
    expect(afterQuietBusy().observe(capture(gate), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(afterQuietBusy().observe(capture('waiting'), 'claude', { stuck: true, parked: true, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
  });

  it('emits no marker on the plain ready decision that ends a keep-alive turn', () => {
    const tracker = new BusyTracker();
    const busyQuiet = () => tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    const readyQuiet = () => tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(busyQuiet()).toEqual({ busy: true, unread: false, keepUnread: true });
    expect(readyQuiet()).toBeUndefined();
    expect(tracker.current()).toBe(true);
    expect(readyQuiet()).toEqual({ busy: false, unread: false });
    expect(tracker.current()).toBe(false);
  });

  it('restarts the ready debounce on a busy capture between two keep-alive ready captures', () => {
    const tracker = new BusyTracker();
    const busyQuiet = () => tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    const readyQuiet = () => tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    busyQuiet();
    expect(readyQuiet()).toBeUndefined();
    expect(busyQuiet()).toBeUndefined();
    expect(readyQuiet()).toBeUndefined();
    expect(tracker.current()).toBe(true);
    expect(readyQuiet()).toEqual({ busy: false, unread: false });
  });

  it('commits as a real ready decision with no restoration when the committing capture clears the flag', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    expect(observeReady(tracker, true)).toEqual({ busy: false, unread: false });
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: true, unread: false, keepUnread: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toBeUndefined();
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false }))
      .toEqual({ busy: false, unread: true });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('commits quiet when only the committing ready capture carries the flag', () => {
    const tracker = new BusyTracker();
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false }))
      .toEqual({ busy: true, unread: false });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false }))
      .toBeUndefined();
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
  });

  it('exempts a quiet committing capture from the delegating duplicate-unread suppression', () => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, delegating: true, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('restores a delegating ready baseline after a quiet turn so recheck reports the pending unread once', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    expect(observeReady(tracker, true)).toEqual({ busy: false, unread: false });
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: true, unread: false, keepUnread: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toBeUndefined();
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toEqual({ busy: false, unread: true });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('restores an already-reported ready baseline after a quiet turn so recheck does not repeat it', () => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('restores a recap exemption after a quiet turn ending at an ordinary prompt so recheck stays silent', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, false, CLAUDE_RECAP_PROMPT_BOX);
    expect(observeReady(tracker, false, CLAUDE_RECAP_PROMPT_BOX)).toEqual({ busy: false, unread: false });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('discards the restored baseline at a gate inside a keep-alive turn', () => {
    const tracker = new BusyTracker();
    const gate = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';
    observeReady(tracker, true);
    expect(observeReady(tracker, true)).toEqual({ busy: false, unread: false });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture(gate), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('discards the restored baseline at a parked capture inside a keep-alive turn', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    expect(observeReady(tracker, true)).toEqual({ busy: false, unread: false });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture('waiting'), 'claude', { stuck: false, parked: true, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: true, unread: false, keepUnread: true });
    tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('discards the restored baseline at a plain busy capture interrupting a keep-alive turn', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    expect(observeReady(tracker, true)).toEqual({ busy: false, unread: false });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false }))
      .toEqual({ busy: true, unread: false });
    expect(tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: true, unread: false, keepUnread: true });
    tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });

  it('carries the marker on a mid-quiet-turn snapshot and none at the ready prompt before or after the turn', () => {
    const tracker = new BusyTracker();
    observeReady(tracker, true);
    expect(observeReady(tracker, true)).toEqual({ busy: false, unread: false });
    expect(tracker.snapshot()).toEqual({ busy: false, unread: false });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.snapshot()).toEqual({ busy: true, unread: false, keepUnread: true });
    tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.snapshot()).toEqual({ busy: false, unread: false });
  });

  it('resets the saved baseline at a mid-turn snapshot so recheck can report the pending unread after the quiet end', () => {
    const tracker = new BusyTracker();
    observeReady(tracker);
    expect(observeReady(tracker)).toEqual({ busy: false, unread: true });
    tracker.observe(capture('anything', CLAUDE_BUSY_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.snapshot()).toEqual({ busy: true, unread: false, keepUnread: true });
    tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true });
    expect(tracker.observe(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE), 'claude', { stuck: false, keepAliveTurn: true }))
      .toEqual({ busy: false, unread: false });
    expect(tracker.recheck(false, false)).toEqual({ busy: false, unread: true });
    expect(tracker.recheck(false, false)).toBeUndefined();
  });
});

describe('busyStatusHandler debounce', () => {
  function make(name: string) {
    const busy = new Set<string>();
    const tabList = [{ label: name, hasUnread: false }];
    const tab = {
      tabs: tabList,
      byLabel: (label: string) => tabList.find((t) => t.label === label),
      isBusy: (label: string) => busy.has(label),
      addBusy: vi.fn((label: string) => { busy.add(label); }),
      deleteBusy: vi.fn((label: string) => { busy.delete(label); }),
      markUnread: vi.fn(),
      clearUnread: vi.fn(),
    };
    const busyHandler = busyStatusHandler(name, name, { tab } as unknown as Managers);
    if (!busyHandler) throw new Error(`no busy entry for ${name}`);
    const handler = (next: ScreenCapture) => { busyHandler(next, detectCapture(next, name, undefined, undefined)); };
    return { tab, handler };
  }

  const cases = [
    { name: 'claude', busy: capture('anything', CLAUDE_BUSY_TITLE), ready: capture('anything', CLAUDE_IDLE_TITLE) },
    { name: 'codex', busy: capture('anything', '⠹ scratchpad'), ready: capture('anything', CODEX_IDLE_TITLE) },
    { name: 'opencode', busy: capture(OPENCODE_PROGRESS), ready: capture(OPENCODE_IDLE) },
  ];

  for (const { name, busy, ready } of cases) {
    it(`${name}: a single transient ready capture between two busy captures does not clear busy`, () => {
      const { tab, handler } = make(name);
      handler(busy);
      handler(ready);
      handler(busy);
      expect(tab.deleteBusy).not.toHaveBeenCalled();
      expect(tab.addBusy).toHaveBeenCalledOnce();
    });

    it(`${name}: two consecutive ready captures clear busy`, () => {
      const { tab, handler } = make(name);
      handler(busy);
      handler(ready);
      handler(ready);
      expect(tab.deleteBusy).toHaveBeenCalledTimes(1);
    });

    it(`${name}: calls markUnread only once the ready transition commits, not on the first transient ready`, () => {
      const { tab, handler } = make(name);
      handler(busy);
      handler(ready);
      expect(tab.markUnread).not.toHaveBeenCalled();
      handler(ready);
      expect(tab.markUnread).toHaveBeenCalledTimes(1);
    });
  }

  it('opencode: a running subagent keeps the dot busy and raises no unread badge', () => {
    const { tab, handler } = make('opencode');
    handler(capture(OPENCODE_PROGRESS));
    handler(capture(OPENCODE_SUBAGENT));
    handler(capture(OPENCODE_SUBAGENT));
    handler(capture(OPENCODE_SUBAGENT));
    expect(tab.isBusy('opencode')).toBe(true);
    expect(tab.deleteBusy).not.toHaveBeenCalled();
    expect(tab.markUnread).not.toHaveBeenCalled();
  });

  it('claude 2.1.282: an idle tab starts blinking again when the title spinner resumes', () => {
    const { tab, handler } = make('claude');
    handler(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE));
    handler(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE));
    expect(tab.isBusy('claude')).toBe(false);
    handler(capture(CLAUDE_GENERATING, CLAUDE_2_1_282_BUSY_TITLES[0]));
    expect(tab.isBusy('claude')).toBe(true);
    handler(capture(CLAUDE_GENERATING, CLAUDE_2_1_282_BUSY_TITLES[1]));
    expect(tab.isBusy('claude')).toBe(true);
  });

  it('claude 2.1.282: a turn that ends in one burst and then goes quiet commits idle through the settle capture', async () => {
    vi.useFakeTimers();
    try {
      const { tab, handler } = make('claude');
      const reader = new HarnessScreenReader('pty-claude-quiet', 120, 10, handler);
      const emit = (data: string) => { messageBus.emit('pty', { type: 'data', id: 'pty-claude-quiet', data }); };
      emit(`\u{1B}]0;${CLAUDE_2_1_282_BUSY_TITLES[0]}\u{7}${CLAUDE_GENERATING.replaceAll('\n', '\r\n')}`);
      await vi.advanceTimersByTimeAsync(900);
      emit(`\u{1B}]0;${CLAUDE_2_1_282_BUSY_TITLES[1]}\u{7}`);
      await vi.advanceTimersByTimeAsync(900);
      expect(tab.isBusy('claude')).toBe(true);
      emit(`\u{1B}]0;${CLAUDE_IDLE_TITLE}\u{7}\u{1B}[2J\u{1B}[H${CLAUDE_PROMPT_BOX.replaceAll('\n', '\r\n')}`);
      await vi.advanceTimersByTimeAsync(1100);
      expect(tab.isBusy('claude')).toBe(true);
      await vi.advanceTimersByTimeAsync(1100);
      expect(tab.isBusy('claude')).toBe(false);
      expect(tab.deleteBusy).toHaveBeenCalledTimes(1);
      reader.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns undefined for a harness with no table entry', () => {
    const tab = { addBusy: vi.fn(), deleteBusy: vi.fn(), markUnread: vi.fn() };
    expect(busyStatusHandler('mystery', 'mystery', { tab } as unknown as Managers)).toBeUndefined();
  });

  it('claude: does not badge the tab unread when the ready transition\'s last line is a recap', () => {
    const { tab, handler } = make('claude');
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    handler(capture(CLAUDE_RECAP_PROMPT_BOX));
    handler(capture(CLAUDE_RECAP_PROMPT_BOX));
    expect(tab.deleteBusy).toHaveBeenCalledTimes(1);
    expect(tab.markUnread).not.toHaveBeenCalled();
  });

  it('claude: still badges unread for an ordinary (non-recap) ready transition', () => {
    const { tab, handler } = make('claude');
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    handler(capture(CLAUDE_PROMPT_BOX));
    handler(capture(CLAUDE_PROMPT_BOX));
    expect(tab.markUnread).toHaveBeenCalledTimes(1);
  });

  it('codex/opencode: a recap-shaped last line does not suppress markUnread (claude-only exemption)', () => {
    const opencodeRecap = capture('recap: fixed the thing\n > \n');
    const { tab, handler } = make('opencode');
    handler(capture(OPENCODE_PROGRESS));
    handler(opencodeRecap);
    handler(opencodeRecap);
    expect(tab.markUnread).toHaveBeenCalledTimes(1);
  });
});

describe('busyStatusHandler with a keep-alive module', () => {
  function makeWithKeepAlive(isKeepAliveTurn: () => boolean) {
    const busy = new Set<string>();
    const tabList = [{ label: 'claude', hasUnread: false }];
    const busyAtFeed: boolean[] = [];
    const tab = {
      tabs: tabList,
      byLabel: (label: string) => tabList.find((t) => t.label === label),
      isBusy: (label: string) => busy.has(label),
      addBusy: vi.fn((label: string) => { busy.add(label); }),
      deleteBusy: vi.fn((label: string) => { busy.delete(label); }),
      markUnread: vi.fn(),
      clearUnread: vi.fn(),
    };
    const keepAlive: KeepAliveHandle = {
      isKeepAliveTurn: vi.fn(isKeepAliveTurn),
      onCapture: vi.fn(),
      onCommittedBusy: vi.fn(() => { busyAtFeed.push(busy.has('claude')); }),
      state: vi.fn(() => 'active' as const),
      dispose: vi.fn(),
    };
    const busyHandler = busyStatusHandler('claude', 'claude', { tab } as unknown as Managers, undefined, keepAlive);
    if (!busyHandler) throw new Error('no busy entry for claude');
    const handler = (
      next: ScreenCapture,
      observation: CaptureObservation = detectCapture(next, 'claude', undefined, undefined),
    ) => { busyHandler(next, observation); };
    return { tab, handler, keepAlive, busyAtFeed };
  }

  it('classifies a keep-alive turn from its first busy capture and feeds committed busy around reporting, including an undefined transition', () => {
    const { tab, handler, keepAlive, busyAtFeed } = makeWithKeepAlive(() => true);

    handler(capture('anything', CLAUDE_BUSY_TITLE));
    // The keepUnread busy decision: the dot shows, and the badge is left alone. The busy flip reaches
    // the module before reporting (the tab is not busy yet) and again after it, so the classification
    // the ask reads is the one this capture opens.
    expect(tab.addBusy).toHaveBeenCalledOnce();
    expect(tab.clearUnread).not.toHaveBeenCalled();
    expect(keepAlive.isKeepAliveTurn).toHaveBeenCalledWith();
    expect(keepAlive.onCommittedBusy).toHaveBeenCalledTimes(2);
    expect(keepAlive.onCommittedBusy).toHaveBeenNthCalledWith(1, true);
    expect(keepAlive.onCommittedBusy).toHaveBeenNthCalledWith(2, true);
    expect(busyAtFeed).toEqual([false, true]);

    // The first ready capture only starts the debounce, so its transition is undefined — the committed
    // busy feed still reaches the module after reporting, still reporting busy.
    handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(tab.deleteBusy).not.toHaveBeenCalled();
    expect(keepAlive.onCommittedBusy).toHaveBeenCalledTimes(3);
    expect(keepAlive.onCommittedBusy).toHaveBeenLastCalledWith(true);

    handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(tab.deleteBusy).toHaveBeenCalledTimes(1);
    expect(tab.markUnread).not.toHaveBeenCalled();
    expect(keepAlive.onCommittedBusy).toHaveBeenLastCalledWith(false);
    expect(busyAtFeed).toEqual([false, true, true, false]);
  });

  it('passes a real (non-keep-alive) turn into observe unchanged', () => {
    const { tab, handler, keepAlive } = makeWithKeepAlive(() => false);

    handler(capture('anything', CLAUDE_BUSY_TITLE));
    expect(tab.clearUnread).toHaveBeenCalledOnce();
    handler(capture('anything', CLAUDE_IDLE_TITLE));
    handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(tab.markUnread).toHaveBeenCalledTimes(1);
    expect(keepAlive.onCommittedBusy).toHaveBeenLastCalledWith(false);
  });

  // Both frames classify busy for claude, so only the gate and parked halves of the pre-observe
  // condition keep the feed from firing early on them: the module hears about each exactly once,
  // from the after-report feed of the tracker's committed not-busy state.
  it.each([
    {
      variant: 'gate',
      frame: capture(' Do you want to proceed?\n ❯ 1. Yes\n   2. No'),
      observation: undefined,
    },
    {
      variant: 'parked',
      frame: capture('anything', CLAUDE_BUSY_TITLE),
      observation: { gate: false, stuck: false, parked: true, usageLimit: true },
    },
  ])('does not feed committed busy before observing a busy-classified $variant capture', ({ frame, observation }) => {
    const { handler, keepAlive, busyAtFeed } = makeWithKeepAlive(() => true);
    handler(frame, observation);
    expect(keepAlive.onCommittedBusy).toHaveBeenCalledTimes(1);
    expect(keepAlive.onCommittedBusy).toHaveBeenNthCalledWith(1, false);
    expect(busyAtFeed).toEqual([false]);
  });

  it('leaves a badged tab badged from the first busy capture of a real module keep-alive turn', () => {
    vi.useFakeTimers();
    const record = { label: 'claude', hasUnread: false };
    const busy = new Set<string>();
    const tab = {
      tabs: [record],
      byLabel: () => record,
      isBusy: (label: string) => busy.has(label),
      addBusy: vi.fn((label: string) => { busy.add(label); }),
      deleteBusy: vi.fn((label: string) => { busy.delete(label); }),
      markUnread: vi.fn(() => { record.hasUnread = true; }),
      clearUnread: vi.fn(() => { record.hasUnread = false; }),
    };
    const input = vi.fn((id: string, data: string) => { void id; void data; });
    const keepAlive = createKeepAlive({
      setting: { minutes: 1 },
      harnessName: 'claude',
      ptyId: 'p1',
      pty: { input },
      hasQuestion: () => false,
      onState: vi.fn(),
    });
    try {
      const busyHandler = busyStatusHandler('claude', 'claude', { tab } as unknown as Managers, undefined, keepAlive);
      if (!busyHandler) throw new Error('no busy entry for claude');
      const handler = (next: ScreenCapture) => { busyHandler(next, detectCapture(next, 'claude', undefined, undefined)); };

      // A counted submission, then a real turn ending at the prompt badges the tab and arms the
      // countdown. The ping lands one interval later, after its delayed Enter arms the classification.
      messageBus.emit('pty', { type: 'human-input', id: 'p1', data: 'x\r' });
      handler(capture('anything', CLAUDE_BUSY_TITLE));
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      expect(record.hasUnread).toBe(true);
      expect(tab.markUnread).toHaveBeenCalledTimes(1);
      expect(keepAlive.state()).toBe('active');
      vi.advanceTimersByTime(60_000);
      vi.advanceTimersByTime(50);
      expect(keepAlive.isKeepAliveTurn()).toBe(false);
      tab.clearUnread.mockClear();

      // The first busy capture of the ping's stretch already classifies keep-alive: the badge is
      // left in place, and the plain finish raises no second one.
      handler(capture('anything', CLAUDE_BUSY_TITLE));
      expect(tab.clearUnread).not.toHaveBeenCalled();
      expect(record.hasUnread).toBe(true);
      expect(keepAlive.isKeepAliveTurn()).toBe(true);
      handler(capture('anything', CLAUDE_BUSY_TITLE));
      expect(record.hasUnread).toBe(true);
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      expect(record.hasUnread).toBe(true);
      expect(tab.markUnread).toHaveBeenCalledTimes(1);
      expect(keepAlive.isKeepAliveTurn()).toBe(false);
    } finally {
      keepAlive.dispose();
      vi.useRealTimers();
    }
  });

  it('reactivates a paused real-module countdown after a submitted turn seen only in ready captures', () => {
    vi.useFakeTimers();
    const record = { label: 'claude', hasUnread: false };
    const busy = new Set<string>();
    const tab = {
      tabs: [record],
      byLabel: () => record,
      isBusy: (label: string) => busy.has(label),
      addBusy: vi.fn((label: string) => { busy.add(label); }),
      deleteBusy: vi.fn((label: string) => { busy.delete(label); }),
      markUnread: vi.fn(() => { record.hasUnread = true; }),
      clearUnread: vi.fn(() => { record.hasUnread = false; }),
    };
    const input = vi.fn((id: string, data: string) => { void id; void data; });
    const keepAlive = createKeepAlive({
      setting: { minutes: 1 },
      harnessName: 'claude',
      ptyId: 'p1',
      pty: { input },
      hasQuestion: () => false,
      onState: vi.fn(),
    });
    try {
      const busyHandler = busyStatusHandler('claude', 'claude', { tab } as unknown as Managers, undefined, keepAlive);
      if (!busyHandler) throw new Error('no busy entry for claude');
      const handler = (next: ScreenCapture) => { busyHandler(next, detectCapture(next, 'claude', undefined, undefined)); };

      // The first real turn is seen working and ending, which arms the countdown. A held draft
      // then lets the due ping drop to paused.
      messageBus.emit('pty', { type: 'human-input', id: 'p1', data: 'x\r' });
      handler(capture('anything', CLAUDE_BUSY_TITLE));
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      expect(keepAlive.state()).toBe('active');
      messageBus.emit('pty', { type: 'human-input', id: 'p1', data: 'hello' });
      vi.advanceTimersByTime(121_000);
      expect(keepAlive.state()).toBe('paused');

      // Submitting the held draft starts a real turn that finishes before any busy-classified
      // capture: only ready captures follow. The second one commits ready and reactivates.
      messageBus.emit('pty', { type: 'human-input', id: 'p1', data: '\r' });
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      expect(keepAlive.state()).toBe('paused');
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      expect(keepAlive.state()).toBe('active');
    } finally {
      keepAlive.dispose();
      vi.useRealTimers();
    }
  });

  // Each variant frame classifies busy, so a pre-observe feed on it would consume the landed ping's
  // pending classification and flip the module busy-to-ready within that one capture; the ping's
  // real busy stretch would then classify as a real turn and clear the badge.
  it.each([
    {
      variant: 'gate',
      frame: capture(' Do you want to proceed?\n ❯ 1. Yes\n   2. No'),
      observation: undefined,
    },
    {
      variant: 'parked',
      frame: capture('anything', CLAUDE_BUSY_TITLE),
      observation: { gate: false, stuck: false, parked: true, usageLimit: true },
    },
  ])('preserves a pending ping\'s classification across a busy-classified $variant capture so its busy stretch stays keep-alive', ({ frame, observation }) => {
    vi.useFakeTimers();
    const record = { label: 'claude', hasUnread: false };
    const busy = new Set<string>();
    const tab = {
      tabs: [record],
      byLabel: () => record,
      isBusy: (label: string) => busy.has(label),
      addBusy: vi.fn((label: string) => { busy.add(label); }),
      deleteBusy: vi.fn((label: string) => { busy.delete(label); }),
      markUnread: vi.fn(() => { record.hasUnread = true; }),
      clearUnread: vi.fn(() => { record.hasUnread = false; }),
    };
    const input = vi.fn((id: string, data: string) => { void id; void data; });
    const keepAlive = createKeepAlive({
      setting: { minutes: 1 },
      harnessName: 'claude',
      ptyId: 'p1',
      pty: { input },
      hasQuestion: () => false,
      onState: vi.fn(),
    });
    try {
      const busyHandler = busyStatusHandler('claude', 'claude', { tab } as unknown as Managers, undefined, keepAlive);
      if (!busyHandler) throw new Error('no busy entry for claude');
      const handler = (
        next: ScreenCapture,
        variantObservation: CaptureObservation = detectCapture(next, 'claude', undefined, undefined),
      ) => { busyHandler(next, variantObservation); };

      // The same landed ping as the case above: a counted real turn badges the tab and arms the
      // countdown, then the ping lands after its delayed Enter with classification still pending.
      messageBus.emit('pty', { type: 'human-input', id: 'p1', data: 'x\r' });
      handler(capture('anything', CLAUDE_BUSY_TITLE));
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      expect(record.hasUnread).toBe(true);
      expect(keepAlive.state()).toBe('active');
      vi.advanceTimersByTime(60_000);
      vi.advanceTimersByTime(50);
      expect(keepAlive.isKeepAliveTurn()).toBe(false);

      handler(frame, observation);
      expect(keepAlive.isKeepAliveTurn()).toBe(false);
      expect(record.hasUnread).toBe(true);
      tab.clearUnread.mockClear();
      tab.markUnread.mockClear();

      // The ping's busy stretch still classifies keep-alive from its first capture: the badge is
      // left in place, and the plain finish raises no second one.
      handler(capture('anything', CLAUDE_BUSY_TITLE));
      expect(tab.clearUnread).not.toHaveBeenCalled();
      expect(record.hasUnread).toBe(true);
      expect(keepAlive.isKeepAliveTurn()).toBe(true);
      handler(capture('anything', CLAUDE_BUSY_TITLE));
      expect(record.hasUnread).toBe(true);
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      handler(capture('anything', CLAUDE_IDLE_TITLE));
      expect(record.hasUnread).toBe(true);
      expect(tab.markUnread).not.toHaveBeenCalled();
      expect(keepAlive.isKeepAliveTurn()).toBe(false);
    } finally {
      keepAlive.dispose();
      vi.useRealTimers();
    }
  });
});

describe('busyStatusHandler state push', () => {
  function makeStateful(name: string, autoApprove = false) {
    const busy = new Set<string>();
    const tabs = [{ label: name, hasUnread: false }];
    const tab = {
      tabs,
      byLabel: (label: string) => tabs.find((t) => t.label === label),
      isBusy: (label: string) => busy.has(label),
      addBusy: (label: string) => { busy.add(label); },
      deleteBusy: (label: string) => { busy.delete(label); },
      markUnread: () => { tabs[0].hasUnread = true; },
      clearUnread: () => { tabs[0].hasUnread = false; },
    };
    const approver = autoApprove
      ? new HarnessAutoApprover({ harnessName: name, approve: vi.fn(), notify: vi.fn() })
      : undefined;
    const busyHandler = busyStatusHandler(name, name, { tab } as unknown as Managers);
    if (!busyHandler) throw new Error(`no busy entry for ${name}`);
    const handler = (next: ScreenCapture) => { busyHandler(next, detectCapture(next, name, approver, undefined)); };
    return { tabs, handler };
  }

  let dirtyCount = 0;
  let subscription: Subscription;

  beforeEach(() => {
    dirtyCount = 0;
    subscription = messageBus.on('state', 'dirty', () => { dirtyCount += 1; });
  });

  afterEach(() => { subscription.unsubscribe(); });

  it('pushes state when the harness turns busy', () => {
    const { handler } = makeStateful('claude');
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    expect(dirtyCount).toBe(1);
  });

  it('pushes state when the debounced ready transition commits', () => {
    const { handler } = makeStateful('claude');
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(dirtyCount).toBe(1);
    handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(dirtyCount).toBe(2);
  });

  it('does not push again while captures keep the same state', () => {
    const { handler } = makeStateful('claude');
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    expect(dirtyCount).toBe(1);
  });

  it('pushes state when a permission gate badges the tab unread', () => {
    const { tabs, handler } = makeStateful('claude');
    const gate = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';
    handler(capture(gate));
    expect(tabs[0].hasUnread).toBe(true);
    expect(dirtyCount).toBe(1);
  });

  it('clears a gate\'s unread badge once the harness resumes work after the prompt is answered', () => {
    const { tabs, handler } = makeStateful('claude');
    const gate = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';
    handler(capture(gate));
    expect(tabs[0].hasUnread).toBe(true);
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    expect(tabs[0].hasUnread).toBe(false);
    expect(dirtyCount).toBe(2);
  });

  it('clears an auto-approved gate\'s unread badge once the harness resumes work', () => {
    const { tabs, handler } = makeStateful('claude', true);
    const gate = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';
    for (let i = 0; i < 3; i++) handler(capture(gate));
    expect(tabs[0].hasUnread).toBe(false);
    handler(capture(gate));
    expect(tabs[0].hasUnread).toBe(true);
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    expect(tabs[0].hasUnread).toBe(false);
  });

  it('badges the tab unread when the debounced ready transition commits', () => {
    const { tabs, handler } = makeStateful('claude');
    handler(capture('anything', CLAUDE_BUSY_TITLE));
    handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(tabs[0].hasUnread).toBe(false);
    handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(tabs[0].hasUnread).toBe(true);
  });
});

// What the tab is recorded as is not whether a gate is on screen but whether anybody has to answer it —
// the same question `observe` is asked through `stuck`, from the same inputs. The launcher's needs-you
// tier reads it, so a gate the application is answering itself must not put a tab there.
describe('busyStatusHandler and the gate the user has to answer', () => {
  const GATE = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';

  function gated(name: string, autoApprove = false) {
    // A freshly spawned harness tab starts busy, the way the real spawn path leaves it.
    const busy = new Set([name]);
    const tabRecord = { label: name, hasUnread: false, runtime: { busy: false, context: [], queue: [] } as Tab['runtime'] };
    const tabs = [tabRecord];
    const tab = {
      tabs,
      byLabel: (label: string) => tabs.find((t) => t.label === label),
      isBusy: (label: string) => busy.has(label),
      addBusy: (label: string) => { busy.add(label); },
      deleteBusy: (label: string) => { busy.delete(label); },
      markUnread: () => { tabs[0].hasUnread = true; },
      clearUnread: () => { tabs[0].hasUnread = false; },
    };
    const approver = autoApprove
      ? new HarnessAutoApprover({ harnessName: name, approve: vi.fn(), notify: vi.fn() })
      : undefined;
    const busyHandler = busyStatusHandler(name, name, { tab } as unknown as Managers);
    if (!busyHandler) throw new Error(`no busy entry for ${name}`);
    const handler = (next: ScreenCapture) => { busyHandler(next, detectCapture(next, name, approver, undefined)); };
    return { tabs, handler };
  }

  let dirtyCount = 0;
  let subscription: Subscription;

  beforeEach(() => {
    dirtyCount = 0;
    subscription = messageBus.on('state', 'dirty', () => { dirtyCount += 1; });
  });

  afterEach(() => { subscription.unsubscribe(); });

  // The capture-order case: the approver has already seen this frame and is answering it, so nothing is
  // waiting on the user and the tier must stay down.
  it('records nothing to answer for a gate auto-approve is clearing', () => {
    const { tabs, handler } = gated('claude', true);
    handler(capture(GATE));

    expect(tabs[0].runtime?.gateNeedsUser).not.toBe(true);
    expect(dirtyCount).toBe(1);
  });

  // The identical gate outlasting three approvals is what makes the approver stand down, and that is
  // the case it does need the user — the same capture, read one step later, is the opposite answer.
  it('records the gate once the approver stands down on it', () => {
    const { tabs, handler } = gated('claude', true);
    for (let i = 0; i < 3; i++) handler(capture(GATE));
    expect(tabs[0].runtime?.gateNeedsUser).not.toBe(true);
    const before = dirtyCount;
    handler(capture(GATE));

    expect(tabs[0].runtime?.gateNeedsUser).toBe(true);
    expect(dirtyCount).toBe(before + 1);
  });

  it('records a gate with no approver at all', () => {
    const { tabs, handler } = gated('claude');
    handler(capture(GATE));

    expect(tabs[0].runtime?.gateNeedsUser).toBe(true);
  });

  it('records nothing once the gate clears', () => {
    const { tabs, handler } = gated('claude');
    handler(capture(GATE));
    expect(tabs[0].runtime?.gateNeedsUser).toBe(true);
    const before = dirtyCount;

    handler(capture('anything', CLAUDE_BUSY_TITLE));

    expect(tabs[0].runtime?.gateNeedsUser).toBe(false);
    expect(dirtyCount).toBe(before + 1);
  });
});

// The escalation is armed from `applyBusyTransition` — the one place a local capture and a remote
// harness's reported transition both arrive — and only when the badge was genuinely raised. These
// drive real captures through the real handler with the real notification path behind it, which is
// the only place the two halves meet.
describe('busyStatusHandler idle escalation', () => {
  const GATE = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';

  function make(name = 'claude', autoApprove = false) {
    vi.useFakeTimers();
    const janus = makeTab('janus', '#abc');
    const harness = makeTab(name, '#def');
    const tabs: Tab[] = [janus, harness];
    const input = vi.fn();
    let activeIndex = 0;
    const busyLabels = new Set<string>();
    const approver = autoApprove
      ? new HarnessAutoApprover({ harnessName: name, approve: vi.fn(), notify: vi.fn() })
      : undefined;
    const managers = {
      tab: {
        // The host fixture's own `markUnread` is inert; this one has to be real, because whether the
        // badge went up is exactly what decides whether an escalation is armed.
        ...fakeNotificationsHost(tabs),
        tabs,
        byLabel: (l: string) => tabs.find((t) => t.label === l),
        cur: () => tabs[activeIndex],
        append: vi.fn(),
        cwdOf: vi.fn(),
        isBusy: (l: string) => busyLabels.has(l),
        addBusy: (l: string) => { busyLabels.add(l); },
        deleteBusy: (l: string) => { busyLabels.delete(l); },
        markUnread: (l: string) => markUnreadTab(tabs, l, tabs[activeIndex].label),
        clearUnread: (l: string) => { clearUnreadTab(tabs, l); },
      },
      pty: {
        input,
        terminalIdFor: (label: string) => tabs.find((t) => t.label === label)?.harness?.ptyId,
        isRunningFor: (id: string, labels: string[]) => tabs.some((t) =>
          labels.includes(t.label) && t.harness?.ptyId === id && t.harness.status === 'running'),
      },
      questions: { pendingFor: vi.fn() },
      harness: { openDelegated: vi.fn(), latestScreenText: vi.fn() },
      notifications: new NotificationQueue(),
    } as unknown as Managers;
    // A stand-in whose parked state a case sets directly, rather than one that recognizes a limit itself.
    const resumer = { isParked: false, onCapture: () => {} };
    function wire(tab: Tab) {
      const id = `${tab.label}-pty`;
      tab.view = 'harness';
      tab.harness = { name, program: name, ptyId: '', status: 'provisioning' };
      const busy = busyStatusHandler(name, tab.label, managers, id);
      if (!busy) throw new Error(`no busy entry for ${name}`);
      tab.harness.ptyId = id;
      tab.harness.status = 'running';
      return (next: ScreenCapture) => {
        busy(next, detectCapture(next, name, approver, resumer as unknown as HarnessAutoResumer));
      };
    }
    const handler = wire(harness);
    const messages = () => managers.notifications.all.map((n) => n.message);
    current = managers;
    return {
      handler, harness, janus, managers, messages, tabs, resumer, wire, input,
      makeActive: (i: number) => { activeIndex = i; },
    };
  }

  let current: Managers | undefined;

  // Dispose before clearing the bus, the order `Controller.shutdown` uses: the escalation releases its
  // own badge-clear subscription, and the next case's first arm attaches a fresh one.
  afterEach(() => {
    if (current) {
      disposeHarnessDelegation(current);
      disposeHarnessIdleEscalations(current);
    }
    current = undefined;
    messageBus.clear();
    vi.useRealTimers();
  });

  function delegation(name = 'claude') {
    const fixture = make(name);
    const child = makeTab('child', '#fed');
    fixture.tabs.push(child);
    return { ...fixture, child, childHandler: fixture.wire(child) };
  }

  function launch(managers: Managers, tab: Tab, child?: Tab, events = false) {
    const service = localDelegationService(managers);
    const caller = identity(tab);
    const outcome = service.launch(caller, { harness: 'claude', command: 'task', events });
    if (!('receipt' in outcome)) throw new Error('Expected a run receipt');
    const record = service.get(outcome.receipt.runId);
    if (!record) throw new Error('Expected a run record');
    const childProcess = child && { ...identity(child), processId: child.harness!.ptyId };
    const now = new Date().toISOString();
    if (childProcess) attachRunChild(record, childProcess, now);
    transitionRun(record, { status: 'running', now });
    return { service, caller, record, settle: () => settleRun(record, {
      now: new Date().toISOString(),
      ...(childProcess ? { status: 'completed', from: childProcess, answer: 'done' } : { status: 'cancelled' }),
    }) };
  }

  function identity(tab: Tab) {
    return { label: tab.label, incarnation: tabIncarnation(tab) };
  }

  function ready(handler: (next: ScreenCapture) => void) {
    handler(capture(CLAUDE_PROMPT_BOX, CLAUDE_IDLE_TITLE));
  }

  function idle(handler: (next: ScreenCapture) => void) {
    handler(capture(CLAUDE_GENERATING, CLAUDE_BUSY_TITLE));
    ready(handler);
    ready(handler);
  }

  function expectQuiet(tab: Tab) {
    expect(tab.hasUnread).toBeFalsy();
    expect(tab.runtime?.idleEscalation).toBeUndefined();
  }

  function clearBadge(managers: Managers, tab: Tab) {
    managers.tab.clearUnread(tab.label);
    expectQuiet(tab);
  }

  const leaveBadge = () => {};

  it('looks up a newly created run service and keeps the idle caller and live child quiet', async () => {
    const { managers, harness, handler, child, childHandler, messages } = delegation();
    idle(handler);
    expect(harness.hasUnread).toBe(true);
    handler(capture(CLAUDE_GENERATING, CLAUDE_BUSY_TITLE));
    launch(managers, harness, child);

    idle(handler);
    idle(childHandler);
    for (const tab of [harness, child]) {
      expect(managers.tab.isBusy(tab.label)).toBe(false);
      expectQuiet(tab);
    }
    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS + 1);
    expect(messages()).toEqual([]);
  });

  it.each(['native', 'scheduled', undefined] as const)(
    'rechecks an idle usage-limit child after the same-stack continuation update (%s)', async (kind) => {
      const { managers, harness, handler, child, childHandler, messages } = delegation();
      const { record } = launch(managers, harness, child);
      idle(handler);
      idle(childHandler);
      await Promise.resolve();
      const resumeAt = new Date(Date.now() + 60_000).toISOString();
      pauseForUsageLimit(record, resumeAt, new Date().toISOString());
      record.continuation = kind && { kind, resumeAt };
      await Promise.resolve();

      expectQuiet(harness);
      expect(Boolean(child.hasUnread)).toBe(kind === undefined);
      expect(Boolean(child.runtime?.idleEscalation)).toBe(kind === undefined);
      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
      expect(messages()).toEqual(kind === undefined ? ["Agent 'child' is waiting"] : []);
    },
  );

  it.each(UNSCHEDULED_LIMITS)('badges a local %s child at an unscheduled limit and keeps its caller quiet', async (name, limit) => {
    const { managers, harness, handler, child, messages } = delegation(name);
    const { record } = launch(managers, harness, child);
    const id = child.harness!.ptyId;
    const { handler: onCapture, autoResumer } = captureWiring(managers, name, child.label, id, false, true);
    const reader = new HarnessScreenReader(id, 80, 24, onCapture);
    const schedule = { add: vi.fn(), get: () => [], cancel: vi.fn() };
    Object.assign(managers, { terminalRuntime: new Map([[id, { reader, autoResumer }]]), schedule });
    const stop = startContinuation(record, managers);
    expect(stop).toBeDefined();

    const feed = async (text: string) => {
      messageBus.emit('pty', { type: 'data', id, data: `\u{1B}]0;${CODEX_IDLE_TITLE}\u{7}\u{1B}[2J\u{1B}[H${text}` });
      await vi.advanceTimersByTimeAsync(2100);
    };
    try {
      idle(handler);
      await feed(limit);

      expect(record.status).toBe('waiting_for_usage_limit');
      expect(record).not.toHaveProperty('continuation');
      expect(record).not.toHaveProperty('resumeAt');
      expect(schedule.add).not.toHaveBeenCalled();
      expect(child.hasUnread).toBe(true);
      expectQuiet(harness);
      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
      expect(messages()).toEqual(["Agent 'child' is waiting"]);

      await feed('Ready for work');
      expect(record.status).toBe('running');
      expectQuiet(harness);
    } finally {
      stop?.();
      reader.dispose();
    }
  });

  it('checks a settled child independently as a caller and leaves its former parent waiting on event delivery', async () => {
    const { managers, harness, handler, child, childHandler, input } = delegation();
    const parentRun = launch(managers, harness, child, true);
    const nestedRun = launch(managers, child);
    idle(handler);
    idle(childHandler);
    parentRun.settle();
    await Promise.resolve();
    expectQuiet(child);

    nestedRun.settle();
    await Promise.resolve();
    expectQuiet(harness);
    expect(parentRun.record.events.entries.length).toBeGreaterThan(0);
    expect(input).not.toHaveBeenCalled();
    expect(child.hasUnread).toBe(true);
  });

  it.each(['caller', 'child'])('badges an unanswered gate immediately for a delegating %s', async (role) => {
    const { managers, harness, handler, child, childHandler, messages } = delegation();
    launch(managers, harness, child);
    const gated = role === 'caller' ? harness : child;
    const observe = role === 'caller' ? handler : childHandler;
    observe(capture(CLAUDE_GENERATING, CLAUDE_BUSY_TITLE));
    observe(capture(GATE));
    expect(managers.tab.isBusy(gated.label)).toBe(false);
    expect(gated.hasUnread).toBe(true);
    expect(gated.runtime?.idleEscalation).toBeDefined();
    expect(messages()).toEqual([]);
    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
    expect(messages()).toEqual([`Agent '${gated.label}' is waiting`]);
  });

  it.each([
    [false, () => {}],
    [true, (managers: Managers, tab: Tab) => { launch(managers, tab); }],
  ] as const)('waits for a caller-question write and two fresh captures (other run: %s)', async (otherRun, launchOther) => {
    const { managers, harness, handler, child, input, messages } = delegation();
    const { service, record } = launch(managers, harness, child);
    launchOther(managers, harness);
    idle(handler);
    service.callerWrites.pause();
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await Promise.resolve();
      ready(handler);
      expectQuiet(harness);
      expect(input).not.toHaveBeenCalled();
      service.callerWrites.resume();
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, expect.stringContaining('Delegated question'));
      ready(handler);
      expectQuiet(harness);
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expectQuiet(harness);
      ready(handler);
      expectQuiet(harness);
      ready(handler);
      expect(record.pendingClarification).toBeDefined();
      expect(Boolean(harness.hasUnread)).toBe(!otherRun);
      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
      expect(messages()).toEqual(otherRun ? [] : ["Agent 'claude' is waiting"]);
    } finally {
      signal.abort();
      await asked;
    }
  });

  it.each([
    ['before delivery', clearBadge, leaveBadge],
    ['during debounce', leaveBadge, clearBadge],
    ['never', leaveBadge, leaveBadge],
  ] as const)('keeps idle escalation tied to the live badge after delivery (read: %s)', async (readAt, beforeDelivery, duringDebounce) => {
    const { managers, harness, handler, child, input, messages } = delegation();
    idle(handler);
    expect(harness.hasUnread).toBe(true);
    const original = harness.runtime?.idleEscalation;
    expect(original).toBeDefined();
    const elapsed = 1000;
    await vi.advanceTimersByTimeAsync(elapsed);
    const readBeforeDelivery = readAt === 'before delivery';
    beforeDelivery(managers, harness);

    const { service, caller } = launch(managers, harness, child);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await Promise.resolve();
      expect(service.isOutstanding(caller.incarnation)).toBe(true);
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      expect(Boolean(harness.hasUnread)).toBe(!readBeforeDelivery);
      expect(harness.runtime?.idleEscalation).toBe(readBeforeDelivery ? undefined : original);
      ready(handler);
      expect(Boolean(harness.hasUnread)).toBe(!readBeforeDelivery);
      expect(harness.runtime?.idleEscalation).toBe(readBeforeDelivery ? undefined : original);
      duringDebounce(managers, harness);

      ready(handler);
      expect(harness.hasUnread).toBe(true);
      const read = readAt !== 'never';
      expect(harness.runtime?.idleEscalation).toBeDefined();
      expect(harness.runtime?.idleEscalation === original).toBe(!read);
      const remaining = HARNESS_IDLE_ESCALATION_MS - (read ? 0 : elapsed + ENTER_DELAY_MS);
      await vi.advanceTimersByTimeAsync(remaining - 1);
      expect(messages()).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(messages()).toEqual(["Agent 'claude' is waiting"]);
    } finally {
      signal.abort();
      await asked;
    }
  });

  it('badges the first unanswered gate after delivery and keeps its escalation deadline', async () => {
    const { managers, harness, handler, child, input, messages } = delegation();
    idle(handler);
    expect(harness.hasUnread).toBe(true);
    const original = harness.runtime?.idleEscalation;
    expect(original).toBeDefined();
    managers.tab.clearUnread(harness.label);
    expectQuiet(harness);

    const { service, caller } = launch(managers, harness, child);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      expectQuiet(harness);

      const gate = capture(GATE);
      handler(gate);
      expect(harness.hasUnread).toBe(true);
      const escalation = harness.runtime?.idleEscalation;
      expect(escalation).toBeDefined();
      expect(escalation).not.toBe(original);

      await vi.advanceTimersByTimeAsync(1000);
      handler(gate);
      expect(harness.hasUnread).toBe(true);
      expect(harness.runtime?.idleEscalation).toBe(escalation);
      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS - 1001);
      expect(messages()).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(messages()).toEqual(["Agent 'claude' is waiting"]);
    } finally {
      signal.abort();
      await asked;
    }
  });

  const replacementPrompts = {
    claude: (file: string, redraw: string) => [
      'Bash command', '', '  cat ' + file, '', GATE, '', 'Esc to cancel', redraw,
    ].join('\n'),
    codex: (file: string, redraw: string) => [
      redraw, 'Would you like to run the following command?', '', '  cat ' + file, '',
      '› 1. Yes, proceed', '  2. No', '', 'Press Enter to confirm · Esc to cancel',
    ].join('\n'),
    opencode: (file: string, redraw: string) => [
      '┃  △ Permission required                      ' + redraw,
      '┃    $ cat ' + file,
      '┃                                             ' + redraw,
      '┃  Allow once   Allow always   Reject         ⇆ select  enter confirm',
    ].join('\n'),
  };

  it.each(Object.entries(replacementPrompts))('%s badges a different request after delivered input even when the choices match', async (name, prompt) => {
    const { managers, harness, handler, child, input, messages } = delegation(name);
    handler(capture(prompt('first.txt', 'Old surrounding output?')));
    expect(harness.hasUnread).toBe(true);
    managers.tab.clearUnread(harness.label);
    expectQuiet(harness);

    const { service, caller } = launch(managers, harness, child);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      handler(capture(prompt('first.txt', 'New surrounding output?')));
      expectQuiet(harness);

      handler(capture(prompt('second.txt', 'New surrounding output?')));
      expect(harness.hasUnread).toBe(true);
      const escalation = harness.runtime?.idleEscalation;
      expect(escalation).toBeDefined();
      await vi.advanceTimersByTimeAsync(1000);
      handler(capture(prompt('second.txt', 'Another redraw?')));
      expect(harness.runtime?.idleEscalation).toBe(escalation);
      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS - 1001);
      expect(messages()).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(messages()).toEqual(["Agent '" + name + "' is waiting"]);
    } finally {
      signal.abort();
      await asked;
    }
  });

  const codexTitleLikeBodyPrompt = (file: string, redraw: string) => [
    redraw, 'Would you like to run the following command?', '', '  cat ' + file, '  Would you like to make the following edits?', '',
    '› 1. Yes, proceed', '  2. No', '', 'Press Enter to confirm · Esc to cancel',
  ].join('\n');

  it('codex badges a changed command above a title-like body row after delivered input', async () => {
    const { managers, harness, handler, child, input } = delegation('codex');
    handler(capture(codexTitleLikeBodyPrompt('first.txt', 'Old surrounding output?')));
    expect(harness.hasUnread).toBe(true);
    managers.tab.clearUnread(harness.label);
    expectQuiet(harness);

    const { service, caller } = launch(managers, harness, child);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      handler(capture(codexTitleLikeBodyPrompt('second.txt', 'New surrounding output?')));
      expect(harness.hasUnread).toBe(true);
      const escalation = harness.runtime?.idleEscalation;
      expect(escalation).toBeDefined();
      await vi.advanceTimersByTimeAsync(1000);
      handler(capture(codexTitleLikeBodyPrompt('second.txt', 'Another redraw?')));
      expect(harness.runtime?.idleEscalation).toBe(escalation);
    } finally {
      signal.abort();
      await asked;
    }
  });

  const spacedOpencodePrompt = (detail: string, sidebar: string) => [
    '┃  △ Permission required                                  ' + sidebar,
    '┃    $ printf "%s        %s" left ' + detail,
    '┃                                                         ' + sidebar,
    '┃  Allow once   Allow always   Reject         ⇆ select  enter confirm',
  ].join('\n');

  it('opencode badges a request detail after a run of spaces and keeps the request through sidebar redraws', async () => {
    const { managers, harness, handler, child, input } = delegation('opencode');
    handler(capture(spacedOpencodePrompt('first.txt', 'Old sidebar')));
    expect(harness.hasUnread).toBe(true);
    managers.tab.clearUnread(harness.label);
    expectQuiet(harness);

    const { service, caller } = launch(managers, harness, child);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      handler(capture(spacedOpencodePrompt('first.txt', 'New sidebar')));
      expectQuiet(harness);

      handler(capture(spacedOpencodePrompt('second.txt', 'New sidebar')));
      expect(harness.hasUnread).toBe(true);
      const escalation = harness.runtime?.idleEscalation;
      expect(escalation).toBeDefined();
      await vi.advanceTimersByTimeAsync(1000);
      handler(capture(spacedOpencodePrompt('second.txt', 'Another sidebar')));
      expect(harness.runtime?.idleEscalation).toBe(escalation);
    } finally {
      signal.abort();
      await asked;
    }
  });

  const clippedClaudePrompt = (file: string) => [
    '  cat ' + file, '  Print the ' + file + ' file', '', GATE, '', 'Esc to cancel',
  ].join('\n');

  const claudeHeadingCases: Array<[string, string, string, string, boolean]> = [
    ['a different command beneath a clipped heading', clippedClaudePrompt('first.txt'), clippedClaudePrompt('first.txt'), clippedClaudePrompt('second.txt'), true],
    ['an unchanged request whose heading goes out of view', 'Bash command\n' + clippedClaudePrompt('first.txt'), clippedClaudePrompt('first.txt'), clippedClaudePrompt('first.txt'), false],
    ['changing transcript rows above the question', '● Ran one\n  ⎿  one\n' + GATE, '● Ran two\n  ⎿  two\n' + GATE, '● Ran three\n  ⎿  three\n' + GATE, false],
  ];

  it.each(claudeHeadingCases)('claude compares %s after delivered input', async (_name, before, redraw, after, badges) => {
    const { managers, harness, handler, child, input } = delegation();
    handler(capture(before));
    expect(harness.hasUnread).toBe(true);
    managers.tab.clearUnread(harness.label);
    expectQuiet(harness);

    const { service, caller } = launch(managers, harness, child);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      handler(capture(redraw));
      expectQuiet(harness);

      handler(capture(after));
      expect(Boolean(harness.hasUnread)).toBe(badges);
      expect(harness.runtime?.idleEscalation !== undefined).toBe(badges);
    } finally {
      signal.abort();
      await asked;
    }
  });

  it.each([
    [true, clearBadge],
    [false, leaveBadge],
  ] as const)('keeps a continuing gate badge and deadline tied to whether it was read (%s)', async (read, readBadge) => {
    const { managers, harness, handler, child, input, messages } = delegation();
    const gate = capture(GATE);
    handler(gate);
    expect(harness.hasUnread).toBe(true);
    const original = harness.runtime?.idleEscalation;
    expect(original).toBeDefined();
    const elapsed = 1000;
    await vi.advanceTimersByTimeAsync(elapsed);
    readBadge(managers, harness);

    const { service, caller } = launch(managers, harness, child);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(false);

      handler(capture(GATE + '\n  9 tasks (8 done)\n  ✔ Update the test'));
      handler(gate);
      expect(harness.runtime?.gateNeedsUser).toBe(true);
      expect(Boolean(harness.hasUnread)).toBe(!read);
      expect(harness.runtime?.idleEscalation).toBe(read ? undefined : original);

      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS - elapsed - ENTER_DELAY_MS - 1);
      expect(messages()).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      const notices = read ? [] : ["Agent 'claude' is waiting"];
      expect(messages()).toEqual(notices);
      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
      expect(messages()).toEqual(notices);
    } finally {
      signal.abort();
      await asked;
    }
  });

  it('replaces the pending idle deadline when the last run settles after a suppressed delivery commit', async () => {
    const { managers, harness, handler, child, input, messages } = delegation();
    idle(handler);
    const original = harness.runtime?.idleEscalation;
    expect(original).toBeDefined();
    const elapsed = 1000;
    await vi.advanceTimersByTimeAsync(elapsed);

    const { service, caller } = launch(managers, harness, child);
    const other = launch(managers, harness);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(true);
      ready(handler);
      ready(handler);
      expect(harness.hasUnread).toBe(true);
      expect(harness.runtime?.idleEscalation).toBe(original);

      other.settle();
      await Promise.resolve();
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      expect(harness.hasUnread).toBe(true);
      expect(harness.runtime?.idleEscalation).toBeDefined();
      expect(harness.runtime?.idleEscalation).not.toBe(original);
      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS - elapsed - ENTER_DELAY_MS);
      expect(messages()).toEqual([]);
      await vi.advanceTimersByTimeAsync(elapsed + ENTER_DELAY_MS - 1);
      expect(messages()).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(messages()).toEqual(["Agent 'claude' is waiting"]);
    } finally {
      signal.abort();
      await asked;
    }
  });

  it.each([false, true])('keeps an unread deadline across a second delivery after a suppressed commit (read: %s)', async (read) => {
    const { managers, harness, handler, child, input, messages } = delegation();
    idle(handler);
    const badgedAt = Date.now();
    const original = harness.runtime?.idleEscalation;
    expect(original).toBeDefined();
    const other = launch(managers, harness, undefined, true);
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS + ENTER_DELAY_MS);
    expect(other.record.events.entries).toEqual([]);
    expect(harness.runtime?.idleEscalation).toBe(original);

    const { service, caller } = launch(managers, harness, child);
    const signal = new AbortController();
    const asked = askCaller(managers, service, identity(child), { tab: child.label, kind: 'ask', question: 'Which port?' }, signal.signal);
    try {
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, '\r');
      expect(service.isOutstanding(caller.incarnation)).toBe(true);
      ready(handler);
      ready(handler);
      expect(harness.hasUnread).toBe(true);
      expect(harness.runtime?.idleEscalation).toBe(original);

      other.settle();
      await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS + ENTER_DELAY_MS);
      expect(input).toHaveBeenCalledWith(harness.harness?.ptyId, expect.stringContaining('event terminal'));
      expect(other.record.events.entries).toEqual([]);
      expect(service.isOutstanding(caller.incarnation)).toBe(false);
      expect(harness.runtime?.idleEscalation).toBe(original);
      if (read) {
        managers.tab.clearUnread(harness.label);
        expectQuiet(harness);
      }
      ready(handler);
      ready(handler);
      expect(harness.hasUnread).toBe(true);
      const escalation = harness.runtime?.idleEscalation;
      expect(escalation).toBeDefined();
      expect(escalation === original).toBe(!read);

      const remaining = read ? HARNESS_IDLE_ESCALATION_MS : badgedAt + HARNESS_IDLE_ESCALATION_MS - Date.now();
      await vi.advanceTimersByTimeAsync(remaining - 1);
      expect(messages()).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(messages()).toEqual(["Agent 'claude' is waiting"]);
    } finally {
      signal.abort();
      await asked;
    }
  });

  it.each([false, true])('badges at the last events-off settlement without a new capture (resumes work: %s)', async (resumes) => {
    const { managers, harness, handler, messages } = make();
    const first = launch(managers, harness);
    const last = launch(managers, harness);
    idle(handler);
    first.settle();
    await Promise.resolve();
    expectQuiet(harness);
    const dirty = vi.fn();
    const subscription = messageBus.on('state', 'dirty', dirty);
    try {
      last.settle();
      await Promise.resolve();
      expect(harness.hasUnread).toBe(true);
      expect(dirty).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS - 1);
      expect(messages()).toEqual([]);
      if (resumes) {
        handler(capture(CLAUDE_GENERATING, CLAUDE_BUSY_TITLE));
        expectQuiet(harness);
      }
      await vi.advanceTimersByTimeAsync(1);
      expect(messages()).toEqual(resumes ? [] : ["Agent 'claude' is waiting"]);
    } finally {
      subscription.unsubscribe();
    }
  });

  // Holds a terminal event behind paused caller writes, then lets it go through the given paste.
  async function releaseHeldTerminal(paste?: () => boolean) {
    const fixture = delegation();
    const { managers, harness, handler, child, input } = fixture;
    const { record, settle, service } = launch(managers, harness, child, true);
    idle(handler);
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS + ENTER_DELAY_MS);
    expect(record.events.entries).toEqual([]);
    ready(handler);
    ready(handler);

    service.callerWrites.pause();
    settle();
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS);
    expect(record.events.entries).toEqual([expect.objectContaining({ event: 'terminal' })]);
    expectQuiet(harness);
    if (paste) input.mockImplementationOnce(paste);
    service.callerWrites.resume();
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS);
    expect(record.events.entries).toEqual([]);
    expect(input).toHaveBeenLastCalledWith(harness.harness?.ptyId, expect.stringContaining('event terminal'));
    return fixture;
  }

  it('holds a terminal event through delivery or a failed paste (failure: none)', async () => {
    const { harness, handler, messages } = await releaseHeldTerminal();
    expectQuiet(harness);
    ready(handler);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expectQuiet(harness);
    ready(handler);
    expectQuiet(harness);
    handler(capture(CLAUDE_GENERATING, CLAUDE_BUSY_TITLE));
    ready(handler);
    expectQuiet(harness);
    ready(handler);
    expect(harness.hasUnread).toBe(true);
    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
    expect(messages()).toContain("Agent 'claude' is waiting");
  });

  it.each([
    ['thrown', () => { throw new Error('paste failed'); }],
    ['rejected', () => false],
  ])('holds a terminal event through delivery or a failed paste (failure: %s)', async (_failure, paste) => {
    const { harness, messages } = await releaseHeldTerminal(paste);
    expect(harness.hasUnread).toBe(true);
    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
    expect(messages()).toContain("Agent 'claude' is waiting");
  });

  it('ignores a queued signal and old captures after a same-label replacement', async () => {
    const { managers, harness, handler, tabs, wire } = make();
    const { settle } = launch(managers, harness);
    idle(handler);
    await Promise.resolve();
    settle();
    const replacement = makeTab(harness.label, '#fed');
    tabs[tabs.indexOf(harness)] = replacement;
    wire(replacement);
    const recheck = vi.spyOn(tabRuntime(replacement), 'recheckBusyDelegation');
    await Promise.resolve();
    idle(handler);
    expect(recheck).not.toHaveBeenCalled();
    expect(managers.tab.isBusy(replacement.label)).toBe(false);
    expectQuiet(replacement);
  });

  it('makes a recheck queued before disposal inert', async () => {
    const { managers, harness, handler } = make();
    const { settle } = launch(managers, harness);
    idle(handler);
    await Promise.resolve();
    settle();
    disposeHarnessDelegation(managers);
    await Promise.resolve();
    expectQuiet(harness);
  });

  it.each(['closing', 'terminated', 'new PTY'] as const)('ignores rechecks and captures for a %s session', async (state) => {
    const { managers, harness, handler } = make();
    const { settle } = launch(managers, harness);
    idle(handler);
    await Promise.resolve();
    settle();
    switch (state) {
      case 'closing': { tabRuntime(harness).closing = true; break; }
      case 'terminated': { harness.sessionTerminated = 'exited'; break; }
      case 'new PTY': { harness.harness!.ptyId = 'replacement-pty'; break; }
    }
    await Promise.resolve();
    idle(handler);
    expect(managers.tab.isBusy(harness.label)).toBe(false);
    expectQuiet(harness);
  });

  it('does not badge or start the clock when settlement rechecks the visible caller', async () => {
    const { managers, harness, handler, makeActive, messages } = make();
    const { settle } = launch(managers, harness);
    idle(handler);
    settle();
    makeActive(1);
    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
    expectQuiet(harness);
    expect(messages()).toEqual([]);
  });

  it('keeps the original escalation when a previously badged caller starts and settles a run', async () => {
    const { managers, harness, handler, messages } = make();
    idle(handler);
    const escalation = harness.runtime?.idleEscalation;
    expect(escalation).toBeDefined();
    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS - 1);
    const { settle } = launch(managers, harness);
    ready(handler);
    expect(harness.hasUnread).toBe(true);
    settle();
    await Promise.resolve();
    expect(harness.runtime?.idleEscalation).toBe(escalation);
    await vi.advanceTimersByTimeAsync(1);
    expect(messages()).toEqual(["Agent 'claude' is waiting"]);
  });

  it('notifies a hidden tab 30s after the debounced ready transition commits, and not before', () => {
    const fixture = make();
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(fixture.messages()).toEqual([]);

    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS - 1);
    expect(fixture.messages()).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(fixture.messages()).toEqual(["Agent 'claude' is waiting"]);
  });

  it('arms nothing for the first transient ready capture that only starts the debounce', () => {
    const fixture = make();
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));

    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS * 2);
    expect(fixture.messages()).toEqual([]);
  });

  it('arms for an unanswered permission gate, which stops the dot without the debounce', () => {
    const fixture = make();
    fixture.handler(capture(GATE));

    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS);
    expect(fixture.messages()).toEqual(["Agent 'claude' is waiting"]);
  });

  it('arms nothing for a tab parked on a scheduled resume, which the app is recovering itself', () => {
    const fixture = make();
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    fixture.resumer.isParked = true;
    fixture.handler(capture('You have hit your usage limit, try again at 1:20 PM'));

    expect(fixture.harness.hasUnread).toBeUndefined();
    expect(fixture.managers.tab.isBusy('claude')).toBe(false);
    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS * 2);
    expect(fixture.messages()).toEqual([]);
  });

  it('badges a limit the app will not schedule a resume for, exactly as it does today', () => {
    const fixture = make();
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    const limited = capture('You have hit your usage limit. Try again later.', CLAUDE_IDLE_TITLE);
    fixture.handler(limited);
    fixture.handler(limited);
    expect(fixture.harness.hasUnread).toBe(true);
  });

  it('arms for nothing on a tab the user is looking at', () => {
    const fixture = make();
    fixture.makeActive(1);
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(fixture.harness.hasUnread).toBeUndefined();

    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS * 2);
    expect(fixture.messages()).toEqual([]);
  });

  it('arms for nothing on a claude recap, which is badged-exempt', () => {
    const fixture = make();
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    fixture.handler(capture(CLAUDE_RECAP_PROMPT_BOX));
    fixture.handler(capture(CLAUDE_RECAP_PROMPT_BOX));
    expect(fixture.harness.hasUnread).toBeUndefined();

    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS * 2);
    expect(fixture.messages()).toEqual([]);
  });

  it('cancels when the harness goes back to work', () => {
    const fixture = make();
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));

    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS * 2);
    expect(fixture.messages()).toEqual([]);
  });

  // The case above passes either way: with the badge down, the fire-time check discards the
  // escalation whether or not anything cancelled it. Re-raising the badge behind that check's back
  // leaves the `tabs: unread-cleared` subscription as the only thing that can stop it, so this fails
  // if that listener is gone.
  it('cancels on the badge-clear signal even when the badge comes back', () => {
    const fixture = make();
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    // Deliberate, not a setup slip: the escalation must not be rescued by the badge being back.
    fixture.harness.hasUnread = true;

    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS * 2);
    expect(fixture.messages()).toEqual([]);
  });

  it('cancels when the tab is dwelt on and the badge comes off', () => {
    const fixture = make();
    fixture.handler(capture('anything', CLAUDE_BUSY_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    fixture.handler(capture('anything', CLAUDE_IDLE_TITLE));
    expect(fixture.harness.hasUnread).toBe(true);

    // What a completed unread dwell does, three seconds after the user goes to the tab.
    clearUnreadTab(fixture.tabs ?? [], 'claude');
    vi.advanceTimersByTime(HARNESS_IDLE_ESCALATION_MS * 2);
    expect(fixture.messages()).toEqual([]);
  });

  it('keeps a raised badge and its idle escalation deadline across a marked busy transition', async () => {
    const { managers, harness, handler, messages } = make();
    idle(handler);
    expect(harness.hasUnread).toBe(true);
    const original = harness.runtime?.idleEscalation;
    expect(original).toBeDefined();

    applyBusyTransition(managers, harness.label, { busy: true, unread: false, keepUnread: true });
    expect(managers.tab.isBusy(harness.label)).toBe(true);
    expect(harness.hasUnread).toBe(true);
    expect(harness.runtime?.idleEscalation).toBe(original);

    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS - 1);
    expect(messages()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(messages()).toEqual(["Agent 'claude' is waiting"]);
    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS);
    expect(messages()).toEqual(["Agent 'claude' is waiting"]);
  });

  it('raises no badge and arms nothing for a marked busy then plain ready on an unbadged hidden tab', async () => {
    const { managers, harness, messages } = make();
    applyBusyTransition(managers, harness.label, { busy: true, unread: false, keepUnread: true });
    expect(managers.tab.isBusy(harness.label)).toBe(true);
    applyBusyTransition(managers, harness.label, { busy: false, unread: false });
    expect(managers.tab.isBusy(harness.label)).toBe(false);
    expect(harness.hasUnread).toBeFalsy();
    expect(harness.runtime?.idleEscalation).toBeUndefined();
    await vi.advanceTimersByTimeAsync(HARNESS_IDLE_ESCALATION_MS * 2);
    expect(messages()).toEqual([]);
  });
});
