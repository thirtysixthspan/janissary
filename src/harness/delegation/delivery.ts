import { typeIntoHarness, type HarnessPty } from '../input.js';
import type { ScreenCapture } from '../screen.js';
import { CODEX_SIGN_IN_REQUIRED, isCodexSignInScreen } from './codex-login.js';
import type { RunDelivery, RunRecord } from './run-record.js';

export const DELIVERY_RETRY_MS = 250;

// Readiness is proven by echo, not by reading a harness's chrome: write a short printable token,
// and treat the child as ready once its composer renders that token back on screen. Every terminal
// UI echoes accepted input, so this survives version changes that move or restyle the composer.
// Once proven, the token is cleared with backspaces (harmless on an empty line) and the prompt is
// written. A terminal with no capture has nothing to read, so it is delivered to as before.
export const READINESS_PROBE = 'jns-ready';
export const READINESS_PROBE_RETRY_MS = 1000;
const PROBE_CLEAR = '\u{7F}'.repeat(256);

export type DeliveryTerminal = Readonly<{
  ptyId: string;
  harnessName: string;
  busy: boolean;
  needsInput: boolean;
  capture?: ScreenCapture;
}>;

export type DeliveryDeps = Readonly<{
  pty: HarnessPty;
  terminal: () => DeliveryTerminal | undefined;
  startup?: Readonly<{
    screen: (ptyId: string) => string | undefined;
    fail: (reason: string) => void;
  }>;
  // Role-walk wiring only: the first prompt was shifted for typing, and a busy terminal was
  // observed on a tick after that shift. Neither changes delivery for explicit records.
  onFirstPromptShifted?: () => void;
  onWorking?: () => void;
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

function deliveryBlocked(record: RunRecord): boolean {
  return record.pendingClarification !== undefined
    || record.resumeAt !== undefined
    || record.status === 'waiting_for_input'
    || record.status === 'waiting_for_usage_limit';
}

export function canDeliver(
  terminal: DeliveryTerminal | undefined,
): terminal is DeliveryTerminal & { busy: false; needsInput: false } {
  return terminal !== undefined && !terminal.busy && !terminal.needsInput;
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

// One per-terminal drain loop. The next prompt waits for the current paste and Enter to finish.
export class Delivery {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private firstPromptPending = true;
  private inputReady = false;
  private probedAt = 0;
  private workingReported = false;

  constructor(
    private readonly record: RunRecord,
    private readonly deps: DeliveryDeps,
  ) {}

  // Prove the child is ready for input before the first write. The probe is retried until the
  // composer echoes it; a harness that flushes input during startup simply loses one probe and
  // gets the next, which is exactly the version-independent behavior a chrome check cannot give.
  private probeForInput(terminal: DeliveryTerminal): boolean {
    const capture = terminal.capture;
    if (capture === undefined) return true;
    if (capture.text.includes(READINESS_PROBE)) {
      this.deps.pty.input(terminal.ptyId, PROBE_CLEAR);
      this.inputReady = true;
      return true;
    }
    const now = Date.now();
    if (now - this.probedAt >= READINESS_PROBE_RETRY_MS) {
      this.probedAt = now;
      this.deps.pty.input(terminal.ptyId, READINESS_PROBE);
    }
    return false;
  }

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

  // A busy terminal on a tick after the first prompt was shifted is the working-child commit
  // signal; it is reported once, on the first such tick.
  private reportWorking(terminal: DeliveryTerminal | undefined): void {
    if (this.firstPromptPending || !terminal?.busy || this.workingReported) return;
    this.workingReported = true;
    this.deps.onWorking?.();
  }

  private failIfSignInRequired(terminal: DeliveryTerminal | undefined): boolean {
    const startup = this.deps.startup;
    if (!this.firstPromptPending || terminal?.harnessName !== 'codex' || startup === undefined) return false;
    if (!isCodexSignInScreen(startup.screen(terminal.ptyId))) return false;
    startup.fail(CODEX_SIGN_IN_REQUIRED);
    return true;
  }

  private tick(): void {
    const delivery = this.record.delivery;
    if (this.record.terminalStatus !== undefined || delivery === undefined || delivery.prompts.length === 0) {
      this.stop();
      return;
    }
    const terminal = this.deps.terminal();
    if (this.failIfSignInRequired(terminal)) return;
    this.reportWorking(terminal);
    if (!delivery.inFlight && canDeliver(terminal) && !deliveryBlocked(this.record)) {
      this.typeShiftedPrompt(delivery, terminal);
    }
    if (delivery.prompts.length > 0) this.kick();
  }

  private typeShiftedPrompt(delivery: RunDelivery, terminal: DeliveryTerminal): void {
    if (!this.inputReady && !this.probeForInput(terminal)) {
      this.kick();
      return;
    }
    const prompt = delivery.prompts.shift();
    if (prompt === undefined) return;
    const wasFirstPrompt = this.firstPromptPending;
    this.firstPromptPending = false;
    if (wasFirstPrompt) this.deps.onFirstPromptShifted?.();
    delivery.inFlight = true;
    try {
      typeIntoHarness(this.deps.pty, terminal.ptyId, terminal.harnessName, prompt, () => {
        delivery.inFlight = false;
      });
    } catch {
      delivery.inFlight = false;
    }
  }
}
