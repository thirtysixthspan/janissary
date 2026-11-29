import type { ScreenCapture } from './screen.js';
import { detectPermissionGate, type HarnessAutoApprover } from './auto-approve.js';
import type { HarnessAutoResumer } from './auto-resume.js';
import { BUSY_TABLE, classifyBusy, endsWithRecap } from './busy-classify.js';
import { armHarnessIdleEscalation } from './idle-notification.js';
import { messageBus } from '../bus.js';
import type { Managers } from '../managers.js';
import { recordGateNeedsUser } from '../plugins/activity.js';

export type BusyTransition = { busy: boolean; unread: boolean };
type BusyObservation = { gate?: boolean; stuck: boolean; parked?: boolean };

// The busy/ready/unread decision for one harness's capture stream, decoupled from `Managers` so it
// can run identically wherever the capture stream lives — locally against a client's own tab state,
// or server-side against a remote harness with no tab state to read at all. `stuck` is the caller's
// `!approver || approver.isStuck` — auto-approve missing or unable to clear the gate — since only the
// caller knows whether an approver exists for this tab. `parked` is the caller's resumer's `isParked`
// — a usage limit the app has recognized and scheduled a resume for.
//
// A visible permission gate outranks the busy/ready signals: the harness is idle, blocked on the
// user, so busy clears immediately, and `unread` is raised exactly when nothing is going to answer
// the gate. A tab parked on a scheduled resume is idle for the same reason and is never badged at
// all: nothing is waiting on the user, so a badge would be noise — the flag would say the tab needs
// attention when the app is about to bring it back itself. A busy→ready transition is debounced to
// two consecutive ready captures so a brief mid-generation pause does not flicker the dot off;
// ready→busy is applied immediately. Once a busy→ready transition commits, `unread` is raised too —
// the harness finished its current run, same as hitting an unanswered permission gate — except for
// claude, where a `recap:`-prefixed summary line just above its own prompt is not new information
// worth flagging.
export class BusyTracker {
  private pendingReady = false;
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
    const transition: BusyTransition = { busy: this.busy, unread: false };
    this.reported = transition;
    return transition;
  }

  // The transition to report for this capture, or undefined when nothing changed (still busy, or a
  // ready capture that only started the debounce window).
  observe(
    capture: ScreenCapture, harnessName: string, { gate, stuck, parked = false }: BusyObservation,
  ): BusyTransition | undefined {
    let decision: BusyTransition | undefined;
    if (parked || (gate ?? detectPermissionGate(capture.text, harnessName))) {
      this.pendingReady = false;
      this.busy = false;
      decision = parked ? { busy: false, unread: false } : { busy: false, unread: stuck };
    } else if (classifyBusy(capture, harnessName) === 'busy') {
      this.pendingReady = false;
      this.busy = true;
      decision = { busy: true, unread: false };
    } else if (this.pendingReady) {
      this.busy = false;
      decision = { busy: false, unread: harnessName !== 'claude' || !endsWithRecap(capture.text) };
    } else this.pendingReady = true;
    if (!decision || (this.reported?.busy === decision.busy && this.reported.unread === decision.unread)) return undefined;
    this.reported = decision;
    return decision;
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
    managers.tab.clearUnread(label);
  } else {
    managers.tab.deleteBusy(label);
    if (transition.unread && managers.tab.markUnread(label)) armHarnessIdleEscalation(managers, label);
  }
}

// Build the per-tab capture handler that keeps the tab's busy dot in sync with the harness's
// actual state, or undefined when the harness has no detector (leaving the coarse spawn-to-exit
// busy behavior untouched). Whenever a capture flips the busy flag or the unread badge,
// `state: dirty` is emitted so clients see the change immediately — without it, a backgrounded
// tab's dot would sit stale until the next unrelated state push.
export function busyStatusHandler(
  name: string, label: string, managers: Managers, approver: HarnessAutoApprover | undefined,
  resumer?: HarnessAutoResumer,
): ((capture: ScreenCapture, gate?: boolean) => void) | undefined {
  if (!Object.hasOwn(BUSY_TABLE, name)) return undefined;
  const tracker = new BusyTracker();
  return (capture, gate = detectPermissionGate(capture.text, name)) => {
    // The snapshot decides whether to emit at all, and the gate is part of it: a tab flipping into or out
    // of a permission prompt with no busy or badge change is still a change the launcher's needs-input
    // tier has to hear about, and comparing only the dot would leave it silent until some unrelated
    // mutation moved something else.
    const before = dotSnapshot(managers, label);
    const parked = resumer?.isParked ?? false;
    // What the tab is recorded as is not whether a gate is on screen but whether anybody has to answer
    // it — the same question `observe` is asked through `stuck`, from the same inputs. A gate the
    // approver is clearing, and a tab parked on a resume the application has already scheduled, are
    // waiting on nobody, and recording them as needing the user would raise the launcher's highest tier
    // for a prompt that is already being answered.
    const stuck = !approver || approver.isStuck;
    const needsUser = gate && !parked && stuck;
    const transition = tracker.observe(capture, name, { gate, stuck, parked });
    if (transition) applyBusyTransition(managers, label, transition);
    // A gate is a screen state the tab has to remember, because nothing downstream can re-read the
    // capture it was seen in — the launcher's needs-input tier asks whether this tab is waiting on the
    // user long after the frame is gone. Detection stays pure in auto-approve; this is the record of
    // what the last capture meant.
    recordGateNeedsUser(managers, label, needsUser);
    if (dotSnapshot(managers, label) !== before) messageBus.emit('state', { type: 'dirty' });
  };
}
