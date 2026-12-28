import { currentBranchSync, defaultBranch, isPrimaryBranch } from '../git/status.js';

// The launch directory's detected default branch is refreshed at startup and on fallback opens.
type LaunchDirBranch = { launchDir: string; defaultBranch?: string };

let cached: LaunchDirBranch | undefined;

// Concurrent opens share one default-branch lookup per launch directory.
const inFlight = new Map<string, Promise<void>>();

// The per-case reset for `launch-dir-branch.test.ts`, which is its only caller. It clears the
// in-flight map as well as the record: a reset that left a refresh registered would hand the next
// case a promise resolving into the record it had just cleared.
export function resetLaunchDirBranch(): void {
  cached = undefined;
  inFlight.clear();
}

export function refreshLaunchDirBranch(launchDir: string): Promise<void> {
  const existing = inFlight.get(launchDir);
  if (existing) return existing;
  const running = resolveLaunchDirBranch(launchDir);
  inFlight.set(launchDir, running);
  return running;
}

async function resolveLaunchDirBranch(launchDir: string): Promise<void> {
  try {
    cached = { launchDir, defaultBranch: await defaultBranch(launchDir) };
  } finally {
    inFlight.delete(launchDir);
  }
}

// Check HEAD for this open even if the default-branch refresh is still in flight.
export function isLaunchDirOnPrimaryBranch(launchDir: string): boolean | undefined {
  const known = cached?.launchDir === launchDir ? cached : undefined;
  return known ? isPrimaryBranch(currentBranchSync(launchDir), known.defaultBranch) : undefined;
}
