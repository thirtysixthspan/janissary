import type {
  TabPluginNotification, TabPluginNotificationTopic,
} from './api-topics.js';
import type { TabPluginTopicActionCapability } from './api-topic-action-capability.js';
import type { TabPluginCapabilityName } from './api-capabilities.js';
import type { TabActivityEntry } from './activity.js';
import type {
  TabPluginLaunchFactory, TabPluginLaunchReadyHandler, TabPluginLaunchRequest, TabPluginLaunchResult,
} from './api-launch.js';
import type { CompletionResult } from '../completion/types.js';
import type { AcpPromptResult } from '../acp/types.js';
import type { QueueCapabilityTypes } from './queue-capability-types.js';
import type { TabPluginOriginTab } from './api-origin-tab.js';
import type { TabPluginRemoteWorkspaceCapabilities } from './api-remote-workspace.js';
import type { TabPluginOwnTabCapabilities } from './api-own-tab.js';
import type { TabPluginProjectCapabilities } from './api-project.js';
import type { TabPluginHostState, TabPluginHostStateSlice } from './api-host-state.js';
import type { MemoryOpenTarget } from './failure.js';

// The capability half of the contract, and the topic half below it, live in modules of their own and
// are re-exported here, so a plugin still reads the whole v3 contract from one module.
export {
  TAB_PLUGIN_API_VERSION, TAB_PLUGIN_CAPABILITY_NAMES, isTabPluginCapability, TabPluginRejection,
} from './api-capabilities.js';
export type { TabPluginCapabilityName } from './api-capabilities.js';
// The one open tab the `tabActivity` capability reports and the `tabs` topic delivers. Re-exported
// from beside its reader so a plugin reaches both from this module, the only one a plugin may import.
export type { TabActivityEntry } from './activity.js';
export type { MemoryOpenTarget } from './failure.js';
export type { TabPluginOriginTab } from './api-origin-tab.js';
export type { TabPluginRemoteWorkspaceCapabilities } from './api-remote-workspace.js';
export type { TabPluginOwnTabCapabilities } from './api-own-tab.js';
export { isTabPluginHostStateSlice, type TabPluginHostState, type TabPluginHostStateSlice } from './api-host-state.js';
// What a core ACP prompt answered with, re-exported so a plugin reading a result names the type from
// the same module it read the capability from.
export type { AcpPromptResult } from '../acp/types.js';

export {
  isTabPluginNotificationTopic,
  type TabPluginNotification, type TabPluginNotificationTopic, type TabPluginTopicAction,
} from './api-topics.js';
export type { CommandsTopicAction, CommandsTopicNotification, CommandsTopicSetAction } from './api-topics-commands.js';
export type { ConnectionsTopicAction, ConnectionsTopicNotification } from './api-topics-connections.js';
export type { ModelsTopicAction, ModelsTopicDeleteAction, ModelsTopicNotification } from './api-topics-models.js';
export type {
  TabPluginLaunchFactory, TabPluginLaunchReady, TabPluginLaunchReadyHandler, TabPluginLaunchRequest,
  TabPluginLaunchResult, TabPluginLaunchStart,
} from './api-launch.js';

