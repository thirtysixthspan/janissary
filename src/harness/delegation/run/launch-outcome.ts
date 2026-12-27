import { messageBus, type Subscription } from '../../../bus.js';
import { errorText } from '../../../error-text.js';
import type { Managers } from '../../../managers.js';
import { tabIncarnation } from '../../../tab/runtime.js';
import type { HarnessLaunchOutcome } from '../../spawn-options.js';
import type { Delivery } from '../delivery.js';
import { startContinuation, startDelivery } from '../local/delivery.js';
import type { RunRecord } from './record.js';
import { attachRunChild, attachRunChildLabel, settleRun, transitionRun } from './settlement.js';
import type { OpenCodeSession } from '../opencode-session.js';
import { selectOpenCodeSessionForRun } from './opencode-selection.js';
import { USAGE_LIMIT_REASON, type RoleAdvanceHandler, type RoleAttemptReporter } from './advance.js';
import type { RoleSignal } from '../role-walk-classify.js';

export const CHILD_TAB_CLOSED_REASON = 'Child tab closed.';
export const CHILD_EXITED_REASON = 'Child harness exited.';

// The fields of the launch options the outcome latch reads when it applies an OpenCode session
// selection. The full launch options stay with the local launch that builds the child command.
export type RunLaunchOutcomeOptions = Readonly<{
  harness: string;
  model?: string;
  effort?: string;
  openCodeSession?: (label: string, sessionId?: string) => OpenCodeSession | undefined;
}>;

// The run-owned latch over one background launch. It keeps the child identity current, settles the
// run from the first terminal edge, and ignores every later one. The cancellation handle it
// installs cancels a pending clone and closes the tab, so the ordinary cleanup walk releases the
// workspace and runtime.
export class RunLaunchOutcome {
  private terminal = false;
  private advancing = false;
  private firstPromptShifted = false;
  private label: string | undefined;
  private exit: Subscription | undefined;
  private delivery: Delivery | undefined;
  private continuation: (() => void) | undefined;

  constructor(
    private readonly managers: Managers,
    private readonly record: RunRecord,
    private readonly retireChild: () => void,
    private readonly options: RunLaunchOutcomeOptions,
    private readonly reporter?: RoleAttemptReporter,
    private readonly onAdvance?: RoleAdvanceHandler,
  ) {
    this.reporter?.bindLimit(() => { this.limitReached(); });
  }

  report(event: HarnessLaunchOutcome): void {
    switch (event.type) {
      case 'tab': { this.tab(event.label); return; }
      case 'started': { this.started(event.label, event.ptyId, event.sessionId); return; }
      case 'refused':
      case 'provisioning-failed': {
        this.reportEnding(
          { kind: 'startup-refusal', error: event.message },
          () => { this.settle({ status: 'failed', reason: event.message }); },
        );
        return;
      }
      case 'closed': {
        // A close this latch initiated to advance the walk already retired the child identity, so
        // its deferred report changes nothing; any other close is a person's and cancels as today.
        if (this.advancing) return;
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
    this.continuation = startContinuation(this.record, this.managers, this.reporter);
    this.exit = messageBus.on('pty', 'exit', (event) => {
      if (event.type === 'exit' && event.id === ptyId) this.exited();
    });
    // Delivery starts only after the OpenCode session selection has applied the model and variant,
    // so the first prompt can never reach the child before its requested effort does.
    void selectOpenCodeSessionForRun({
      managers: this.managers,
      record: this.record,
      options: this.options,
      label,
      ...(sessionId !== undefined && { sessionId }),
      settled: () => this.terminal || this.record.terminalStatus !== undefined,
      fail: (reason) => { this.failStartup(label, reason); },
    })
      .then(() => { this.startDelivery(label); })
      .catch((error) => { this.failStartup(label, errorText(error)); });
  }

  private startDelivery(label: string): void {
    if (this.terminal || this.delivery !== undefined) return;
    this.delivery = startDelivery(this.record, this.managers, (reason) => { this.failStartup(label, reason, 'sign-in'); }, {
      onFirstPromptShifted: () => { this.firstPromptShifted = true; },
      onWorking: () => { this.reporter?.reportCommit('working'); },
    });
  }

  // The child's scoped bearer resolves to this same tab incarnation at ingress, so the record and
  // the child identity agree. The lazy assignment is the one the MCP ingress uses.
  private childIncarnation(label: string): { incarnation?: string } {
    const tab = this.managers.tab.byLabel(label);
    return tab === undefined ? {} : { incarnation: tabIncarnation(tab) };
  }

  private settleAndClose(label: string | undefined, reason: string): void {
    if (!this.settle({ status: 'failed', reason })) return;
    this.closeTab(label);
  }

  private failStartup(label: string, reason: string, kind: RoleSignal['kind'] = 'startup-refusal'): void {
    this.reportEnding({ kind, error: reason }, () => { this.settleAndClose(label, reason); });
  }

  private exited(): void {
    if (this.advancing) return;
    this.reportEnding({ kind: 'exit', error: CHILD_EXITED_REASON }, () => {
      this.settle({ status: 'failed', reason: CHILD_EXITED_REASON });
      this.closeTab(this.label);
    });
  }

  // A limit reported through the reporter latched the eligible signal in the walker; this ending
  // reads through that latch, so the walker records the limit text as the attempt's error.
  private limitReached(): void {
    this.reportEnding({ kind: 'exit', error: CHILD_EXITED_REASON }, () => {
      this.settleAndClose(this.label, USAGE_LIMIT_REASON);
    });
  }

  // One attempt ending on a role record: the reporter forwards it to the walker, an advance or
  // exhaustion outcome latches this attempt and hands over to the driver after its tab close
  // settles, and any other outcome falls through the settle path this ending took before the walk.
  private reportEnding(signal: RoleSignal, settleFallback: () => void): void {
    const reporter = this.reporter;
    if (reporter === undefined) { settleFallback(); return; }
    if (this.terminal || this.record.terminalStatus !== undefined) return;
    const report = reporter.report(signal);
    if (report.outcome === 'advance' || report.outcome === 'exhausted') {
      void this.closeAndAdvance();
      return;
    }
    if (report.outcome === 'latched') return;
    settleFallback();
  }

  // The advance latch stops only this attempt's handles — its continuation, exit subscription,
  // delivery loop, and recorded child-stop handle — without settling the run, so the delivery
  // queue, the deadline timer, and caller event delivery all survive for the next attempt. The
  // tab close is awaited (settled either way: a failed release never blocks the walk) and the
  // child identity is retired once the close is initiated, before the driver starts the next entry.
  private async closeAndAdvance(): Promise<void> {
    this.advancing = true;
    this.terminal = true;
    this.continuation?.();
    this.continuation = undefined;
    this.exit?.unsubscribe();
    this.exit = undefined;
    this.record.stopChild = undefined;
    this.record.deliveryLoop?.stop();
    this.record.deliveryLoop = undefined;
    this.delivery = undefined;
    const label = this.label;
    let closing: Promise<void> | undefined;
    if (label !== undefined) {
      const index = this.managers.tab.findIndex(label);
      if (index !== -1) closing = this.managers.tab.closeTab(index);
    }
    this.retire();
    try {
      await closing;
    } catch {
      // A failed release is tracked by the workspace manager for shutdown cleanup.
    }
    this.onAdvance?.({ firstPromptShifted: this.firstPromptShifted });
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
