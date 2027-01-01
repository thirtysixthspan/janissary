// Tab-presentation wire types, composed into the shared contract by ../protocol.ts.
import type { BufferLine, EditorView, RemoteTarget } from '../tab/types.js';
import type { FileNavigatorView } from '../tab/file-navigator-view.js';
import type { HarnessView } from '../tab/harness-view.js';
import type { PluginTabView } from './plugin.js';
import type { ScheduleView } from './schedule.js';
import type { SuggestionView } from './monitor.js';
import type { AgentRunView } from '../agent/types.js';
import type { AcpRole } from '../acp/role.js';
import type { CORE_SCHEMAS } from '../protocol-schemas/core-rpc.js';
import type { RpcParams } from '../protocol-schemas/rpc-types.js';

// Identifies the ACP session behind a connections-panel row, for the `openAcpTranscript` RPC to
// route on: the tab's own agent or a monitor session.
export type AcpRef = RpcParams<typeof CORE_SCHEMAS, 'openAcpTranscript'>['acpRef'];

// One row in the floating "connections" panel (shell / acp / terminal card / sqlite). `acpRef`
// identifies which session a row's transcript button opens. `recordId` identifies a durable ACP
// record (a tracked core session or an active agent run), whose connection tab the row opens on
// click; a row with one has no transcript snapshot to offer.
export type ConnectionView = {
  text: string;
  kind: 'shell' | 'acp' | 'browser' | 'terminal' | 'sqlite' | 'ssh';
  acpRef?: AcpRef;
  recordId?: string;
};

// One completed background reply, replayed on every snapshot and deduplicated by its stable id.
// `line` is the exact command an ACP reply settles under; monitor replies leave it absent. `record` names
// the connection record holding the prompt's final block and the title of its connection tab; it is
// absent for a refusal, a reset confirmation, and a monitor reply.
export type BackgroundReplyView = { id: string; output: string; line?: string; record?: { id: string; name: string } };

export type PendingAcpReplyNameView = { id: string; name: string; role?: AcpRole; echo?: string };

/**
 * A remote tab's target as the client sees it: everything stored on the tab, plus the facts only
 * the live channel holds.
 *
 * `reconnecting` deliberately does not live on `RemoteTarget` itself. That type is what a tab stores,
 * and a recovery state written there would outlive the recovery. It is resolved from `RemoteManager`'s own `reconnect.active` when the view is built,
 * so there is no copy of it to go stale, and it is present only when true — a healthy tab's target
 * is exactly what it was before this field existed.
 *
 * `provisioning` rides the same reasoning: whether the channel has a workspace directory is the test
 * `RemoteManager` itself applies before detaching, it is read from the channel when the view is
 * built, and a copy of it on the tab would go stale exactly when the clone did or did not land. It
 * is also present only when true.
 */
export type RemoteTargetView = RemoteTarget & { reconnecting?: boolean; provisioning?: boolean };


// The open "New harness" launch dialog's data: the ordered harness names and each harness's known
// model catalog (empty for a harness with no catalog). Null in the snapshot when the dialog is closed.
export type HarnessLaunchView = {
  names: string[];
  models: Record<string, string[]>;
  // The harnesses that accept auto-approve (`-y`), in `names` order.
  autoApprove: string[];
  // The harnesses that accept auto-resume (`--auto-resume`), in `names` order.
  autoResume: string[];
  // The { harness, model } pairs of every role in effect when the dialog opened, in role order
  // and each role's entry order. Effort is not carried.
  roleEntries: Array<Array<{ harness: string; model: string }>>;
  // The stored-spelling names, in file order, of roles with at least one catalog-enabled entry
  // when the dialog opened whose names the dialog's command form can carry as one role token.
  launchableRoleNames: string[];
};

export type QuestionKind = 'ask' | 'approve' | 'choose' | 'pick';

// One selectable option in a single-choice question. `description` is an optional longer
// explanation shown alongside the label.
export type QuestionChoice = {
  label: string;
  description?: string;
};

export type PendingQuestionView = {
  id: string;
  tab: string;
  kind: QuestionKind;
  question: string;
  // Approve questions only; never set for `choose` questions.
  options?: string[];
  // Present only for `choose` questions: the ordered list of choices to render as options.
  choices?: QuestionChoice[];
  // Present only when the caller supplied a default selection, whose label is preselected.
  defaultOption?: string;
  // Present only for `pick` questions: the ordered labels to present as checkboxes.
  defaultOptions?: string[];
  // Present only for `pick` questions: the maximum number of labels that may be selected.
  max?: number;
};

// One step of a pending batch: the caller's own per-question id and the same kind fields a single
// pending question carries. Unlike that view, `id` belongs to the caller rather than the server, and
// `tab` lives on the batch instead of on each step.
export type PendingBatchQuestionView = {
  // The caller's per-question id, echoed back on answer and draft updates.
  id: string;
  kind: QuestionKind;
  question: string;
  // Approve questions only; never set for `choose` questions.
  options?: string[];
  // Present only for `choose` questions: the ordered list of choices to render as options.
  choices?: QuestionChoice[];
  // Present only when the caller supplied a default selection, whose label is preselected.
  defaultOption?: string;
  // Present only for `pick` questions: the ordered labels to present as checkboxes.
  defaultOptions?: string[];
  // Present only for `pick` questions: the maximum number of labels that may be selected.
  max?: number;
};

