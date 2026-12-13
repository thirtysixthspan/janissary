import { createHash } from 'node:crypto';
import { queueProjection } from '../command-queue/support.js';
import { tabIncarnation } from './runtime.js';
import type { Tab } from './types.js';
import type { ConnectionView, PendingBatchView, PendingQuestionView, ScheduleView, TabView, TabViewBase } from '../protocol.js';
import type { TabPluginDeclaration } from '../plugins/api.js';
import { abbreviateWorkspacePath } from '../paths.js';
import { flattenBuffer } from './formatting.js';
import { remoteFileNavigatorRoot } from './remote-file-navigator-root.js';
import { remoteFileNavigatorTarget } from './remote-file-navigator-view.js';
import { tabGroupName } from './groups.js';
import { backgroundRepliesFor, pendingAcpReplyNamesFor } from './background-replies.js';
import { editorRevealBlocked } from '../file-navigator/reveal-editor.js';
import { narrowView } from './view-union.js';
import { harnessFields, recordingFields } from './view-facts.js';

type DeclaredViewFields = Partial<Pick<TabPluginDeclaration, 'chords' | 'hostsCommandBar' | 'capabilities'>>;

// The declaration facts a plugin tab's view carries. Each is omitted rather than sent empty or false,
// so a plugin that claims nothing costs no bytes on every state broadcast, and so the client can tell
// "claims none" from "the host did not say".
function declaredFields(
  declaration: DeclaredViewFields | undefined,
): { chords?: readonly string[]; hostsCommandBar?: true } {
  const claimed = declaration?.chords;
  return {
    ...(claimed && claimed.length > 0 && { chords: claimed }),
    ...(declaration?.hostsCommandBar === true && { hostsCommandBar: true }),
  };
}

function incarnationIdentity(incarnation: string): string {
  return createHash('sha256').update(incarnation).digest('hex');
}

export function tabIdentityOf(tab: Tab): string {
  return incarnationIdentity(tabIncarnation(tab));
}

function pendingReplyNameFields(tab: Tab): Pick<TabView, 'pendingAcpReplyNames'> {
  const names = pendingAcpReplyNamesFor(tab);
  return names.length > 0 ? { pendingAcpReplyNames: names } : {};
}

export type BuildTabViewContext = {
  busy: boolean;
  cwd: string;
  acp: string | undefined;
  connections: ConnectionView[];
  schedule: ScheduleView[];
  commandQueue: string[];
  shorten: (path: string) => string;
  pendingQuestion?: PendingQuestionView | PendingBatchView;
  workspaceOf?: (label: string) => string | undefined;
  // Resolved here rather than marked onto the tab: the channel's recovery state belongs to
  // `RemoteManager`, and a copy of it on the tab is a copy that can outlive the recovery.
  reconnectingOf?: (label: string) => boolean;
  // The channel that owns a remote store's process. Read at view time, not marked onto the tab, so
  // a detached transport cannot leave a stale ready flag behind.
  remoteConnectedOf?: (label: string) => boolean;
  // Whether a local clone into the given directory is still in flight — the only provisioning
  // signal a local `shell --workspace` tab has, since it carries no harness status.
  workspaceProvisioning?: (dir: string) => boolean;
  // Whether this tab retains a store its Memory flag can open. Supplied from the tab record by the
  // managed view builder: the flag also lights for a resumed harness with no store, so it cannot
  // answer this on its own.
  memoryOpenable?: boolean;
  // The plugin's declaration, for the chord ids it claimed and whether it hosts the command bar.
  // Carried with the tab rather than looked up on the client, so a client holding its own copy is
  // never a second place for either to drift from the declaration the host actually enforces.
  declarationOf?: (pluginId: string) => DeclaredViewFields | undefined;
};

function projectFileNavigator(
  tab: Tab,
  shorten: BuildTabViewContext['shorten'],
  workspaceOf: BuildTabViewContext['workspaceOf'],
  reconnectingOf: BuildTabViewContext['reconnectingOf'],
): TabViewBase['files'] {
  return tab.files ? {
    ...tab.files,
    root: tab.files.remote
      ? remoteFileNavigatorRoot(tab.files.root, workspaceOf?.(tab.label) ?? '') ?? shorten(tab.files.root)
      : shorten(tab.files.root),
    absoluteRoot: tab.files.root,
    remote: remoteFileNavigatorTarget(tab.files.remote, tab.label, workspaceOf, reconnectingOf),
  } : undefined;
}