export type TabPluginDeclaration = {
  id: string;
  version: string;
  apiVersion: number;
  payloadSchemaVersion: number;
  tabLabelPrefix: string;
  fileExtensions: Readonly<Record<string, string | undefined>>;
  // Claims the `open` command's web branch — a target carrying an http/https scheme, or preceded by
  // the `page` keyword. The host decides what looks like a web address; the plugin decides what one
  // means, so the claim carries no normalization. First claimant wins, exactly as for an extension.
  webTargets?: boolean;
  // Claims the `edit` command for the file types this plugin already claims, so `edit photo.png`
  // reaches the plugin's own editing presentation instead of the plain-text editor. A declaration
  // carrying it must supply an `edit` opener presentation.
  editsOwnFiles?: boolean;
  editGesture?: 'open external';
  command?: string;
  commandAliases?: readonly string[];
  // Every extension in `fileExtensions` is something to play rather than merely to open, which is
  // what the `play` command asks before dispatching a file to this plugin's inline opener. A flag
  // rather than a list of its own, so the playable types cannot drift from the claimed ones: a
  // plugin claims what it owns once and says of that set whether any of it plays.
  playable?: boolean;
  // How a tab this plugin opens or launches without a typed name is labelled. The three states differ:
  // - `true`: the tab takes a free agent-pool name, as an unnamed shell tab does, as both its label and
  //   its title. The prefix and the plugin's own title remain the fallback once every pool name is held.
  // - omitted: a tab opened through `openOrFocusTab` is labelled from `tabLabelPrefix`, but an unnamed
  //   launch still draws a free pool name first and only then the prefix.
  // - `false`: an unnamed launch is labelled from `tabLabelPrefix` alone — `<prefix>`, `<prefix>-2`, … —
  //   whether it opens locally, joins a remote workspace or opens on a remote address, never from the pool.
  // `launchLabelCandidates` in `launch-tab-label.ts` is the one home of the launch label rule.
  agentNamedTabs?: boolean;
  // Asks for the `spawnTerminal` resource: the right to start a process from a payload factory, in
  // any directory the plugin names. A flag rather than a capability entry because the terminal cannot
  // be started as one — a tab's label does not exist until its factory returns, so it is started there
  // and adopted onto the label afterwards — but starting a process is the most powerful thing a plugin
  // can ask for, and it belongs in the declaration a reader reviews rather than arriving ambient.
  // A workspace passed alongside it confines the process through Seatbelt exactly as that tab's own
  // shell is confined; without one it runs wherever the plugin said, like any other unconfined shell.
  spawnTerminal?: boolean;
  // Asks for the terminals this plugin starts to be recorded to asciicast files, the way a named
  // harness tab's and an ssh tab's are — the same v3 format, the same `.janissary/recordings/`
  // directory, the same naming, and the same automatic scope with no flag and no setting. The two
  // claims are separate because they are separate powers: this one writes what the process printed
  // to disk for the rest of the application to find, where `spawnTerminal` only starts it. Requires
  // `spawnTerminal`, and is refused without it — a claim with no terminal behind it would be a
  // promise the host cannot keep.
  recordsTerminal?: boolean;
  // Hosts the shared command bar and its pickers, independently of queue support. Request both
  // `queueLine` and `nextQueuedLine` to opt into the core queue; no terminal is required.
  hostsCommandBar?: boolean;
  // Host topics this plugin wants to hear about. A declaration naming one must supply `notify`.
  notifications?: readonly TabPluginNotificationTopic[];
  // An entry the default context menu offers for a text selection. A declaration carrying one must
  // supply a `defaultMenuAction` handler. `order` places it among other plugins' entries, lowest
  // first, and `shortcut` makes it the entry Cmd+I runs directly.
  defaultMenu?: { label: string; order?: number; shortcut?: true };
  // An entry the file navigator offers for a multi-row selection of this plugin's own file types.
  // A declaration carrying one must supply a `selectionAction` handler.
  selectionAction?: TabPluginSelectionAction;
  // Host state this plugin's tabs want pushed into their payloads: the connections list, the schedule
  // list, or both. A declaration naming any must supply a `hostState` handler. The host delivers a
  // named slice only when it differs from what it last pushed to that tab, so this is a change
  // signal rather than a subscription to every state broadcast.
  hostState?: readonly TabPluginHostStateSlice[];
  // Declares that this tab observes and may terminate the AgentRun bound to its server-side tab record.
  agentMonitor?: true;
  // Chords this plugin claims while one of its tabs is the visible one — canonical ids in the shape
  // the application's own chord table uses. A claimed chord runs the handler the mounted body
  // registers rather than the application's action, and reverts to the application the moment
  // another tab is focused. A claim no mounted body answers falls through unchanged.
  chords?: readonly string[];
  capabilities: readonly TabPluginCapabilityName[];
};

export type TabPluginReattachRecord = {
  label: string;
  nonce: string;
  cwd: string;
  workspace: string;
  offline: boolean;
  host: string;
  ptyId: string;
};

// A terminal this plugin's tab owns, spawned while its payload factory runs. The window is the same
// one `registerFile` is scoped to, which is what guarantees the caller has a tab to attach it to: a
// tab's label is allocated only after its factory returns. A payload that wants the client's
// terminal-exit close, `close({ terminalExited })`, must keep the returned `ptyId` at its top level
// under that name: the host finds the tab's terminal there, not nested or under any other field.
export type TabPluginTerminal = {
  ptyId: string;
  cols: number;
  rows: number;
  // Whether it is still running. False once the process behind it has exited, which a tab cannot
  // learn any other way after a reconnect.
  running: boolean;
};

