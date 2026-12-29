import type { ScreenCapture } from '../screen.js';
import { detectPermissionGate } from '../auto/approve.js';
import { permissionPromptIdentity } from '../permission-prompt-identity.js';
import type { CaptureObservation } from '../capture/detect.js';
import { BUSY_TABLE, classifyBusy, endsWithRecap } from './classify.js';
import { armHarnessIdleEscalation } from '../idle-notification.js';
import { messageBus } from '../../bus.js';
import type { Managers } from '../../managers.js';
import { recordGateNeedsUser } from '../../plugins/activity.js';
import { tabIncarnation, tabRuntime } from '../../tab/runtime.js';
import { isHarnessTab } from '../../tab/view/guards.js';
import { subscribeBusyDelegation } from './delegation.js';
import { delegationServiceFor } from '../delegation/local/service.js';
import type { KeepAliveHandle } from '../keep/alive/index.js';

export type BusyTransition = { busy: boolean; unread: boolean; unreadIfClear?: true; keepUnread?: true };
type BusyObservation = {
  gate?: boolean; stuck: boolean; parked?: boolean; delegating?: boolean;
  hasUnread?: boolean | 'remote'; keepAliveTurn?: boolean;
};

// The busy/ready/unread decision for one harness's capture stream, decoupled from `Managers` so it
// can run identically wherever the capture stream lives — locally against a client's own tab state,
// or server-side against a remote harness with no tab state to read at all. Both callers take `gate`,
// `stuck` (auto-approve missing or unable to clear the gate), and `parked` (a usage limit the app has
// recognized and scheduled a resume for) from `detectCapture`, which owns what a capture means for them.
//
// A visible permission gate outranks the busy/ready signals: the harness is idle, blocked on the
// user, so busy clears immediately, and `unread` is raised exactly when nothing is going to answer
// the gate. A tab parked on a scheduled resume is idle for the same reason and is never badged at
// all: nothing is waiting on the user, so a badge would be noise — the flag would say the tab needs
// attention when the app is about to bring it back itself. A busy→ready transition is debounced to
// two consecutive ready captures so a brief mid-generation pause does not flicker the dot off;
// ready→busy is applied immediately. Once a busy→ready transition commits, `unread` is raised too —
// the harness finished its current run, same as hitting an unanswered permission gate. Outstanding
// delegation and a Claude `recap:` summary just above the prompt exempt the ready commit from unread.
export class BusyTracker {
  private pendingReady = false;
  private awaitingReadyAfterDelivery = false;
  private previousUnansweredPrompt: string | undefined;
  private readyRecapExempt: boolean | undefined;
  private keepAliveBaseline: { readyRecapExempt: boolean | undefined; reportedUnread: boolean | undefined } | undefined;
  private busy = true;
  private reported: BusyTransition | undefined;

  // The last classification, for a caller that needs a value with nothing new to observe (a remote
  // peer answering an attach with its current state rather than a fresh capture).
  current(): boolean { return this.busy; }

  // What a caller sends on this tracker's behalf outside observe() — an attach-time snapshot,
  // always reported with unread cleared. Recording it as `reported` keeps the tracker's own
  // dedupe in sync with what the far side actually told the client, so a later observe() decision
  // equal to a pre-attach one is not wrongly suppressed as a repeat the client was never sent.
  snapshot(): BusyTransition {
    const transition: BusyTransition = {
      busy: this.busy, unread: false,
      ...(this.keepAliveBaseline !== undefined && this.busy && { keepUnread: true as const }),
    };
    this.reported = transition;
    if (this.keepAliveBaseline !== undefined) this.keepAliveBaseline.reportedUnread = false;
    return transition;
  }

  // The transition to report for this capture, or undefined when nothing changed (still busy, or a
  // ready capture that only started the debounce window).
  observe(
    capture: ScreenCapture, harnessName: string,
    { gate, stuck, parked = false, delegating = false, hasUnread, keepAliveTurn = false }: BusyObservation,
  ): BusyTransition | undefined {
    const permissionGate = !parked && (gate ?? detectPermissionGate(capture.text, harnessName));
    const unansweredGate = permissionGate && stuck;
    const continuingGate = this.observeUnansweredPrompt(capture.text, harnessName, unansweredGate);
    this.trackKeepAliveBaseline(keepAliveTurn && !parked && !permissionGate);

    if (parked || permissionGate) return this.commitBlocked(unansweredGate, continuingGate, hasUnread);
    if (classifyBusy(capture, harnessName) === 'busy') {
      this.resetReady();
      this.busy = true;
      return this.report({ busy: true, unread: false, ...(keepAliveTurn && { keepUnread: true as const }) });
    }
    if (!this.pendingReady) {
      this.pendingReady = true;
      return undefined;
    }

    this.busy = false;
    const afterDelivery = this.reconcileUnreadAfterDelivery(hasUnread);
    this.awaitingReadyAfterDelivery = false;
    const recapExempt = harnessName === 'claude' && endsWithRecap(capture.text);
    if (!keepAliveTurn && delegating && !recapExempt && this.readyRecapExempt === false && this.reported?.unread) {
      return undefined;
    }
    this.readyRecapExempt = recapExempt;
    if (!keepAliveTurn) return this.report(this.readyDecision(delegating), afterDelivery);
    const emitted = this.report({ busy: false, unread: false }, afterDelivery);
    this.restoreKeepAliveBaseline();
    return emitted;
  }

