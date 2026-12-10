import { statSync } from 'node:fs';
import { buildCachedRows, clearFilesystemCache } from './filesystem-cache.js';
import { LocalFileSystemPort, type FileSystemPort } from './filesystem-port.js';
import { RemoteFileSystemPort } from './remote/port.js';
import { forgetRemoteFilesOf } from './remote/file-cache.js';
import { errorFirstLine } from '../error-text.js';
import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import type { FileNavigatorDetail, RemoteTarget } from '../tab/types.js';
import { dropExpandedWatchers, reRootTree } from './navigation.js';
import type { BasePort } from './port.js';
import { freshFileNavigatorState, type FilesTabState } from './state.js';

export interface OpenPort extends BasePort {
  managers: Managers;
  pollForCreation(label: string, absDir: string): void;
}

type RemoteOpen = {
  sourceLabel: string;
  remote: RemoteTarget;
  root: string;
  details: FileNavigatorDetail;
  dock: 'left' | 'right' | null;
  rootAfterReady?: (workspace: string) => string;
};

// The metadata-row folder button preserves the existing fresh-open/most-recent-retarget rule. A
// remote source swaps in a channel-backed port and ties the navigator to that source tab.
export function openOrRetarget(port: OpenPort, label: string): void {
  const source = port.managers.tab.byLabel(label);
  if (!source) return;
  const cwd = port.managers.tab.workingDirOf(label);
  const existing = port.managers.tab.mostRecentFileNavigatorLabel();
  if (source.remote) openRemote(port, label, source.remote, cwd, existing);
  else openOrRetargetLocalAt(port, cwd);
  port.managers.tab.setActiveTab(port.managers.tab.findIndex(label));
}

function localDirectory(root: string): boolean {
  try { return statSync(root).isDirectory(); } catch { return false; }
}

export function openOrRetargetLocalAt(port: OpenPort, root: string): string | undefined {
  if (!localDirectory(root)) return undefined;
  const existing = port.managers.tab.mostRecentFileNavigatorLabel();
  if (existing) {
    if (!port.states.get(existing)) return undefined;
    releaseRemote(port, existing);
    retarget(port, existing, root, new LocalFileSystemPort());
    return existing;
  }
  const state = freshFileNavigatorState(root, new LocalFileSystemPort());
  port.managers.tab.openFilesTab({ root, absoluteRoot: root, rows: buildCachedRows(state, () => {}) });
  const label = port.managers.tab.cur().label;
  registerOpenedTab(port, label, root, state);
  return label;
}

export function openRemoteNavigator(port: OpenPort, options: RemoteOpen): string | undefined {
  const { sourceLabel, remote, root, details, dock, rootAfterReady } = options;
  const ready = port.managers.remote.readyOf(sourceLabel);
  const channel = port.managers.remote.get(sourceLabel);
  if (!ready || !channel) return undefined;
  port.managers.tab.openFilesTab({ root, absoluteRoot: root, rows: [], waitingFor: root, details, remote });
  const label = port.managers.tab.cur().label;
  if (!port.managers.remote.attach(label, sourceLabel)) {
    void port.managers.tab.closeTab(port.managers.tab.findIndex(label))?.catch((error: unknown) => {
      notify(port.managers, 'file-operation', sourceLabel, errorFirstLine(error));
    });
    return undefined;
  }
  const state = freshFileNavigatorState(root, new RemoteFileSystemPort(channel, label, ready), details, remote, sourceLabel);
  state.remoteRoot = port.managers.remote.workspaceOf(sourceLabel);
  registerOpenedTab(port, label, root, state, dock);
  updateRemoteRoot(port, label, state, ready, rootAfterReady);
  return label;
}

function openRemote(
  port: OpenPort, ownerLabel: string, remote: RemoteTarget, fallbackRoot: string, existing?: string,
): void {
  const workspace = port.managers.remote.workspaceOf(ownerLabel);
  const root = workspace ?? fallbackRoot;
  if (!existing) {
    openRemoteNavigator(port, { sourceLabel: ownerLabel, remote, root, details: 'name', dock: 'left' });
    return;
  }
  const state = port.states.get(existing);
  if (!state || state.ownerLabel === ownerLabel) return;
  const ready = port.managers.remote.readyOf(ownerLabel);
  const channel = port.managers.remote.get(ownerLabel);
  if (!ready || !channel) return;
  releaseRemote(port, existing);
  if (!port.managers.remote.attach(existing, ownerLabel)) return;
  const filesystem = new RemoteFileSystemPort(channel, existing, ready);
  retarget(port, existing, root, filesystem, remote, ownerLabel, workspace);
  updateRemoteRoot(port, existing, state, ready);
}

// The steps every freshly opened navigator tab shares, once its state and label exist.
function registerOpenedTab(
  port: OpenPort, label: string, root: string, state: FilesTabState, dock: RemoteOpen['dock'] = 'left',
): void {
  port.managers.tab.setCwd(label, root);
  port.states.set(label, state);
  port.watchDir(label, root, '');
  port.refreshGit(label);
  if (dock) port.managers.tab.setDock(port.managers.tab.findIndex(label), dock);
}

function updateRemoteRoot(
  port: OpenPort, label: string, state: FilesTabState, ready: Promise<string>,
  rootAfterReady?: (workspace: string) => string,
): void {
  const filesystem = state.filesystem;
  void ready.then((workspace) => {
    if (port.states.get(label) !== state || state.filesystem !== filesystem) return;
    state.remoteRoot = workspace;
    const root = rootAfterReady?.(workspace) ?? workspace;
    // A root that moves takes the full re-root sequence — the git half included, so the workspace's
    // own branch and statuses are read rather than the fallback root's staying on screen. A root that
    // already matches only rebuilds.
    if (state.root !== root) {
      reRootTree({
        ...port,
        setCwd: (tab, dir) => port.managers.tab.setCwd(tab, dir),
        hasTab: (tab) => port.managers.tab.tabs.some((open) => open.label === tab),
      }, label, state, root);
      return;
    }
    if (port.managers.tab.findIndex(label) !== -1) port.rebuild(label);
  }, () => {});
}

function releaseRemote(port: OpenPort, label: string): void {
  const state = port.states.get(label);
  if (!state?.remote) return;
  forgetRemoteFilesOf(state.filesystem);
  state.filesystem.dispose();
  port.managers.remote.release(label);
}

function retarget(
  port: OpenPort, label: string, root: string, filesystem: FileSystemPort,
  remote?: RemoteTarget, ownerLabel?: string, remoteRoot?: string,
): void {
  const state = port.states.get(label);
  if (!state) return;
  dropExpandedWatchers(port, state);
  port.unwatchDir(state, '');
  if (!state.remote) state.filesystem.dispose();
  state.root = root;
  state.filesystem = filesystem;
  state.remote = remote;
  state.ownerLabel = ownerLabel;
  state.remoteRoot = remoteRoot;
  state.undoStack = [];
  state.redoStack = [];
  clearFilesystemCache(state);
  port.watchDir(label, root, '');
  port.refreshGit(label);
  if (port.managers.tab.tabs.some((tab) => tab.label === label)) port.managers.tab.setCwd(label, root);
  port.rebuild(label);
}
