import type { Managers } from '../../managers.js';
import { tabIncarnation } from '../../tab/runtime.js';
import type { CallerWrites } from './caller-writes.js';
import { Delivery, type DeliveryTerminal } from './delivery.js';
import { EventDelivery } from './events.js';
import type { RunCaller, RunRecord } from './run-record.js';

// The local terminal as the delivery gate reads it: live only while the recorded child tab is
// still running the same PTY, ready from the busy tracker, waiting on a question from the question
// manager, and captured from the tab's own screen reader. A missing tab, a terminated session, or
// an exited harness all read as not live.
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
export function startDelivery(record: RunRecord, managers: Managers): Delivery | undefined {
  if (record.terminalStatus !== undefined) return undefined;
  const delivery = new Delivery(record, {
    pty: managers.pty,
    terminal: () => deliveryTerminal(record, managers),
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
