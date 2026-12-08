import { ENTER_DELAY_MS, typeIntoHarness, type HarnessPty } from '../input.js';
import type { ScreenCapture } from '../screen.js';
import { openCodeComposerEmpty } from './opencode-composer.js';
import type { DeliveryGateDecision, RunDelivery, RunRecord } from './run-record.js';

export const DELIVERY_RETRY_MS = 250;

// One terminal as the gate reads it: the PTY the write goes to, the harness name that decides paste
// framing, the busy tracker's readiness, the question panel's wait, and the latest rendered capture
// for the composer.
export type DeliveryTerminal = Readonly<{
  ptyId: string;
  harnessName: string;
  busy: boolean;
  needsInput: boolean;
  capture: ScreenCapture | undefined;
}>;

export type DeliveryDeps = Readonly<{
  pty: HarnessPty;
  terminal: () => DeliveryTerminal | undefined;
  now?: () => number;
}>;

// The child is never told its run ID any other way, and progress and complete both address the run
// by that ID, so the first prompt names it.
export function runNote(runId: string): string {
  return `Janissary delegated run ID: ${runId}. Report progress with the janissary harness tool's `
    + `progress action and hand in your final answer with its complete action, passing runId "${runId}".`;
}

// The first prompt carries the task, then its context, then the run note, in that order, exactly
// once. A blank or omitted context contributes nothing.
export function firstPrompt(runId: string, command: string, context?: string): string {
  const task = context === undefined || context.trim() === '' ? command : `${command}\n\n${context}`;
  return `${task}\n\n${runNote(runId)}`;
}

export function createDelivery(runId: string, command: string, context?: string): RunDelivery {
  return { prompts: [firstPrompt(runId, command, context)], inFlight: false };
}

// A run is blocked while a question is open on the child's tab, or a caller question or a
// usage-limit resume is pending. The statuses are checked too, so a record that reports blocked
// stays blocked even before a resume instant exists.
export function deliveryBlocked(record: RunRecord, terminal: DeliveryTerminal | undefined): boolean {
  return terminal?.needsInput === true
    || record.pendingClarification !== undefined
    || record.resumeAt !== undefined
    || record.status === 'waiting_for_input'
    || record.status === 'waiting_for_usage_limit';
}

// The input marker a harness paints on its composer line: claude's `❯`, codex's `›` or `>` inside
// its box border, and the `>` of opencode releases older than its `┃`-bordered box. Reading the
// last such line reads the live composer rather than any earlier quoted output.
const INPUT_MARKER = /^[\s│▌|]*[>❯›](.*)$/;

// Whether the latest capture shows an empty composer. No capture, or no composer line at all,
// counts as not empty: a delegated write must never land on top of text it cannot see.
export function composerEmpty(capture: ScreenCapture | undefined, harnessName: string): boolean {
  if (capture === undefined) return false;
  const lines = capture.text.split('\n');
  const box = harnessName === 'opencode' ? openCodeComposerEmpty(lines) : undefined;
  if (box !== undefined) return box;
  for (let index = lines.length - 1; index >= 0; index--) {
    const match = INPUT_MARKER.exec(lines[index] ?? '');
    if (match !== null) return (match[1] ?? '').replace(/[\s│|]+$/, '').trim() === '';
  }
  return false;
}

export function deliveryGate(record: RunRecord, terminal: DeliveryTerminal | undefined): DeliveryGateDecision {
  return {
    live: terminal !== undefined,
    ready: terminal !== undefined && !terminal.busy,
    blocked: deliveryBlocked(record, terminal),
    composerEmpty: terminal !== undefined && composerEmpty(terminal.capture, terminal.harnessName),
  };
}

// The caller terminal's gate: the same live, ready, and composer check as the child's, but the
// only pending input that blocks it is a question panel on the caller's own tab. A caller-routed
// question is written into that terminal rather than registered as a panel, so it never blocks
// itself, and one caller terminal's gate governs every run that writes into it.
export function eventGate(terminal: DeliveryTerminal | undefined): DeliveryGateDecision {
  return {
    live: terminal !== undefined,
    ready: terminal !== undefined && !terminal.busy,
    blocked: terminal?.needsInput === true,
    composerEmpty: terminal !== undefined && composerEmpty(terminal.capture, terminal.harnessName),
  };
}

export function canDeliver(gate: DeliveryGateDecision): boolean {
  return gate.live && gate.ready && !gate.blocked && gate.composerEmpty;
}

// A write landed only when a settled capture taken after the submit shows the composer empty
// again. The text and the Enter are written separately, so a capture taken before the submit can
// still hold the pre-write composer, and an unsettled capture can be a frame from before the echo.
// Neither may clear an in-flight write.
export function writeSettled(terminal: DeliveryTerminal | undefined, writtenAt: number | undefined): boolean {
  return terminal?.capture !== undefined
    && writtenAt !== undefined
    && terminal.capture.capturedAt >= writtenAt + ENTER_DELAY_MS
    && terminal.capture.settled === true
    && composerEmpty(terminal.capture, terminal.harnessName);
}

// Append a follow-up behind everything already queued and wake the drain. Only a settled run
// refuses: a follow-up is accepted during provisioning, active work, a question, or a pause.
export function enqueuePrompt(record: RunRecord, prompt: string): boolean {
  if (record.terminalStatus !== undefined) return false;
  record.delivery ??= { prompts: [], inFlight: false };
  record.delivery.prompts.push(prompt);
  record.deliveryLoop?.kick();
  return true;
}

// One per-terminal drain loop. It takes the head only when the gate opens, writes it through the
// shared input path, and waits for a capture taken after the write to show an empty composer before
// taking the next.
export class Delivery {
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly record: RunRecord,
    private readonly deps: DeliveryDeps,
  ) {}

  start(): void {
    if (this.record.deliveryLoop !== undefined || this.record.terminalStatus !== undefined) return;
    this.record.deliveryLoop = { kick: () => { this.kick(); }, stop: () => { this.stop(); } };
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
    const delivery = this.record.delivery;
    if (this.record.terminalStatus !== undefined || delivery === undefined) {
      this.stop();
      return;
    }
    const terminal = this.deps.terminal();
    delivery.gate = deliveryGate(this.record, terminal);
    if (delivery.inFlight && this.writeLanded(terminal, delivery)) {
      delivery.inFlight = false;
      delete delivery.writtenAt;
    }
    if (!delivery.inFlight && delivery.prompts.length > 0 && terminal !== undefined && canDeliver(delivery.gate)) {
      const prompt = delivery.prompts.shift();
      if (prompt !== undefined) {
        delivery.inFlight = true;
        try {
          typeIntoHarness(this.deps.pty, terminal.ptyId, terminal.harnessName, prompt, () => {
            delivery.writtenAt = (this.deps.now ?? Date.now)();
          }, () => {
            delivery.inFlight = false;
            delete delivery.writtenAt;
          });
        } catch {
          delivery.inFlight = false;
          delete delivery.writtenAt;
        }
      }
    }
    if (delivery.inFlight || delivery.prompts.length > 0) this.kick();
  }

  private writeLanded(terminal: DeliveryTerminal | undefined, delivery: RunDelivery): boolean {
    return writeSettled(terminal, delivery.writtenAt);
  }
}
