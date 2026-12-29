import { distinctColor } from '../tab/colors.js';
import { parseHarnessCommand, type HarnessLaunch } from './command-parse.js';
import { opencodeEffortRefusal } from './opencode-config.js';
import { resolveRemoteLaunchAddress } from '../remote/saved-host.js';
import { resolveLaunchDir } from './launch-dir.js';
import { resolveLaunchLabel, type OpenLabel, type OpenRetry } from './open-label.js';
import { errorText } from '../error-text.js';
import { RoleTabWalkDriver, type RoleAttemptOpenResult } from './role/tab/walk.js';
import type { HarnessLaunchView } from '../protocol.js';
import type { ScreenCapture } from './screen.js';
import { recordingOf, screenTextOf, tailerOf } from './runtime-access.js';
import { HarnessTabSpawn } from './tab-spawn.js';
import type { BackgroundLaunch, SpawnTabOptions } from './spawn-options.js';
import { captureSubcommand, transcriptSubcommand } from './subcommands.js';
import type { HarnessTranscriptTailer } from './transcript/tailer.js';
import type { Tab } from '../tab/types.js';
import { tabIncarnation } from '../tab/runtime.js';
import { validateParentCandidate } from '../tab/hierarchy.js';
import { centerPane, isCenterActionTab } from '../tab/placement.js';
import { oneShotRunEntry } from './one-shot-run.js';
import { cancelHarnessIdleEscalation, disposeHarnessIdleEscalations } from './idle-notification.js';
import { disposeHarnessDelegation } from './busy/delegation.js';
import { resolveTabGroup } from '../tab/groups.js';
import type { CommandInvocationContext } from '../commands/types.js';
import { HarnessLaunchDialogState } from './launch-dialog.js';

// A delegated launch whose caller tab is gone has no name check to explain it and no tab to open:
// report the refusal so the run settles instead of provisioning until its deadline.
function reportCallerGone(background: BackgroundLaunch | undefined): void {
  background?.report({ type: 'refused', message: 'The caller tab is no longer open.' });
}

type PreparedOpen =
  | { error: string }
  | { refused: string }
  | { label: string; start: () => void };

// Owns harness command handling: launching a harness `<name>` as a PTY-backed tab (optionally in a
// fresh `--workspace` git clone, and optionally under a custom `as <label>`) and naming it uniquely.
// The controller owns the shared tab and PTY state; this module owns the harness-specific decisions
// and wiring, and `HarnessTabSpawn` owns the tab creation itself.
export class HarnessManager extends HarnessTabSpawn {
  private readonly launchDialog = new HarnessLaunchDialogState(this.managers);
  private readonly backgroundLaunches = new Map<string, BackgroundLaunch>();
  private readonly roleWalks = new RoleTabWalkDriver(this.managers, this);

  dispose(): void {
    this.roleWalks.dispose();
    disposeHarnessDelegation(this.managers);
    disposeHarnessIdleEscalations(this.managers);
    this.backgroundLaunches.clear();
  }

  // Release the closing tab's runtimes: its screen reader, recorder, transcript tailer, and e2e
  // browser. Part of the tab-close walk, so a remote harness whose PTY never reports an exit (a
  // detach) still stops recording and polling when its tab goes. Also drops any idle escalation
  // pending on the tab: closing a badged harness tab clears no badge of its own — `closeTabOp`
  // clears the tab that *becomes* active instead — so this is the only thing that stops its
  // escalation from firing for a tab that no longer exists.
  closeTab(label: string): void {
    cancelHarnessIdleEscalation(this.managers, label);
    this.roleWalks.onTabClose(label);
    const background = this.backgroundLaunches.get(label);
    if (background === undefined) return;
    this.backgroundLaunches.delete(label);
    // A PTY exit closes its tab from inside the same bus emit that the run's own exit listener
    // runs in, and this close reaches here first. Deferring past the whole emit lets the exit
    // settle failed before this consequence can latch cancelled; the run's latch ignores the
    // later report.
    queueMicrotask(() => { background.report({ type: 'closed', label }); });
  }

// The named harness tab's most recent rendered-screen capture, or undefined when the tab is
  // missing, is not a harness tab, or has no capture yet. Exposes the screen reader's rendered
  // text (the coherent, de-ANSI'd form) to monitors without exposing the reader map.
  latestScreenText(label: string): ScreenCapture | undefined {
    return screenTextOf(this.managers, this.managers.terminalRuntime, label);
  }

