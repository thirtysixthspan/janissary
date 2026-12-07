import type { RunRecord } from './run-record.js';
import { transitionRun } from './run-settlement.js';

// The status half of usage-limit continuation. Detecting the limit and scheduling the resume
// belong to the continuation subplan; these two transitions keep the record honest while a resume
// is pending, so delivery stays blocked and the status projects the resume instant.
export function pauseForUsageLimit(record: RunRecord, resumeAt: string, now: string): boolean {
  return transitionRun(record, { status: 'waiting_for_usage_limit', resumeAt, now });
}

export function resumeFromUsageLimit(record: RunRecord, now: string): boolean {
  if (record.status !== 'waiting_for_usage_limit' && record.resumeAt === undefined) return false;
  return transitionRun(record, { status: 'running', now });
}
