import { messageBus } from '../../bus.js';
import { typeIntoHarness, type HarnessPty } from '../input.js';
import { canDeliver, DELIVERY_RETRY_MS, type DeliveryTerminal } from './delivery.js';
import type { RunCaller } from './run-record.js';

// One caller terminal as its write queue reads it: the PTY the prompt goes to, the harness name
// that decides paste framing, and whether the harness is busy or waiting on a question.
export type CallerWriteDeps = Readonly<{
  pty: HarnessPty;
  terminal: () => DeliveryTerminal | undefined;
  // Reports a caller terminal that can never accept a write again, so the queue stops retrying.
  gone?: () => boolean;
}>;

type CallerWrite = { prompt: string; onFailure: (() => void) | undefined };

// One serialized write queue per caller terminal. Every prompt written into a caller's terminal
// goes through it, so events from concurrent runs and caller-routed questions each get their own
// paste and Enter.
export class CallerWriteQueue {
  private readonly pending: CallerWrite[] = [];
  private inFlight: symbol | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private paused = false;

  constructor(private readonly deps: CallerWriteDeps, private readonly callerIncarnation: string) {}

  hasPendingWrites(): boolean {
    return this.pending.length > 0 || this.inFlight !== undefined;
  }

  enqueue(prompt: string, onFailure?: () => void): void {
    this.pending.push({ prompt, onFailure });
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
    return !this.paused
      && !this.hasPendingWrites()
      && canDeliver(this.deps.terminal());
  }

  // Drop every queued and in-flight write and stop retrying. The caller session is ending, so no
  // later prompt may reach a terminal that no longer belongs to it.
  stop(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.pending.length = 0;
    this.inFlight = undefined;
  }

  private tick(): void {
    if (this.paused) return;
    if (this.deps.gone?.() === true) {
      this.stop();
      return;
    }
    const terminal = this.deps.terminal();
    if (this.inFlight === undefined && canDeliver(terminal)) {
      const entry = this.pending.shift();
      if (entry !== undefined) {
        const write = Symbol();
        this.inFlight = write;
        const finish = (submitted: boolean): void => { this.finish(write, submitted, entry.onFailure); };
        try {
          typeIntoHarness(this.deps.pty, terminal.ptyId, terminal.harnessName,
            entry.prompt, finish, entry.onFailure !== undefined);
        } catch {
          finish(false);
        }
      }
    }
    if (this.timer === undefined && this.pending.length > 0) {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.tick();
      }, DELIVERY_RETRY_MS);
    }
  }

  private finish(write: symbol, submitted: boolean, onFailure: (() => void) | undefined): void {
    if (this.inFlight !== write) return;
    this.inFlight = undefined;
    if (!submitted) onFailure?.();
    messageBus.emit('delegation', {
      type: 'outstanding-changed',
      callerIncarnation: this.callerIncarnation,
      ...(submitted && { delivered: true }),
    });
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
    const queue = new CallerWriteQueue(deps, caller.incarnation);
    if (this.paused) queue.pause();
    this.queues.set(caller.incarnation, queue);
    return queue;
  }

  hasPendingWrites(incarnation: string): boolean {
    return this.queues.get(incarnation)?.hasPendingWrites() ?? false;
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
