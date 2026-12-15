import { appendCommandOutput } from '../command/append.js';
import type { CommandInvocationContext } from '../commands/types.js';
import { resolveRoleForLaunch } from '../commands/roles.js';
import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import type { RemoteAddress } from '../remote/address.js';
import { tabIncarnation } from '../tab/runtime.js';
import { RESUME_ENTRY_ID } from './auto-resume.js';
import type { HarnessLaunch, HarnessRoleLaunch } from './command-parse.js';
import type { RoleSignal } from './delegation/role-walk-classify.js';
import { CHILD_EXITED_REASON } from './delegation/run-launch-outcome.js';
import { createRoleWalk, formatRoleExhaustion, type RoleWalk, type RoleWalkEntry } from './delegation/role-walk.js';
import { oneShotRunEntry } from './one-shot-run.js';
import { buildRoleAttemptLaunch, rolePreferenceRefusal, roleReplacementTab, roleSignalForCapture } from './role-tab-attempt.js';
import { HarnessScreenReader, type ScreenCapture } from './screen.js';

// The interactive tab driver for a `harness --role <name>` walk: it holds exactly one standalone
// `createRoleWalk` instance per walk (no delegated run record, nothing projected) beside the tab
// lifecycle only — attempt label and baseline labels, the ready-seen mark, the driver-closing
// mark, the remote reader, and the tick timer — and acts solely on the walker's outcomes.
// Attempts open through the manager's ordinary interactive `open` (prompt omitted), so each
// attempt tab is the tab its entry's harness would open today, focused like a typed launch,
// with no delegated label rule or parent incarnation attached.

export type RoleAttemptOpenResult = Readonly<{ label?: string; error?: string; refused?: string }>;

// The manager callbacks the driver opens and closes attempts through, plus the local reader
// lookup. `openRoleAttempt` snapshots tab labels around the synchronous ordinary `open` and
// diffs them for the attempt label, capturing a name refusal at `open`'s existing `onRefused`
// site; `closeRoleAttempt` closes by label. Keeping the seam here leaves the manager with only
// the role branch, these callbacks, the tab-close forward, and the dispose forward.
export type RoleTabOpener = {
  openRoleAttempt: (launch: HarnessLaunch, invocation?: CommandInvocationContext) => RoleAttemptOpenResult;
  closeRoleAttempt: (label: string) => void;
  latestScreenText: (label: string) => ScreenCapture | undefined;
};

type RoleWalkState = {
  walker: RoleWalk; variant: HarnessRoleLaunch; creatorLabel: string; knownLabels: Set<string>;
  invocation?: CommandInvocationContext; creatorIncarnation?: string; remote?: RemoteAddress;
  label?: string; readySeen: boolean; driverClosing: boolean;
  remoteReader?: { ptyId: string; reader: HarnessScreenReader };
};

const TICK_MS = 250;

