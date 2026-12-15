import { randomUUID } from 'node:crypto';
import { makeHarnessTab } from '../tab/index.js';
import { HARNESS_COMMANDS, buildHarnessCommand } from './index.js';
import { harnessSpawnEnv } from './scratch-dir.js';
import { optionalModelAndEffort } from './identity-env.js';
import { reportBrowserGone } from './browser-gone.js';
import { reportBrowserStarted } from './browser-started.js';
import { autoApproveWithoutWorkspaceWarning } from './auto-approve.js';
import { notify } from '../notifications/index.js';
import { makeToken } from '../security.js';
import { harnessRuntime } from './observers.js';
import type { BackgroundLaunch, SpawnTabOptions } from './spawn-options.js';
import type { HarnessView, Tab } from '../tab/types.js';
import { messageBus } from '../bus.js';
import { getConfig } from '../config.js';
import { sandboxNotice } from '../sandbox/index.js';
import { wireProvisioning } from '../workspace/provision-wire.js';
import { failHarnessSpawn, startRemoteTab } from './remote-launch.js';
import { createOpenCodeSessionIf } from './delegation/opencode-session.js';
import { runOpenCodeApi } from './delegation/opencode-api.js';
import { errorText } from '../error-text.js';
import type { Managers } from '../managers.js';
import type { McpLaunch } from '../mcp/manager.js';
import type { RemoteAddress } from '../remote/address.js';

type McpDecision = { enabled: boolean; launch: McpLaunch | undefined; memory: boolean };

// A launch has a memory store id exactly when it has MCP and the caller did not opt out.
export function memoryOn(mcpEnabled: boolean, memory: boolean | undefined): boolean {
  return mcpEnabled && memory !== false;
}

// The MCP, memory and scoped-bearer decisions, made once per spawn. An attach adopting a recorded
// process reports how that process was launched; the far side already holds its endpoint and store,
// so the local server's current state has no say in it and no id is minted — the recorded scoped
// value is carried instead. Every other launch mints its credential here, before any workspace
// clone can defer the PTY spawn, onto a copy of the manager's own launch value so no later spawn
// sees it. A remote launch ships that value in its spawn frame; the far side registers it rather
// than minting a second one.
function launchDecision(options: SpawnTabOptions, launch: McpLaunch | undefined): McpDecision {
  if (options.resumePtyId !== undefined || options.projection !== undefined) {
    const adopted = options.mcpScope === undefined || launch === undefined
      ? launch
      : { ...launch, scope: options.mcpScope };
    return { enabled: options.mcp === true, launch: adopted, memory: options.memory === true };
  }
  const enabled = options.mcp !== false && !options.offline && launch !== undefined;
  const memory = memoryOn(enabled, options.memory);
  if (!enabled || launch === undefined) return { enabled, memory, launch };
  const scoped: McpLaunch = { ...launch };
  if (memory && options.remote === undefined) scoped.memory = options.memoryId ?? randomUUID();
  scoped.scope = makeToken();
  return { enabled, memory, launch: scoped };
}

// Creating the harness tab and giving it a PTY: the half of a launch that touches the tab, PTY and
// runtime registries, as opposed to the half that decides what to launch and what to call it. It
// installs each runtime through `TerminalRuntimeManager`, which also serves the manager's
// screen/tailer lookups.

export class HarnessTabSpawn {
  constructor(protected readonly managers: Managers) {}

