import { messageBus } from '../bus.js';
import { WriteBoundary } from '../harness/write-boundary.js';
import type { Entry } from './serve-processes-types.js';
import type { PendingSpawns } from './serve-pending-spawns.js';

// The far-side process table's client write path: input and resize frames routed to the process
// that owns the id, with automated prompt writes serialized through a boundary and human typing
// held out of their paste-and-submit span. A process that ends drops whatever was held for it.
export class ProcessWrites {
  readonly boundary: WriteBoundary;

  constructor(private readonly entries: Map<string, Entry>, private readonly pending: PendingSpawns) {
    this.boundary = new WriteBoundary((id, data) => { this.write(id, data); });
  }

  // Raw write: the automated writer's own paste, Enter, and replay, a pending spawn's held frames,
  // and detection keystrokes all reach the process directly.
  write(id: string, data: string): void | false {
    if (this.pending.input(id, data)) return;
    const entry = this.entries.get(id);
    if (entry === undefined) return false;
    return entry.writer(data);
  }

  // Client keystrokes: held while an automated write owns the process, so they replay after its
  // submit instead of landing inside the paste; written straight through otherwise.
  input(id: string, data: string): void {
    messageBus.emit('pty', { type: 'human-input', id, data });
    if (!this.boundary.hold(id, data)) this.write(id, data);
  }

  resize(id: string, cols: number, rows: number): void {
    if (this.pending.resize(id, cols, rows)) return;
    this.entries.get(id)?.resizer?.(cols, rows);
    messageBus.emit('pty', { type: 'resize', id, cols, rows });
  }

  invalidate(id: string): void { this.boundary.invalidate(id); }
}
