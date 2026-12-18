// The capability half of the v3 tab plugin contract: what a plugin may ask the host to do, the set
// as data, the guard that admits a name, and the rejection one bad request raises. Split out of
// `api.ts` beside `api-topics.ts` and re-exported from it, so a plugin still imports the whole
// contract from one module.

export const TAB_PLUGIN_API_VERSION = 3;

// Additive changes keep this integer. A removal, rename, type tightening, payload-meaning change,
// or observable ordering change increments it and is a breaking change.
export type TabPluginCapabilityName =
  | 'note'
  | 'notifyUser'
  | 'openOrFocusTab'
  | 'launchTab'
  | 'updateTab'
  | 'setUnread'
  | 'setBusy'
  | 'dockTab'
  | 'snapshotTab'
  | 'closeOwnTab'
  | 'ownTabKeys'
  | 'openClaimedFiles'
  | 'projectFileList'
  | 'harnessLaunchCatalog'
  | 'openInEditor'
  | 'workspaceTracked'
  | 'topicData'
  | 'topicAction'
  | 'configuredViewer'
  | 'openExternally'
  | 'readSettings'
  | 'saveSettings'
  | 'isRecordingLive'
  | 'tabActivity'
  | 'originTab'
  | 'openMemoryTarget'
  | 'dispatchLineWithOutput'
  | 'completeLine'
  | 'completeLineAsync'
  | 'terminalRunning'
  | 'queueLine'
  | 'nextQueuedLine'
  | 'nextQueuedCommand'
  | 'dispatchQueuedCommand'
  | 'recordCwd'
  | 'recordGlobalHistory'
  | 'readWorkspaceChangeSet'
  | 'materializeRemoteFile'
  | 'remoteWorkspaceFileList'
  | 'readRemoteWorkspaceFile'
  | 'remoteWorkspaceSearch'
  | 'joinRemoteWorkspace'
  | 'releaseRemoteWorkspace'
  | 'startAcp'
  | 'promptAcp'
  | 'promptAcpResult'
  | 'resetAcp'
  | 'rejectRequest'
  | 'terminateAgentRun'
  | 'reportFailure';

// The v3 capability set as data. Keyed by the union rather than written out as an array, so adding
// a name to `TabPluginCapabilityName` without listing it here is a compile error instead of a
// capability the host would then refuse as unknown. Used twice: to reject a declaration naming a
// capability v3 does not define, and to hold a plugin to the set its own manifest asked for.
const CAPABILITIES: Record<TabPluginCapabilityName, true> = {
  note: true,
  notifyUser: true,
  openOrFocusTab: true,
  launchTab: true,
  updateTab: true,
  setUnread: true,
  setBusy: true,
  dockTab: true,
  snapshotTab: true,
  closeOwnTab: true,
  ownTabKeys: true,
  openClaimedFiles: true,
  projectFileList: true,
  harnessLaunchCatalog: true,
  openInEditor: true,
  workspaceTracked: true,
  topicData: true,
  topicAction: true,
  configuredViewer: true,
  openExternally: true,
  readSettings: true,
  saveSettings: true,
  isRecordingLive: true,
  tabActivity: true,
  originTab: true,
  openMemoryTarget: true,
  dispatchLineWithOutput: true,
  completeLine: true,
  completeLineAsync: true,
  terminalRunning: true,
  queueLine: true,
  nextQueuedLine: true,
  nextQueuedCommand: true,
  dispatchQueuedCommand: true,
  recordCwd: true,
  recordGlobalHistory: true,
  readWorkspaceChangeSet: true,
  materializeRemoteFile: true,
  remoteWorkspaceFileList: true,
  readRemoteWorkspaceFile: true,
  remoteWorkspaceSearch: true,
  joinRemoteWorkspace: true,
  releaseRemoteWorkspace: true,
  startAcp: true,
  promptAcp: true,
  promptAcpResult: true,
  resetAcp: true,
  rejectRequest: true,
  terminateAgentRun: true,
  reportFailure: true,
};

export const TAB_PLUGIN_CAPABILITY_NAMES = Object.keys(CAPABILITIES) as TabPluginCapabilityName[];

export function isTabPluginCapability(name: string): name is TabPluginCapabilityName {
  return Object.hasOwn(CAPABILITIES, name);
}

// Thrown by the `rejectRequest` capability. A rejection answers one bad request — a malformed intent
// payload, an unknown intent name, a missing command argument — and leaves the plugin running. It is
// deliberately distinct from `reportFailure`, which says the plugin itself can no longer be trusted
// and permanently disables it. Only the second one crosses the failure boundary.
export class TabPluginRejection extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'TabPluginRejection';
  }
}