  // Shared core: create the harness tab and focus it. With no `ready` (no workspace, or a
  // workspace already provisioned by the caller), the PTY spawns immediately, exactly as before —
  // `spawnPty` runs synchronously. With `ready` (a `-w` launch's clone still in flight), the tab
  // is inserted immediately as an empty, `provisioning` placeholder with no PTY, and the PTY spawn
  // is deferred until `ready` resolves (see `finishSpawn`/`failSpawn`), so the tab never blocks on
  // the clone. `model`/`effort`, when given, are passed to the harness binary via
  // `buildHarnessCommand`.
  protected spawnTab(options: SpawnTabOptions): void {
    const { label, cwd, remote } = options;
    const tab = this.newTab(options);
    const mcp = launchDecision(options, this.managers.mcp?.localLaunch());
    tab.mcp = mcp.enabled;
    if (mcp.memory) tab.memory = true;
    if (mcp.memory && !remote && options.resumePtyId === undefined && mcp.launch?.memory !== undefined) {
      const store = mcp.launch.memory;
      tab.memoryStoreId = store;
      tab.memoryReady = this.managers.tab.tabs.some((existing) => existing.memoryStoreId === store && existing.memoryReady === true);
    }
    // Deliberately left with no `workspaceDir`: a remote tab's clone lives on the other host, and
    // `src/tab/cleanup.ts` reads that field to schedule a recursive delete of the *local* path.
    if (remote) tab.remote = { address: remote.address, host: remote.host };
    this.managers.tab.insertTabInGroup(tab);
    if (options.pane !== undefined) {
      const liveTab = this.managers.tab.byLabel(label);
      if (liveTab) liveTab.pane = options.pane === 'right' ? 'right' : undefined;
    }
    this.managers.tab.setCwd(label, cwd);
    this.managers.tab.addBusy(label);
    this.activate(label, options.background);

    if (remote) {
      this.startRemote(options, mcp, remote);
      return;
    }
    const ready = options.ready;
    if (!ready) {
      this.finishSpawn(options, mcp);
      return;
    }
    // Broadcast the placeholder now — its PTY isn't ready yet, but the tab itself is, and the
    // whole point is that this must not wait on the clone.
    messageBus.emit('state', { type: 'dirty' });
    wireProvisioning(
      label,
      ready,
      (l) => this.managers.tab.tabs.some((t) => t.label === l),
      () => {
        if (options.background === undefined || options.name !== 'opencode' || options.model === undefined) {
          this.finishSpawn(options, mcp);
          return;
        }
        void this.createSessionAndFinish(options, mcp);
      },
      (message, error) => { this.failSpawn(options, label, message, error); },
    );
  }

  // The tab with its harness view and launch flags, built before the launch decision so the
  // decision's credential minting still follows the tab's creation.
  private newTab(options: SpawnTabOptions): Tab {
    const { name, label, workspaceDir, offline, group, groupName, groupColor, dotColor, autoApprove, autoResume, model, effort, remote } = options;
    const provisioning = options.ready !== undefined || remote !== undefined;
    const harness: HarnessView = { name, program: HARNESS_COMMANDS[name], ptyId: '', status: provisioning ? 'provisioning' : 'running' };
    if (model !== undefined) harness.model = model;
    if (effort !== undefined) harness.effort = effort;
    const tab = makeHarnessTab(label, dotColor, this.managers.tab.tabs.length + 1, group, groupColor, harness, workspaceDir, groupName);
    if (!getConfig().logEnabled) tab.recordingOff = true;
    tab.workspaceCancel = options.workspaceCancel;
    tab.offline = offline;
    tab.autoApprove = autoApprove;
    tab.autoResume = autoResume;
    tab.browser = options.browser;
    if (options.parentIncarnation !== undefined) tab.parentIncarnation = options.parentIncarnation;
    return tab;
  }

  // A remote launch either provisions its workspace on the peer, or adopts a process the peer
  // already runs for a projected delegated child, over the caller's existing channel.
  private startRemote(options: SpawnTabOptions, mcp: McpDecision, remote: RemoteAddress): void {
    if (options.projection !== undefined) {
      this.finishSpawn({ ...options, resumePtyId: options.projection.processId }, mcp);
      return;
    }
    startRemoteTab(this.managers, options, remote, (remoteCwd, notice) => this.finishSpawn({ ...options, cwd: remoteCwd }, mcp, notice));
  }

  // A delegated OpenCode child naming a model gets its session created in its clone before the
  // TUI spawns, because the TUI persists a session only once a first prompt is submitted and
  // selection must succeed before that prompt. The TUI then adopts the created session with
  // `-s`, and the started edge reports its id for selection. A creation that answers no id
  // spawns without one and selection discovers as before.
  private async createSessionAndFinish(options: SpawnTabOptions, mcp: McpDecision): Promise<void> {
    try {
      const sessionId = await this.createdSessionId(options);
      if (this.managers.tab.tabs.every((tab) => tab.label !== options.label)) return;
      this.finishSpawn(sessionId === undefined ? options : { ...options, openCodeSessionId: sessionId }, mcp);
    } catch (error) {
      this.failSpawn(options, options.label, errorText(error), error);
    }
  }

  private async createdSessionId(options: SpawnTabOptions): Promise<string | undefined> {
    const needed = options.background !== undefined && options.name === 'opencode' && options.model !== undefined;
    return createOpenCodeSessionIf(runOpenCodeApi, options.cwd, needed);
  }

