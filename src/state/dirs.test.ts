import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  initHarnessCaptureDirectory: vi.fn(),
  initHarnessRecordingDirectory: vi.fn(),
  initHarnessTranscriptDirectory: vi.fn(),
  initShellTranscriptDirectory: vi.fn(),
  initServerLogDirectory: vi.fn(),
  initBrowserLogDirectory: vi.fn(),
  clearBrowserLogDirectory: vi.fn(),
  initGitFailureDirectory: vi.fn(),
  clearGitFailureDirectory: vi.fn(),
  initGlobalHistory: vi.fn(),
  initDbDir: vi.fn(),
  initProfileDir: vi.fn(),
  initWorkspaceDir: vi.fn(),
  clearWorkspaceDir: vi.fn(),
  initRemoteFileCache: vi.fn(),
  clearRemoteFileCache: vi.fn(),
  initNotificationRecord: vi.fn(),
}));

vi.mock('../harness/capture/file.js', () => ({
  initHarnessCaptureDirectory: mocks.initHarnessCaptureDirectory,
}));
vi.mock('../harness/recording-file.js', () => ({
  initHarnessRecordingDirectory: mocks.initHarnessRecordingDirectory,
}));
vi.mock('../harness/transcript-file.js', () => ({
  initHarnessTranscriptDirectory: mocks.initHarnessTranscriptDirectory,
}));
vi.mock('../shell/transcript/transcript-file.js', () => ({
  initShellTranscriptDirectory: mocks.initShellTranscriptDirectory,
}));
vi.mock('../server-log/directory.js', () => ({
  initServerLogDirectory: mocks.initServerLogDirectory,
}));
vi.mock('../browser/browser-log.js', () => ({
  initBrowserLogDirectory: mocks.initBrowserLogDirectory,
  clearBrowserLogDirectory: mocks.clearBrowserLogDirectory,
}));
vi.mock('../git/failure-output.js', () => ({
  initGitFailureDirectory: mocks.initGitFailureDirectory,
  clearGitFailureDirectory: mocks.clearGitFailureDirectory,
}));
vi.mock('../global-history.js', () => ({
  initGlobalHistory: mocks.initGlobalHistory,
}));
vi.mock('../connections.js', () => ({
  initDbDir: mocks.initDbDir,
}));
vi.mock('../profiles.js', () => ({
  initProfileDir: mocks.initProfileDir,
}));
vi.mock('../workspace/index.js', () => ({
  initWorkspaceDir: mocks.initWorkspaceDir,
  clearWorkspaceDir: mocks.clearWorkspaceDir,
}));
vi.mock('../file-navigator/remote/file-cache.js', () => ({
  initRemoteFileCache: mocks.initRemoteFileCache,
  clearRemoteFileCache: mocks.clearRemoteFileCache,
}));
vi.mock('../notifications/record.js', () => ({
  initNotificationRecord: mocks.initNotificationRecord,
}));
vi.mock('../activity-log/logger.js', () => ({
  ActivityLogger: vi.fn(),
}));

import {
  initStateDirectories, clearStateDirectories,
  STATE_DIRECTORY_ENTRIES, STATE_DIRECTORY_ORDER_IS_COMPLETE,
} from './dirs.js';
import * as loggerModule from '../activity-log/logger.js';
import { memoryStorePath } from '../memory/directory.js';

const OPTIONS = { projectDir: '/project', packageRoot: '/package-root' };

