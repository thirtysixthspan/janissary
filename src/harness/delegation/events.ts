import { typeIntoHarness, type HarnessPty } from '../input.js';
import {
  canDeliver,
  composerEmpty,
  DELIVERY_RETRY_MS,
  writeSettled,
  type DeliveryTerminal,
} from './delivery.js';
import type {
  DeliveryGateDecision,
  HarnessRunEvent,
  RunEventEntry,
  RunRecord,
} from './run-record.js';
import { projectRunEvent, type HarnessEventView } from './tool.js';

// One structured prompt per event: a header naming the run and the event, then the same status
// snapshot the tool projects, as JSON the caller can read field by field.
export function eventPrompt(view: HarnessEventView): string {
  return `Delegated run ${view.runId} event ${view.event}:\n${JSON.stringify(view)}`;
}

// Append the event for a record state, or replace the one undelivered progress entry so a burst of
// progress reports leaves only the latest. The rendered prompt is kept, not the record fields it
// came from, so later transitions never rewrite an earlier event.
export function recordRunEvent(record: RunRecord, event: HarnessRunEvent): RunEventEntry {
  const entry: RunEventEntry = { event, prompt: eventPrompt(projectRunEvent(record, event)) };
  const queue = record.events;
  if (event === 'progress' && queue.progressIndex !== undefined) {
    queue.entries[queue.progressIndex] = entry;
  } else {
    queue.entries.push(entry);
    if (event === 'progress') queue.progressIndex = queue.entries.length - 1;
  }
  record.eventLoop?.kick();
  return entry;
}

// The caller's terminal is the event target, so the gate reads the same four facts as the child's
// prompt gate: it is live, the harness is ready, no question panel is waiting, and the composer is
// empty. A caller-routed question is not a panel, so it never blocks its own event stream.
export function eventGate(terminal: DeliveryTerminal | undefined): DeliveryGateDecision {
  return {
    live: terminal !== undefined,
    ready: terminal !== undefined && !terminal.busy,
    blocked: terminal?.needsInput === true,
    composerEmpty: terminal !== undefined && composerEmpty(terminal.capture),
  };
}

export type EventDeliveryDeps = Readonly<{
  pty: HarnessPty;
  terminal: () => DeliveryTerminal | undefined;
  now?: () => number;
}>;

// One per-run drain into the original caller's terminal. It takes one event only when the gate
// opens, writes it through the shared input path, and waits for a settled post-write capture
// before the next, so events never overtake each other and a busy caller is never interrupted.
export class EventDelivery {
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly record: RunRecord,
    private readonly deps: EventDeliveryDeps,
  ) {}

  start(): void {
    if (this.record.eventLoop !== undefined) return;
    this.record.eventLoop = { kick: () => { this.kick(); }, stop: () => { this.stop(); } };
    this.kick();
  }

  private kick(): void {
    if (this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.tick();
    }, DELIVERY_RETRY_MS);
  }

  private stop(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private tick(): void {
    const queue = this.record.events;
    const terminal = this.deps.terminal();
    queue.gate = eventGate(terminal);
    if (queue.inFlight !== undefined && writeSettled(terminal?.capture, queue.writtenAt)) {
      queue.inFlight = undefined;
      delete queue.writtenAt;
      // A delivered terminal event is the end of the stream; nothing may follow it.
      if (this.record.terminalStatus !== undefined && queue.entries.length === 0) {
        this.stop();
        return;
      }
    }
    if (
      queue.inFlight === undefined
      && queue.entries.length > 0
      && terminal !== undefined
      && canDeliver(queue.gate)
    ) {
      this.write(terminal);
    }
    if (queue.inFlight !== undefined || queue.entries.length > 0) this.kick();
  }

  private write(terminal: DeliveryTerminal): void {
    const queue = this.record.events;
    const entry = queue.entries.shift();
    if (entry === undefined) return;
    if (queue.progressIndex !== undefined) {
      if (queue.progressIndex === 0) delete queue.progressIndex;
      else queue.progressIndex -= 1;
    }
    queue.inFlight = entry;
    queue.writtenAt = (this.deps.now ?? Date.now)();
    typeIntoHarness(this.deps.pty, terminal.ptyId, terminal.harnessName, entry.prompt);
  }
}
