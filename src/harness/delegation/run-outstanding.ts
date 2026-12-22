import type { CallerWrites } from './caller-writes.js';
import type { RunRegistry } from './run-registry.js';

export function isRunOutstanding(incarnation: string, runs: RunRegistry, writes: CallerWrites): boolean {
  if (writes.hasPendingWrites(incarnation)) return true;
  for (const record of runs.callerRecords(incarnation)) {
    if (record.events.entries.length > 0) return true;
    if (record.terminalStatus === undefined && record.pendingClarification === undefined) return true;
  }
  const childRun = runs.childRun(incarnation);
  return childRun !== undefined
    && childRun.terminalStatus === undefined
    && (childRun.status !== 'waiting_for_usage_limit' || childRun.continuation !== undefined);
}
