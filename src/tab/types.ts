// The tab's own shapes. A leaf module on purpose: it imports only types other modules define,
// never runtime code, so those definitions cannot cycle back into this file at runtime.
import type { AcpRole } from '../acp/role.js';
import type { AcpRoleRuntime } from '../acp/role-state.js';
import type { AgentRunView } from '../agent/types.js';
import type { QueueEntry } from '../command-queue/entry.js';
import type { ReceiptRecord } from '../command-queue/receipts.js';
import type { RemoteTargetView } from '../protocol/tab.js';
import type { EntryHooks, ScheduleEntry } from '../schedule/types.js';
import type { MonitorSuggestion } from '../monitor/suggestion.js';
import type { FilesTabState } from '../file-navigator/state.js';

// The fields a stored transcript entry and its rendered buffer line both carry. Declared once so a
// new renderable field becomes a compile error in `renderablePayload` until it is forwarded.
export type RenderablePayload = {
  // Set when this entry is a cross-agent message from another agent.
  from?: string;
  fromColor?: string;
  msgKind?: MessageRenderKind;
  // Set when this entry is an auto-ran agent command (e.g. ACP db loop).
  acp?: boolean;
  // A shell command still in flight: the prompt line and its `Running...` indicator line.
  running?: boolean;
  // Set when this entry hosts an inline terminal card (an interactive program or AI harness
  // running in a PTY). Used by the web renderer to mount an xterm.js pane. `ptyId` keys the live PTY stream.
  terminal?: TerminalEntry;
  // Absolute paths of files the rendered line opens in an editor tab, one link each, oldest first
  // (e.g. the screen capture behind each auto-approved permission prompt a folded line stands for).
  openFiles?: string[];
  openTab?: string;
};

export type LogEntry = RenderablePayload & {
  input: string;
  output: string;
  background?: string;
  // Set on a settled ACP reply whose prompt reached a record: the record holding the prompt's final
  // block and the title of its connection tab.
  backgroundRecord?: { id: string; name: string };
  cwd?: string;
  // Set when this entry's output is Markdown (an ACP agent reply): the renderer keeps it as one
  // block and interprets the Markdown rather than splitting it into plain text lines.
  markdown?: boolean;
};

export type TerminalEntry = {
  ptyId: string;
  program: string;
  status: 'running' | 'exited';
  exitCode?: number;
};

export type MessageRenderKind = 'info' | 'request' | 'response';

export type BufferLine = RenderablePayload & {
  type: 'prompt' | 'output' | 'spacer' | 'message' | 'collapsed' | 'terminal' | 'markdown';
  text: string;
  cwd?: string;
};

// An in-app file view mounted in a tab instead of the agent transcript/command-line body. A tab
// opened by a bundled plugin (`open <image>`, `open <video>`) uses `view: 'plugin'` and carries a
// `plugin` record; tabs without a view payload leave `view` undefined.
// Full-tab AI coding harness view (opened via `harness <name>`); the body is a live PTY terminal.
// An ssh tab (opened via `ssh <destination>`) reuses this same shape, recognized by
// `name === 'ssh'`: `destination` carries the connection identity for the connections panel.
export type HarnessView = {
  name: string; program: string; ptyId: string; status: 'running' | 'exited' | 'provisioning'; exitCode?: number;
  destination?: string; model?: string; effort?: string;
  // The role this tab was launched with, in its stored spelling, when the launch named a role
  // instead of a harness. The metadata row's leading chip reads it ahead of model and effort.
  role?: string;
  // Set only on an ssh tab opened from a saved host: the name the host was stored under. The
  // connections panel shows this saved name as the ssh connection's display text (see sshEntry in
  // src/connection/catalog.ts); the real destination stays on `destination` for close and list output.
  hostName?: string;
  // This tab's asciicast recording, mirrored from `Tab.recording` so the harness-view payload is the
  // whole of what its row renders. Absent until the session has produced output.
  recording?: string;
  // Mirrored from `Tab.recordingOff`: this tab will never record, so its flag reads "not recording".
  recordingOff?: true;
  // Set only while this tab retains a store id: the metadata row's Memory flag is a control only
  // then. A harness resumed without the retained id keeps the same lit flag as a picture.
  memoryOpenable?: boolean;
  // Set only on an ssh tab: the non-destination tokens of the original `ssh …` invocation.
  sshOptions?: string[];
  // Set only when a `-w` launch's workspace clone fails; the tab closes shortly after.
  provisionError?: string;
  // Set while a browser is running behind a `-b` tab's endpoint: raised when one comes up and
  // listens, cleared when one is reported gone. It is what tells a browser in use apart from an
  // endpoint nothing has connected to yet, which the metadata row's browser flag reads.
  browserRunning?: boolean;
  // Set once the harness first asks a question, and left set for the tab's life: it lights the
  // metadata row's MCP flag green.
  mcpUsed?: boolean;
  // Set once auto-approve has injected an approval into a `-y` tab's permission prompt, local or
  // remote, and left set for the tab's life: it lights the metadata row's auto-approve flag green.
  autoApproved?: boolean;
  // Where an auto-resume tab is in its own lifecycle: absent while merely armed, `scheduled` once a
  // usage limit has been recognized and a resume is waiting, `resumed` once that resume has been
  // typed in. The metadata row's flag reads `Auto-resume` armed or resumed, and green
  // `Auto-resuming` in between.
  autoResumeState?: 'scheduled' | 'resumed';
  // Set when the remote session behind this tab has ended, carrying the line that says so. It rides
  // the view rather than the tab's log or terminal — a harness tab's body is its PTY, so a line
  // written into the transcript would never be seen and one written into the terminal would be
  // painted over by the harness's next repaint.
  // Two readers: `HarnessTab` in `web/src/harness/HarnessTab.tsx` shows it in place of the ordinary
  // `exited` status, and `wireControllerEvents` in `src/controller/events.ts` keeps the tab open
  // when its PTY exits rather than closing it, so the transcript survives to explain what happened.
  // `terminateRemoteSession` in `src/remote/attach.ts` is the only writer of this field or `Tab`'s.
  sessionTerminated?: string;
};

