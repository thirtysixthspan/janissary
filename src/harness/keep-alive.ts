import { messageBus } from '../bus.js';
import { typeIntoHarness, type HarnessPty } from './input.js';
import { advanceKeepAliveDraft, type KeepAliveDraftState } from './keep-alive-keys.js';
import { createUnobservedTurnTracker } from './keep-alive-unobserved.js';
import type { KeepAliveSetting, KeepAliveState } from './keep-alive-setting.js';

export const KEEP_ALIVE_PROMPT = 'Keep-alive ping. Do no work and use no tools. Reply with exactly: OK';

export type KeepAliveOptions = {
  setting: KeepAliveSetting;
  harnessName: string;
  ptyId: string;
  pty: HarnessPty;
  hasQuestion: () => boolean;
  onState: (state: KeepAliveState) => void;
};

export type KeepAliveCaptureFacts = {
  gate: boolean;
  parked: boolean;
  usageLimit: boolean;
};

export type KeepAliveHandle = {
  isKeepAliveTurn: () => boolean;
  onCapture: (facts: KeepAliveCaptureFacts) => void;
  onCommittedBusy: (busy: boolean) => void;
  state: () => KeepAliveState;
  dispose: () => void;
};

// One in-flight ping. `ownEventConsumed` and `superseded` are tracked apart from the
// submitted callback because that callback alone does not prove this ping landed:
// `ownEventConsumed` records that the first `prompt-submitted` raised while this attempt
// was pending was consumed as its own, and `superseded` records that tick dropped the
// attempt after its window (see tick) before its write finished.
type SendAttempt = { ownEventConsumed: boolean; superseded: boolean };
type TurnKind = 'real' | 'keepAlive';

// How long a due or sent ping may wait before tick drops it and pauses. The comparisons
// in tick are strict, so exactly one minute after due or sent is still inside the window.
const DROP_AFTER_MS = 60_000;

