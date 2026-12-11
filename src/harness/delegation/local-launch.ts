import { messageBus, type Subscription } from '../../bus.js';
import { errorText } from '../../error-text.js';
import type { CommandInvocationContext } from '../../commands/types.js';
import type { Managers } from '../../managers.js';
import { tabIncarnation } from '../../tab/runtime.js';
import type { HarnessLaunch } from '../command-parse.js';
import type { HarnessLaunchOutcome } from '../spawn-options.js';
import type { CallerWrites } from './caller-writes.js';
import type { Delivery } from './delivery.js';
import { startContinuation, startDelivery, startEventDelivery } from './local-delivery.js';
import type { RunRecord } from './run-record.js';
import { attachRunChild, attachRunChildLabel, settleRun, transitionRun } from './run-settlement.js';
import { openCodeSessionFor, selectOpenCodeSession, type OpenCodeSession } from './opencode-session.js';
import { runOpenCodeApi } from './opencode-api.js';

export const CHILD_TAB_CLOSED_REASON = 'Child tab closed.';
export const CHILD_EXITED_REASON = 'Child harness exited.';

// What the local launch needs from the admitted request. The first prompt is delivered by
// local-delivery.ts.
export type LocalLaunchOptions = Readonly<{
  harness: string;
  label?: string;
  // The caller's memory store id. It reaches the child only through the MCP launch environment,
  // and an omitted one is minted on this host by the launch decision.
  memoryId?: string;
  // The validated model and effort. Claude and Codex translate them into their own launch flags;
  // OpenCode takes the model on the command line and the effort as a session variant.
  model?: string;
  effort?: string;
  // The private OpenCode session for the child, resolved by tab label. The production default
  // finds it through the terminal attached to the tab; tests supply a fake.
  openCodeSession?: (label: string, sessionId?: string) => OpenCodeSession | undefined;
}>;

// The delegated child's fixed launch environment: a fresh networked workspace with the E2E
// browser, MCP, memory, Auto-approve, and Auto-resume on. Stated explicitly so a future default
// change cannot silently reduce a delegated child.
function delegatedLaunch(options: LocalLaunchOptions): HarnessLaunch {
  return {
    name: options.harness,
    workspace: true,
    offline: false,
    autoApprove: true,
    autoResume: true,
    browser: true,
    mcp: true,
    memory: true,
    ...(options.label !== undefined && { label: options.label }),
    ...(options.memoryId !== undefined && { memoryId: options.memoryId }),
    ...(options.model !== undefined && { model: options.model }),
    ...(options.effort !== undefined && { effort: options.effort }),
  };
}

// The local launch path for a delegated child. It opens the ordinary background harness tab and
// maps the launch's outcome onto the run: the exact tab and PTY identities, a refusal, a
// provisioning failure, a person's close, or an exit.
export class LocalLaunch {
  constructor(
    private readonly managers: Managers,
    private readonly retireChild: () => void,
    private readonly callerWrites?: CallerWrites,
  ) {}

  start(record: RunRecord, options: LocalLaunchOptions): void {
    // Events go to the caller's own terminal, so their drain starts before the child exists and a
    // launch that fails early still reports its terminal event.
    startEventDelivery(record, this.managers, this.callerWrites);
    if (record.terminalStatus !== undefined) return;
    const outcome = new RunLaunchOutcome(this.managers, record, this.retireChild, options);
    try {
      const error = this.managers.harness.openDelegated(
        delegatedLaunch(options),
        this.invocation(record),
        { report: (event) => outcome.report(event) },
      );
      if (error !== undefined) {
        outcome.report({ type: 'provisioning-failed', label: options.label ?? options.harness, message: error, error: new Error(error) });
      }
    } catch (error) {
      outcome.report({ type: 'provisioning-failed', label: options.label ?? options.harness, message: errorText(error), error });
      outcome.abandon();
    }
  }

  private invocation(record: RunRecord): CommandInvocationContext {
    const cwd = this.managers.tab.cwdOf(record.caller.label) ?? process.cwd();
    return {
      runId: record.runId,
      invocationId: record.runId,
      caller: { label: record.caller.label, incarnation: record.caller.incarnation, cwd, context: [] },
      signal: record.abortController.signal,
    };
  }
}

// The run-owned latch over one background launch. It keeps the child identity current, settles the
// run from the first terminal edge, and ignores every later one. The cancellation handle it
// installs cancels a pending clone and closes the tab, so the ordinary cleanup walk releases the
// workspace and runtime.
class RunLaunchOutcome {
  private terminal = false;
  private label: string | undefined;
  private exit: Subscription | undefined;
  private delivery: Delivery | undefined;
  private continuation: (() => void) | undefined;

  constructor(
    private readonly managers: Managers,
    private readonly record: RunRecord,
    private readonly retireChild: () => void,
    private readonly options: LocalLaunchOptions,
  ) {}