// A tab whose harness or agent runs on another host, reached over one ssh session (see
// `product/specs/remote-server.md`). `address` is the `on <address>` token exactly as typed — the
// metadata chip's tooltip; `host` is its bare host. When the launch resolved from a saved host,
// `hostName` is the name that host was stored under and is what the chip shows in its place,
// while `address` and `host` keep naming the real destination. Distinct from
// `HarnessView.destination`: that marks a tab that *is* an ssh session, this marks a tab that
// *runs over* one.
export type RemoteTarget = {
  address: string;
  host: string;
  // Set only when the launch resolved from a saved host: the name the host was stored under,
  // captured at launch so editing the catalog later does not rename the tab.
  hostName?: string;
};

export type PluginTabRecord = {
  id: string;
  instanceKey: string;
  schemaVersion: number;
  payload: unknown;
  fileRefs: string[];
  sourceLabel: string;
  // Set by the plugin's `setBusy` capability and folded into the view's `busy` dot. Kept here rather
  // than on `runtime.busy`, which tracks the host's own commands in flight.
  busy?: boolean;
  agentRunId?: string;
};

// Plain-text editor view (opened via `open <file>` for text extensions, or `edit <file>` for any
// file): metadata for the header plus the `/open/<id>` content ref.
export type EditorView = {
  name: string;
  path: string;
  size: string;
  url: string;
  // 1-based target line to jump to on open (from a `file:line` transcript link); undefined
  // when opened without a specific line.
  line?: number;
  // Bumped each time a later open request names a line for this already-open tab. Asking for the
  // same line twice leaves `line` unchanged, so this is what tells the client to move the cursor.
  lineRequest?: number;
  // On-disk mtime, bumped only when the file changes on disk outside the app (own saves move
  // the watcher's baseline forward first, so they never show up here). The client diffs this
  // against its previous value to detect an external change.
  mtimeMs?: number;
  // Set when this editor was opened on a path that did not exist on disk at open time, and
  // cleared once the buffer is saved. Drives the new-file-only save auto-suffix, de-dupe bypass,
  // and rename-sets-filename behavior (see the new-text-file-button plan).
  newFile?: boolean;
  // Set only for a file whose project-relative path is config-listed for GitHub syncing (see
  // `src/git/sync.ts`); absent entirely for an ordinary editor tab, so the sync status icon simply
  // doesn't render. `provisioning` covers the shared sync workspace's first-open clone/pull;
  // `syncing` covers an in-flight save-triggered commit/pull-rebase/push cycle.
  sync?: 'provisioning' | 'syncing' | 'synced' | 'error';
  // In-flight state of the metadata row's commit-to-origin icon — the navigator's commit button
  // cycle applied to this single file: a commit and push armed on the icon, one that landed, one
  // that failed. Held a few seconds after settling, then cleared back to rest.
  commit?: FileNavigatorCommitStatus;
  // The git branch of the directory containing this file, resolved once at open time — undefined
  // outside a git repository or when it can't be determined. Names the branch the commit-to-origin
  // icon's tooltip pushes to, the same way `FileNavigatorView.branch` names it for the navigator's
  // own commit button.
  branch?: string;
  // Projection-only, set by `buildTabView` on every broadcast and never stored on the tab record:
  // why this editor cannot be revealed in a file navigator, absent when it can. Derived at view
  // time so it cannot go stale when the route behind a cached remote file changes.
  revealBlocked?: 'unsaved' | 'no-route';
  authorizedRoot?: string;
  sourceId?: string;
  // Local root that contains this editor's file for rename checks. Distinct from authorizedRoot,
  // which is the source-host authorization root forwarded with remote writes.
  localRoot?: string;
};