  // The named tab's transcript tailer, or undefined when the tab is missing, is not a harness tab,
  // or never got one. See `tailerOf` for why this is also what distinguishes a real harness tab
  // from an ssh tab.
  transcriptTailer(label: string): HarnessTranscriptTailer | undefined {
    return tailerOf(this.managers, this.managers.terminalRuntime, label);
  }

  // The recording the named tab wrote, remembered on the tab itself so it outlives the recorder that
  // wrote it. See `recordingOf` for when it is absent, and `liveRecordingPathOf` for the question this
  // is not the answer to.
  recordingPathOf(label: string): string | undefined {
    return recordingOf(this.managers, label);
  }

  // Handle a `harness <name> [as <label>] [-w] [--offline] [--model <name>] [--effort <level>]`
  // command. Returns an error message to surface in the creator's transcript, or undefined once
  // the harness tab has been opened.
  run(input: string, invocation?: CommandInvocationContext): string | undefined {
    const parsed = parseHarnessCommand(input);
    if ('error' in parsed) return parsed.error;
    if ('capture' in parsed) return captureSubcommand(this.managers, (l) => this.latestScreenText(l), input, parsed.label);
    if ('transcript' in parsed) return transcriptSubcommand(this.managers, (l) => this.transcriptTailer(l), input, parsed.label);
    const originLabel = invocation?.caller.label ?? this.managers.tab.cur().label;
    if ('tokens' in parsed) {
      return this.roleWalks.start(parsed, invocation, originLabel, parsed.remote === undefined ? undefined : resolveRemoteLaunchAddress(this.managers, originLabel, parsed.remote));
    }
    if (parsed.model && !this.managers.models.isKnownModel(parsed.name, parsed.model)) {
      return `Unknown model "${parsed.model}" for harness "${parsed.name}" — add it to known-models.json.`;
    }
    const effortRefusal = opencodeEffortRefusal(parsed.name, parsed.model, parsed.effort);
    if (effortRefusal) return effortRefusal;
    const remote = parsed.remote === undefined
      ? undefined
      : resolveRemoteLaunchAddress(this.managers, originLabel, parsed.remote);
    return this.open({ ...parsed, remote }, invocation);
  }

  openLaunchDialog(): void {
    this.launchDialog.openLaunchDialog();
  }

  closeLaunchDialog(): void {
    this.launchDialog.closeLaunchDialog();
  }

  harnessLaunchView(): HarnessLaunchView | null {
    return this.launchDialog.harnessLaunchView();
  }

  // Open (and focus) a harness tab running `name`, labeled `label` if given (otherwise `name`).
  // With `workspace`, the harness starts in a fresh clone of the `origin` remote of the repo
  // detected from cwd; otherwise it inherits the creator's cwd. With `remote`, no local clone is
  // made at all — the clone is provisioned by `janus remote-serve` on the named host. `retry` is set
  // when a remote host reported a default name running: the same launch, by the same creator, under
  // the next free name past every one already `tried`.
  private open(
    launch: HarnessLaunch,
    invocation?: CommandInvocationContext,
    retry?: OpenRetry,
    background?: BackgroundLaunch,
  ): string | undefined {
    const prepared = this.prepareOpen(launch, invocation, retry, background);
    if ('error' in prepared) return prepared.error;
    if ('refused' in prepared) return undefined;
    prepared.start();
    return undefined;
  }