  report(event: HarnessLaunchOutcome): void {
    switch (event.type) {
      case 'tab': { this.tab(event.label); return; }
      case 'started': { this.started(event.label, event.ptyId, event.sessionId); return; }
      case 'refused': { this.settle({ status: 'failed', reason: event.message }); return; }
      case 'provisioning-failed': { this.settle({ status: 'failed', reason: event.message }); return; }
      case 'closed': {
        this.settle({ status: 'cancelled', reason: CHILD_TAB_CLOSED_REASON });
        this.retire();
        return;
      }
      case 'exited': { this.exited(); return; }
    }
  }

  private tab(label: string): void {
    if (this.terminal || this.record.terminalStatus !== undefined) {
      this.closeTab(label);
      return;
    }
    attachRunChildLabel(this.record, label, this.now());
    this.label = label;
    this.record.stopChild = () => { this.stopTab(label); };
  }

  private started(label: string, ptyId: string, sessionId?: string): void {
    if (this.terminal || this.record.terminalStatus !== undefined) {
      this.closeTab(label);
      return;
    }
    attachRunChild(this.record, { label, processId: ptyId, ...this.childIncarnation(label) }, this.now());
    transitionRun(this.record, { status: 'running', now: this.now() });
    this.continuation = startContinuation(this.record, this.managers);
    this.exit = messageBus.on('pty', 'exit', (event) => {
      if (event.type === 'exit' && event.id === ptyId) this.exited();
    });
    // Delivery starts only after the OpenCode session selection has applied the model and variant,
    // so the first prompt can never reach the child before its requested effort does.
    void this.selectSession(label, sessionId)
      .then(() => { this.startDelivery(label); })
      .catch((error) => { this.failStartup(label, errorText(error)); });
  }

  private startDelivery(label: string): void {
    if (this.terminal || this.delivery !== undefined) return;
    this.delivery = startDelivery(this.record, this.managers, (reason) => { this.failStartup(label, reason); });
  }

  // The child's scoped bearer resolves to this same tab incarnation at ingress, so the record and
  // the child identity agree. The lazy assignment is the one the MCP ingress uses.
  private childIncarnation(label: string): { incarnation?: string } {
    const tab = this.managers.tab.byLabel(label);
    return tab === undefined ? {} : { incarnation: tabIncarnation(tab) };
  }

  // OpenCode has no effort flag, so its model variant is applied to the private session the child's
  // own standalone server owns, before any first prompt. The TUI creates that session shortly
  // after the PTY starts, so discovery waits for it, bounded by the run's deadline and abort
  // signal. A session that never appears, a missing capability, or a measured effort that
  // disagrees with the request settles the child as failed.
  private async selectSession(label: string, sessionId?: string): Promise<void> {
    const model = this.options.model;
    if (this.options.harness !== 'opencode' || model === undefined) return;
    const provider = this.options.openCodeSession;
    const session = provider === undefined
      ? await openCodeSessionFor({
        terminalIdFor: (childLabel) => this.managers.pty.terminalIdFor(childLabel),
        cwdOf: (childLabel) => this.managers.tab.cwdOf(childLabel),
      }, label, runOpenCodeApi, {
        signal: this.record.abortController.signal,
        settled: () => this.record.terminalStatus !== undefined,
        since: Date.parse(this.record.updatedAt),
        ...(sessionId !== undefined && { sessionId }),
      })
      : provider(label, sessionId);
    if (this.terminal || this.record.terminalStatus !== undefined) return;
    if (session === undefined) {
      this.failStartup(label, 'The OpenCode session for the child is unavailable.');
      return;
    }
    const outcome = await selectOpenCodeSession(session, model, this.options.effort);
    if (this.terminal || this.record.terminalStatus !== undefined) return;
    if ('refusal' in outcome) this.failStartup(label, outcome.refusal.reason ?? outcome.refusal.message);
  }

  private failStartup(label: string, reason: string): void {
    if (!this.settle({ status: 'failed', reason })) return;
    this.closeTab(label);
  }

  private exited(): void {
    this.settle({ status: 'failed', reason: CHILD_EXITED_REASON });
    this.closeTab(this.label);
  }

  // A launch that threw after its tab appeared has no ordinary failure treatment to show, so the
  // tab is torn down here instead of being left open with no error and no PTY.
  abandon(): void {
    this.stopTab(this.label);
  }

  private stopTab(label: string | undefined): void {
    if (label === undefined) return;
    try {
      this.managers.workspace.cancel(label);
    } finally {
      this.closeTab(label);
    }
  }

  private settle(settlement: Readonly<{ status: 'failed' | 'cancelled'; reason: string }>): boolean {
    // The continuation stops even when the run already settled through another path, so its
    // pending entry never outlives the terminal edge that closed this launch.
    this.continuation?.();
    this.continuation = undefined;
    if (this.terminal) return false;
    this.terminal = true;
    this.exit?.unsubscribe();
    this.exit = undefined;
    this.record.stopChild = undefined;
    return settleRun(this.record, { ...settlement, now: this.now() });
  }

  private closeTab(label: string | undefined): void {
    if (label === undefined) return;
    const index = this.managers.tab.findIndex(label);
    if (index !== -1) void this.managers.tab.closeTab(index);
    this.retire();
  }

  private retire(): void {
    this.retireChild();
    this.label = undefined;
  }

  private now(): string {
    return new Date().toISOString();
  }
}