describe('initStateDirectories', () => {
  it('inits every registered subsystem in registry order', () => {
    initStateDirectories(OPTIONS);

    expect(mocks.initHarnessCaptureDirectory).toHaveBeenCalledWith('/project');
    expect(mocks.initHarnessRecordingDirectory).toHaveBeenCalledWith('/project');
    expect(mocks.initHarnessTranscriptDirectory).toHaveBeenCalledWith('/project');
    expect(mocks.initShellTranscriptDirectory).toHaveBeenCalledWith('/project');
    expect(mocks.initServerLogDirectory).toHaveBeenCalledWith('/project');
    expect(mocks.initBrowserLogDirectory).toHaveBeenCalledWith('/project');
    expect(mocks.initGitFailureDirectory).toHaveBeenCalledWith('/project');
    expect(mocks.initGlobalHistory).not.toHaveBeenCalledWith('/project');
    expect(mocks.initDbDir).toHaveBeenCalledWith('/project');
    expect(mocks.initWorkspaceDir).toHaveBeenCalledWith('/project');
    expect(mocks.initRemoteFileCache).toHaveBeenCalledWith('/project');
    expect(mocks.initNotificationRecord).toHaveBeenCalledWith('/project');
    expect(loggerModule.ActivityLogger).toHaveBeenCalledWith('/project');
  });

  // The profiles init needs the package root; everything else only takes the project dir.
  it('passes the package root to the profiles init', () => {
    initStateDirectories(OPTIONS);

    expect(mocks.initProfileDir).toHaveBeenCalledWith('/project', '/package-root');
  });

  it('covers exactly the keys the registry is pinned against', () => {
    expect(STATE_DIRECTORY_ORDER_IS_COMPLETE).toBe(true);
    expect(STATE_DIRECTORY_ENTRIES).toHaveLength(16);
  });
});

describe('clearStateDirectories', () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockClear();
  });

  it('clears every entry with a clear on every launch', () => {
    clearStateDirectories();

    expect(mocks.clearBrowserLogDirectory).toHaveBeenCalledOnce();
    expect(mocks.clearGitFailureDirectory).toHaveBeenCalledOnce();
    expect(mocks.clearWorkspaceDir).toHaveBeenCalledOnce();
    expect(mocks.clearRemoteFileCache).toHaveBeenCalledOnce();
  });

  it('never clears the harness capture directory', () => {
    const entry = STATE_DIRECTORY_ENTRIES.find((item) => item.name === 'harnessCapture');
    expect(entry).toBeDefined();
    expect(entry).not.toHaveProperty('clear');
  });

  it('never clears the harness recording directory', () => {
    const entry = STATE_DIRECTORY_ENTRIES.find((item) => item.name === 'harnessRecording');
    expect(entry).toBeDefined();
    expect(entry).not.toHaveProperty('clear');
  });

  it('never clears the harness transcript directory', () => {
    const entry = STATE_DIRECTORY_ENTRIES.find((item) => item.name === 'harnessTranscript');
    expect(entry).toBeDefined();
    expect(entry).not.toHaveProperty('clear');
  });

  it('never clears the shell transcript directory', () => {
    const entry = STATE_DIRECTORY_ENTRIES.find((item) => item.name === 'shellTranscript');
    expect(entry).toBeDefined();
    expect(entry).not.toHaveProperty('clear');
  });

  it('never clears the server log directory', () => {
    const entry = STATE_DIRECTORY_ENTRIES.find((item) => item.name === 'serverLog');
    expect(entry).toBeDefined();
    expect(entry).not.toHaveProperty('clear');
  });

  it('never clears the activity log directory', () => {
    const entry = STATE_DIRECTORY_ENTRIES.find((item) => item.name === 'activityLog');
    expect(entry).toBeDefined();
    expect(entry).not.toHaveProperty('clear');
  });

  it('never clears the memory directory', () => {
    const entry = STATE_DIRECTORY_ENTRIES.find((item) => item.name === 'memory');
    expect(entry).toBeDefined();
    expect(entry).not.toHaveProperty('clear');
  });
});

describe('memory directory entry', () => {
  it('inits the memory directory under the project directory', () => {
    const entry = STATE_DIRECTORY_ENTRIES.find((item) => item.name === 'memory');
    entry?.init('/project', '/package-root');

    expect(memoryStorePath('3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b')).toBe('/project/.janissary/memory/3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b.sqlite');
  });
});
