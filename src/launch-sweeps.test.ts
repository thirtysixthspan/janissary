import { afterEach, describe, expect, it, vi } from 'vitest';
import { initSweptDirectories, startLaunchSweeps } from './launch-sweeps.js';
import { STATE_DIRECTORY_ENTRIES, type StateDirectoryEntry } from './state/dirs.js';
import type * as ActivityLogModule from './activity-log/logger.js';

const sweeps = vi.hoisted(() => ({
  reapHarnessCaptures: vi.fn(() => Promise.resolve()),
  reapHarnessRecordings: vi.fn(() => Promise.resolve()),
  reapHarnessTranscripts: vi.fn(() => Promise.resolve()),
  reapShellTranscripts: vi.fn(() => Promise.resolve()),
  reapServerLogs: vi.fn(() => Promise.resolve()),
  reapMemoryStores: vi.fn(() => Promise.resolve()),
}));

vi.mock('./harness/capture/file.js', () => ({ reapHarnessCaptures: sweeps.reapHarnessCaptures }));
vi.mock('./harness/recording-file.js', () => ({ reapHarnessRecordings: sweeps.reapHarnessRecordings }));
vi.mock('./harness/transcript-file.js', () => ({ reapHarnessTranscripts: sweeps.reapHarnessTranscripts }));
vi.mock('./shell/transcript/transcript-file.js', () => ({ reapShellTranscripts: sweeps.reapShellTranscripts }));
vi.mock('./server-log/directory.js', () => ({ reapServerLogs: sweeps.reapServerLogs }));
vi.mock('./memory/directory.js', () => ({ reapMemoryStores: sweeps.reapMemoryStores }));

const activityLog = vi.hoisted(() => ({ initActivityLogDirectory: vi.fn() }));
vi.mock('./activity-log/logger.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ActivityLogModule>()),
  initActivityLogDirectory: activityLog.initActivityLogDirectory,
}));

const LAUNCHED_AT =Date.UTC(2026, 6, 10, 18, 30, 5, 123);
const allSweeps = Object.values(sweeps);

function settle(): Promise<void> {
  return new Promise((resolve) => { setImmediate(resolve); });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('startLaunchSweeps', () => {
  it('starts every sweep once with the launch time and retention days', () => {
    startLaunchSweeps(LAUNCHED_AT, 7);
    for (const sweep of allSweeps) {
      expect(sweep).toHaveBeenCalledOnce();
      expect(sweep).toHaveBeenCalledWith(LAUNCHED_AT, 7);
    }
  });

  it('returns without waiting for a sweep to finish', () => {
    for (const sweep of allSweeps) sweep.mockReturnValueOnce(new Promise<void>(() => {}));
    expect(startLaunchSweeps(LAUNCHED_AT, 7)).toBeUndefined();
    for (const sweep of allSweeps) expect(sweep).toHaveBeenCalledOnce();
  });

  it('swallows a sweep that rejects without stopping the others', async () => {
    sweeps.reapHarnessCaptures.mockReturnValueOnce(Promise.reject(new Error('sweep failed')));
    startLaunchSweeps(LAUNCHED_AT, 0);
    await settle();
    for (const sweep of allSweeps) expect(sweep).toHaveBeenCalledWith(LAUNCHED_AT, 0);
  });

  it('swallows a rejecting server log sweep without stopping the others', async () => {
    sweeps.reapServerLogs.mockReturnValueOnce(Promise.reject(new Error('sweep failed')));
    startLaunchSweeps(LAUNCHED_AT, 7);
    await settle();
    for (const sweep of allSweeps) expect(sweep).toHaveBeenCalledWith(LAUNCHED_AT, 7);
  });
});

const SWEPT_NAMES = ['harnessCapture', 'harnessRecording', 'harnessTranscript', 'shellTranscript', 'serverLog', 'activityLog', 'memory'];
const OPTIONS = { projectDir: '/project', packageRoot: '/package-root' };
const entries: readonly StateDirectoryEntry[] = STATE_DIRECTORY_ENTRIES;

describe('initSweptDirectories', () => {
  it('initializes the six swept entries other than the activity log with the project directory and package root', () => {
    const spies = entries.map((entry) => ({ name: entry.name, init: vi.spyOn(entry, 'init').mockImplementation(() => {}) }));
    initSweptDirectories(OPTIONS);
    const called = spies.filter((spy) => spy.init.mock.calls.length > 0);
    expect(called).toHaveLength(SWEPT_NAMES.length - 1);
    expect(called.map((spy) => spy.name)).toEqual(expect.arrayContaining(SWEPT_NAMES.filter((name) => name !== 'activityLog')));
    for (const spy of called) expect(spy.init).toHaveBeenCalledExactlyOnceWith('/project', '/package-root');
  });

  it('initializes only the activity log directory, never the registry entry that starts the logger', () => {
    const spies = entries.map((entry) => ({ name: entry.name, init: vi.spyOn(entry, 'init').mockImplementation(() => {}) }));
    initSweptDirectories(OPTIONS);
    expect(activityLog.initActivityLogDirectory).toHaveBeenCalledExactlyOnceWith('/project');
    expect(spies.find((spy) => spy.name === 'activityLog')?.init).not.toHaveBeenCalled();
  });

  it('never calls an entry clear', () => {
    for (const entry of entries) vi.spyOn(entry, 'init').mockImplementation(() => {});
    const clears = entries.flatMap((entry) => (entry.clear ? [vi.spyOn(entry, 'clear').mockImplementation(() => {})] : []));
    expect(clears.length).toBeGreaterThan(0);
    initSweptDirectories(OPTIONS);
    for (const clear of clears) expect(clear).not.toHaveBeenCalled();
  });
});