export type TabPluginTerminalOptions = {
  // Where the terminal starts. It must be inside the project root — the same bound `openInEditor`
  // places on a plugin's path — and the host refuses a `cwd` outside it rather than starting an
  // unconfined shell there. A workspaced tab's clone is inside the root, so naming one is allowed.
  cwd: string;
  // The shell to run, and the argv to run it with. `args` defaults to none, which runs the shell as
  // the user configured it — its startup files load and it reads its own rc. There is deliberately no
  // "run one command through the shell" case here, unlike the host's own terminals: a plugin wanting a
  // command's output wants it back, which a spawned terminal does not give it.
  shell?: string;
  args?: string[];
  // Confinement for a terminal started in a workspace clone, mirroring the sandbox the tab's own
  // shell runs under. The plugin names where the terminal lives; the host owns how it is confined.
  // It must name the source tab's own clone or the clone of the tab being opened or updated; any
  // other directory is refused. Omitted, the terminal runs unconfined wherever `cwd` says, whatever
  // clone its source tab works in.
  workspace?: { dir: string; offline?: boolean };
  // Variables added over the environment the host already gives the terminal, sandbox included. It
  // grants nothing `shell` and `args` do not: a plugin able to choose the program can already choose
  // what it is told.
  env?: Record<string, string>;
  // Asks the host to start zsh with the shell tab's status hooks installed by zsh's own startup, every
  // marker they emit signed with `nonce` (minted by `createShellMarkerNonce`). The host owns the
  // startup files and builds the environment that points zsh at them, on whichever machine runs it;
  // it is merged over `env`. A nonce of any other shape is refused.
  zshHooks?: { nonce: string };
};

export type TabPluginResources = {
  registerFile(absPath: string): string;
  // Start a terminal this tab will own, in a directory inside the project root. The host releases it
  // when the tab closes, when the plugin is disposed, and when the plugin is disabled — the plugin
  // never holds a process handle, so there is nothing for it to leak. Callable only from inside a
  // payload factory, and only for a `cwd` inside the project root: a terminal is a fully interactive
  // shell, so the host holds that line where it holds a plugin's file paths.
  spawnTerminal(options: TabPluginTerminalOptions): TabPluginTerminal;
};

export type TabPluginPayload = {
  title: string;
  payload: unknown;
};

// What an `updateTab` factory returns. Deliberately not `TabPluginPayload`: the title is optional
// here, because a plugin changing only what a tab shows must be able to leave the name in the tab
// strip alone.
export type TabPluginTabUpdate = {
  title?: string;
  // A new instance key, for a tab whose identity is what it shows and whose subject has moved — an
  // embedded page navigating to another address. Omit it and the key stays as it was. A key another
  // open tab of the same plugin already holds is refused; the payload still applies, so a plugin
  // never has to handle half an update.
  instanceKey?: string;
  payload: unknown;
};

// What a plugin contributes for a whole selection of file navigator rows. The navigator offers it
// only when every selected row is a file whose extension this one declaration claims, so a plugin
// never sees a path it does not own. The host resolves the paths and offers the entry for multiple
// selected files by default.
export type TabPluginSelectionAction = {
  label: string;
  action: string;
  includeSingleFile?: boolean;
};

