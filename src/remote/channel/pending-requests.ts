// The bookkeeping every request the channel sends and waits on shares: a promise per request id,
// the metadata its family needs to shape a settlement, an optional deadline, and settlement exactly
// once — by its reply, by a refusal, by the deadline, or by the channel going away. Kept as one
// tested primitive so a new request family gets all four by using it rather than by remembering to
// write each one again.

import { deferred } from '../../deferred.js';

export type Settlement<T> = { value: T } | { reason: Error };

type Entry<T, M> = {
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
  meta: M;
  deadlineMs?: number;
  onTimeout?: (id: string, meta: M) => void;
  timer?: ReturnType<typeof setTimeout>;
};

export class PendingRequests<T, M = unknown> {
  private entries = new Map<string, Entry<T, M>>();

  // Register a request under `id`, carrying `meta` beside its settlement, and answer the promise
  // its settlement resolves. A deadline's timer is unref'd, so a request still waiting never holds
  // the process open on its own.
  open(id: string, meta: M, options: { deadlineMs?: number; onTimeout?: (id: string, meta: M) => void } = {}): Promise<T> {
    const { promise, resolve, reject } = deferred<T>();
    const entry: Entry<T, M> = { resolve, reject, meta, deadlineMs: options.deadlineMs, onTimeout: options.onTimeout };
    this.arm(id, entry);
    this.entries.set(id, entry);
    return promise;
  }

  // The metadata `open` stored for a waiting request, still the same object — a family that tracks
  // progress on its metadata (a staged result, say) mutates what this returns. Undefined once the
  // request has settled.
  meta(id: string): M | undefined {
    return this.entries.get(id)?.meta;
  }

  // Restart a waiting request's deadline from now, for an inactivity window a reply or an accepted
  // chunk renews. False when the request is gone or never had a deadline.
  rearm(id: string): boolean {
    const entry = this.entries.get(id);
    if (entry === undefined || entry.deadlineMs === undefined) return false;
    clearTimeout(entry.timer);
    this.arm(id, entry);
    return true;
  }

  // Every waiting request's id and metadata, copied so a family can settle selected requests
  // (the ones for one process, say) without disturbing the iteration.
  snapshot(): Array<[string, M]> {
    return Array.from(this.entries, ([id, entry]): [string, M] => [id, entry.meta]);
  }

  // Resolve one request. False when it was already settled or never opened, so a late reply is a
  // no-op rather than a second answer.
  settle(id: string, value: T): boolean {
    const entry = this.take(id);
    entry?.resolve(value);
    return entry !== undefined;
  }

  // Reject one request, with the same once-only rule as `settle`.
  fail(id: string, reason: Error): boolean {
    const entry = this.take(id);
    entry?.reject(reason);
    return entry !== undefined;
  }

  // Settle every request still waiting — the channel closed or detached — each with its own
  // outcome, shaped from the metadata it carried.
  settleAll(outcome: (id: string, meta: M) => Settlement<T>): void {
    for (const [id, entry] of this.entries) {
      const settlement = outcome(id, entry.meta);
      if ('reason' in settlement) this.fail(id, settlement.reason);
      else this.settle(id, settlement.value);
    }
  }

  private arm(id: string, entry: Entry<T, M>): void {
    if (entry.deadlineMs === undefined) return;
    entry.timer = setTimeout(() => entry.onTimeout?.(id, entry.meta), entry.deadlineMs);
    entry.timer.unref?.();
  }

  private take(id: string): Entry<T, M> | undefined {
    const entry = this.entries.get(id);
    if (!entry) return undefined;
    clearTimeout(entry.timer);
    this.entries.delete(id);
    return entry;
  }
}
