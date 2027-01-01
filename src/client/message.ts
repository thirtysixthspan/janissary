import type { ClientMessage, ServerEvent } from '../protocol.js';
import { clientParamsValid } from '../client-params/index.js';
import { isRecord } from '../client-params/guards.js';
import {
  createInvalidRequestResponse, createJSONRPCNotification, isJSONRPCRequest, type JSONRPCRequest,
} from 'json-rpc-2.0';

export type ClientReplyMode = 'ack' | 'result' | 'deferred';

export const CLIENT_METHOD_CONTRACTS = {
  resetAcp: 'ack',
  answerQuestion: 'ack',
  updateQuestionDraft: 'ack',
  commitEditorFile: 'ack',
  closeHarnessLaunch: 'ack',
  closeScheduleLaunch: 'ack',
  closeTab: 'ack',
  command: 'ack',
  complete: 'result',
  defaultMenuSelectionAction: 'result',
  deleteFileNavigatorItem: 'ack',
  deleteFileNavigatorItems: 'result',
  deleteQueuedCommand: 'ack',
  editQueuedCommand: 'ack',
  editorPersonas: 'result',
  editorPluginFailed: 'ack',
  editorSuggest: 'deferred',
  editorSync: 'ack',
  fileNavigatorCollapseAll: 'ack',
  fileNavigatorNothingToCommit: 'ack',
  fileNavigatorOpeners: 'result',
  fileNavigatorOpen: 'deferred',
  fileNavigatorPull: 'ack',
  fileNavigatorCommit: 'ack',
  fileNavigatorCreateFile: 'deferred',
  fileNavigatorCreateDirectory: 'deferred',
  fileNavigatorReroot: 'ack',
  fileNavigatorSearch: 'deferred',
  fileNavigatorSelectionAction: 'result',
  fileNavigatorServeDirectory: 'ack',
  fileNavigatorSetDetail: 'ack',
  fileNavigatorToggle: 'ack',
  focusTab: 'ack',
  init: 'ack',
  launchShellFor: 'ack',
  monitorContextSnapshot: 'ack',
  // Answers `{ conflictPaths }` when the destination is occupied, which is what opens the dialog.
  moveFileNavigatorItem: 'result',
  moveFileNavigatorItems: 'result',
  moveTab: 'ack',
  moveTabToOtherPane: 'ack',
  openAcpTranscript: 'ack',
  openConnectionRecord: 'ack',
  openDiffFor: 'ack',
  openMemoryFor: 'ack',
  openFileNavigatorFor: 'ack',
  openRecordingFor: 'ack',
  openTranscriptFileFor: 'ack',
  pasteFileNavigatorItems: 'result',
  projectFiles: 'deferred',
  ptyInput: 'ack',
  pluginTerminalAttach: 'result',
  ptyKill: 'ack',
  ptyResize: 'ack',
  ptyResync: 'ack',
  pluginFailed: 'ack',
  pluginIntent: 'deferred',
  rateSuggestion: 'ack',
  redoFileNavigatorItem: 'result',
  // Answers whether the action ran. An `ack` here would reply `'ok'` to a refused detach, which is
  // both untrue and the reason the control had nothing to stop spinning on.
  remoteSession: 'result',
  renameEditorFile: 'ack',
  renameFileNavigatorItem: 'result',
  renameTab: 'ack',
  reorderTab: 'ack',
  reorderTabTo: 'ack',
  reportFileNavigatorSelection: 'ack',
  reportLayout: 'ack',
  reportBlockedCommand: 'ack',
  reportTerminalColors: 'ack',
  resetMonitorContext: 'ack',
  resize: 'ack',
  resyncEditorTab: 'ack',
  revealFileNavigatorItem: 'ack',
  revealInFileNavigator: 'ack',
  fileNavigatorRevealApplied: 'ack',
  revealNotifications: 'ack',
  runDefaultMenuSelectionAction: 'ack',
  runFileNavigatorSelectionAction: 'ack',
  runSuggestion: 'ack',
  saveFile: 'ack',
  setActiveTab: 'ack',
  setDock: 'ack',
  undoFileNavigatorItem: 'result',
} as const satisfies Record<ClientMessage['method'], ClientReplyMode>;

export function clientReplyMode(value: unknown): ClientReplyMode | undefined {
  if (typeof value !== 'string' || !Object.hasOwn(CLIENT_METHOD_CONTRACTS, value)) return undefined;
  return CLIENT_METHOD_CONTRACTS[value as keyof typeof CLIENT_METHOD_CONTRACTS];
}

function isClientMethod(value: unknown): value is ClientMessage['method'] {
  return clientReplyMode(value) !== undefined;
}

// The envelope only. An unrecognized one is silently dropped by the caller in `./index.js`, which
// is a deliberately different answer from the one a recognized method with malformed params gets —
// see `clientParamsProblem`.
export function isClientMessage(value: unknown): value is ClientMessage {
  return isRecord(value)
    && value.t === 'rpc'
    && typeof value.id === 'number'
    && isClientMethod(value.method)
    && isRecord(value.params);
}

// The params half, field by field, through the decoder the method names. Returns the error text to
// answer with, or `undefined` when the params decode. Answering rather than dropping is what three
// of these methods already did from inside the dispatcher; every method gets it now, and a deferred
// method's caller sees an error instead of waiting for a reply that would never come.
export function clientParamsProblem(message: ClientMessage): string | undefined {
  return clientParamsValid(message.method, message.params) ? undefined : `Invalid ${message.method} params`;
}

export type JsonRpcFrameClassification =
  | { kind: 'call'; request: JSONRPCRequest }
  | { kind: 'error'; response: string }
  | { kind: 'dropped' };

export function classifyJsonRpcFrame(raw: string): JsonRpcFrameClassification {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'dropped' };
  }
  if (!isRecord(parsed)) return { kind: 'dropped' };
  const id = parsed.id;
  const usableId = typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id));
  const callId = !Object.hasOwn(parsed, 'id') || usableId;
  if (isJSONRPCRequest(parsed) && typeof parsed.method === 'string' && callId) {
    return { kind: 'call', request: parsed };
  }
  if (usableId) {
    return { kind: 'error', response: JSON.stringify(createInvalidRequestResponse(parsed)) };
  }
  return { kind: 'dropped' };
}

export function encodeServerEventNotification(event: ServerEvent): string {
  const { t, ...params } = event;
  return JSON.stringify(createJSONRPCNotification(t, params));
}