  // Save the ready state a keep-alive turn starts from, at the turn's first capture. Anything that ends
  // or interrupts the turn drops it, so only a turn that finishes quietly is ever put back.
  private trackKeepAliveBaseline(inKeepAliveTurn: boolean): void {
    if (!inKeepAliveTurn) {
      this.keepAliveBaseline = undefined;
      return;
    }
    if (this.keepAliveBaseline !== undefined) return;
    const reported = this.reported;
    this.keepAliveBaseline = {
      readyRecapExempt: this.readyRecapExempt,
      reportedUnread: this.readyRecapExempt !== undefined && reported?.busy === false ? reported.unread : undefined,
    };
  }

  // Put back the ready state saved by `trackKeepAliveBaseline`. Runs after the quiet commit is reported,
  // because it overwrites the unread half of what `report` just stored.
  private restoreKeepAliveBaseline(): void {
    const baseline = this.keepAliveBaseline;
    if (baseline === undefined) return;
    this.readyRecapExempt = baseline.readyRecapExempt;
    if (baseline.reportedUnread !== undefined && this.reported !== undefined) {
      this.reported = { ...this.reported, unread: baseline.reportedUnread };
    }
    this.keepAliveBaseline = undefined;
  }

  // A capture held at a permission gate or parked on a scheduled resume: idle at once, with no debounce.
  private commitBlocked(
    unansweredGate: boolean, continuingGate: boolean, hasUnread: BusyObservation['hasUnread'],
  ): BusyTransition | undefined {
    const afterDelivery = unansweredGate && !continuingGate && this.reconcileUnreadAfterDelivery(hasUnread);
    this.resetReady(continuingGate && this.awaitingReadyAfterDelivery);
    this.busy = false;
    if (continuingGate && this.awaitingReadyAfterDelivery) return undefined;
    return this.report({ busy: false, unread: unansweredGate }, afterDelivery);
  }

  recheck(delegating: boolean, delivered: boolean): BusyTransition | undefined {
    if (delivered) this.resetReady(true);
    const decision = this.readyDecision(delegating);
    return decision.unread ? this.report(decision) : undefined;
  }

  private observeUnansweredPrompt(text: string, harnessName: string, unanswered: boolean): boolean {
    const previous = this.previousUnansweredPrompt;
    this.previousUnansweredPrompt = unanswered ? permissionPromptIdentity(text, harnessName) : undefined;
    return unanswered && this.previousUnansweredPrompt === previous;
  }

  private reconcileUnreadAfterDelivery(hasUnread: BusyObservation['hasUnread']): boolean {
    if (!this.awaitingReadyAfterDelivery) return false;
    if (hasUnread === false && this.reported?.unread) {
      this.reported = { ...this.reported, unread: false };
    }
    return hasUnread === true || hasUnread === 'remote';
  }

  private resetReady(awaitingReadyAfterDelivery = false): void {
    this.pendingReady = false;
    this.awaitingReadyAfterDelivery = awaitingReadyAfterDelivery;
    this.readyRecapExempt = undefined;
  }

  private readyDecision(delegating: boolean): BusyTransition {
    return { busy: false, unread: !delegating && this.readyRecapExempt === false };
  }

  private report(decision: BusyTransition, afterDelivery = false): BusyTransition | undefined {
    const unchanged = this.reported?.busy === decision.busy && this.reported.unread === decision.unread
      && (this.reported.keepUnread === true) === (decision.keepUnread === true);
    const unreadIfClear = afterDelivery && decision.unread;
    if (unchanged && !unreadIfClear) return undefined;
    this.reported = decision;
    return unreadIfClear ? { ...decision, unread: !unchanged, unreadIfClear } : decision;
  }
}

// The tab facts a capture can change, flattened for change detection: the busy flag, the unread badge,
// and whether the tab is held at a permission gate the user has to answer. All three are surfaced above
// the command bar, so a capture that flips one of them without touching the others still has to emit —
// `state: dirty` must fire only when something a client can see actually moves, and a gate flipping while
// busy and badge hold still is exactly that.
function dotSnapshot(managers: Managers, label: string): string {
  const tab = managers.tab.byLabel(label);
  const unread = tab?.hasUnread ?? false;
  return `${managers.tab.isBusy(label)}:${unread}:${tab?.runtime?.gateNeedsUser ?? false}`;
}