// Converts one internal Tab into the wire-format TabView sent to the client — the shape the
// client actually renders, as opposed to Tab's server-side bookkeeping fields.
export function buildTabView(tab: Tab, {
  busy,
  cwd,
  acp,
  connections,
  schedule,
  commandQueue,
  shorten,
  pendingQuestion,
  workspaceOf,
  reconnectingOf,
  remoteConnectedOf,
  workspaceProvisioning,
  declarationOf,
  memoryOpenable,
}: BuildTabViewContext): TabView {
  const workspacePrefix = tab.workspaceDir ?? (tab.remote ? workspaceOf?.(tab.label) : undefined);
  const remoteProvisioning = workspaceOf !== undefined && tab.remote !== undefined
    && workspaceOf(tab.label) === undefined;
  const provisioning = provisioningFlag(tab, remoteProvisioning, workspaceProvisioning);
  // The tab's own record of its recording, which is set once and read here. Deliberately not looked
  // up from the recorder: that is released when the PTY exits, and the tab — and the file — outlive
  // it. Absent until the session has produced its first output. `recordingOff` rides beside it.
  const recorded = recordingFields(tab);
  const harnessFacts = harnessFields(recorded, memoryOpenable);
  // Likewise read from the tab rather than the transcript writer, which is released when the PTY
  // exits while the tab and its file outlive it.
  const transcript = tab.transcript;
  const queue = queueProjection(tab, declarationOf?.(tab.plugin?.id ?? ''), commandQueue);
  const revealBlocked = tab.editor ? editorRevealBlocked(tab.editor) : undefined;
  const plugin = tab.plugin ? {
    id: tab.plugin.id,
    schemaVersion: tab.plugin.schemaVersion,
    payload: tab.plugin.payload,
    ...recorded,
    ...(transcript !== undefined && { transcript }),
    ...declaredFields(declarationOf?.(tab.plugin.id)),
  } : undefined;
  // The harness-view payload is the tab's own, spread rather than rebuilt, so this one field is
  // mirrored onto it wherever a harness or ssh tab's row looks for the rest of its facts.
  const harness = tab.harness && (Object.keys(harnessFacts).length === 0
    ? tab.harness
    : { ...tab.harness, ...harnessFacts });
  const editor = tab.editor ? {
    ...tab.editor, path: shorten(tab.editor.path),
    ...(revealBlocked !== undefined && { revealBlocked }),
  } : undefined;
  const monitor = tab.monitor;
  const files = projectFileNavigator(tab, shorten, workspaceOf, reconnectingOf);
  // Deliberately NOT spreading `tab.editorDraft` here: the transient unsaved buffer is
  // server-only and must never be broadcast back to clients (see editor-live-buffer-sync plan).
  // Same for `tab.pageSnapshot`: the visible-text cache a plugin writes through `snapshotTab` is
  // server-only, read by monitor page feeds, and must never be broadcast back to clients.
  // And for `tab.sessionTerminated`: that copy is the server's own gate on a dead remote session, with
  // no client reader. The copy the client does get is `harness.sessionTerminated`, passed through above.
  const base: TabViewBase = {
    label: tab.label,
    tabIdentity: tabIdentityOf(tab),
    ...(tab.parentIncarnation !== undefined && { parentIdentity: incarnationIdentity(tab.parentIncarnation) }),
    ...(tab.hidden && { hidden: true }),
    ...(tab.systemShell && { systemShell: true }),
    backgroundReplies: backgroundRepliesFor(tab),
    ...pendingReplyNameFields(tab),
    number: tab.number,
    dotColor: tab.dotColor,
    group: tab.group,
    groupName: tabGroupName(tab),
    groupColor: tab.groupColor,
    // A plugin lights its own tab's dot through `setBusy`, beside the host's runtime flag.
    busy: busy || tab.plugin?.busy === true,
    hasUnread: !!tab.hasUnread,
    cwd: shorten(cwd),
    // The metadata row's display symbol for a workspaced tab's working directory: the clone's own
    // name after `$workspace` (`$workspace/salih`), continuing with the path below it. Local and
    // remote clones alike — a remote clone is a path the local `$root` abbreviation could never
    // shorten. Naming the clone is what keeps a strip of parallel workspaced agents
    // distinguishable. Display-only, so `cwd` keeps the value every other consumer reads.
    cwdDisplay: abbreviateWorkspacePath(workspacePrefix, cwd),
    ...(tab.workspaceDir && { workspaceDir: tab.workspaceDir }),
    // A remote tab is workspaced too — its clone just lives on the other host, so the flag is
    // derived from either field rather than from `workspaceDir` alone. The provisioning spinner
    // stands in for it until the workspace lands.
    flags: tabFlags(tab, provisioning, remoteConnectedOf),
    // Present only when true, so a healthy tab's target is exactly what it was before the flag.
    remote: tab.remote && {
      ...tab.remote,
      // Recovery-ish channel facts: neither belongs on what the tab stores, and neither can be
      // answered from the tab. `provisioning` is the channel's own workspace-absence test — the
      // one detach refuses on — read beside `reconnectingOf` from the same lookup the workspace
      // prefix already uses.
      ...(reconnectingOf?.(tab.label) === true && { reconnecting: true }),
      ...(remoteProvisioning && { provisioning: true }),
    },
    acp,
    connections,
    schedule,
    bufferLines: flattenBuffer(tab.log)
      .map((l) => (l.cwd ? { ...l, cwd: shorten(l.cwd) } : l)),
    cmdHistory: tab.cmdHistory,
    ...queue,
    pendingQuestion,
    title: tab.title,
    plugin,
    harness,
    editor,
    monitor,
    files,
    dock: tab.dock,
    pane: tab.pane,
  };
  return narrowView(base, tab.view, { plugin, harness, editor, monitor, files });
}