// The human's progress through a batch, kept while moving between steps with Next or Back.
export type PendingBatchDraft = {
  // Zero-based index into the batch's `questions`; the form displays `step + 1` as the current number.
  step: number;
  // Answers saved so far, keyed by each step's caller-supplied id; `null` is reserved for cancel.
  answers: Record<string, string | string[]>;
};

// A pending batch as the client sees it: the ordered steps and the current draft.
export type PendingBatchView = {
  kind: 'batch';
  // The batch entry's server-assigned queue id, echoed on answer and draft updates.
  id: string;
  // The owning tab, shared by every step in `questions`.
  tab: string;
  // The ordered questions to present. The type allows an empty list, but the question command and the MCP
  // question tool both refuse one through validateBatchShape before the batch is registered, so the panel never gets one.
  questions: PendingBatchQuestionView[];
  // Absent until the human leaves a step with Next or Back; absent means step 0 with no answers.
  draft?: PendingBatchDraft;
};

// A tab as the client renders it: presentation metadata plus the already-flattened transcript
// lines (the server owns `flattenBuffer`, so the client never needs it). The payload fields live on
// the base as optional so a reader holding an unnarrowed tab can still ask `tab.harness?.ptyId`; the
// `TabView` union below tightens the matching one to required for a tab narrowed on `view`.
export type TabViewBase = {
  hidden?: true;
  systemShell?: true;
  label: string;
  tabIdentity?: string;
  parentIdentity?: string;
  // On a hierarchy root, the stable identity of the nested descendant last displayed in its
  // main-strip slot, so the slot can stay labelled by it and return to it when selected again.
  displayedDescendantIdentity?: string;
  backgroundReplies?: BackgroundReplyView[];
  pendingAcpReplyNames?: PendingAcpReplyNameView[];
  number: number;
  dotColor: string;
  group: number;
  groupName?: string;
  groupColor: string;
  busy: boolean;
  // True when the tab has unseen output (see Tab.hasUnread). Drives the tab-strip badge.
  hasUnread: boolean;
  cwd: string;
  // Display form of `cwd` for a workspaced tab's metadata row: the clone root reads as
  // `$workspace/<name>` and anything inside it as `$workspace/<name>/<rest>`, local and remote
  // clones alike (see buildTabView). Undefined when the working directory is not the tab's own
  // workspace or a dir inside it — ordinary tabs render `cwd` as before.
  cwdDisplay?: string;
  // Absolute directory of this tab's local workspace clone, present only for a local workspaced tab.
  // A file-navigator drop onto a harness reads it to type `$workspace/<name>/…` paths.
  workspaceDir?: string;
  // Identifiers of this tab's currently-active flags ('provisioning' or 'workspaced', 'autoApprove'
  // or 'autoApproved', 'autoResume' or 'autoResuming', 'keepAlive' or 'keepAliveActive', 'browser'
  // or 'browserInUse', 'mcp' or 'mcpInUse', 'memory'), for the metadata row's flag display. Empty
  // when none are active.
  flags?: string[];
  // Set when this tab's process runs on another host: the metadata row's leading host chip.
  remote?: RemoteTargetView;
  // provider/model of a connected ACP agent on this tab, if any.
  acp?: string;
  connections: ConnectionView[];
  schedule: ScheduleView[];
  bufferLines: BufferLine[];
  cmdHistory: string[];
  commandQueue: string[];
  hasCommandQueue?: true;
  pendingQuestion?: PendingQuestionView | PendingBatchView;
  // Display name when it differs from `label` (a plugin tab is titled by its plugin).
  title?: string;
  // Bundled-plugin envelope, present only when `view === 'plugin'`.
  plugin?: PluginTabView;
  // Typed projection for the run attached to an agent-monitor tab. The run id is not taken from the
  // plugin payload or any client request.
  agentRun?: AgentRunView;
  // Harness-view payload, present only when `view === 'harness'`.
  harness?: HarnessView;
  // Editor-view payload, present only when `view === 'editor'`.
  editor?: EditorView;
  monitor?: MonitorView;
  // File-navigator payload, present only when `view === 'files'`.
  files?: FileNavigatorView;
  // Set when this tab is docked into a sidebar instead of living in the central tab strip.
  // Absent means center. A docked tab is never the active tab. See product/specs/sidebars.md.
  dock?: 'left' | 'right';
  pane?: 'right';
};

// Monitor-window payload, present only when `view === 'monitor'`: the suggestion feed, the
// monitor's runtime name (also this tab's label, and what `unmonitor` and `monitor ask` address),
// the persona it runs — the same word as the name unless it was started under one of its own — the
// monitored tabs/groups (pre-formatted), and the running total of bytes sent/received on the
// monitor's dedicated ACP session.
export type MonitorView = {
  suggestions: SuggestionView[];
  name: string;
  persona: string;
  targets: string;
  contextBytes: number;
};

// One member per body kind. `view` is the discriminant and the matching payload is required, so a
// tab narrowed to a kind reads its payload without a non-null assertion. The plain member covers a
// normal transcript tab, whose `view` is absent. `notifications` is view-only and carries no payload.
export type TabView =
  | (TabViewBase & { view: 'plugin'; plugin: PluginTabView })
  | (TabViewBase & { view: 'harness'; harness: HarnessView })
  | (TabViewBase & { view: 'editor'; editor: EditorView })
  | (TabViewBase & { view: 'monitor'; monitor: MonitorView })
  | (TabViewBase & { view: 'files'; files: FileNavigatorView })
  | (TabViewBase & { view: 'notifications' })
  | (TabViewBase & { view?: undefined });
