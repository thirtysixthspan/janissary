import type { HarnessPty } from '../input.js';
import { CallerWrites } from './caller-writes.js';
import { DELIVERY_RETRY_MS, type DeliveryTerminal } from './delivery.js';
import type { HarnessRunEvent, RunEventEntry, RunRecord } from './run-record.js';
import { projectRunEvent, type HarnessEventView } from './tool.js';

// One structured prompt per event: a header naming the run and the event, then the same status
// snapshot the tool projects, as JSON the caller can read field by field.
export function eventPrompt(view: HarnessEventView): string {
  return `Delegated run ${view.runId} event ${view.event}:\n${JSON.stringify(view)}`;
}

// Append the event for a record state, or replace the one undelivered progress entry so a burst of
// progress reports leaves only the latest. The rendered prompt is kept, not the record fields it
// came from, so later transitions never rewrite an earlier event.
export function recordRunEvent(record: RunRecord, event: HarnessRunEvent): boolean {
  if (record.eventsOff === true) return false;
  const entry: RunEventEntry = { event, prompt: eventPrompt(projectRunEvent(record, event)) };
  const queue = record.events;
  const wasEmpty = queue.entries.length === 0;
  if (event === 'progress' && queue.progressIndex !== undefined) {
    queue.entries[queue.progressIndex] = entry;
  } else {
    queue.entries.push(entry);
    if (event === 'progress') queue.progressIndex = queue.entries.length - 1;
  }
  record.eventLoop?.kick();
  return wasEmpty && queue.entries.length > 0;
}

export type EventDeliveryDeps = Readonly<{
  pty: HarnessPty;
  terminal: () => DeliveryTerminal | undefined;
  // Reports a caller terminal that can never accept a write again, so the drain stops instead of
  // retrying for the life of the tab.
  gone?: () => boolean;
  // The caller terminal's shared write queue. A direct construction without one keeps a private
  // registry, so its own writes are still serialized.
  writes?: CallerWrites;
}>;

// One per-run drain into the original caller's terminal. It hands the head event to the caller
// terminal's shared write queue only once that queue can start it, which serializes it with every
// other run's events and with caller-routed questions, and it retires the replaceable progress
// slot only as the entry leaves.
export class EventDelivery {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly writes: CallerWrites;
  private readonly ownsWrites: boolean;

  constructor(
    private readonly record: RunRecord,
    private readonly deps: EventDeliveryDeps,
  ) {
    this.writes = deps.writes ?? new CallerWrites();
    this.ownsWrites = deps.writes === undefined;
  }

  start(): void {
    if (this.record.eventsOff === true) return;
    if (this.record.eventLoop !== undefined) return;
    this.record.eventLoop = { kick: () => { this.kick(); }, stop: () => { this.stop(); } };
    this.kick();
  }

  private kick(): void {
    if (this.deps.gone?.() === true) {
      this.abandon();
      return;
    }
    if (this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.tick();
    }, DELIVERY_RETRY_MS);
  }

  private stop(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    if (this.ownsWrites) this.writes.dispose();
  }

  // A caller terminal that is gone for good can never read the queued events, so drop them and
  // stop the loop rather than retrying for the life of the tab.
  private abandon(): void {
    this.record.events.entries.length = 0;
    delete this.record.events.progressIndex;
    this.stop();
  }

  private tick(): void {
    if (this.deps.gone?.() === true) {
      this.abandon();
      return;
    }
    const queue = this.record.events;
    const writes = this.writes.for(this.record.caller, {
      pty: this.deps.pty,
      terminal: this.deps.terminal,
      ...(this.deps.gone !== undefined && { gone: this.deps.gone }),
    });
    if (writes.canAccept()) {
      const entry = queue.entries.shift();
      if (entry !== undefined) {
        if (queue.progressIndex !== undefined) {
          if (queue.progressIndex === 0) delete queue.progressIndex;
          else queue.progressIndex -= 1;
        }
        writes.enqueue(entry.prompt);
      }
    }
    if (queue.entries.length > 0) this.kick();
  }
}