// Valid only for the call that received it: the host builds a fresh object for every guarded call,
// bound to that call's origin and answering tab, so a plugin that keeps one past its call keeps only
// what needs no origin tab (settings, `updateTab`) and acts through each later call's own object.
export type TabPluginServerCapabilities =QueueCapabilityTypes & TabPluginRemoteWorkspaceCapabilities & TabPluginOwnTabCapabilities & TabPluginProjectCapabilities & {
  // Core ACP connection operations, scoped to this plugin's own answering tab.
  //
  // `startAcp` takes an optional request. `{ withoutTools: true }` asks for a session with no tool
  // table at all, so a reply that emits a browser, question, or database command has nothing that
  // runs it and nothing that recognizes it — the shape a consumer whose reply is only ever read
  // should ask for. It is recorded against the tab, so every prompt on that session is held to it.
  // Additive, and a strictly smaller session than the ordinary one, so it needs no declaration of
  // its own: omit it and the full tool loop is what runs.
  //
  // `session` names the session that was begun or reused, and changes whenever the tab's session is
  // replaced. A caller that primed one session — a persona, a trust delimiter — compares it to learn
  // that the session it is now talking to is a different one.
  startAcp(request?: { withoutTools?: true }): { model?: string; error?: string; session?: string };
  promptAcp(prompt: string): Promise<string>;
  // The same prompt as `promptAcp`, answered as a result rather than as a string: the reply and the
  // session that produced it, or the reason there was none. A refusal — a session that closed, a
  // prompt already running — resolves with a line of prose, so a caller handed one string cannot tell
  // an answer from a refusal and has to guess at its text. Use this one when what you do next depends
  // on the reply being a reply.
  promptAcpResult(prompt: string): Promise<AcpPromptResult>;
  resetAcp(): boolean;
  note(text: string): void;
  // Report one line to the notifications feed, attributed to the tab the plugin was invoked from.
  // Deliberately narrow: a plugin may say that something happened and may not choose the event type
  // or a tab to jump to. The one thing it may add is a file for the line to carry — the arrangement
  // an auto-approved permission prompt's screen capture already uses, and the only way a plugin can
  // offer something too long to read in place. The line is dropped when no notifications feed is
  // open, exactly as every other event is — plugin activity never conjures the feed into existence.
  //
  // `tab` attributes the line to one of this plugin's own tabs instead, addressed by instance key like
  // `updateTab`. It is how a line said from a `notify` handler — which has no invoking tab — names the
  // tab it is about. A key with no open tab of this plugin's falls back to the invoking tab, so a
  // plugin can never attribute a line to a tab it does not own.
  notifyUser(text: string, options?: { openFile?: string; tab?: string }): void;
  openOrFocusTab(instanceKey: string, factory: (resources: TabPluginResources) => TabPluginPayload): void;
  // Open a new tab the host names and places, optionally with a fresh workspace clone of its own.
  // Never focuses an existing tab. The factory receives where the tab starts; while a clone is
  // provisioning it starts nothing, and the host runs `ready` once the clone lands. A rejection from
  // `ready` closes that one tab; any other failure disables the plugin. Answers the opened tab's
  // label, or nothing when the name was refused (the refusal is already in the notifications feed).
  // Available from commands, openers, intents, and selection or menu actions; calling it from a
  // `notify` or `hostState` handler is a failure that disables the plugin.
  launchTab(
    instanceKey: string,
    request: TabPluginLaunchRequest,
    factory: TabPluginLaunchFactory,
    ready: TabPluginLaunchReadyHandler,
  ): TabPluginLaunchResult | undefined;
  // Replace what one of this plugin's own tabs shows, addressed by the instance key it was opened
  // with. The tab keeps its label, position, group, focus, instance key, schema version, and the
  // files it is already serving; only the payload, and the title when the factory returns one,
  // change. An instance key this plugin has no open tab for is a no-op, so a plugin never has to
  // track which of its tabs the user has since closed.
  //
  // The factory receives the same `TabPluginResources` the `openOrFocusTab` one does, so an update
  // may begin serving a file the tab did not hold before — a playlist gaining a track. Every
  // reference it registers is recorded against the tab being updated, so closing that tab releases
  // what the update served exactly as it releases what the open served.
  updateTab(instanceKey: string, factory: (resources: TabPluginResources) => TabPluginTabUpdate): void;
  // The data a declared topic carries, as of now. A notification says a topic changed; this is how a
  // plugin building a tab for the first time learns what the topic currently holds. Asking for a
  // topic this plugin did not declare is a plugin-authoring mistake and disables it.
  topicData(topic: TabPluginNotificationTopic): TabPluginNotification['data'];
  // Ask the host to perform one of the actions a declared topic defines. Models delete and commands
  // set are queued and return their refusal asynchronously; other actions keep their synchronous result.
  topicAction: TabPluginTopicActionCapability;
  // Ask the host to run its ordinary `open` pipeline for `target`, restricted to this plugin's own
  // claimed extensions. The host queues the request and runs it after the guarded call returns, so
  // glob expansion and per-file dispatch never count against the plugin's own call budget.
  openClaimedFiles(target: string): void;
  // The launch vocabulary a harness tab is opened with: every harness name mapped to its known
  // model ids, and the effort levels any surface may offer. The models are the same catalog the
  // New harness dialog reads and `harness --model` validates against, loaded once at startup, so a
  // plugin configuring a launch sees exactly the set a launch would accept. A plugin reaches no
  // harness subsystem of its own — the plugin import boundary closes that route — so a plugin that
  // must show or validate harness/model choices asks here.
  harnessLaunchCatalog(): { models: Record<string, string[]>; efforts: string[] };
  configuredViewer(): string;
  openExternally(absPath: string, application?: string): boolean;
  // This plugin's own remembered settings from `.janissary/config.json`, or `{}` when it has saved
  // none. Keyed by the plugin's id, so a plugin can read no other plugin's settings.
  readSettings(): Record<string, unknown>;
  // Replace this plugin's own remembered settings, answering whether the write succeeded. A value
  // that is not a plain JSON object is a plugin bug and disables the plugin rather than being saved.
  saveSettings(settings: Record<string, unknown>): boolean;
  // Whether a tab the user can see is recording this exact file right now. A question about host
  // state a plugin cannot answer for itself — it reaches no tab list — and the answer is not
  // derivable from the file: a recording ended by its tab closing carries no exit event, so nothing
  // in it distinguishes a finished session from a live one.
  isRecordingLive(absPath: string): boolean;
  // Every tab the host has open, each as a `TabActivityEntry`, as of now. The pull counterpart to
  // the `tabs` topic: a plugin that must read tab state on its own schedule — a summarizer on a
  // flush timer, or a tab building its first payload — asks here, rather than being handed a copy on
  // every application mutation. A finite positive `tailLines` is rounded down to whole entries;
  // values that round below one, and zero, negative, or non-finite values, attach no transcript tail.
  // Omit it and no entry carries any, so a plugin that only lists tabs reads no other tab's output.
  // Unlike every topic here this is host-wide rather than one tab's, because the question it answers
  // is "what is the application doing", which no single tab can speak for.
  tabActivity(tailLines?: number): TabActivityEntry[];
  // The tab a plugin command was invoked from: its label, where it is working, and the workspace
  // clone it runs in when it has one. A plugin's command handler is handed the argument and its
  // capabilities and nothing else, so this is the only way one learns what the user was standing in
  // when they asked for it. The host already resolves that tab for `note` and `openOrFocusTab`;
  // this makes the same resolution readable rather than new. `remote` is set, and only then, when the
  // tab's session runs on another host: its directory belongs to that host, not to this filesystem.
  //
  // Called with a label, the same record for that open tab instead of the invoking one, resolved the
  // way every command that addresses a tab by typed name resolves one — by label or display alias,
  // ignoring case. It is how a command that names a tab other than its own asks about it without
  // reading the host's tab list, and it answers null for a name no open tab holds. `provisioning` is
  // set, and only then, when the workspace that tab names has not landed yet: a local clone still
  // running, or a remote tab whose far side has not answered — so a caller can report the wait
  // rather than open a tab that would read the workspace as absent. `view` is the tab's body kind
  // and `plugin` the id of the plugin behind it when it is one, so a caller whose route is written
  // for a shell or a harness tab — the two whose workspace it serves — can tell one from a
  // navigator's without reading the host's tab list either. `workspace` also carries its `label`,
  // its `display` form, and for a remote one the `ride` tab and `host`; `gone` marks a riding tab
  // whose workspace no longer exists, and `workspaceLabel` names a remote workspace not yet ready.
  // All of it is resolved by `src/plugins/origin-workspace.ts`.
  originTab(label?: string): TabPluginOriginTab;
  // The remote store this guarded call was invoked for, when one was named. Absent for every other
  // invocation, so a plugin cannot open a far-side store without the host handing it the target.
  openMemoryTarget(): MemoryOpenTarget | undefined;
  // Offer one line to the application's own command dispatcher, answering whether it ran and with the
  // output it added to the answering tab's transcript. A line that resolves to a command runs as that
  // command in the tab this was called from; a line that resolves to nothing is the caller's to
  // handle. Deliberately one call rather than a resolve-then-decide pair: the application's command
  // table is consulted once, in the one place that owns it, and is never copied into a plugin where a
  // newly added command would be invisible.
  dispatchLineWithOutput(line: string): Promise<{ dispatched: boolean; output: string; coreResponse?: boolean; result?: unknown }>;
  // The completion the application's command bar shows for a line, for a plugin whose tab has one.
  completeLine(line: string, cursor: number): CompletionResult;
  // The same completion, answered once a remote tab's paths have been listed in its remote workspace
  // rather than on this machine. A local tab's answer is exactly `completeLine`'s.
  completeLineAsync(line: string, cursor: number): Promise<CompletionResult>;
  // Whether a terminal this plugin spawned is still running. A client that reconnects learns nothing
  // about what happened while it was away: the exit event was broadcast to nobody, and a plugin tab
  // is in-memory only, so the tab is still there holding the payload of a shell that finished minutes
  // ago. This is how a tab learns that and closes rather than waiting for input that can never arrive.
  terminalRunning(ptyId: string): boolean;
  // Add one line to the back of this plugin's own answering tab's command queue — the core queue
  // the state broadcast lists and the queue popup edits — so a plugin tab with
  // a command line can hold lines while its own process is busy rather than keeping a second queue of
  // its own. Does nothing when that tab is not one of this plugin's own.
  queueLine(line: string): void;
  // Remove and return the front of this plugin's own answering tab's command queue, or `null` when it
  // is empty or that tab is not one of this plugin's own.
  nextQueuedLine(): string | null;
  // Record this plugin's own answering tab's working directory — the one `originTab` reports and the
  // host's own actions on that tab start from — for a plugin whose process can change directory on
  // its own. Does nothing when that tab is not one of this plugin's own.
  recordCwd(cwd: string): void;
  // Add a line submitted in this plugin's own answering tab's command line to the application's
  // global command history — the one ghost text completes from — as a line submitted in an agent
  // tab's command bar is. Does nothing when that tab is not one of this plugin's own, or the line is
  // blank.
  recordGlobalHistory(line: string): void;
  rejectRequest(reason: string): never;
  terminateAgentRun(): Promise<void>;
  reportFailure(reason: unknown): never;
};

