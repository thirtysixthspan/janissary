import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Managers } from '../managers.js';
import type { DirectoryListing } from '../completion/fs.js';
import { readRemoteDirectory } from '../completion/remote-directory.js';
import { completeInTab } from './completion.js';

vi.mock('../completion/remote-directory.js', () => ({ readRemoteDirectory: vi.fn() }));

let local: string;

beforeAll(() => {
  local = mkdtempSync(path.join(tmpdir(), 'complete-in-tab-'));
  mkdirSync(path.join(local, 'docs'));
});

afterAll(() => {
  rmSync(local, { recursive: true, force: true });
});

beforeEach(() => {
  vi.mocked(readRemoteDirectory).mockReset();
});

function managersWith(tab: { label: string; cwd: string; remote?: object }): Managers {
  const tabs = [tab];
  return {
    tab: {
      tabs,
      launchDir: local,
      cur: () => tab,
      byLabel: (label: string) => tabs.find((candidate) => candidate.label === label),
      workingDirOf: () => tab.cwd,
      allLabelOrAliasNames: () => [tab.label],
    },
    connection: { completionConnections: () => [] },
    monitor: { namesFor: () => [] },
    models: { modelsFor: () => [] },
  } as unknown as Managers;
}

function listing(entries: Record<string, boolean>): DirectoryListing {
  return { names: Object.keys(entries), isDirectory: (name) => entries[name] === true };
}

const remoteTab = { label: 'shell1', cwd: '/far/app', remote: { address: 'box', host: 'box' } };

describe('completeInTab', () => {
  it('completes a remote shell\'s argument from the remote listing of its recorded directory', async () => {
    vi.mocked(readRemoteDirectory).mockResolvedValue(listing({ src: true, 'setup.sh': false }));

    const result = await completeInTab(managersWith(remoteTab), 'cat sr', 6, 'shell1');

    expect(readRemoteDirectory).toHaveBeenCalledWith(expect.anything(), 'shell1', '/far/app');
    expect(result).toEqual({ newInput: 'cat src/', newCursor: 8, matches: ['src'] });
  });

  it('lists the typed sub-directory in the remote workspace', async () => {
    vi.mocked(readRemoteDirectory).mockResolvedValue(listing({ 'config.ts': false }));

    const result = await completeInTab(managersWith(remoteTab), 'cat src/co', 10, 'shell1');

    expect(readRemoteDirectory).toHaveBeenCalledWith(expect.anything(), 'shell1', '/far/app/src');
    expect(result.newInput).toBe('cat src/config.ts ');
  });

  it('offers application command names beside remote paths at the first word', async () => {
    vi.mocked(readRemoteDirectory).mockResolvedValue(listing({ 'hello.txt': false }));

    const result = await completeInTab(managersWith(remoteTab), 'hel', 3, 'shell1');

    expect(result.matches).toEqual(expect.arrayContaining(['help', 'hello.txt']));
  });

  it('offers nothing when the remote directory cannot be listed, even where a local one matches', async () => {
    vi.mocked(readRemoteDirectory).mockResolvedValue(undefined);

    const result = await completeInTab(managersWith({ ...remoteTab, cwd: local }), 'cat do', 6, 'shell1');

    expect(result).toEqual({ newInput: 'cat do', newCursor: 6, matches: [] });
  });

  it('completes a local shell from this machine\'s disk without asking the remote side', async () => {
    const result = await completeInTab(managersWith({ label: 'shell1', cwd: local }), 'cat do', 6, 'shell1');

    expect(readRemoteDirectory).not.toHaveBeenCalled();
    expect(result.newInput).toBe('cat docs/');
  });
});
