import { constants } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Managers } from '../../managers.js';
import { notify } from '../../notifications/index.js';
import { makeFilesTab, makeTab } from '../../tab/index.js';
import { initWorkspaceDir } from '../../workspace/index.js';
import { LocalFileSystemPort } from './filesystem-port.js';
import { attachFilesState } from './manager/state.js';
import { serveNavigatorDirectory } from './serve-directory.js';
import { freshFileNavigatorState } from './state.js';

vi.mock('../../notifications/index.js', () => ({ notify: vi.fn() }));

const project = '/repo';
const relPath = `sites/"My Site's"`;
const remote = { address: 'alice@devbox', host: 'devbox' };
const folderStat = { mode: constants.S_IFDIR | 0o755, size: 512, modified: 1 };

function fixture(root = project, target?: typeof remote) {
  initWorkspaceDir(project);
  const node = makeFilesTab('files', 'black', 1, 1, 'black', {
    root, absoluteRoot: root, remote: target,
    rows: [
      { path: '..', name: '..', dir: true, depth: 0 },
      { path: relPath, name: 'My Site', dir: true, depth: 1 },
      { path: 'README.md', name: 'README.md', dir: false, depth: 0 },
    ],
  });
  const filesystem = new LocalFileSystemPort();
  const statRows = vi.spyOn(filesystem, 'statRows').mockReturnValue({ [relPath]: folderStat });
  const state = freshFileNavigatorState(root, filesystem, 'name', target);
  const tabs = [node];
  const runOpener = vi.fn();
  const entry = { closed: false };
  const managers = {
    tab: { tabs, byLabel: (label: string) => tabs.find((tab) => tab.label === label) },
    plugins: { runOpener },
    remote: { entryOf: vi.fn(() => entry), workspaceOf: vi.fn(() => root) },
    workspace: { tracks: () => true },
  } as unknown as Managers;
  attachFilesState(managers, node.label, state);
  return { managers, tabs, state, runOpener, statRows, params: { label: node.label, root, relPath, address: target?.address } };
}

describe('serveNavigatorDirectory', () => {
  it('launches with the literal child path and navigator label for a project tree', async () => {
    const { managers, runOpener, params } = fixture();

    await serveNavigatorDirectory(managers, params);

    expect(runOpener).toHaveBeenCalledExactlyOnceWith('serve', 'inline', path.join(project, relPath), {
      label: 'files', command: 'Serve this directory',
    });
  });

  it('uses the local workspace owner so its offline setting can be inherited', async () => {
    const clone = path.join(project, '.janissary', 'workspace', 'alpha');
    const { managers, tabs, runOpener, params } = fixture(clone);
    tabs.push(
      makeTab('online', 'blue', 2, [], [], clone),
      { ...makeTab('offline', 'red', 3, [], [], clone), offline: true },
    );

    await serveNavigatorDirectory(managers, params);

    expect(runOpener).toHaveBeenCalledExactlyOnceWith('serve', 'inline', path.join(clone, relPath), {
      label: 'offline', command: 'Serve this directory',
    });
  });

  it('chooses the remote workspace source rather than the local navigator', async () => {
    const root = '/far/clone';
    const { managers, tabs, state, runOpener, params } = fixture(root, remote);
    state.remoteRoot = root;
    tabs.push({ ...makeTab('remote', 'blue'), remote });

    await serveNavigatorDirectory(managers, params);

    expect(runOpener).toHaveBeenCalledExactlyOnceWith('serve', 'inline', `${root}/${relPath}`, {
      label: 'remote', command: 'Serve this directory',
    });
  });

  it.each(['..', '../outside', 'README.md'])('refuses %s before asking the filesystem', async (target) => {
    const { managers, runOpener, statRows, params } = fixture();

    await serveNavigatorDirectory(managers, { ...params, relPath: target });

    expect(runOpener).not.toHaveBeenCalled();
    expect(statRows).not.toHaveBeenCalled();
  });

  it('refuses a request from before the tree was moved to another host', async () => {
    const { managers, runOpener, statRows, params } = fixture('/far/clone', remote);

    await serveNavigatorDirectory(managers, { ...params, address: 'alice@otherbox' });

    expect(runOpener).not.toHaveBeenCalled();
    expect(statRows).not.toHaveBeenCalled();
  });

  it('refuses a row whose directory vanished after the tree was drawn', async () => {
    const { managers, runOpener, statRows, params } = fixture();
    statRows.mockReturnValue({ [relPath]: null });

    await serveNavigatorDirectory(managers, params);

    expect(runOpener).not.toHaveBeenCalled();
    expect(notify).toHaveBeenLastCalledWith(
      managers, 'file-operation', 'files', 'Cannot serve this directory: the directory is no longer in this file navigator.',
    );
  });
});