  private prepareOpen(
    launch: HarnessLaunch,
    invocation?: CommandInvocationContext,
    retry?: OpenRetry,
    background?: BackgroundLaunch,
  ): PreparedOpen {
    const {
      name, workspace, offline, autoApprove, autoResume, browser, mcp, memory, memoryId, model, effort, keepAlive, prompt, remote, role,
    } = launch;
    const creator = retry?.creator ?? (invocation === undefined
      ? this.managers.tab.cur()
      : this.managers.tab.byLabel(invocation.caller.label));
    if (creator === undefined) {
      reportCallerGone(background);
      return { refused: 'The caller tab is no longer open.' };
    }
    const fallbackCwd = retry?.cwd ?? invocation?.caller.cwd ?? this.managers.tab.cwdOf(creator.label) ?? process.cwd();
    const resolved = this.resolveOpenLabel(launch, creator, fallbackCwd, invocation, retry, background);
    if ('refused' in resolved) return resolved;
    const { label, nameRetry } = resolved;

    const dir = resolveLaunchDir(this.managers, workspace && !remote, label, fallbackCwd);
    if (typeof dir === 'string') return { error: dir };
    const { cwd, workspaceDir, workspaceCancel, ready } = dir;
    const dotColor = distinctColor(this.managers.tab.tabs.map((t) => t.dotColor));
    const group = resolveTabGroup(this.managers.tab.tabs, launch.group, creator, dotColor);
    return {
      label,
      start: () => {
        if (background !== undefined) this.backgroundLaunches.set(label, background);
        const callerIncarnation = invocation?.caller.incarnation;
        const parentIncarnation = background !== undefined
          && callerIncarnation !== undefined
          && tabIncarnation(creator) === callerIncarnation
          && validateParentCandidate(this.managers.tab.tabs, creator)
          ? callerIncarnation
          : undefined;
        this.spawnTab({
          name, label, cwd, workspaceDir, offline, group: group.id, groupName: group.name, groupColor: group.color,
          dotColor, autoApprove, autoResume, browser, mcp, memory, memoryId, model, effort, keepAlive, role, ready, workspaceCancel, remote,
          ...(nameRetry && { nameRetry }),
          ...(background !== undefined && { background }),
          ...(parentIncarnation !== undefined && { parentIncarnation }),
          ...(parentIncarnation !== undefined && isCenterActionTab(creator) && { pane: centerPane(creator) }),
        });
        if (prompt) this.managers.schedule.set(label, [oneShotRunEntry('run-1', prompt)]);
      },
    };
  }

  // The launch's tab label from the local name check, and for an `on <address>` launch how a host's
  // own name refusal relaunches under the next free name. A refusal is returned as its text, after
  // being reported to the background run.
  private resolveOpenLabel(
    launch: HarnessLaunch,
    creator: Tab,
    fallbackCwd: string,
    invocation: CommandInvocationContext | undefined,
    retry: OpenRetry | undefined,
    background: BackgroundLaunch | undefined,
  ): OpenLabel {
    return resolveLaunchLabel(this.managers, launch, creator, fallbackCwd, invocation, retry, background, (nextRetry) => {
      this.open(launch, undefined, nextRetry);
    });
  }

  // Reopen a harness tab for a process already running on a peer being attached. Everything a
  // fresh `on <address>` launch does, with two facts carried in from the record: the channel asks to
  // attach rather than to provision, and the PTY adopts the spawn id the far side already knows
  // the harness by. No workspace is cloned — the one this tab had is still there.
  attachRemote(options: SpawnTabOptions): void { this.spawnTab(options); }

  // Open a delegated child: the ordinary launch path with the caller kept active instead of the
  // new tab, and every identity and terminal edge reported to the run that owns it.
  openDelegated(
    launch: HarnessLaunch,
    invocation: CommandInvocationContext,
    background: BackgroundLaunch,
  ): string | undefined {
    return this.open(launch, invocation, undefined, background);
  }

  // One interactive role attempt through the ordinary launch path above (never the background
  // channel, so the tab focuses and labels exactly as a typed launch does): `prepareOpen`
  // names the attempt tab and its refusal or error before anything starts, and starting it
  // closes that known label if the spawn throws after inserting the tab.
  openRoleAttempt(launch: HarnessLaunch, invocation?: CommandInvocationContext): RoleAttemptOpenResult {
    const prepared = this.prepareOpen(launch, invocation, undefined, undefined);
    if ('error' in prepared) return { error: prepared.error };
    if ('refused' in prepared) return { refused: prepared.refused };
    try {
      prepared.start();
    } catch (error) {
      this.closeRoleAttempt(prepared.label);
      return { error: errorText(error) };
    }
    return { label: prepared.label };
  }

  closeRoleAttempt(label: string): void {
    const index = this.managers.tab.findIndex(label);
    if (index !== -1) this.managers.tab.closeTab(index);
  }
}
