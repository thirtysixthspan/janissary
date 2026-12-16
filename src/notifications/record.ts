import { existsSync, lstatSync, readFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { GuardedLogWriter } from '../state/guarded-log-writer.js';
import { isRecord } from '../value-guards.js';
import type { RecordedNotification } from './queue.js';

// The durable trail of every notification the user was given, one JSON object per line, appended as
// each one is recorded and **never read back by the application**. The queue (see `queue.ts`) is
// run-scoped precisely because this file is not: the record outlives the process, the queue does
// not, and nothing rehydrates one from the other. It lives under `.janissary/logs/`, alongside the
// other files that outlive a run. Modelled on `ActivityLogger`, which writes newline-delimited
// JSON the same way.

let recordPath = '';

// The writer stops appending after the first failure. Reporting a recording failure as a
// notification would itself require recording.
let writer: GuardedLogWriter | undefined;

export function initNotificationRecord(projectDir?: string): void {
  recordPath = '';
  writer = undefined;
  if (!projectDir) return;
  const stateDir = path.join(projectDir, '.janissary');
  const logDir = path.join(stateDir, 'logs');
  const nextWriter = new GuardedLogWriter([stateDir, logDir]);
  try {
    nextWriter.prepare();
  } catch {
    return;
  }
  writer = nextWriter;
  recordPath = path.join(logDir, 'notifications.json');
  migrateLegacyRecord(stateDir, recordPath);
}

// Before the record moved into `logs/`, the trail lived at the state root — the path the notification
// config now owns. Move a recognizable legacy record aside on the first launch after the move so its
// lines survive. A file that is not a record (the new config, a link, a FIFO) is left untouched.
function migrateLegacyRecord(stateDir: string, destination: string): void {
  const legacy = path.join(stateDir, 'notifications.json');
  try {
    if (existsSync(destination)) return;
    const stat = lstatSync(legacy);
    if (!stat.isFile() || stat.isSymbolicLink()) return;
    const firstLine = readFileSync(legacy, 'utf8').split('\n', 1)[0];
    if (!firstLine) return;
    const entry: unknown = JSON.parse(firstLine);
    if (!isRecord(entry) || typeof entry.detectedAt !== 'string' || typeof entry.event !== 'string') return;
    renameSync(legacy, destination);
  } catch {
    // Best effort: a legacy record that cannot be moved is simply left where it is.
  }
}

export function notificationRecordPath(): string {
  return recordPath;
}

// One line per notification: the full ISO detection time (a file spanning runs needs an
// unambiguous date, which the feed's `8:32pm` is not), the event type (what makes the file
// greppable by kind, even though no surface shows it), the originating tab, the message body, and
// the link targets when the event carries them. The dot color is deliberately absent — it is a
// rendering detail of a session this file outlives.
export function appendNotificationRecord(notification: RecordedNotification): void {
  writer?.append(recordPath, () => JSON.stringify({
    detectedAt: notification.detectedAt.toISOString(),
    event: notification.event,
    tab: notification.tabLabel,
    message: notification.message,
    ...(notification.openFile && { openFile: notification.openFile }),
    ...(notification.openTab && { openTab: notification.openTab }),
  }) + '\n');
}

// Empty the record without removing it, for `notifications clear`. A truncation that fails is
// swallowed on the same terms as a failed append.
export function clearNotificationRecord(): void {
  writer?.truncate(recordPath);
}
