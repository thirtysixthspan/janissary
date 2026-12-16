import path from 'node:path';
import type { ActivityLogRecord } from './types.js';
import { getDateStr, getTimeStr } from '../datetime.js';
import type { Subscription } from '../bus.js';
import { messageBus } from '../bus.js';
import { getConfig } from '../config.js';
import { errorText } from '../error-text.js';
import { GuardedLogWriter } from '../state/guarded-log-writer.js';
import { reapFilesOlderThan } from '../state/reaper.js';

let logDir = '';
let writer: GuardedLogWriter | undefined;

const DAY_MS = 86_400_000;

// Points the activity log at a project's directory without subscribing to transcript events, so a
// process that only reaps old logs can name the directory and record nothing.
export function initActivityLogDirectory(projectDir: string): void {
  const stateDir = path.join(projectDir, '.janissary');
  const logsDir = path.join(stateDir, 'logs');
  logDir = path.join(logsDir, 'activity');
  writer = new GuardedLogWriter([stateDir, logsDir, logDir], (error) => {
    process.stderr.write(`activity log: write failed, not logging for the rest of this run: ${errorText(error)}\n`);
  });
}

export class ActivityLogger {
  static get logDir(): string {
    return logDir;
  }

  static append(entry: ActivityLogRecord): void {
    if (!writer || !getConfig().logEnabled) return;
    writer.append(path.join(logDir, `${getDateStr()}.json`), () => JSON.stringify(entry) + '\n');
  }

  private sub: Subscription;

  constructor(projectDir?: string) {
    if (projectDir) initActivityLogDirectory(projectDir);
    this.sub = messageBus.on('transcript', 'entry:appended', (event) => {
      if (event.type !== 'entry:appended') return;
      const { tabLabel, entry } = event;
      const ts = getTimeStr();
      if (entry.input) ActivityLogger.append({ timestamp: ts, agent: tabLabel, text: entry.input });
      if (entry.output) ActivityLogger.append({ timestamp: ts, agent: tabLabel, text: entry.output });
    });
  }

  unsubscribe(): void {
    this.sub.unsubscribe();
  }
}

export async function reapActivityLogs(launchedAt: number, days: number): Promise<void> {
  if (!writer?.hasSafeDirectories()) return;
  await reapFilesOlderThan(logDir, '.json', launchedAt - days * DAY_MS);
}
