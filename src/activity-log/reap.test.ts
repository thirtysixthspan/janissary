import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ActivityLogger, reapActivityLogs } from './logger.js';
import { messageBus } from '../bus.js';

const { reapFilesOlderThan } = vi.hoisted(() => ({
  reapFilesOlderThan: vi.fn(),
}));

vi.mock('../state/reaper.js', () => ({ reapFilesOlderThan }));

let loggers: ActivityLogger[] = [];
let projectDir: string | undefined;

afterEach(() => {
  for (const logger of loggers) logger.unsubscribe();
  loggers = [];
  messageBus.clear();
  vi.clearAllMocks();
  if (projectDir) rmSync(projectDir, { recursive: true, force: true });
  projectDir = undefined;
});

function setDirectory(): string {
  projectDir = mkdtempSync(path.join(tmpdir(), 'activity-reap-'));
  const activityDir = path.join(projectDir, '.janissary', 'logs', 'activity');
  mkdirSync(activityDir, { recursive: true });
  loggers.push(new ActivityLogger(projectDir));
  return activityDir;
}

describe('reapActivityLogs', () => {
  it('reaps .json files older than the retention window', async () => {
    const activityDir = setDirectory();
    const launchedAt = Date.UTC(2026, 6, 10, 18, 30, 5, 123);
    await reapActivityLogs(launchedAt, 7);
    expect(reapFilesOlderThan).toHaveBeenCalledOnce();
    expect(reapFilesOlderThan).toHaveBeenCalledWith(
      activityDir,
      '.json',
      launchedAt - 7 * 86_400_000,
    );
  });

  it('uses launch as the cutoff when retention is zero', async () => {
    const activityDir = setDirectory();
    const launchedAt = Date.UTC(2026, 6, 10, 18, 30, 5, 123);
    await reapActivityLogs(launchedAt, 0);
    expect(reapFilesOlderThan).toHaveBeenCalledWith(activityDir, '.json', launchedAt);
  });

  it('skips a linked activity directory', async () => {
    const activityDir = setDirectory();
    const sibling = path.join(path.dirname(activityDir), 'fixture');
    rmSync(activityDir, { recursive: true });
    mkdirSync(sibling);
    symlinkSync(sibling, activityDir, 'dir');

    await reapActivityLogs(Date.now(), 0);

    expect(reapFilesOlderThan).not.toHaveBeenCalled();
  });

  it('reaps nothing before a directory has been chosen', async () => {
    vi.resetModules();
    const fresh = await import('./logger.js');
    await expect(fresh.reapActivityLogs(Date.now(), 7)).resolves.toBeUndefined();
    expect(reapFilesOlderThan).not.toHaveBeenCalled();
  });
});
