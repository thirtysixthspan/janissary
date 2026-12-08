import type { LaunchReceipt, NormalizedLaunch } from './admission.js';
import { refusal, type Refusal } from './refusals.js';
import type { RunCaller } from './run-record.js';

export type LaunchFingerprint = string;

export type RetryEntry = Readonly<{
  fingerprint: LaunchFingerprint;
  receipt: LaunchReceipt;
}>;

export type RetryLookup =
  | Readonly<{ entry: RetryEntry }>
  | Readonly<{ refusal: Refusal }>;

const RETRY_CONFLICT_REASON = 'The same requestId was used with different launch arguments.';

function compareKeys(left: readonly [string, unknown], right: readonly [string, unknown]): number {
  if (left[0] === right[0]) return 0;
  return left[0] < right[0] ? -1 : 1;
}

// One stable text for any normalized launch: object keys are sorted, absent values are already
// omitted by admission, and strings keep their exact content.
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .toSorted(compareKeys);
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function launchFingerprint(launch: NormalizedLaunch): LaunchFingerprint {
  return canonicalJson(launch);
}

// The per-caller-session retry index. Entries are keyed by the live tab incarnation plus the
// caller's request key, never by the tab label, so a reused label in a new incarnation starts
// empty and a later session can never reach an earlier run ID.
export class RunRetryIndex {
  private readonly sessions = new Map<string, Map<string, RetryEntry>>();

  lookup(caller: RunCaller, requestId: string, fingerprint: LaunchFingerprint): RetryLookup | undefined {
    const entry = this.sessions.get(caller.incarnation)?.get(requestId);
    if (entry === undefined) return undefined;
    if (entry.fingerprint !== fingerprint) {
      return { refusal: refusal('request_conflict', RETRY_CONFLICT_REASON) };
    }
    return { entry: { fingerprint: entry.fingerprint, receipt: { ...entry.receipt } } };
  }

  record(caller: RunCaller, requestId: string, fingerprint: LaunchFingerprint, receipt: LaunchReceipt): void {
    const entries = this.sessions.get(caller.incarnation) ?? new Map<string, RetryEntry>();
    entries.set(requestId, { fingerprint, receipt: { runId: receipt.runId, status: receipt.status } });
    this.sessions.set(caller.incarnation, entries);
  }

  discardCallerSession(caller: RunCaller): number {
    const entries = this.sessions.get(caller.incarnation);
    if (entries === undefined) return 0;
    this.sessions.delete(caller.incarnation);
    return entries.size;
  }
}
