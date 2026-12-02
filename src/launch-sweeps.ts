import { reapHarnessCaptures } from './harness/capture/file.js';
import { reapHarnessRecordings } from './harness/recording-file.js';
import { reapHarnessTranscripts } from './harness/transcript-file.js';
import { reapShellTranscripts } from './shell/transcript/transcript-file.js';
import { reapActivityLogs } from './activity-log/logger.js';
import { reapServerLogs } from './server-log/directory.js';
import { reapMemoryStores } from './memory/directory.js';
import { STATE_DIRECTORY_ENTRIES, type StateDirectoryEntry, type StateDirectoryOptions } from './state/dirs.js';

type Sweep = { name: (typeof STATE_DIRECTORY_ENTRIES)[number]['name']; reap: (launchedAt: number, days: number) => Promise<void> };

// Each sweep beside the registry key of the directory it reaps, so a sweep cannot exist without
// the initializer its directory needs.
const SWEEPS: readonly Sweep[] = [
  { name: 'harnessCapture', reap: reapHarnessCaptures },
  { name: 'harnessRecording', reap: reapHarnessRecordings },
  { name: 'harnessTranscript', reap: reapHarnessTranscripts },
  { name: 'shellTranscript', reap: reapShellTranscripts },
  { name: 'activityLog', reap: reapActivityLogs },
  { name: 'serverLog', reap: reapServerLogs },
  { name: 'memory', reap: reapMemoryStores },
];

// Initializes the directories the sweeps reap, and no other. Never clears one: these are kept for
// the `logRetentionInDays` window.
export function initSweptDirectories(options: StateDirectoryOptions): void {
  const swept = new Set<string>(SWEEPS.map((sweep) => sweep.name));
  const entries: readonly StateDirectoryEntry[] = STATE_DIRECTORY_ENTRIES;
  for (const entry of entries) {
    if (swept.has(entry.name)) entry.init(options.projectDir, options.packageRoot);
  }
}

export function startLaunchSweeps(launchedAt: number, days: number): void {
  for (const { reap } of SWEEPS) void reap(launchedAt, days).catch(() => {});
}
