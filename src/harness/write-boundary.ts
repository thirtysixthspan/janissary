// One automated prompt writer at a time per PTY, with human keystrokes held out of the middle of
// a paste-and-submit. A harness receives Janissary's prompt as a burst write followed by a
// separately delayed Enter; typing that arrives between the two would be spliced into the prompt.
// The boundary keys that span by PTY id and a generation, so a PTY that closes or is replaced
// before the held input replays drops it instead of delivering it to whatever now owns the id.

// Where the boundary writes replayed human input: the PTY's own raw input path.
export type BoundaryWrite = (ptyId: string, data: string) => void;

// The right to write for one acquired span. Releasing it replays held human input and lets the
// next automated writer start; releasing twice is a no-op.
export type WriteLease = Readonly<{
  ptyId: string;
  generation: number;
  release: () => void;
}>;

type WaitingRun = {
  generation: number;
  run: () => void;
  dropped: (() => void) | undefined;
};

type BoundaryEntry = {
  generation: number;
  holder: WriteLease | undefined;
  held: string[];
  waiting: WaitingRun[];
};

export class WriteBoundary {
  private readonly entries = new Map<string, BoundaryEntry>();

  constructor(private readonly write: BoundaryWrite) {}

  // Take the write slot for a PTY. The callback runs now when it is free, or once the current
  // holder releases, so two automated writes never interleave. A waiting write dropped because its
  // PTY closed or was replaced reports through `dropped` instead of starting, and so does a waiting
  // write whose start throws, since it runs on the releasing holder's stack rather than its own.
  acquire(ptyId: string, start: (lease: WriteLease) => void, dropped?: () => void): void {
    const entry = this.entryFor(ptyId);
    const run = (): void => {
      const lease = this.leaseFor(entry, ptyId);
      entry.holder = lease;
      try {
        start(lease);
      } catch (error) {
        this.releaseAfterFailedStart(lease);
        throw error;
      }
    };
    if (entry.holder === undefined) run();
    else entry.waiting.push({ generation: entry.generation, run, dropped });
  }

  // Hold human input that arrives while an automated write owns the PTY. Returns false when no
  // write is running, or when the only one running is a stale lease for a PTY that has since closed
  // or been replaced, so the caller writes it straight through to whatever now owns the id.
  hold(ptyId: string, data: string): boolean {
    const entry = this.entries.get(ptyId);
    if (entry?.holder === undefined || entry.holder.generation !== entry.generation) return false;
    entry.held.push(data);
    return true;
  }

  hasWriter(ptyId: string): boolean {
    const entry = this.entries.get(ptyId);
    if (entry === undefined) return false;
    if (entry.holder !== undefined && entry.holder.generation === entry.generation) return true;
    return entry.waiting.some((waiting) => waiting.generation === entry.generation);
  }

  // Whether the lease still owns the same live generation of its PTY. A closed or replaced PTY is
  // invalidated, so its holder stops counting even before the holder releases.
  owns(lease: WriteLease): boolean {
    const entry = this.entries.get(lease.ptyId);
    return entry?.holder === lease && entry.generation === lease.generation;
  }

  // A PTY close or replacement: drop held input and make the running lease stale, so its delayed
  // Enter is not written to whatever now owns the id. Idempotent.
  invalidate(ptyId: string): void {
    const entry = this.entries.get(ptyId);
    if (entry === undefined) return;
    entry.generation += 1;
    entry.held.length = 0;
  }

  private release(lease: WriteLease): void {
    const entry = this.entries.get(lease.ptyId);
    if (entry === undefined || entry.holder !== lease) return;
    entry.holder = undefined;
    try {
      if (entry.generation === lease.generation) this.replay(entry, lease.ptyId);
      else entry.held.length = 0;
    } finally {
      const next = this.nextWaiting(entry);
      if (next !== undefined) this.startWaiting(next);
      else if (entry.held.length === 0) this.entries.delete(lease.ptyId);
    }
  }

  // Release a lease whose start callback threw. The queue and held input must not be stranded by
  // that failure, but a replay failure while releasing is secondary to the one already propagating.
  private releaseAfterFailedStart(lease: WriteLease): void {
    try {
      this.release(lease);
    } catch {
      // The start failure is the error the caller sees; this one has already advanced the queue.
    }
  }

  private nextWaiting(entry: BoundaryEntry): WaitingRun | undefined {
    for (;;) {
      const next = entry.waiting.shift();
      if (next === undefined) return undefined;
      if (next.generation === entry.generation) return next;
      next.dropped?.();
    }
  }

  // Start a waiting write. Its failure has no caller to reach, so it is reported as a drop.
  private startWaiting(next: WaitingRun): void {
    try {
      next.run();
    } catch {
      next.dropped?.();
    }
  }

  // Write the held keystrokes in arrival order. Synchronous, so nothing arrives between them.
  private replay(entry: BoundaryEntry, ptyId: string): void {
    const held = [...entry.held];
    entry.held.length = 0;
    for (const data of held) this.write(ptyId, data);
  }

  private leaseFor(entry: BoundaryEntry, ptyId: string): WriteLease {
    const lease: WriteLease = {
      ptyId,
      generation: entry.generation,
      release: () => { this.release(lease); },
    };
    return lease;
  }

  private entryFor(ptyId: string): BoundaryEntry {
    let entry = this.entries.get(ptyId);
    if (entry === undefined) {
      entry = { generation: 0, holder: undefined, held: [], waiting: [] };
      this.entries.set(ptyId, entry);
    }
    return entry;
  }
}
