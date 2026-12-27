import type { NormalizedLaunch, RoleSnapshot } from '../admission.js';
import { roleAttemptWiring, type RoleStartRun } from './advance.js';
import type { RunRecord } from './record.js';
import type { RunRegistry } from './registry.js';

export function queueRunStart(
  start: RoleStartRun | undefined,
  record: RunRecord,
  launch: NormalizedLaunch,
  snapshot: RoleSnapshot | undefined,
  runs: RunRegistry,
  now: () => string,
): void {
  if (start === undefined) return;
  const retireChild = (): void => { runs.closeChildTab(record.runId); };
  const { reporter, advance } = roleAttemptWiring(record, start, retireChild, now);
  queueMicrotask(() => {
    start(record, launch, retireChild, snapshot, reporter, advance);
  });
}