export type TabPluginOpener = {
  inline(file: string, capabilities: TabPluginServerCapabilities): void | Promise<void>;
  external(file: string, capabilities: TabPluginServerCapabilities): void | Promise<void>;
  // The `edit` presentation: the same file, opened for modification rather than for viewing.
  // Required only when the declaration sets `editsOwnFiles`.
  edit?(file: string, capabilities: TabPluginServerCapabilities): void | Promise<void>;
};

export type TabPluginPresentation = keyof TabPluginOpener;

// The plugin-facing shape of one tab-scoped intent. Deliberately its own type rather than the wire
// request, so widening `pluginIntent` on the socket never silently widens the plugin contract.
export type TabPluginIntent = {
  tab: string;
  intent: string;
  payload: unknown;
  tabPayload: unknown;
};

export type TabPluginActivation = {
  opener: TabPluginOpener;
  // Runs the plugin's declared command with everything after the first token. Required only when the
  // declaration claims a command name.
  command?(argument: string, capabilities: TabPluginServerCapabilities, name?: string): void | Promise<void>;
  // The result is sent to the waiting client, so it must be JSON-compatible. Unlike an opener or a
  // command, an intent may not fall off its last line: `undefined` is not JSON, so the host treats it
  // as an invalid produced result and disables the plugin. Return `null` when there is nothing to say.
  intent(request: TabPluginIntent, capabilities: TabPluginServerCapabilities): unknown | Promise<unknown>;
  // Called when a declared topic fires. Required only when the declaration names one. Its return
  // value is ignored — a notification reports that something happened and cannot influence any host
  // outcome; a plugin acts on it by calling `updateTab`.
  notify?(event: TabPluginNotification, capabilities: TabPluginServerCapabilities): void | Promise<void>;
  // Runs the entry the declaration contributed for the default context menu. Required only when
  // the declaration carries one. `selection` is the plain text the menu was offered against.
  defaultMenuAction?(selection: string, capabilities: TabPluginServerCapabilities): void | Promise<void>;
  // Runs the entry the declaration contributed for a file navigator selection. Required only when
  // the declaration carries one. `paths` are absolute and were resolved by the host against the
  // navigator's own root, so a client can never name a file outside the tree it is browsing.
  selectionAction?(
    paths: readonly string[], capabilities: TabPluginServerCapabilities,
  ): void | Promise<void>;
  // Called when host state this tab shows has changed. Required only when the declaration names a
  // `hostState` slice. Delivered only for a change, so a plugin building a tab reads its first
  // payload empty and waits for this rather than having to read host state it cannot reach. Its
  // return value is ignored for the same reason a notification's is: a status window cannot influence
  // any host outcome, and a plugin acts on it by calling `updateTab`.
  hostState?(state: TabPluginHostState, capabilities: TabPluginServerCapabilities): void | Promise<void>;
  openSibling?(capabilities: TabPluginServerCapabilities): void | Promise<void>;
  reattach?(record: TabPluginReattachRecord, capabilities: TabPluginServerCapabilities): void | Promise<void>;
  isPayload(value: unknown): boolean;
  // Called when one of this plugin's tabs closes, with that tab's instance key, so state kept for a
  // tab can be dropped as it closes rather than when the plugin next runs. Only a plugin that has
  // already activated is told, and a failure here disables the plugin like any guarded call.
  tabClosed?(instanceKey: string): void | Promise<void>;
  dispose?(): void | Promise<void>;
};

