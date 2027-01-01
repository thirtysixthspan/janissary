// Wire types shared between the Node server and the React web client.
// The web client imports these directly via the @shared path alias — no mirror needed.
//
// The declarations themselves live in per-domain modules under ./protocol/, and each domain's RPC
// methods and their params come from its schema table under ./protocol-schemas/, so a feature adding
// an RPC edits its own domain's table instead of colliding with every other feature in this one.
// This module is the wire boundary: it composes the cross-domain `RpcCall`/`ClientMessage` unions
// and re-exports the domain types, so every consumer keeps importing from `./protocol.js`
// (`@shared/protocol` on the client).
import type { CoreRpcCall } from './protocol/core-rpc.js';
import type { FileNavigatorRpcCall, FileOpenerResolution, FileSelectionAction } from './protocol/file-navigator.js';
import type { EditorRpcCall, SuggestHunk } from './protocol/editor.js';
import type { MonitorRpcCall } from './protocol/monitor.js';
import type { ScheduleRpcCall } from './protocol/schedule.js';
import type { PluginRpcCall, DefaultMenuEntry } from './protocol/plugin.js';
import type { RemoteSessionRpcCall } from './protocol/sessions.js';
import type { ConversationHarness as HostConversationHarness } from './shared/conversation-harnesses.js';

export type { BufferLine, EditorView, RemoteTarget, TerminalEntry, TaskRow } from './tab/types.js';
export type { FileNavigatorView, FileNavigatorDetail, FileNavigatorRestoreHint, FileNavigatorPullStatus, FileNavigatorCommitStatus, FileNavigatorRow } from './tab/file-navigator-view.js';
export type { HarnessView } from './tab/harness-view.js';
export type { DisabledApplicationCommand } from './shared/application-commands.js';
export type { LayoutSizes } from './protocol/core-rpc.js';
export type { AgentRunView } from './agent/types.js';
export { isAgentTerminalStatus, type AgentTerminalStatus } from './agent/outcome.js';
export type { ProfileRow } from './profile/types.js';
export type {
  ConnectionsTopicData,
  ConnectionsTopicLiveRow,
  ConnectionsTopicRecordRow,
  ConnectionsTopicRow,
  ConnectionsTopicWindow,
} from './protocol/connections.js';

export type SearchRequest = {
  query: string;
  include: string;
  exclude: string;
  regex: boolean;
  matchCase: boolean;
  wholeWord: boolean;
};

export type SearchMatch = {
  path: string;
  line: number;
  above: string[];
  match: string;
  start: number;
  end: number;
  below: string[];
};

export type ConversationHarness = HostConversationHarness;

export type ConversationModelPair = {
  harness: ConversationHarness;
  model: string;
};

export type ConversationSummaryView = {
  id: string;
  title: string;
  updatedAt: number;
};

export type ConversationTurnView = {
  query: string;
  response: string;
  pair: ConversationModelPair;
  error?: string;
  streaming?: boolean;
};

export type ConversationWindowView = {
  id: string;
  title: string;
  pair: ConversationModelPair;
  turns: ConversationTurnView[];
  hasOlder: boolean;
  deleted?: boolean;
};

export type ConversationsView = {
  summaries: ConversationSummaryView[];
  windows: ConversationWindowView[];
  models: ConversationModelPair[];
};

export type {
  DatabaseCellView,
  DatabaseColumnView,
  
  ForeignKey,
  DatabaseFilterView,
  DatabaseGridQuery,
  DatabaseGridView,
  DatabaseObjectKind,
  DatabaseObjectView,
  DatabaseOrderView,
  DatabaseRefView,
  DatabaseResultView,
  DatabaseRowView,
  DatabaseStatementReport,
  DatabasesView,
} from './protocol/database.js';
export type {    PluginRpcCall, DefaultMenuEntry } from './protocol/plugin.js';
export type { ScheduleView, AggregatedScheduleView, ScheduleLaunchView, ScheduleRpcCall } from './protocol/schedule.js';
export type { RunscriptRowView, RunscriptsView } from './protocol/runscripts.js';
export type {
  RemoteSessionAction,
  RemoteSessionKind,
  RemoteSessionState,
  RemoteSessionRpcCall,
  
  RemoteSessionView,
} from './protocol/sessions.js';
export type { SuggestionView, MonitorRpcCall } from './protocol/monitor.js';
export type { SuggestHunk, EditorRpcCall } from './protocol/editor.js';
export type {
  FileOpenerChoice,
  FileOpenerResolution,
  FileSelectionAction,
  BulkConflictPolicy,
  PasteMode,
  BatchResult,
  BulkMoveResult,
  MoveConflict,
  UndoRedoResult,
  RenameFileNavigatorResult,
  FileNavigatorMutationResults,
  FileNavigatorSelectionRecord,
  FileNavigatorRpcCall,
} from './protocol/file-navigator.js';
export type {
  AcpRef,
  BackgroundReplyView,
  ConnectionView,
  PendingAcpReplyNameView,
  HarnessLaunchView,
  QuestionKind,
  PendingQuestionView,
  PendingBatchDraft,
  PendingBatchQuestionView,
  PendingBatchView,
  RemoteTargetView,
  TabView,
  TabViewBase,
  MonitorView,
} from './protocol/tab.js';
export type {
  StateEvent,
  
  
  
  
  LayoutEvent,
  LayoutUpdate,
  NativeNotificationEvent,
  AgentRunUpdatedEvent,
  TabViewUpdatedEvent,
  ServerEvent,
} from './protocol/events.js';

// Client -> server requests: every domain's slice of the protocol, joined into the one union the
// server's message handler and the client's RPC helper both switch on.
export type RpcCall =
  | CoreRpcCall
  | FileNavigatorRpcCall
  | EditorRpcCall
  | MonitorRpcCall
  | ScheduleRpcCall
  | PluginRpcCall
  | RemoteSessionRpcCall;

// Reply shape per method for the methods whose clients read a result: declared once here so the
// server dispatch and the client request both check against it instead of restating the shape.
export type RpcResults = {
  editorPersonas: { names: string[] };
  editorSuggest: { hunks: SuggestHunk[] };
  projectFiles: { root: string; paths: string[] };
  fileNavigatorSearch: { paths: string[] };
  fileNavigatorOpeners: FileOpenerResolution;
  fileNavigatorSelectionAction: FileSelectionAction | null;
  fileNavigatorCreateDirectory: string | undefined;
  defaultMenuSelectionAction: DefaultMenuEntry[];
  remoteSession: boolean;
  pluginTerminalAttach: boolean;
};

export type ClientMessage = { t: 'rpc'; id: number } & RpcCall;
