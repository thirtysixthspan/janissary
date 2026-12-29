import { constants } from 'node:fs';
import { errorFirstLine } from '../../error-text.js';
import type { Managers } from '../../managers.js';
import { notify } from '../../notifications/index.js';
import { containedPath } from '../../path-containment.js';
import { originWorkspace } from '../../plugins/origin/workspace.js';
import type { ServeDirectoryRequest } from '../../protocol/file-navigator.js';
import { remoteWorkspaceOf } from '../../tab/remote/workspace.js';
import { findOpenFilesTab } from './manager/state.js';

function workspaceSource(managers: Managers, navigator: NonNullable<ReturnType<typeof findOpenFilesTab>>): string | undefined {
  const { state, tab } = navigator;
  if (state.remote) {
    const channel = managers.remote.entryOf(tab.label);
    if (!channel || channel.closed || state.remoteRoot === undefined) return undefined;
    return managers.tab.tabs.find((source) =>
      source.remote && managers.remote.entryOf(source.label) === channel
      && remoteWorkspaceOf(managers, source.label)?.dir === state.remoteRoot,
    )?.label;
  }
  const { workspace, provisioning } = originWorkspace(managers, tab);
  if (!workspace) return tab.label;
  if (workspace.gone || provisioning) return undefined;
  const owners = managers.tab.tabs.filter((source) => source.workspaceDir === workspace.dir);
  return (owners.find((source) => source.offline) ?? owners[0])?.label;
}

export async function serveNavigatorDirectory(
  managers: Managers, { label, root, relPath, address }: ServeDirectoryRequest,
): Promise<void> {
  const navigator = findOpenFilesTab(managers, label);
  if (!navigator) return;
  const { state, tab } = navigator;
  const { filesystem } = state;
  const directory = containedPath(state.root, relPath);
  const unavailable = () => notify(
    managers, 'file-operation', label, 'Cannot serve this directory: the directory is no longer in this file navigator.',
  );
  if (state.root !== root || state.remote?.address !== address || !directory || directory === state.root
    || !tab.files?.rows.some((row) => row.path === relPath && row.dir)) {
    unavailable();
    return;
  }
  try {
    const stats = await filesystem.statRows(root, [relPath]);
    if (managers.tab.byLabel(label) !== tab) return;
    const stat = stats[relPath];
    if (state.root !== root || state.filesystem !== filesystem
      || !stat || (stat.mode & constants.S_IFMT) !== constants.S_IFDIR) {
      unavailable();
      return;
    }
  } catch (error) {
    notify(managers, 'file-operation', label, `Cannot serve this directory: ${errorFirstLine(error)}`);
    return;
  }
  const source = workspaceSource(managers, navigator);
  if (source === undefined) {
    notify(managers, 'file-operation', label, 'Cannot serve this directory: the workspace is unavailable.');
    return;
  }
  await managers.plugins.runOpener('serve', 'inline', directory, { label: source, command: 'Serve this directory' });
}