  // Spawn the PTY and wire up its screen reader/recorder — the part of tab creation that actually
  // depends on `cwd` existing on disk, so it can't run until a `-w` launch's clone has finished.
  // For a remote tab the PTY is a session on the other host and `remoteNotice` is that host's own
  // isolation notice; everything downstream of the spawn is identical either way.
  protected finishSpawn(
    options: SpawnTabOptions,
    mcp: McpDecision,
    remoteNotice?: string,
  ): void {
    const { name, label, cwd, workspaceDir, offline, autoApprove, autoResume, browser, model, effort, remote } = options;
    const program = HARNESS_COMMANDS[name];
    const command = buildHarnessCommand(name, model, effort, {
      mcp: mcp.enabled, delegated: options.background !== undefined, session: options.openCodeSessionId,
    });
    const channel = options.projection?.channel ?? (remote ? this.managers.remote.get(label) : undefined);
    // A remote tab starts nothing locally: the remote builds its own guard, child, and workspace on
    // the far side from the `browser` flag on the spawn frame.
    const spawnEnv = channel
      ? { env: undefined, handle: undefined }
      : harnessSpawnEnv({
        name, cwd, label, browser, model, effort,
        ...(mcp.enabled && mcp.launch !== undefined && { mcp: mcp.launch }),
        onBrowserGone: (message, log) => reportBrowserGone(this.managers, label, message, log),
        onBrowserStarted: () => reportBrowserStarted(this.managers, label),
      });
    // Until the runtime owns the handle, nothing else will ever close it: a throw from the PTY
    // spawn or the runtime construction would otherwise strand a fully started browser.
    let spawnedId: string | undefined;
    try {
      const id = channel
        ? this.managers.pty.registerRemotePty(label, channel, {
          program, command, harness: name, offline, browser, autoApprove, autoResume, mcp: mcp.enabled,
          ...optionalModelAndEffort(model, effort),
          ...(mcp.memory && { memory: true }),
          ...(mcp.launch?.scope !== undefined && { mcpScope: mcp.launch.scope }),
        }, options.resumePtyId)
        : this.managers.pty.spawn(label, program, command, cwd, workspaceDir, offline, spawnEnv.env, { harness: true });
       this.managers.terminalRuntime.install(
         id,
         label,
         harnessRuntime({ managers: this.managers, name, label, id, cwd, autoApprove, autoResume, channel, browser: spawnEnv.handle }),
       );
      this.markRunning(label, id);
      spawnedId = id;
    } catch (error) {
      spawnEnv.handle?.close();
      throw error;
    }
    this.registerScope(options, label, mcp);
    if (remote) this.managers.tab.setCwd(label, cwd);
    const notice = remote ? remoteNotice : (workspaceDir ? sandboxNotice() : undefined);
    if (notice) this.managers.tab.append(label, { input: '', output: notice });
    // Reported as a notification rather than a line in the tab: a harness tab renders its PTY, so
    // anything appended to its transcript is never seen. A remote tab's workspace is the far host's,
    // so there is nothing to warn about locally.
    const warning = remote || workspaceDir ? undefined : autoApproveWithoutWorkspaceWarning(autoApprove);
    if (warning) notify(this.managers, 'auto-approve-no-workspace', label, warning);
    messageBus.emit('state', { type: 'dirty' });
    this.reportStarted(options, label, spawnedId);
  }

  // A projected child's MCP endpoint is the far host's, so its near-side tab registers no scope.
  private registerScope(options: SpawnTabOptions, label: string, mcp: McpDecision): void {
    if (options.projection !== undefined || mcp.launch?.scope === undefined) return;
    this.managers.mcp?.registerScope(label, mcp.launch.scope);
  }

  // Point the live tab at the PTY it just got. Inside `finishSpawn`'s ownership block, so a tab is
  // never left claiming to run a PTY whose runtime construction threw.
  private markRunning(label: string, id: string): void {
    const liveTab = this.managers.tab.harnessTab(label);
    if (!liveTab) return;
    liveTab.harness.ptyId = id;
    liveTab.harness.status = 'running';
  }

  // An ordinary launch focuses the tab it just made; a delegated child leaves the caller's active
  // tab and keyboard focus alone and reports its label to the run instead.
  private activate(label: string, background: BackgroundLaunch | undefined): void {
    if (background === undefined) this.managers.tab.setActiveTab(this.managers.tab.findIndex(label));
    else background.report({ type: 'tab', label });
  }

  // A provisioning failure is the run's to settle before the ordinary failure treatment runs, so a
  // delegated child's run reasons from the original error rather than the tab's later removal.
  private failSpawn(options: SpawnTabOptions, label: string, message: string, error: unknown): void {
    options.background?.report({ type: 'provisioning-failed', label, message, error });
    failHarnessSpawn(this.managers, options, message, error);
  }

  private reportStarted(options: SpawnTabOptions, label: string, ptyId: string | undefined): void {
    if (ptyId === undefined) return;
    options.background?.report({
      type: 'started', label, ptyId,
      ...(options.openCodeSessionId !== undefined && { sessionId: options.openCodeSessionId }),
    });
  }
}
