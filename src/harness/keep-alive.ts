import { messageBus } from '../bus.js';
import { typeIntoHarness, type HarnessPty } from './input.js';
import { advanceKeepAliveDraft, type KeepAliveDraftState } from './keep-alive-keys.js';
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

type SendAttempt = { ownEventConsumed: boolean; superseded: boolean };
type TurnKind = 'real' | 'keepAlive';

const DROP_AFTER_MS = 60_000;

export function createKeepAlive(options: KeepAliveOptions): KeepAliveHandle {
  const intervalMs = options.setting.minutes * 60_000;
  const limitAt = options.setting.limitMinutes === undefined
    ? undefined
    : Date.now() + options.setting.limitMinutes * 60_000;
  let currentState: KeepAliveState = 'waiting';
  let disposed = false;
  let dueAt: number | undefined;
  let committedBusy = true;
  let facts: KeepAliveCaptureFacts = { gate: false, parked: false, usageLimit: false };
  let draft: KeepAliveDraftState = { hasDraft: false, inPaste: false, pendingEscape: '' };
  let ready = false;
  let countedSubmission = false;
  let otherSubmissionSinceOwn = false;
  let turnKind: TurnKind | undefined = 'real';
  let awaitingSentAt: number | undefined;
  let sendAttempt: SendAttempt | undefined;

  function reportState(next: KeepAliveState): void {
    if (currentState === next) return;
    currentState = next;
    options.onState(next);
  }

  function recordCountedSubmission(): void {
    countedSubmission = true;
    otherSubmissionSinceOwn = true;
    if (turnKind === 'keepAlive') turnKind = 'real';
  }

  function finishAttempt(attempt: SendAttempt, submitted: boolean): void {
    if (disposed || sendAttempt !== attempt) return;
    sendAttempt = undefined;
    if (attempt.superseded || !submitted || !attempt.ownEventConsumed) return;
    awaitingSentAt = Date.now();
    dueAt = undefined;
  }

  function blocked(): boolean {
    return draft.hasDraft
      || facts.gate
      || facts.parked
      || facts.usageLimit
      || committedBusy
      || options.pty.boundary?.hasWriter(options.ptyId) === true
      || options.hasQuestion();
  }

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

  function tick(): void {
    if (disposed) return;
    const now = Date.now();
    if (limitAt !== undefined && now >= limitAt) {
      reportState('ended');
      return;
    }
    if (currentState === 'ended') return;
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
      if (sendAttempt !== undefined) sendAttempt.superseded = true;
      dueAt = undefined;
      reportState('paused');
      return;
    }
    if (now < dueAt || sendAttempt !== undefined || blocked()) return;
    trySend();
  }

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

  const humanInputSubscription = messageBus.on('pty', 'human-input', (event) => {
    if (disposed || event.type !== 'human-input' || event.id !== options.ptyId) return;
    const advance = advanceKeepAliveDraft(draft, event.data, facts.gate);
    draft = advance.state;
    if (advance.enterOccurred && (advance.contentBeforeEnter || ready)) recordCountedSubmission();
  });

  const promptSubmittedSubscription = messageBus.on('pty', 'prompt-submitted', (event) => {
    if (disposed || event.type !== 'prompt-submitted' || event.id !== options.ptyId) return;
    if (sendAttempt !== undefined && !sendAttempt.ownEventConsumed) {
      sendAttempt.ownEventConsumed = true;
      return;
    }
    recordCountedSubmission();
  });

  const timer = setInterval(tick, 1000);
  timer.unref?.();
  options.onState('waiting');

  return {
    isKeepAliveTurn: () => turnKind === 'keepAlive',
    onCapture: (nextFacts) => {
      if (disposed) return;
      facts = { ...nextFacts };
      if (facts.gate || facts.parked || facts.usageLimit) ready = true;
      if (currentState === 'waiting' && (facts.gate || facts.usageLimit)
        && countedSubmission && !committedBusy) {
        dueAt = Date.now() + intervalMs;
        reportState('active');
      }
    },
    onCommittedBusy: (busy) => {
      if (disposed) return;
      if (!busy) ready = true;
      if (busy === committedBusy) return;
      const wasBusy = committedBusy;
      committedBusy = busy;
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