// Which per-row detail a file navigator shows to the right of each name: none, a human-readable
// size, a last-modified timestamp, or a permission string. Cycled by the tree's own detail button,
// and set by the `files with <mode>` clause.
export type FileNavigatorDetail = 'name' | 'size' | 'modified' | 'permissions';

export type FileNavigatorRestoreHint = {
  revision: number;
  cursor?: string | null;
  anchor?: string | null;
  anchorToCursor?: boolean;
  selected?: string[] | null;
  // Set on a reveal's hint. The client holds it until the cursor row exists, moves focus once, then
  // reports it applied or dropped through `fileNavigatorRevealApplied`; the server removes this member
  // when that report arrives. Absent on an ordinary `files` hint, whose payload is unchanged.
  focus?: true;
  // The client's monotonic order for the request that produced this focus hint, echoed so the
  // navigator can drop the hint when the user pressed a row after asking for the reveal. Absent on
  // hints the server originates without a client request.
  requestOrder?: number;
};

// A single visible row in a file navigator tab (opened via `files [path]`). `path` is relative to the
// tree root — the unique key, and the argument passed to `open`/`edit` when a file row is clicked.
// Children of a directory are included only once it is expanded (present in the row list at all).
export type FileNavigatorRow = {
  path: string;
  name: string;
  depth: number;
  dir: boolean;
  expanded?: boolean;
  // Set when git considers this row changed. For a file row: its own git status — 'changed' for a
  // modified-but-unstaged or untracked file, 'staged', or 'conflict' for an unmerged path. For a
  // directory row: the highest-priority status (conflict > staged > changed) found among the
  // files beneath it, at any depth. Drives yellow/green/red coloring respectively.
  gitStatus?: 'changed' | 'staged' | 'conflict';
  // Stat values for the tab's current detail mode, absent in `name` mode and whenever the row's
  // own stat failed (a broken symlink, a path deleted mid-rebuild). `size` is in bytes and is set
  // for file rows only; `modified` is epoch milliseconds; `mode` is the raw numeric stat mode.
  size?: number;
  modified?: number;
  mode?: number;
};

// A file navigator tab's `git pull` state, driving the header pull button's working/success/failure
// signal — the file navigator's counterpart to an editor tab's `sync`.
export type FileNavigatorPullStatus = 'pulling' | 'pulled' | 'error';

// The same three-state signal for the header's commit button, which is the pull button flipped: a
// commit and push in flight, one that landed, or one that failed. Declared separately from
// `FileNavigatorPullStatus` because the two buttons settle independently and their status names read
// as what each one did.
export type FileNavigatorCommitStatus = 'committing' | 'committed' | 'error';