// Apply one reported transition to the harness tab, for the local handler below and the remote
// session's `onBusyTransition` alike. The badge means the harness is waiting — finished, or held at
// a prompt — so going back to work clears it: a gate badged unread and then answered (auto-approve
// landing after it stood down) must not leave the badge on a harness that is busy again. The next
// idle commit or unanswered gate badges it afresh. `markUnread` itself only badges a hidden
// (backgrounded, undocked) tab, so a visible tab going ready is unaffected.
//
// When a hidden tab is badged here, arm the idle escalation against it — but only when the badge
// was actually raised, so a tab that was on screen or docked never starts a clock it has not earned.
// That is the whole reason `markUnread` reports whether it acted, and the reason the escalation is
// armed here rather than in a capture handler: this is the one place a local capture and a remote
// harness's reported transition both arrive, so both are covered by the same line.
export function applyBusyTransition(managers: Managers, label: string, transition: BusyTransition): void {
  if (transition.busy) {
    managers.tab.addBusy(label);
    if (!transition.keepUnread) managers.tab.clearUnread(label);
  } else {
    managers.tab.deleteBusy(label);
    const unread = transition.unreadIfClear ? managers.tab.byLabel(label)?.hasUnread !== true : transition.unread;
    if (unread && managers.tab.markUnread(label)) armHarnessIdleEscalation(managers, label);
  }
}

// Build the per-tab capture handler that keeps the tab's busy dot in sync with the harness's
// actual state, or undefined when the harness has no detector (leaving the coarse spawn-to-exit
// busy behavior untouched). Each capture arrives with what `detectCapture` resolved it to mean, so
// this handler only reports that decision onto the tab. Whenever a capture flips the busy flag or the
// unread badge, `state: dirty` is emitted so clients see the change immediately — without it, a
// backgrounded tab's dot would sit stale until the next unrelated state push.
export function busyStatusHandler(
  name: string, label: string, managers: Managers, ptyId?: string, keepAlive?: KeepAliveHandle,
): ((capture: ScreenCapture, observation: CaptureObservation) => void) | undefined {
  if (!Object.hasOwn(BUSY_TABLE, name)) return undefined;
  const tracker = new BusyTracker();
  const tab = managers.tab.byLabel(label);
  const incarnation = tab === undefined ? undefined : tabIncarnation(tab);

  function isCurrent(): boolean {
    const live = managers.tab.byLabel(label);
    if (live === undefined || live.sessionTerminated !== undefined || incarnation === undefined
      || live.runtime?.incarnation !== incarnation
      || live.runtime.closing || live.runtime.recheckBusyDelegation !== recheck) return false;
    if (isHarnessTab(live) && live.harness.status === 'exited') return false;
    return ptyId === undefined
      || (isHarnessTab(live) && live.harness.status === 'running' && live.harness.ptyId === ptyId
        && managers.pty.isRunningFor(ptyId, [label]));
  }

  function isDelegating(): boolean {
    return incarnation !== undefined && delegationServiceFor(managers)?.isOutstanding(incarnation) === true;
  }

  function report(transition: BusyTransition | undefined, needsUser?: boolean): void {
    const before = dotSnapshot(managers, label);
    if (transition) applyBusyTransition(managers, label, transition);
    if (needsUser !== undefined) recordGateNeedsUser(managers, label, needsUser);
    if (dotSnapshot(managers, label) !== before) messageBus.emit('state', { type: 'dirty' });
  }

  function recheck(delivered: boolean): void {
    if (!isCurrent()) return;
    const transition = tracker.recheck(isDelegating(), delivered);
    if (transition) report(transition);
  }

  if (tab !== undefined) tabRuntime(tab).recheckBusyDelegation = recheck;
  subscribeBusyDelegation(managers);
  return (capture, observation) => {
    if (!isCurrent()) return;
    // What the tab is recorded as is not whether a gate is on screen but whether anybody has to answer
    // it — the same question `observe` is asked through `stuck`, from the same inputs. A gate the
    // approver is clearing, and a tab parked on a resume the application has already scheduled, are
    // waiting on nobody, and recording them as needing the user would raise the launcher's highest tier
    // for a prompt that is already being answered.
    const { gate, stuck, parked } = observation;
    const needsUser = gate && !parked && stuck;
    const hasUnread = managers.tab.byLabel(label)?.hasUnread ?? false;
    // A busy capture is when the module classifies the stretch it opens, so feed
    // that flip before asking and observing: the first busy capture then carries
    // the marker instead of the plain decision that would clear the badge.
    if (keepAlive !== undefined && !parked && !gate && classifyBusy(capture, name) === 'busy') {
      keepAlive.onCommittedBusy(true);
    }
    const keepAliveTurn = keepAlive?.isKeepAliveTurn();
    const transition = tracker.observe(capture, name, {
      ...observation, delegating: isDelegating(), hasUnread,
      ...(keepAliveTurn !== undefined && { keepAliveTurn }),
    });
    // A gate is a screen state the tab has to remember, because nothing downstream can re-read the
    // capture it was seen in — the launcher's needs-input tier asks whether this tab is waiting on the
    // user long after the frame is gone. Detection stays pure in auto-approve; this is the record of
    // what the last capture meant.
    report(transition, needsUser);
    keepAlive?.onCommittedBusy(tracker.current());
  };
}
