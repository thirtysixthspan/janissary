import { statSync } from 'node:fs';
import { buildCachedRows, clearFilesystemCache } from './filesystem-cache.js';
import { LocalFileSystemPort, type FileSystemPort } from './filesystem-port.js';
import { RemoteFileSystemPort } from './remote/port/index.js';
import { forgetRemoteFilesOf } from './remote/file-cache.js';
import { errorFirstLine } from '../../error-text.js';
import type { Managers } from '../../managers.js';
import { notify } from '../../notifications/index.js';
import type { RemoteTarget } from '../../tab/types.js';
import type { FileNavigatorDetail } from '../../tab/file-navigator-view.js';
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
  // The directory the far-side session itself serves, when it is not the entry workspace: a
  // projected delegated child's run clone. It is also the navigator's boundary, so the tree
  // cannot climb out of the child's clone into the caller's workspace.
  sessionRoot?: string;
};

// A projected delegated child's own run-clone directory, when the far side has named one. The
// child's tab stands for a process in that clone, so a navigator opened from it roots there
// rather than at the entry workspace its caller owns.
function projectedChildDir(port: OpenPort, label: string): string | undefined {
  return port.managers.remote.projectedChildOf?.(label)?.directory;
}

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
    if (!port.stateOf(existing)) return undefined;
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
  const { sourceLabel, remote, root, details, dock, rootAfterReady, sessionRoot } = options;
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
  const state = freshFileNavigatorState(root, new RemoteFileSystemPort(channel, label, ready, sessionRoot), details, remote, sourceLabel);
  state.remoteRoot = sessionRoot ?? port.managers.remote.workspaceOf(sourceLabel);
  registerOpenedTab(port, label, root, state, dock);
  updateRemoteRoot(port, label, state, ready, rootAfterReady, sessionRoot === undefined ? undefined : () => sessionRoot);
  return label;
}

function openRemote(
  port: OpenPort, ownerLabel: string, remote: RemoteTarget, fallbackRoot: string, existing?: string,
): void {
  const workspace = port.managers.remote.workspaceOf(ownerLabel);
  const childDir = projectedChildDir(port, ownerLabel);
  const root = childDir ?? workspace ?? fallbackRoot;
  if (!existing) {
    openRemoteNavigator(port, {
      sourceLabel: ownerLabel, remote, root, details: 'name', dock: 'left',
      ...(childDir !== undefined && { sessionRoot: childDir, rootAfterReady: () => childDir }),
    });
    return;
  }
  const state = port.stateOf(existing);
  if (!state || state.ownerLabel === ownerLabel) return;
  const ready = port.managers.remote.readyOf(ownerLabel);
  const channel = port.managers.remote.get(ownerLabel);
  if (!ready || !channel) return;
  releaseRemote(port, existing);
  if (!port.managers.remote.attach(existing, ownerLabel)) return;
  const filesystem = new RemoteFileSystemPort(channel, existing, ready, childDir);
  retarget(port, existing, root, filesystem, remote, ownerLabel, childDir ?? workspace);
  updateRemoteRoot(
    port, existing, state, ready,
    childDir === undefined ? undefined : () => childDir,
    childDir === undefined ? undefined : () => childDir,
  );
}

// The steps every freshly opened navigator tab shares, once its state and label exist.
function registerOpenedTab(
  port: OpenPort, label: string, root: string, state: FilesTabState, dock: RemoteOpen['dock'] = 'left',
): void {
  port.managers.tab.setCwd(label, root);
  port.attachState(label, state);
  port.watchDir(label, root, '');
  port.refreshGit(label);
  if (dock) port.managers.tab.setDock(port.managers.tab.findIndex(label), dock);
}

function updateRemoteRoot(
  port: OpenPort, label: string, state: FilesTabState, ready: Promise<string>,
  rootAfterReady?: (workspace: string) => string,
  boundaryAfterReady?: (workspace: string) => string,
): void {
  const filesystem = state.filesystem;
  void ready.then((workspace) => {
    if (port.stateOf(label) !== state || state.filesystem !== filesystem) return;
    state.remoteRoot = boundaryAfterReady?.(workspace) ?? workspace;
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
  const state = port.stateOf(label);
  if (!state?.remote) return;
  forgetRemoteFilesOf(state.filesystem);
  state.filesystem.dispose();
  port.managers.remote.release(label);
}

function retarget(
  port: OpenPort, label: string, root: string, filesystem: FileSystemPort,
  remote?: RemoteTarget, ownerLabel?: string, remoteRoot?: string,
): void {
  const state = port.stateOf(label);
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
