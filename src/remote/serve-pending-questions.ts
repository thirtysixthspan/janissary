// The far-side harness processes that are waiting on an answer, by process id, with the number of
// question calls in flight. A question call marks its process for the whole call and releases it
// when the call ends; a process that finishes is cleared too, so the delivery gate never writes
// into a harness holding a question open.
export class PendingQuestions {
  private readonly counts = new Map<string, number>();

  mark(id: string): void { this.counts.set(id, (this.counts.get(id) ?? 0) + 1); }

  release(id: string): void {
    const count = this.counts.get(id);
    if (count === undefined) return;
    if (count <= 1) this.counts.delete(id);
    else this.counts.set(id, count - 1);
  }

  clear(id: string): void { this.counts.delete(id); }

  has(id: string): boolean { return (this.counts.get(id) ?? 0) > 0; }
}