// The metadata row's animated provisioning flag, in the workspace flag's place so the box replaces it
// once provisioning ends. Lit while the tab's workspace is still being provisioned — a harness placeholder with no
// PTY yet, a remote channel with no workspace yet, or a local clone still in flight — and dropped once
// it lands or a harness records why it never will. Derived at view time, so it stops on the same
// broadcast that ends provisioning. See the Metadata row in `product/specs/tabs.md`.
function provisioningFlag(
  tab: Tab, remoteProvisioning: boolean, workspaceProvisioning?: (dir: string) => boolean,
): string[] {
  if (tab.harness?.provisionError !== undefined) return [];
  const provisioning = tab.harness?.status === 'provisioning' || remoteProvisioning
    || (tab.workspaceDir !== undefined && workspaceProvisioning?.(tab.workspaceDir) === true);
  return provisioning ? ['provisioning'] : [];
}

function tabFlags(
  tab: Tab, provisioning: string[], remoteConnectedOf?: (label: string) => boolean,
): string[] {
  return [
    ...provisioning,
    ...(provisioning.length === 0 && (tab.workspaceDir || tab.remote) ? ['workspaced'] : []),
    ...autoApproveFlag(tab),
    ...autoResumeFlag(tab),
    ...browserFlag(tab),
    ...mcpFlag(tab),
    ...memoryFlag(tab, remoteConnectedOf),
  ];
}

// The metadata row's auto-approve flag. `autoApproved` once auto-approve has cleared a permission
// prompt in the tab, which the row lights green; `autoApprove` before then.
function autoApproveFlag(tab: Tab): string[] {
  if (!tab.autoApprove) return [];
  return tab.harness?.autoApproved ? ['autoApproved'] : ['autoApprove'];
}

// The metadata row's auto-resume flag. `autoResuming` while a scheduled resume is waiting, which
// the row lights green; `autoResume` while merely armed and again once the resume has been typed in.
function autoResumeFlag(tab: Tab): string[] {
  if (!tab.autoResume) return [];
  return tab.harness?.autoResumeState === 'scheduled' ? ['autoResuming'] : ['autoResume'];
}

// The metadata row's browser flag. `browserInUse` while a browser is running behind the tab's
// endpoint, whichever start brought it up — a fresh one after a death included. Otherwise it reports
// the tab's launch: `tab.browser` is set from `-b` at spawn and left set afterwards, so a `-b` tab
// shows `browser` before any browser exists and again once a browser is reported gone — the notification, not the flag, carries the death. See the Metadata row in
// `product/specs/tabs.md`.
function browserFlag(tab: Tab): string[] {
  if (!tab.browser) return [];
  return tab.harness?.browserRunning ? ['browserInUse'] : ['browser'];
}

// The metadata row's MCP flag. `mcpInUse` once the harness first asks a question, left set for
// the tab's life; otherwise it reports the launch: `tab.mcp` is set when the tab was launched with
// MCP config. See the Metadata row in `product/specs/tabs.md`.
function mcpFlag(tab: Tab): string[] {
  if (!tab.mcp) return [];
  return tab.harness?.mcpUsed ? ['mcpInUse'] : ['mcp'];
}

// The metadata row's memory flag. `memory` for a tab with no retained local id and for a ready local
// store; `memoryAbsent` until a valid memory action publishes readiness for a local store. See the
// Metadata row in `product/specs/tabs.md`.
function memoryFlag(tab: Tab, remoteConnectedOf?: (label: string) => boolean): string[] {
  if (!tab.memory) return [];
  if (tab.remote !== undefined && remoteConnectedOf !== undefined) {
    if (!remoteConnectedOf(tab.label)) return ['memoryDisconnected'];
    return tab.memoryReady && tab.memoryStoreId !== undefined ? ['memory'] : ['memoryAbsent'];
  }
  if (tab.memoryStoreId === undefined) return ['memory'];
  return tab.memoryReady ? ['memory'] : ['memoryAbsent'];
}