export class RoleTabWalkDriver {
  private readonly walks = new Set<RoleWalkState>();
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly managers: Managers, private readonly opener: RoleTabOpener) {}

  // Resolve the snapshot locally, run the walk-wide preference pre-check, and open the first
  // attempt — returning a synchronous refusal (unknown or empty role, unsupported requested
  // preference) as the manager's error string before any walker exists and before any tab
  // opens. A walk whose entries all refuse synchronously exhausts inside this call, posting its
  // account directly instead of returning an error.
  start(
    variant: HarnessRoleLaunch,
    invocation: CommandInvocationContext | undefined,
    creatorLabel: string,
    remote: RemoteAddress | undefined,
  ): string | undefined {
    const resolution = resolveRoleForLaunch(this.managers, variant.role);
    if ('error' in resolution) return resolution.reason ?? resolution.message;
    const preference = rolePreferenceRefusal(variant.tokens, resolution.entries);
    if (preference !== undefined) return preference;
    const creator = this.managers.tab.byLabel(creatorLabel);
    const walk: RoleWalkState = {
      walker: createRoleWalk(resolution.name, resolution.entries), variant, creatorLabel, remote, invocation,
      creatorIncarnation: invocation?.caller.incarnation ?? (creator === undefined ? undefined : tabIncarnation(creator)),
      knownLabels: new Set(), readySeen: false, driverClosing: false,
    };
    this.walks.add(walk);
    this.startAttempt(walk);
    return undefined;
  }

  // The manager's tab-close forward. A driver-initiated close is marked before it is performed
  // and the walker has already been told the ending, so this edge only releases the remote
  // reader. Any other close (a person's, a process exit's) is decided on the next tick, where
  // the attempt tab's absence — and a remote replacement tab's presence — distinguishes a
  // name-refusal relaunch from a terminal ending; a terminal ending with no latched limit
  // settles in the walker, which from the driver's side is the same silent stop a person
  // closing the tab requires: nothing further opens and nothing is posted.
  onTabClose(label: string): void {
    for (const walk of this.walks) {
      if (walk.label === label && walk.driverClosing) this.disposeReader(walk);
    }
  }

  // Stop watching every walk and release its remote readers. No attempt tab is closed:
  // shutdown owns tab cleanup.
  dispose(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    for (const walk of this.walks) this.disposeReader(walk);
    this.walks.clear();
  }

  private kick(): void {
    if (this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      for (const walk of this.walks) this.tickWalk(walk);
      if (this.walks.size > 0) this.kick();
    }, TICK_MS);
  }

  private startAttempt(walk: RoleWalkState): void {
    const entry = walk.walker.currentEntry();
    if (entry === undefined) {
      this.dropWalk(walk);
      return;
    }
    walk.readySeen = false;
    walk.label = undefined;
    walk.driverClosing = false;
    this.disposeReader(walk);
    const built = buildRoleAttemptLaunch(walk.variant, entry, walk.remote);
    if ('error' in built) {
      this.report(walk, { kind: 'startup-refusal', error: built.error });
      return;
    }
    walk.knownLabels = new Set(this.managers.tab.tabs.map((t) => t.label));
    const result = this.opener.openRoleAttempt(built, walk.invocation);
    if (result.error !== undefined || result.refused !== undefined || result.label === undefined) {
      this.report(walk, { kind: 'startup-refusal', error: result.error ?? result.refused ?? 'The caller tab is no longer open.' });
      return;
    }
    walk.label = result.label;
    this.kick();
  }

  private tickWalk(walk: RoleWalkState): void {
    const entry = walk.walker.currentEntry();
    const label = walk.label;
    if (entry === undefined || label === undefined) {
      this.dropWalk(walk);
      return;
    }
    const liveTab = this.managers.tab.harnessTab(label);
    const tab = liveTab?.harness.status === 'exited' ? undefined : liveTab;
    if (tab === undefined) return this.releaseGoneTab(walk, label, entry);
    if (tab.harness.provisionError !== undefined) {
      this.report(walk, { kind: 'startup-refusal', error: tab.harness.provisionError });
      return;
    }
    const capture = this.captureFor(walk, label, tab.harness.ptyId);
    const signal = capture === undefined ? undefined : roleSignalForCapture(entry.harness, capture.text);
    if (signal !== undefined) {
      this.report(walk, signal);
      return;
    }
    if (this.managers.questions.pendingFor(label) !== undefined) {
      this.report(walk, { kind: 'clarification' });
      return;
    }
    const busy = this.managers.tab.isBusy(label);
    if (!walk.readySeen) {
      // Every tab starts busy, so busy before the first ready capture is startup, not work:
      // only a running, captured, idle, unquestioned tick is ready — the tick that releases
      // the withheld prompt, or, on a no-prompt launch, commits as the person's tab.
      if (tab.harness.status === 'running' && capture !== undefined && !busy) this.markReady(walk, label);
      return;
    }
    // Busy after ready — after the prompt was released, or the person taking the tab over
    // while the prompt is still withheld — is the working commit.
    if (busy) this.report(walk, { kind: 'working' });
  }

  private markReady(walk: RoleWalkState, label: string): void {
    walk.readySeen = true;
    if (walk.variant.prompt === undefined) {
      this.report(walk, { kind: 'working' });
    } else {
      this.managers.schedule.set(label, [oneShotRunEntry('run-1', walk.variant.prompt)]);
    }
  }

  private releaseGoneTab(walk: RoleWalkState, label: string, entry: RoleWalkEntry): void {
    // An exited harness status (a remote session left open as terminated) is a gone tab too.
    // A remote label refusal relaunches the same launch under the next free name: the attempt
    // tab vanished pre-ready and a harness tab with the current entry's harness name, absent
    // when the attempt opened, stands in its place. Re-acquiring it reports nothing to the
    // walker — same instance, current entry, latches, and ledger — and resets only the
    // capture source and reader, keeping the prompt withheld. A same-model manual tab on the
    // same remote can still be adopted when it is the unique qualifying candidate.
    const replacement = walk.remote === undefined || walk.readySeen ? undefined
      : roleReplacementTab(this.managers.tab.tabs, label, walk.knownLabels, entry, walk.remote);
    if (replacement === undefined) {
      this.disposeReader(walk);
      this.report(walk, { kind: 'exit', error: CHILD_EXITED_REASON });
    } else {
      walk.label = replacement.label;
      walk.knownLabels.add(replacement.label);
      this.disposeReader(walk);
    }
  }

  // Remote tabs have no local reader, so the driver builds its own on the attempt's PTY id —
  // rebuilt when the id changes from the placeholder channel's to the far harness's — fed by
  // the same PTY data events the remote session publishes locally.
  private captureFor(walk: RoleWalkState, label: string, ptyId: string | undefined): ScreenCapture | undefined {
    if (walk.remote === undefined) return this.opener.latestScreenText(label);
    if (!ptyId) return undefined;
    if (walk.remoteReader?.ptyId !== ptyId) {
      this.disposeReader(walk);
      const dims = this.managers.pty.spawnDimensions();
      walk.remoteReader = { ptyId, reader: new HarnessScreenReader(ptyId, dims.cols, dims.rows) };
    }
    return walk.remoteReader.reader.latestCapture();
  }

  // Report one signal and act on the walker's outcome alone. A usage-limit report only latches
  // in the walker, so it is followed at once by the driver-initiated ending report the walker
  // advances (or exhausts) through the latched limit and its error — without waiting for the
  // child to exit on its own, and regardless of whether the limit appeared before or after the
  // withheld prompt was released, so long as no commit signal preceded it.
  private report(walk: RoleWalkState, signal: RoleSignal): void {
    let outcome = walk.walker.report(signal).outcome;
    if (signal.kind === 'usage-limit' && outcome === 'latched') {
      outcome = walk.walker.report({ kind: 'exit', error: CHILD_EXITED_REASON }).outcome;
    }
    if (outcome === 'commit' || outcome === 'settle') {
      // Commit leaves the tab an ordinary user-owned harness tab and stops all watching; settle
      // is the same silent end from the driver's side. Either way the walker instance is
      // discarded with the watching state, its outcome never projected anywhere.
      this.dropWalk(walk);
      return;
    }
    if (outcome === 'latched' || outcome === 'ignore') return;
    const label = walk.label;
    if (label !== undefined) {
      this.managers.schedule.cancel(label, RESUME_ENTRY_ID);
      walk.driverClosing = true;
      try {
        this.opener.closeRoleAttempt(label);
      } finally {
        walk.driverClosing = false;
      }
    }
    this.disposeReader(walk);
    if (outcome === 'exhausted') {
      this.postExhaustion(walk);
      this.dropWalk(walk);
      return;
    }
    this.startAttempt(walk);
  }

  // The exhaustion account from the walker's own ledger, appended to the creator tab's
  // transcript and recorded as a `launch-refused` notification attributed to the creator label
  // captured at launch. When the creator tab is gone or has been reincarnated under the same
  // label, the transcript append is skipped and the notification still stands.
  private postExhaustion(walk: RoleWalkState): void {
    const account = formatRoleExhaustion(walk.walker.role, walk.walker.attempts);
    const creator = this.managers.tab.byLabel(walk.creatorLabel);
    const sameCreator = creator !== undefined && (walk.creatorIncarnation === undefined || tabIncarnation(creator) === walk.creatorIncarnation);
    if (sameCreator) appendCommandOutput(this.managers, walk.creatorLabel, { input: '', output: account }, walk.invocation);
    notify(this.managers, 'launch-refused', walk.creatorLabel, account);
  }

  private dropWalk(walk: RoleWalkState): void {
    this.disposeReader(walk);
    this.walks.delete(walk);
  }

  private disposeReader(walk: RoleWalkState): void {
    walk.remoteReader?.reader.dispose();
    walk.remoteReader = undefined;
  }
}