// A file navigator view (opened via `files [path]`). The server owns the tree — `rows` is the
// pre-flattened, already-sorted, currently-visible row list; the client never walks directories.
// `root` is display-abbreviated for the header; `absoluteRoot` is the same root unshortened, used
// client-side to resolve a dragged row's path relative to another tab's cwd. `branch` is the
// current git branch when the root sits inside a git repository, undefined otherwise.
// `waitingFor`, when set, is the absolute path the navigator is polling for (not yet created);
// `rows` stays empty until it appears.
export type FileNavigatorView = {
  root: string; absoluteRoot: string; rows: FileNavigatorRow[]; branch?: string;
  // Set when the tree reads its root over an existing remote tab's workspace channel.
  remote?: RemoteTargetView;
  // GitHub commits-page URL for the current origin/branch (see `github-url.ts`); undefined when
  // there's no github.com origin remote.
  githubUrl?: string;
  waitingFor?: string;
  // What the header's pull button is currently signalling: a pull in flight, or the outcome of one
  // that just settled. Absent is the button's resting state — no pull has run recently — which is
  // also where a settled pull returns after its brief flash (see
  // `src/file-navigator/manager/flash.ts`).
  pull?: FileNavigatorPullStatus;
  // What the header's commit button is currently signalling, on the same terms as `pull`: absent is
  // its resting state, which is also where a settled commit returns after its flash, and where a
  // commit that found nothing to commit settles straight away (see
  // `src/file-navigator/manager/flash.ts`).
  commit?: FileNavigatorCommitStatus;
  // Every file git considers changed under the tree's root, regardless of what is currently expanded
  // or visible — what the header commit button's whole-tree default message counts, since the commit
  // itself carries everything under the root and not only the rows on screen.
  changedCount?: number;
  // A `files` view clause writes this hint; the client applies it once per
  // revision (see `file-navigator/restore.ts` and `restore-command.ts`). Command hints can name
  // only the parts the command changed, leaving the rest untouched.
  restore?: FileNavigatorRestoreHint;
  // The tab's current detail mode, driving which stat value each row renders and which mode the
  // header's detail button offers next. Absent means `name`.
  details?: FileNavigatorDetail;
};

// A single row in the task picker's listing (executable `ai/*.md` prompts). Unlike `FileNavigatorRow`,
// this always contains the *full* recursive tree — the task list needs no live filesystem
// watching, so expand/collapse is purely a client-side concern and carries no `expanded` field.
export type TaskRow = { path: string; name: string; depth: number; dir: boolean; source: 'project' | 'janissary' };

// A monitor target: a single tab by label, or a whole tab group by number (group targets
// track membership dynamically — tabs added to the group later are covered).
export type MonitorTarget =
  | { kind: 'tab'; label: string }
  | { kind: 'group'; group: number };

export type CenterPane = 'left' | 'right';

export type BusyOwner = object;

export type TabRuntime = {
  // Host-owned id for this open tab incarnation. Unlike its label, it is never reused and survives
  // tab-array projections that shallow-copy the record when another tab closes. In-memory only.
  incarnation?: string;
  // Stable public identity of the nested descendant last displayed in this root's hierarchy slot,
  // kept while another tab is active so selecting the slot returns to that member. Absent while the
  // root itself is displayed and on non-root tabs. In-memory only.
  displayedDescendantIdentity?: string;
  closing?: boolean;
  serverPtyExitId?: string;
  editorSyncGeneration?: number;
  editorCommit?: { resetTimer?: NodeJS.Timeout };
  acpEntries?: WeakSet<LogEntry>;
  acpRoles?: Partial<Record<AcpRole, AcpRoleRuntime>>;
  // Every ACP and agent record that began in this tab incarnation, kept after each one ends. A record's
  // owner label alone cannot tell this tab from a later one that reused the label, so the connections
  // topic reads this to decide whether a record still has its own tab to focus. In-memory only.
  acpRecordIds?: Set<string>;
  // Whether this tab's core ACP session runs without a tool table, asked for by whichever consumer
  // started it with `{ withoutTools: true }`. It is the tab's own policy rather than a screen or content
  // fact, and it is sticky: a session that dies is replaced by one held to the same rule, and only the
  // tab's own release forgets it, so a recycled label starts on the ordinary policy. In-memory only.
  acpWithoutTools?: boolean;
  cwd?: string;
  // Activity acquired without an identity token. The public `busy` value also includes every
  // active owner below, so releasing either kind cannot erase the other.
  unownedBusy?: boolean;
  busyOwners?: Set<BusyOwner>;
  busy: boolean;
  context: string[];
  queue: QueueEntry[];
  queueReceipts?: Map<string, ReceiptRecord>;
  // When content last arrived in this tab's transcript, in epoch milliseconds. A tab's activity is
  // its own output, so this is written wherever the transcript grows rather than read from the log:
  // a `LogEntry` carries no timestamp, and adding one would touch every producer, the wire
  // projection, and every persisted shape for a value only a reader wants. In-memory only.
  lastActivity?: number;
  // How many times this tab's transcript has actually been written. A reader's cursor cannot watch
  // the log's length instead, because two real writes leave it alone: output streamed into a running
  // entry rewrites in place, and an append to a log already at its cap drops the oldest to make
  // room. In-memory only, beside `lastActivity` for the same reason.
  transcriptRevision?: number;
  // Whether this harness tab is currently held at a permission gate the user has to answer. A screen
  // state, so it survives only if the observation writes it down: `src/harness/busy-status.ts` records
  // it from each capture, together with whether the application is answering the gate itself. A gate
  // auto-approve is clearing, and a tab parked on a scheduled resume, are not waiting on anybody, so
  // they are recorded as false — the launcher's needs-you tier reads this and must not be raised for a
  // prompt nobody has to read. A remote harness's transition says only "idle and badged" and leaves it
  // alone. In-memory only.
  gateNeedsUser?: boolean;
  // A harness tab's pending idle escalation, owned by `src/harness/idle-notification.ts`.
  idleEscalation?: NodeJS.Timeout;
  // A plugin tab's last host-state delivery, fingerprinted, owned by `src/plugins/host-state.ts`.
  hostStatePushed?: string;
  // This tab's scheduled commands and the hooks registered for them through
  // `ScheduleManager.add`, keyed by entry id. Held on the tab rather than in a manager-side
  // label map, so closing the tab (or reusing its label for a new tab) can never leave stale
  // entries or hooks behind. In-memory only; never sent to any client.
  scheduleEntries?: ScheduleEntry[];
  scheduleHooks?: Map<string, EntryHooks>;
  // This tab's file navigator state (watchers, caches, undo stacks and git results), held here
  // rather than in a manager-side label map, so closing the tab (or reusing its label for a new
  // tab) can never resurrect a previous tree's state. In-memory only; never sent to any client.
  filesState?: FilesTabState;
};

