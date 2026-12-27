import { errorText } from '../../../error-text.js';
import type { CommandInvocationContext } from '../../../commands/types.js';
import type { Managers } from '../../../managers.js';
import type { HarnessLaunch } from '../../command-parse.js';
import type { KeepAliveSetting } from '../../keep-alive-setting.js';
import type { CallerWrites } from '../caller-writes.js';
import { startEventDelivery } from './delivery.js';
import type { RunRecord } from '../run-record.js';
import { RunLaunchOutcome } from '../run-launch-outcome.js';
import type { OpenCodeSession } from '../opencode-session.js';
import type { RoleAdvanceHandler, RoleAttemptReporter } from '../run-advance.js';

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
  keepAlive?: KeepAliveSetting;
  // The role named at launch, in its stored spelling, when this child came from a role launch.
  // Display only: it reaches the child's metadata row ahead of model and effort.
  role?: string;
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
    ...(options.keepAlive !== undefined && { keepAlive: options.keepAlive }),
    ...(options.role !== undefined && { role: options.role }),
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
    private readonly reporter?: RoleAttemptReporter,
    private readonly onAdvance?: RoleAdvanceHandler,
  ) {}

  start(record: RunRecord, options: LocalLaunchOptions): void {
    // Events go to the caller's own terminal, so their drain starts before the child exists and a
    // launch that fails early still reports its terminal event. A role walk starts that drain on
    // its first attempt only and never stops it between attempts.
    if (this.reporter === undefined || this.reporter.attemptIndex === 0) {
      startEventDelivery(record, this.managers, this.callerWrites);
    }
    if (record.terminalStatus !== undefined) return;
    const outcome = new RunLaunchOutcome(this.managers, record, this.retireChild, options, this.reporter, this.onAdvance);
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
