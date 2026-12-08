import { typeIntoHarness, type HarnessPty } from '../input.js';
import {
  canDeliver,
  DELIVERY_RETRY_MS,
  eventGate,
  writeSettled,
  type DeliveryTerminal,
} from './delivery.js';
import type { RunCaller } from './run-record.js';

// One caller terminal as its write queue reads it: the PTY the prompt goes to, the harness name
// that decides paste framing, and the live, ready, blocked, and composer facts of the gate.
export type CallerWriteDeps = Readonly<{
  pty: HarnessPty;
  terminal: () => DeliveryTerminal | undefined;
  // Reports a caller terminal that can never accept a write again, so the queue stops retrying.
  gone?: () => boolean;
  now?: () => number;
}>;

// One serialized write queue per caller terminal. Every prompt written into a caller's terminal
// goes through it, so events from concurrent runs and caller-routed questions cannot append to one
// composer before the harness echoes either: one paste-and-submit is in flight at a time, and the
// next prompt waits for a settled capture taken after that submit showing an empty composer.
export class CallerWriteQueue {
  private readonly pending: string[] = [];
  private inFlight: string | undefined;
  private writtenAt: number | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private paused = false;

  constructor(private readonly deps: CallerWriteDeps) {}

  enqueue(prompt: string): void {
    this.pending.push(prompt);
    if (this.timer === undefined && !this.paused) this.tick();
  }

  // Hold every write while the remote caller's link is down. Queued prompts and the one in flight
  // are kept, so reconnecting drains them in order instead of losing them with the window.
  pause(): void {
    this.paused = true;
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.tick();
  }

  // Whether a prompt handed over now would start writing without waiting: nothing ahead of it, no
  // write in flight, no paused link, and the caller terminal gate open. The event drain keeps a
  // replaceable progress entry in its own queue until this passes, so a busy or paused caller
  // cannot turn one progress slot into several prompts.
  canAccept(): boolean {
    const terminal = this.deps.terminal();
    return !this.paused
      && this.inFlight === undefined
      && this.pending.length === 0
      && terminal !== undefined
      && canDeliver(eventGate(terminal));
  }

  // Drop every queued and in-flight write and stop retrying. The caller session is ending, so no
  // later prompt may reach a terminal that no longer belongs to it.
  stop(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.pending.length = 0;
    this.inFlight = undefined;
    this.writtenAt = undefined;
  }

  private tick(): void {
    if (this.paused) return;
    if (this.deps.gone?.() === true) {
      this.stop();
      return;
    }
    const terminal = this.deps.terminal();
    if (this.inFlight !== undefined && writeSettled(terminal?.capture, this.writtenAt)) {
      this.inFlight = undefined;
      this.writtenAt = undefined;
    }
    if (
      this.inFlight === undefined
      && this.pending.length > 0
      && terminal !== undefined
      && canDeliver(eventGate(terminal))
    ) {
      const prompt = this.pending.shift();
      if (prompt !== undefined) {
        this.inFlight = prompt;
        try {
          typeIntoHarness(this.deps.pty, terminal.ptyId, terminal.harnessName, prompt, () => {
            if (this.inFlight === prompt) this.writtenAt = (this.deps.now ?? Date.now)();
          }, () => {
            if (this.inFlight !== prompt) return;
            this.inFlight = undefined;
            this.writtenAt = undefined;
          });
        } catch {
          this.inFlight = undefined;
          this.writtenAt = undefined;
        }
      }
    }
    if (this.timer === undefined && (this.inFlight !== undefined || this.pending.length > 0)) {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.tick();
      }, DELIVERY_RETRY_MS);
    }
  }
}

// The queues beside the run service: one per caller incarnation, so every run of one caller and
// every caller-routed question it receives share a queue, while a later tab that reuses the label
// starts with none.
export class CallerWrites {
  private readonly queues = new Map<string, CallerWriteQueue>();
  private paused = false;

  for(caller: RunCaller, deps: CallerWriteDeps): CallerWriteQueue {
    const existing = this.queues.get(caller.incarnation);
    if (existing !== undefined) return existing;
    const queue = new CallerWriteQueue(deps);
    if (this.paused) queue.pause();
    this.queues.set(caller.incarnation, queue);
    return queue;
  }

  discard(caller: RunCaller): void {
    this.queues.get(caller.incarnation)?.stop();
    this.queues.delete(caller.incarnation);
  }

  pause(): void {
    this.paused = true;
    for (const queue of this.queues.values()) queue.pause();
  }

  resume(): void {
    this.paused = false;
    for (const queue of this.queues.values()) queue.resume();
  }

  dispose(): void {
    for (const queue of this.queues.values()) queue.stop();
    this.queues.clear();
  }
}
