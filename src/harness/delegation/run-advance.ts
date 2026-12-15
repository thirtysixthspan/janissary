import type { NormalizedLaunch, RoleSnapshot } from './admission.js';
import { createDelivery, firstPrompt } from './delivery.js';
import { formatRoleExhaustion, type RoleWalkEntry, type RoleWalkReport } from './role-walk.js';
import type { RoleSignal } from './role-walk-classify.js';
import type { RunRecord } from './run-record.js';
import { settleRun } from './run-settlement.js';

export const USAGE_LIMIT_REASON = 'Usage limit reached.';

const COMMIT_KINDS: ReadonlySet<RoleSignal['kind']> = new Set(['progress', 'clarification', 'working']);

// One attempt's reporter to its record's walker. It forwards endings, limit signals, and commit
// signals to the walker and copies the walker's serving entry onto the record after each report.
// Its committed gate is local wiring state only: set when it forwards a commit signal, and also
// answered from the walker's serving entry, which covers commits reported straight to the walker.
export class RoleAttemptReporter {
  readonly attemptIndex: number;
  private committedGate = false;
  private limitHandler: (() => void) | undefined;

  constructor(private readonly record: RunRecord) {
    this.attemptIndex = Math.max(0, (record.roleWalk?.attempts.length ?? 1) - 1);
  }

  committed(): boolean {
    return this.committedGate || this.record.roleWalk?.servedBy !== undefined;
  }

  report(signal: RoleSignal): RoleWalkReport {
    const walk = this.record.roleWalk;
    if (walk === undefined) return { outcome: 'ignore' };
    if (COMMIT_KINDS.has(signal.kind)) this.committedGate = true;
    const report = walk.report(signal);
    if (walk.servedBy !== undefined) this.record.servedBy = walk.servedBy;
    return report;
  }

  reportCommit(kind: 'progress' | 'clarification' | 'working'): RoleWalkReport {
    return this.report({ kind });
  }

  reportLimit(): void {
    const report = this.report({ kind: 'usage-limit', error: USAGE_LIMIT_REASON });
    if (report.outcome !== 'ignore') this.limitHandler?.();
  }

  bindLimit(handler: () => void): void {
    this.limitHandler = handler;
  }
}

export function createRoleAttemptReporter(record: RunRecord): RoleAttemptReporter {
  return new RoleAttemptReporter(record);
}

export type RoleAdvanceInfo = Readonly<{ firstPromptShifted: boolean }>;

export type RoleAdvanceHandler = (info: RoleAdvanceInfo) => void;

export type RoleStartRun = (
  record: RunRecord,
  launch: NormalizedLaunch,
  retireChild: () => void,
  snapshot?: RoleSnapshot,
  reporter?: RoleAttemptReporter,
  advance?: RoleAdvanceHandler,
) => void;

export function createRoleAdvanceHandler(
  record: RunRecord,
  startRun: RoleStartRun,
  retireChild: () => void,
  now: () => string,
): RoleAdvanceHandler {
  const advance: RoleAdvanceHandler = (info) => {
    advanceRoleRun(record, info, startRun, retireChild, advance, now);
  };
  return advance;
}

// The first attempt's reporter and advance handler, created together by the run service at publish
// for a role record and absent for an explicit one.
export function roleAttemptWiring(
  record: RunRecord,
  startRun: RoleStartRun,
  retireChild: () => void,
  now: () => string,
): Readonly<{ reporter?: RoleAttemptReporter; advance?: RoleAdvanceHandler }> {
  if (record.roleWalk === undefined) return {};
  return {
    reporter: createRoleAttemptReporter(record),
    advance: createRoleAdvanceHandler(record, startRun, retireChild, now),
  };
}

// The advance boundary's queue rebuild: a fresh first prompt ahead of every follow-up queued
// meanwhile, dropping the still-queued original first prompt when this attempt never shifted it
// for typing. A record with no retained launch has no queue to rebuild.
export function requeueRoleFirstPrompt(record: RunRecord, firstPromptShifted: boolean): void {
  const retained = record.retainedLaunch;
  if (retained === undefined) return;
  const followUps = [...(record.delivery?.prompts ?? [])];
  if (!firstPromptShifted
    && followUps[0] === firstPrompt(record.runId, retained.command, retained.context)) {
    followUps.shift();
  }
  record.delivery = createDelivery(record.runId, retained.command, retained.context);
  record.delivery.prompts.push(...followUps);
}

// The next entry's explicit launch from the retained launch: the entry's harness, model, and
// effort over the retained command, context, and memory ID. The receipt-level fields — timeout,
// request ID, and the events opt-out — are applied once at receipt and never per entry, so
// they are deliberately absent here.
export function roleEntryLaunch(retained: NormalizedLaunch, entry: RoleWalkEntry): NormalizedLaunch {
  return {
    harness: entry.harness,
    model: entry.model,
    ...(entry.effort !== undefined && { effort: entry.effort }),
    command: retained.command,
    ...(retained.context !== undefined && { context: retained.context }),
    ...(retained.memoryId !== undefined && { memoryId: retained.memoryId }),
  };
}

// The walk's advance sequencing, run only after the failed attempt's tab close has settled: a
// record cancelled or timed out in the release gap starts nothing, an exhausted walk settles with
// the multi-line account, and otherwise the next entry starts under the same run ID with a fresh
// first prompt ahead of every follow-up queued meanwhile. The deadline armed at receipt is never
// touched here.
function advanceRoleRun(
  record: RunRecord,
  info: RoleAdvanceInfo,
  startRun: RoleStartRun,
  retireChild: () => void,
  advance: RoleAdvanceHandler,
  now: () => string,
): void {
  if (record.terminalStatus !== undefined || record.abortController.signal.aborted) return;
  const walk = record.roleWalk;
  const retained = record.retainedLaunch;
  if (walk === undefined || retained === undefined) return;
  const entry = walk.currentEntry();
  if (entry === undefined) {
    settleRun(record, {
      status: 'failed',
      reason: formatRoleExhaustion(walk.role, walk.attempts),
      now: now(),
    });
    return;
  }
  requeueRoleFirstPrompt(record, info.firstPromptShifted);
  const launch = roleEntryLaunch(retained, entry);
  startRun(record, launch, retireChild, undefined, createRoleAttemptReporter(record), advance);
}
