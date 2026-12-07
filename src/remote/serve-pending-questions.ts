// The far-side harness processes that are waiting on an answer, by process id. A question call
// marks its process for the whole call and clears it when the call ends; a process that finishes
// is cleared too, so the delivery gate never writes into a harness holding a question open.
export class PendingQuestions {
  private readonly ids = new Set<string>();

  mark(id: string): void { this.ids.add(id); }

  clear(id: string): void { this.ids.delete(id); }

  has(id: string): boolean { return this.ids.has(id); }
}
