import type { Managers } from '../../managers.js';
import { Delivery, type DeliveryTerminal } from './delivery.js';
import type { RunRecord } from './run-record.js';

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
  if (managers.pty.terminalIdFor(label) === undefined) return undefined;
  return {
    ptyId,
    harnessName: harness.name,
    busy: managers.tab.isBusy(label),
    needsInput: managers.questions.pendingFor(label) !== undefined,
    capture: managers.harness.latestScreenText(label),
  };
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
