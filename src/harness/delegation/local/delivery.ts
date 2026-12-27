import type { Managers } from '../../../managers.js';
import { tabIncarnation } from '../../../tab/runtime.js';
import { RESUME_ENTRY_ID, resumeEntry } from '../../auto/resume.js';
import type { CallerWrites } from '../caller-writes.js';
import { RunContinuation, type ContinuationLimitReporter } from '../continuation.js';
import { Delivery, type DeliveryDeps, type DeliveryTerminal } from '../delivery.js';
import { EventDelivery } from '../events.js';
import type { RunCaller, RunRecord } from '../run-record.js';

// The local terminal as the delivery gate reads it: live only while the recorded child tab is
// still running the same PTY. The busy tracker and question manager report whether it can take
// a prompt.
export function deliveryTerminal(record: RunRecord, managers: Managers): DeliveryTerminal | undefined {
  const label = record.childLabel;
  const ptyId = record.childProcessId;
  if (label === undefined || ptyId === undefined) return undefined;
  const tab = managers.tab.byLabel(label);
  if (tab === undefined || tab.sessionTerminated !== undefined) return undefined;
  const harness = tab.harness;
  if (harness === undefined || harness.status !== 'running') return undefined;
  if (!managers.pty.isRunningFor(ptyId, [label])) return undefined;
  return {
    ptyId,
    harnessName: harness.name,
    busy: managers.tab.isBusy(label),
    needsInput: managers.questions.pendingFor(label) !== undefined,
    capture: managers.harness.latestScreenText(label),
  };
}

// The original caller's terminal as the event gate reads it. The recorded caller incarnation must
// still own the tab, so a reused label never receives events meant for an ended session, and the
// terminal must belong to that tab for a write to reach it.
export function callerTerminal(caller: RunCaller, managers: Managers): DeliveryTerminal | undefined {
  const tab = managers.tab.byLabel(caller.label);
  if (tab === undefined || tab.sessionTerminated !== undefined) return undefined;
  if (tabIncarnation(tab) !== caller.incarnation) return undefined;
  const harness = tab.harness;
  if (harness === undefined || harness.status !== 'running') return undefined;
  const ptyId = managers.pty.terminalIdFor(tab.label);
  if (ptyId === undefined || !managers.pty.isRunningFor(ptyId, [tab.label])) return undefined;
  return {
    ptyId,
    harnessName: harness.name,
    busy: managers.tab.isBusy(tab.label),
    needsInput: managers.questions.pendingFor(tab.label) !== undefined,
    capture: managers.harness.latestScreenText(tab.label),
  };
}

// Whether the caller terminal is gone for good: its tab closed, its remote session ended, its
// label handed to a new incarnation, or its harness exited. None of these can accept a write
// again, while a tab that is merely provisioning, busy, or waiting on a question keeps retrying.
export function callerTerminalGone(caller: RunCaller, managers: Managers): boolean {
  const tab = managers.tab.byLabel(caller.label);
  if (tab === undefined || tab.sessionTerminated !== undefined) return true;
  if (tabIncarnation(tab) !== caller.incarnation) return true;
  return tab.harness?.status === 'exited';
}

// Start the child's drain once its terminal is running, and for OpenCode only after the session
// selection applied the model and variant. A settled run starts nothing.
export function startDelivery(
  record: RunRecord,
  managers: Managers,
  failStartup: (reason: string) => void,
  role?: Pick<DeliveryDeps, 'onFirstPromptShifted' | 'onWorking'>,
): Delivery | undefined {
  if (record.terminalStatus !== undefined) return undefined;
  const delivery = new Delivery(record, {
    pty: managers.pty,
    terminal: () => deliveryTerminal(record, managers),
    startup: {
      screen: (ptyId) => managers.terminalRuntime?.get(ptyId)?.reader?.latestCapture()?.text,
      fail: failStartup,
    },
    ...(role?.onFirstPromptShifted !== undefined && { onFirstPromptShifted: role.onFirstPromptShifted }),
    ...(role?.onWorking !== undefined && { onWorking: role.onWorking }),
  });
  delivery.start();
  return delivery;
}

// Start the caller's event drain. It is independent of the child tab, so it starts with the launch
// and keeps delivering the terminal event after the child has closed. The caller terminal's shared
// write queue is supplied by the run service, so every run of this caller and its routed questions
// serialize behind one writer.
export function startEventDelivery(record: RunRecord, managers: Managers, writes?: CallerWrites): void {
  const delivery = new EventDelivery(record, {
    pty: managers.pty,
    terminal: () => callerTerminal(record.caller, managers),
    gone: () => callerTerminalGone(record.caller, managers),
    ...(writes !== undefined && { writes }),
  });
  delivery.start();
}

// Start the run's usage-limit continuation on the child's terminal runtime: it observes the same
// capture stream the tab's observers do, mirrors the existing auto-resume entry for opencode and
// codex, and schedules at most one fallback for a Claude stop. Returns the stop handle the launch
// outcome calls on settlement; a child with no local reader (a remote one) gets none.
export function startContinuation(
  record: RunRecord, managers: Managers, limit?: ContinuationLimitReporter,
): (() => void) | undefined {
  const label = record.childLabel;
  const ptyId = record.childProcessId;
  if (label === undefined || ptyId === undefined) return undefined;
  const runtime = managers.terminalRuntime?.get(ptyId);
  const reader = runtime?.reader;
  const harnessName = managers.tab.byLabel(label)?.harness?.name;
  if (runtime === undefined || reader === undefined || harnessName === undefined) return undefined;
  const continuation = new RunContinuation({
    record,
    harnessName,
    ...(limit !== undefined && { limit }),
    now: () => new Date(),
    parked: () => runtime.autoResumer?.isParked ?? false,
    pending: () => (managers.schedule.get(label) ?? []).find((entry) => entry.id === RESUME_ENTRY_ID),
    schedule: (resumeAt, settled) => {
      managers.schedule.add(label, resumeEntry(resumeAt), { fired: settled, removed: settled });
    },
    cancel: () => { managers.schedule.cancel(label, RESUME_ENTRY_ID); },
  });
  const unsubscribe = reader.observe((capture) => { continuation.observe(capture); });
  const stop = () => {
    if (record.continuationStop !== stop) return;
    record.continuationStop = undefined;
    unsubscribe();
    continuation.stop();
  };
  record.continuationStop = stop;
  return stop;
}