export type TabPluginActivationModule = {
  activate(): TabPluginActivation | Promise<TabPluginActivation>;
};

// The declared intent table lives beside the contract it completes; re-exported here so a plugin
// imports it from the same module as everything else in the contract.
export { defineIntents, type TabPluginIntentEntry } from './define-intents.js';
export { settleInBackground } from '../background.js';

// The dockable-list command and notify pair, for the same reason and on the same terms as the intent
// table beside it: a plugin whose whole tab is one dockable list of records wrote both by hand.
export { defineDockableList,  } from './define-list-tab.js';

// The `<command> [left|right]` grammar every dockable list plugin reads its argument with, and the
// opener pair a plugin that claims no files answers a stray file with — each published once so the
// wording a user sees has one owner rather than a copy per plugin.
export { parseDockArgument } from './dock-argument.js';
export { noFileOpener } from './no-file-opener.js';
// Which SQL statements come back as rows, published for the same reason the numbered-sibling writer
// is: the test itself is pure data, it already has two callers that must agree (`db sqlite query` and
// the database browser's console), and the import boundary would otherwise force one of them to
// re-derive it. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export { READ_QUERY } from '../database/query.js';
// The nonce a `zshHooks` terminal's markers are signed with, published so a plugin can mint one before
// the terminal starts — it belongs in the tab's payload, where the client reads it — without crossing
// the import boundary into the host module that owns the startup files. Additive, so
// `TAB_PLUGIN_API_VERSION` does not move.
export { createShellMarkerNonce } from '../shell/zsh-startup/script.js';
export { createUntrustedFraming } from '../shared/untrusted-framing.js';
// The application's quoted-word reader, published so a plugin command that takes a path reads quotes
// the way the application's own commands do. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export { readToken, skipSpaces } from '../command/quoted-token.js';
export { isAgentTerminalStatus, type AgentTerminalStatus } from '../agent/outcome.js';