// One harness's keep-alive countdown and turn classification. The caller feeds it each
// capture's gate/parked/usage-limit facts and each committed busy feed; it subscribes to
// the PTY's `human-input` and `prompt-submitted` events and types the ping through
// `typeIntoHarness`. It reports `waiting` until the first real turn ends (or a gate or
// usage-limit capture starts the countdown first), `active` while a countdown runs or
// its ping is being answered, `paused` after a dropped ping, and
// `ended` once the limit passes. One one-second tick compares the wall clock with the
// due time, the awaiting-sent time, and the limit, so machine sleep is handled by the
// same checks as a prompt held past its window: a late ping is dropped, never sent as a
// catch-up.
export function createKeepAlive(options: KeepAliveOptions): KeepAliveHandle {
  const intervalMs = options.setting.minutes * 60_000;
  const limitAt = options.setting.limitMinutes === undefined
    ? undefined
    : Date.now() + options.setting.limitMinutes * 60_000;
  let currentState: KeepAliveState = 'waiting';
  let disposed = false;
  // The wall-clock instant the next ping comes due. Cleared when a ping lands or drops,
  // so a stale due time can never refire; while a ping is awaiting its busy stretch,
  // `awaitingSentAt` owns the drop window instead.
  let dueAt: number | undefined;
  // Starts true, like `BusyTracker`: the harness is busy from launch, so its first
  // not-busy feed is the startup stretch ending (a busy-to-ready edge), not a repeat
  // feed to ignore — and `blocked()` correctly treats the harness as busy until then.
  let committedBusy = true;
  let facts: KeepAliveCaptureFacts = { gate: false, parked: false, usageLimit: false };
  let draft: KeepAliveDraftState = { hasDraft: false, inPaste: false, pendingEscape: '' };
  // The ready latch: set by a not-busy feed or by a gate, parked, or usage-limit capture
  // fact, and never cleared. Once set, a bare Enter counts as a submission (see the
  // human-input subscription); before it, a bare Enter does not, so dismissing a startup
  // dialog cannot look like a prompt. Typed content plus Enter counts either way.
  let ready = false;
  // Whether any submission has ever counted. Gates the first activation from `waiting`
  // and is never cleared: later activations come from turn ends, not from re-proving one.
  let countedSubmission = false;
  // Whether another submission has counted since the current ping's send attempt began.
  // Reset by every `trySend`; it is what makes a busy stretch that follows a ping real
  // rather than keep-alive when something else was submitted in between.
  let otherSubmissionSinceOwn = false;
  // The kind of the busy stretch in progress. Starts `'real'` because the stretch in
  // progress at launch is the harness's startup stretch, which no ping sent; `undefined`
  // is reserved for between stretches, after a ready edge clears it and before the next
  // busy flip sets it again.
  let turnKind: TurnKind | undefined = 'real';
  // When the current ping was sent and is awaiting its busy stretch. Set only by
  // `finishAttempt` for a landed ping, consumed (cleared) by the busy flip that
  // classifies the stretch it opens, and cleared by the sent-but-no-busy drop in tick.
  let awaitingSentAt: number | undefined;
  const unobservedTurn = createUnobservedTurnTracker();
  let sendAttempt: SendAttempt | undefined;

  function reportState(next: KeepAliveState): void {
    if (currentState === next) return;
    currentState = next;
    options.onState(next);
  }

  // A submission that counts: the user's counted Enter, or any automated
  // `prompt-submitted` not consumed as this ping's own. It records that a submission has
  // counted, marks this send attempt as no longer the latest submission, and reclassifies
  // a keep-alive stretch already in progress as real at once. A content or automated
  // submission made while not busy also opens an unobserved turn, whose end the repeated
  // not-busy feeds in `onCommittedBusy` can commit without any busy-classified capture.
  function recordCountedSubmission(opensUnobservedTurn: boolean): void {
    countedSubmission = true;
    otherSubmissionSinceOwn = true;
    if (turnKind === 'keepAlive') turnKind = 'real';
    if (opensUnobservedTurn && !committedBusy) unobservedTurn.start();
  }

  // Resolve one send attempt from `typeIntoHarness`'s submitted callback. Only an
  // attempt that is still current, was not superseded by tick's drop, reports submitted,
  // and consumed its own `prompt-submitted` event arms `awaitingSentAt`; the callback
  // alone is not proof this ping landed (its Enter may have gone unwritten, or its own
  // event never arrived). Any other outcome arms nothing and leaves `dueAt` standing, so
  // tick retries on a later tick inside the same window.
  function finishAttempt(attempt: SendAttempt, submitted: boolean): void {
    if (disposed || sendAttempt !== attempt) return;
    sendAttempt = undefined;
    if (attempt.superseded || !submitted || !attempt.ownEventConsumed) return;
    awaitingSentAt = Date.now();
    dueAt = undefined;
  }

  // Whether a due ping may not be typed right now: unsent draft, a gate, parked, or
  // usage-limit screen, a committed-busy harness, another writer holding or waiting at
  // the boundary, or a pending question. Asked afresh on every tick — the question check
  // in particular has no capture feed to rely on — and holding here never drops the ping
  // by itself; tick's one-minute window does that.
  function blocked(): boolean {
    return draft.hasDraft
      || facts.gate
      || facts.parked
      || facts.usageLimit
      || committedBusy
      || options.pty.boundary?.hasWriter(options.ptyId) === true
      || options.hasQuestion();
  }

  // Begin a ping. `otherSubmissionSinceOwn` resets here, before the write, so the
  // stretch this ping opens is classified against only the submissions that follow it.
  // A synchronous throw from the paste write clears the attempt if it is still current
  // and leaves `dueAt` standing for the next tick's retry; an async refusal resolves
  // through `finishAttempt` the same way.
  function trySend(): void {
    const attempt: SendAttempt = { ownEventConsumed: false, superseded: false };
    sendAttempt = attempt;
    otherSubmissionSinceOwn = false;
    try {
      typeIntoHarness(
        options.pty, options.ptyId, options.harnessName, KEEP_ALIVE_PROMPT,
        (submitted) => { finishAttempt(attempt, submitted); }, true,
      );
    } catch {
      if (sendAttempt === attempt) sendAttempt = undefined;
    }
  }

  // The one-second check, in a fixed order: the limit wins over everything, including a
  // due send; then a sent-but-awaiting ping's drop window; then an unsent ping's drop
  // window; only then a fresh send. Reordering these changes which outcome a stale ping
  // gets, not just when it is noticed.
  function tick(): void {
    if (disposed) return;
    const now = Date.now();
    if (limitAt !== undefined && now >= limitAt) {
      reportState('ended');
      return;
    }
    if (currentState === 'ended') return;
    // A sent ping awaiting its busy stretch owns the tick until that stretch classifies
    // it or this drop clears the pending classification and pauses; no new ping starts.
    if (awaitingSentAt !== undefined) {
      if (now > awaitingSentAt + DROP_AFTER_MS) {
        awaitingSentAt = undefined;
        dueAt = undefined;
        reportState('paused');
      }
      return;
    }
    if (currentState !== 'active' || dueAt === undefined) return;
    if (now > dueAt + DROP_AFTER_MS) {
      // Supersede rather than clear a still-pending attempt: when its write eventually
      // completes, its `prompt-submitted` is still consumed as its own instead of
      // counting as another submission, and `finishAttempt` then arms nothing.
      if (sendAttempt !== undefined) sendAttempt.superseded = true;
      dueAt = undefined;
      reportState('paused');
      return;
    }
    if (now < dueAt || sendAttempt !== undefined || blocked()) return;
    trySend();
  }

  // A busy-to-ready edge, handed the kind captured before `turnKind` was cleared.
  // `waiting` activates only on a real turn with a counted submission behind it (the
  // first real turn — a harness also reports busy at startup, with nothing submitted);
  // `active` re-arms the countdown on any turn's end, silently; `paused` reactivates
  // only on a real turn; `ended` never re-arms.
  function endTurn(kind: TurnKind): void {
    if (currentState === 'ended') return;
    if (currentState === 'waiting') {
      if (kind === 'real' && countedSubmission) {
        dueAt = Date.now() + intervalMs;
        reportState('active');
      }
      return;
    }
    if (currentState === 'active') {
      dueAt = Date.now() + intervalMs;
      return;
    }
    if (kind === 'real') {
      dueAt = Date.now() + intervalMs;
      reportState('active');
    }
  }

  // The user's keystrokes, for the draft rule. Keys at a permission gate
  // `advanceKeepAliveDraft` ignores entirely, because they answer the gate rather than
  // composing a prompt. An Enter counts only with content before it or under the ready
  // latch (see `ready`).
  const humanInputSubscription = messageBus.on('pty', 'human-input', (event) => {
    if (disposed || event.type !== 'human-input' || event.id !== options.ptyId) return;
    const advance = advanceKeepAliveDraft(draft, event.data, facts.gate);
    draft = advance.state;
    if (advance.enterOccurred && (advance.contentBeforeEnter || ready)) {
      recordCountedSubmission(advance.contentBeforeEnter);
    }
  });

  // Submissions by automated writers. The first such event while a ping attempt is
  // pending is consumed as that ping's own and does not count against it; any other —
  // a second one, or one with no attempt pending — is another submission and counts.
  const promptSubmittedSubscription = messageBus.on('pty', 'prompt-submitted', (event) => {
    if (disposed || event.type !== 'prompt-submitted' || event.id !== options.ptyId) return;
    if (sendAttempt !== undefined && !sendAttempt.ownEventConsumed) {
      sendAttempt.ownEventConsumed = true;
      return;
    }
    recordCountedSubmission(true);
  });

  const timer = setInterval(tick, 1000);
  timer.unref?.();
  options.onState('waiting');

  return {
    // True only from the busy flip that classified the stretch keep-alive until that
    // stretch's ready edge (or a counted submission reclassifies it) — false before the
    // flip, between stretches, and for the startup stretch.
    isKeepAliveTurn: () => turnKind === 'keepAlive',
    onCapture: (nextFacts) => {
      if (disposed) return;
      // Facts replace wholesale: a capture that no longer shows a gate clears it, which
      // is what lets `blocked()` release on a later tick. Gate, parked, and usage-limit
      // facts set the ready latch. A gate or usage-limit fact while `waiting`, counted,
      // and not busy also starts the countdown: the harness has stopped at that screen
      // without a busy-to-ready edge for `endTurn` to act on. A parked fact alone does
      // not — it neither activates here nor, by itself, counts as a submission.
      facts = { ...nextFacts };
      if (facts.gate || facts.parked || facts.usageLimit) {
        ready = true;
        unobservedTurn.reset();
      }
      if (currentState === 'waiting' && (facts.gate || facts.usageLimit)
        && countedSubmission && !committedBusy) {
        dueAt = Date.now() + intervalMs;
        reportState('active');
      }
    },
    onCommittedBusy: (busy) => {
      if (disposed) return;
      // Any not-busy feed sets the ready latch, even a repeat of the current value;
      // the repeat check below then ignores it as an edge, apart from counting it
      // toward an unobserved turn. Only an actual flip acts as an edge:
      // ready-to-busy classifies the stretch it opens — keep-alive only when a ping is
      // awaiting classification and no other submission intervened — and consumes
      // `awaitingSentAt` so no later stretch inherits it; busy-to-ready ends the stretch
      // `endTurn` was handed, with `turnKind` cleared first so the time between
      // stretches classifies as no turn at all.
      if (!busy) ready = true;
      if (busy === committedBusy) {
        // A repeated clean not-busy feed counts toward ending a real turn no capture
        // ever classified busy, on the same two-ready-capture commit `BusyTracker`
        // applies to a busy-to-ready edge; the second such feed ends that turn here.
        const clean = !facts.gate && !facts.parked && !facts.usageLimit;
        if (!busy && unobservedTurn.countReadyFeed(clean)) endTurn('real');
        return;
      }
      const wasBusy = committedBusy;
      committedBusy = busy;
      unobservedTurn.clear();
      if (busy && !wasBusy) {
        turnKind = awaitingSentAt !== undefined && !otherSubmissionSinceOwn ? 'keepAlive' : 'real';
        awaitingSentAt = undefined;
      } else if (!busy && wasBusy) {
        const endingKind = turnKind ?? 'real';
        turnKind = undefined;
        endTurn(endingKind);
      }
    },
    state: () => currentState,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      clearInterval(timer);
      humanInputSubscription.unsubscribe();
      promptSubmittedSubscription.unsubscribe();
      sendAttempt = undefined;
    },
  };
}
