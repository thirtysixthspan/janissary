import { deferred } from '../../deferred.js';
import type { RunRecord } from './run-record.js';
import { projectRunResult, type RunResultView } from './run-status.js';

export const MAX_RESULT_WAIT_MS = 30_000;

export function isResultWaitMs(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_RESULT_WAIT_MS;
}

// A result wait belongs to one request, not to the run: it races the record's settlement against
// its own timer and abort signal, and whichever wins first releases the timer and the listener.
// It only reads the record, so an expired or aborted wait returns the current projection and
// leaves the run and its deadline intact.
export function waitForRunResult(
  record: RunRecord,
  waitMs = 0,
  signal?: AbortSignal,
): Promise<RunResultView> {
  if (waitMs <= 0 || record.terminalStatus !== undefined || signal?.aborted === true) {
    return Promise.resolve(projectRunResult(record));
  }
  const waiter = deferred<RunResultView>();
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    signal?.removeEventListener('abort', finish);
    record.settlementWaiters.delete(finish);
    waiter.resolve(projectRunResult(record));
  };
  record.settlementWaiters.add(finish);
  const timer = setTimeout(finish, waitMs);
  signal?.addEventListener('abort', finish, { once: true });
  return waiter.promise;
}