export type TabPluginLoader = () => Promise<TabPluginActivationModule>;
export type TabPluginLoaders = Readonly<Record<string, TabPluginLoader>>;

// The two guards a plugin payload decoder opens with, re-exported for the same reason the protocol
// types above are: a plugin cannot import `../value-guards.js` across the plugin import boundary, and
// every bundled plugin's `shared.ts` had its own copy of both.
export { isModelPair, isRecord, isEmptyIntent, isRefreshIntent, isIdIntent } from '../value-guards.js';
// The shell plugin's marker-nonce guard, published on the same route so its `shared.ts` checks the
// same format the zsh startup script and the remote frame decoders do.
export { isShellMarkerNonce } from '../value-guards.js';
// Re-exported so a plugin can type a `schedules` notification handler without importing
// `../protocol.js`, which the plugin import boundary forbids.
export type {
  AggregatedScheduleView,
  
  
  
  
  ConversationsView,
  
  
  
  RemoteSessionView,
} from '../protocol.js';
export type { RemoteSessionKind, RemoteSessionState, RemoteSessionAction } from '../protocol.js';
// The database-browser slice, re-exported for the same reason: a plugin reaches the SQLite registry
// only through the `databases` topic, and typing that topic's data and actions needs these.
export type {
  
  
  
  
  
  
  
  
  
  
  
  DatabaseResultView,
  
  DatabasesView,
} from '../protocol.js';

// Resolution: core openers and commands resolve first, then one plugin contribution by exact
// extension or case-insensitive first token. Ordering: duplicate claims are rejected, so array
// position never breaks a tie. Async: each handler is awaited under its call budget and separate
// invocations may overlap. An empty return from an opener or a command means the handler completed
// without opening a tab; an intent must return a JSON-compatible value instead, since its result is
// sent to a waiting client. Failure: a `rejectRequest` throw answers one bad request; anything else
// disables the plugin.
