import { reapHarnessCaptures } from './harness/capture/file.js';
import { settleInBackground } from './background.js';
import { reapHarnessRecordings } from './harness/recording-file.js';
import { reapHarnessTranscripts } from './harness/transcript-file.js';
import { reapShellTranscripts } from './shell/transcript/transcript-file.js';
import { initActivityLogDirectory, reapActivityLogs } from './activity-log/logger.js';
import { reapServerLogs } from './server-log/directory.js';
import { reapMemoryStores } from './memory/directory.js';
import { STATE_DIRECTORY_ENTRIES, type StateDirectoryEntry, type StateDirectoryOptions } from './state/dirs.js';

type Sweep = {
  name: (typeof STATE_DIRECTORY_ENTRIES)[number]['name'];
  reap: (launchedAt: number, days: number) => Promise<void>;
  // Stands in for the registry entry's init when that init does more than name the directory.
  init?: (projectDir: string) => void;
};

// Each sweep beside the registry key of the directory it reaps, so a sweep cannot exist without
// the initializer its directory needs. The activity log's registry init also subscribes the logger
// to transcript events, which a process that only reaps must not do.
const SWEEPS: readonly Sweep[] = [
  { name: 'harnessCapture', reap: reapHarnessCaptures },
  { name: 'harnessRecording', reap: reapHarnessRecordings },
  { name: 'harnessTranscript', reap: reapHarnessTranscripts },
  { name: 'shellTranscript', reap: reapShellTranscripts },
  { name: 'activityLog', reap: reapActivityLogs, init: initActivityLogDirectory },
  { name: 'serverLog', reap: reapServerLogs },
  { name: 'memory', reap: reapMemoryStores },
];

// Initializes the directories the sweeps reap, and no other. Never clears one: these are kept for
// the `logRetentionInDays` window.
export function initSweptDirectories(options: StateDirectoryOptions): void {
  const swept = new Map<string, Sweep>(SWEEPS.map((sweep) => [sweep.name, sweep]));
  const entries: readonly StateDirectoryEntry[] = STATE_DIRECTORY_ENTRIES;
  for (const entry of entries) {
    const sweep = swept.get(entry.name);
    if (!sweep) continue;
    if (sweep.init) sweep.init(options.projectDir);
    else entry.init(options.projectDir, options.packageRoot);
  }
}

export function startLaunchSweeps(launchedAt: number, days: number): void {
  // Retention cleanup is best effort and does not delay startup.
  for (const { reap } of SWEEPS) settleInBackground(reap(launchedAt, days), () => {});
}
