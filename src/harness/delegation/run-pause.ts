import type { RunContinuation, RunRecord } from './run-record.js';
import { transitionRun } from './run-settlement.js';

// The status half of usage-limit continuation. Detecting the limit and scheduling the resume
// belong to continuation.ts; these two transitions keep the record honest while a resume
// is pending, so delivery stays blocked and the status projects the resume instant. A pause may
// name no instant: a native wait, or a reset the app does not trust, still blocks the run.
export function pauseForUsageLimit(
  record: RunRecord,
  resumeAt: string | undefined,
  now: string,
  continuation?: RunContinuation,
  beforeNotify?: () => void,
): boolean {
  if (record.terminalStatus !== undefined) return false;
  if (record.status === 'waiting_for_usage_limit'
    && record.resumeAt === resumeAt
    && record.continuation?.kind === continuation?.kind
    && record.continuation?.resumeAt === continuation?.resumeAt) return false;
  if (continuation === undefined) delete record.continuation;
  else record.continuation = continuation;
  return transitionRun(record, {
    status: 'waiting_for_usage_limit',
    now,
    ...(resumeAt !== undefined && { resumeAt }),
  }, beforeNotify);
}

export function resumeFromUsageLimit(record: RunRecord, now: string): boolean {
  if (record.status !== 'waiting_for_usage_limit' && record.resumeAt === undefined) return false;
  return transitionRun(record, { status: 'running', now });
}