export type Tab = {
  hidden?: true;
  systemShell?: true;
  // Core tabs may opt in directly; plugins opt in through the queue capability pair.
  hasCommandQueue?: true;
  label: string;
  dotColor: string;
  number: number;
  // The tab's body kind. Undefined/`'agent'` renders the normal transcript + command line; `'plugin'`
  // renders a bundled plugin's view (no command bar). View tabs are live and in-memory — not persisted.
  view?: 'plugin' | 'harness' | 'editor' | 'monitor' | 'files' | 'notifications';
  // Display name shown in the tab strip when it differs from the (unique) internal `label` — e.g.
  // every image tab is titled with its file name while keeping a distinct label (`image`, `image-2`, …).
  title?: string;
  // The bundled-plugin payload and server-only ownership record, present only for plugin tabs.
  plugin?: PluginTabRecord;
  agentRun?: AgentRunView;
  // The harness-view payload, present only when `view === 'harness'`.
  harness?: HarnessView;
  // The absolute path of this tab's asciicast recording, once its recorder has opened a file — which
  // happens on the tab's first PTY output and never before, so a tab that has produced nothing has no
  // recording to name. Remembered on the tab rather than read from the recorder because the recorder
  // is released when the PTY exits, and the file outlives it: the tab stays open after its process
  // ends, and its recording is still worth replaying. Written once, by the observer that opened it.
  recording?: string;
  // Set on a tab of a recording kind (harness, ssh, shell) opened while `logEnabled` is false: no
  // recorder is ever built for it. Set when the tab is created, so a provisioning tab already says so:
  // by its spawner for a harness or ssh tab, and by `openPluginTab` for a recorded plugin tab.
  recordingOff?: true;
  // The absolute path of this tab's text transcript, set by the writer that opened it on the shell's
  // first output. Remembered on the tab for the same reason as `recording`: the writer is released
  // when the PTY exits, while the tab and the file outlive it. A reinstall under a reattached id
  // overwrites it with the newer file.
  transcript?: string;
  // The editor-view payload, present only when `view === 'editor'`.
  editor?: EditorView;
  // Transient, unsaved buffer content synced from the client shortly after typing pauses
  // (see editor-live-buffer-sync plan). In-memory only; never sent to any client (not part
  // of TabView). Cleared on save.
  editorDraft?: { content: string; updatedAt: number };
  // Transient cache of the text visible in a plugin tab's view, written by the `snapshotTab`
  // capability — the embedded page plugin relays its viewport here so a monitor watching that tab
  // has something to feed on. In-memory only; never sent to any client (not part of TabView).
  pageSnapshot?: { text: string; capturedAt: number };
  // The monitor-window payload, present only when `view === 'monitor'`: the suggestion feed, the
  // monitor's runtime name (which is also this tab's label and what `unmonitor` and `monitor ask`
  // address), the persona it runs — the same word as the name unless it was started under one of
  // its own — the monitored tabs/groups (pre-formatted), and the running total of bytes sent/received
  // on the monitor's dedicated ACP session.
  monitor?: { suggestions: MonitorSuggestion[]; name: string; persona: string; targets: string; contextBytes: number };
  // The file navigator payload, present only when `view === 'files'`.
  files?: FileNavigatorView;
  // Group number, shared by an agent and every agent it (transitively) creates. The root agent
  // is group 1.
  group: number;
  // User-facing identity used by launch commands to find this group. A tab without one falls back
  // to `defaultGroupName` for its numeric group (`launch` for group 1, `group-<id>` otherwise).
  groupName?: string;
  // The group's bar color, fixed when the group is first assigned (the color of its first
  // agent). Stored per tab so it never shifts when tabs are moved or a group member is closed.
  groupColor: string;
  log: LogEntry[];
  cmdHistory: string[];
  cmdHistoryIdx: number;
  scrollOffset: number;
  runtime?: TabRuntime;
  parentIncarnation?: string;
  workspaceDir?: string;
  // Cancels only this tab's clone attempt; a later launch may reuse the same label.
  workspaceCancel?: () => void;
  // Set when this tab's process runs on another host. Its workspace clone lives on that host and is
  // removed by the remote server, so `workspaceDir` deliberately stays undefined — `src/tab/cleanup.ts`
  // reads that field to schedule a recursive delete against the **local** filesystem.
  remote?: RemoteTarget;
  // The server-side record that this tab's remote session has ended, set only on a `remote` tab and
  // holding the same line the user is shown. Distinct from `HarnessView.sessionTerminated`, which exists
  // to be displayed: this one is a gate, read by `ScheduleManager.fire` in `src/schedule/manager.ts`
  // so a scheduled command is not fired into a dead session, and by the `live` check in
  // `terminateRemoteProcess` in `src/remote/attach.ts` so the shared channel is torn down once every tab
  // on it has ended. Both are written together by `terminateRemoteSession`, the only writer of either, and
  // an agent or shell tab has only this one — its user-visible copy is a line in `log`, not a field.
  // Server-only: `toTabView` never puts it on the wire.
  sessionTerminated?: string;
  // `--offline` on the tab's creating `agent`/`harness` command: adds a network-deny rule to the
  // tab's sandbox profile (only meaningful alongside `workspaceDir`). Kept so a relaunch restores it.
  offline?: boolean;
  // Whether harness auto-permitting (auto-approving the harness's own permission prompts) is
  // enabled on this tab. Harness-only; set once at spawn time.
  autoApprove?: boolean;
  // Whether harness auto-resume (scheduling a resume for a recognized subscription-limit screen) is
  // enabled on this tab. Harness-only; set once at spawn time, on by default for a harness whose
  // limit screen the app recognizes.
  autoResume?: boolean;
  // `-b`/`--browser` on the tab's creating `harness` command: a headless Chromium was started for
  // this tab and its endpoint injected into the harness's environment. Harness-only; set once at
  // spawn time, and kept so the metadata row can report it.
  browser?: boolean;
  // Whether this harness tab was launched with MCP config. Harness-only; set once at spawn time
  // from the effective decision, and kept so the metadata row can report it.
  mcp?: boolean;
  // Whether this harness tab was launched with memory. Harness-only; the launch decision, set once at
  // spawn time and never the id itself. The id lives beside it in `memoryStoreId`, and `memoryReady`
  // records when a local store has published readiness.
  memory?: boolean;
  memoryStoreId?: string;
  memoryReady?: boolean;
  // Server-only: the far process this plugin tab's SQL requests belong to. Set when the tab joins the
  // source harness's channel, cleared when that join is released, so the close-and-release routine
  // can find the owned tab without a label-keyed map on a manager.
  memorySqlSource?: { session: string; process: string; key: string };
  // Set when new transcript content arrives on this tab while it is NOT the active tab; cleared
  // when the tab is activated. Drives the unread badge in the tab strip. In-memory only (like
  // scrollOffset).
  hasUnread?: boolean;
  // Set when this tab is docked into a sidebar instead of living in the central tab strip.
  // Absent means center (today's only behavior) — the zero value, no migration needed. A docked
  // tab stays in `tabs[]` (every index-keyed RPC still addresses it) but is never the active tab
  // and is not rendered in the strip; see product/specs/sidebars.md. In-memory only — not persisted.
  dock?: 'left' | 'right';
  pane?: 'right';
};
