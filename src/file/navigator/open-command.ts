import { statSync } from 'node:fs';
import path from 'node:path';
import type { FileNavigatorOpenArgs } from './args.js';
import { expandUserPath } from '../../paths.js';
import { resolveTarget } from '../../commands/resolve-target.js';
import type { Managers } from '../../managers.js';
import type { RemoteTarget } from '../../tab/types.js';
import type { FileNavigatorDetail } from '../../tab/file-navigator-view.js';
import { freshFileNavigatorState, type FilesTabState } from './state.js';
import { buildCachedRows } from './filesystem-cache.js';
import { LocalFileSystemPort } from './filesystem-port.js';
import { remoteCwd } from './remote/cwd.js';
import { openRemoteNavigator, type OpenPort } from './open.js';

type CwdTarget = { cwd: string; sourceLabel?: string; remote?: RemoteTarget };

// The directory a `files` command roots its tree at: the issuing tab's cwd, or — with an `in
// <label>` clause — the named tab's. Undefined when the named tab doesn't exist, which
// `resolveTarget` has already reported.
function resolveCwd(
  managers: Managers, label: string, inLabel: string | undefined, out: (text: string) => void,
): CwdTarget | undefined {
  if (inLabel === undefined) {
    const tab = managers.tab.byLabel(label);
    if (tab?.remote) {
      const resolved = remoteCwd(managers, label, '', out);
      return resolved && { cwd: resolved.cwd, sourceLabel: label, remote: tab.remote };
    }
    return { cwd: managers.tab.workingDirOf(label) };
  }
  const sourceTab = resolveTarget(inLabel, managers, out);
  if (!sourceTab) return undefined;
  if (sourceTab.remote) {
    const resolved = remoteCwd(managers, sourceTab.label, '', out);
    if (!resolved) return undefined;
    return { cwd: resolved.cwd, sourceLabel: sourceTab.label, remote: sourceTab.remote };
  }
  return {
    cwd: managers.tab.workingDirOf(sourceTab.label),
    sourceLabel: sourceTab.label,
    remote: sourceTab.remote,
  };
}

// A tree already open on this root is focused or redocked rather than duplicated, so a `with
// <mode>` clause has to land on it here — re-running the command is the second way to switch an
// open tree's detail mode, alongside the header button.
function focusExisting(
  port: OpenPort, existingLabel: string, dock: FileNavigatorOpenArgs['dock'], details: FileNavigatorDetail | undefined,
): string {
  const { tab } = port.managers;
  tab.setDock(tab.findIndex(existingLabel), dock);
  const state = port.stateOf(existingLabel);
  if (state && details) {
    state.details = details;
    port.rebuild(existingLabel);
  }
  return existingLabel;
}

// Open a tab that waits for `root` to be created, polling until it appears.
function openWaitingTree(
  port: OpenPort, root: string, state: FilesTabState, dock: FileNavigatorOpenArgs['dock'],
): string {
  const { tab } = port.managers;
  tab.openFilesTab({ root, absoluteRoot: root, rows: [], waitingFor: root });
  const waitingLabel = tab.cur().label;
  tab.setCwd(waitingLabel, root);
  port.attachState(waitingLabel, state);
  port.pollForCreation(waitingLabel, root);
  if (dock) tab.setDock(tab.findIndex(waitingLabel), dock);
  return waitingLabel;
}

// Open a tree on an existing directory. The rows are decorated before the tab is opened so the
// first payload already carries stat values — otherwise a `files with size` open would paint one
// frame of bare names before the first rebuild.
function openTree(
  port: OpenPort, root: string, state: FilesTabState, dock: FileNavigatorOpenArgs['dock'],
): string {
  const { tab } = port.managers;
  const rows = buildCachedRows(state, () => {});
  tab.openFilesTab({ root, absoluteRoot: root, rows, details: state.details });
  const newLabel = tab.cur().label;
  tab.setCwd(newLabel, root);
  port.attachState(newLabel, state);
  port.watchDir(newLabel, root, '');
  if (dock) tab.setDock(tab.findIndex(newLabel), dock);
  port.refreshGit(newLabel);
  return newLabel;
}

function openOrFocusRemoteTree(
  port: OpenPort, sourceLabel: string, remote: RemoteTarget, root: string,
  details: FileNavigatorDetail | undefined, dock: FileNavigatorOpenArgs['dock'],
  rootAfterReady: (workspace: string) => string,
): string | undefined {
  const existing = port.managers.tab.tabs.find(
    (tab) => tab.files?.root === root && tab.files.remote?.address === remote.address,
  );
  if (existing) return focusExisting(port, existing.label, dock, details);
  return openRemoteNavigator(port, { sourceLabel, remote, root, details: details ?? 'name', dock, rootAfterReady });
}

// Resolve parsed `files` arguments into a root directory, then redock an existing tree or open a
// fresh one.
// Returns the label of the tab it opened, redocked, or focused — the tree the command's view
// clauses then apply to — or undefined when nothing was opened.
export function openFilesCommand(
  port: OpenPort, parsed: FileNavigatorOpenArgs, label: string,
  out: (text: string) => void,
): string | undefined {
  const { managers } = port;
  const { inLabel, missingInLabel, dock, details, target } = parsed;

  if (missingInLabel) {
    out('files: expected a tab label after "in"');
    return undefined;
  }
  const resolved = resolveCwd(managers, label, inLabel, out);
  if (resolved === undefined) return undefined;
  const targetResolution = resolved.remote && resolved.sourceLabel
    ? remoteCwd(managers, resolved.sourceLabel, target, out)
    : undefined;
  if (resolved.remote && !targetResolution) return undefined;
  const localTarget = target ? expandUserPath(target, { root: managers.tab.launchDir }) : '';
  const root = targetResolution?.cwd ?? (target ? path.resolve(resolved.cwd, localTarget) : resolved.cwd);

  if (resolved.remote && resolved.sourceLabel) {
    const { sourceLabel } = resolved;
    return openOrFocusRemoteTree(
      port, sourceLabel, resolved.remote, root, details, dock,
      (workspace) => remoteCwd(managers, sourceLabel, target, out, workspace)?.cwd ?? workspace,
    );
  }

  let stat;
  let exists = true;
  try { stat = statSync(root); } catch { stat = undefined; exists = false; }
  if (exists && !stat?.isDirectory()) { out(`files: ${root}: not a directory`); return undefined; }

  const existing = managers.tab.filesTabByRoot(root);
  if (existing) return focusExisting(port, existing.label, dock, details);

  const state = freshFileNavigatorState(root, new LocalFileSystemPort(), details ?? 'name');
  if (!exists) return openWaitingTree(port, root, state, dock);
  return openTree(port, root, state, dock);
}
