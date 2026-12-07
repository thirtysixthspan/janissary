import type { CallerWriteDeps } from '../harness/delegation/caller-writes.js';
import type { DeliveryTerminal } from '../harness/delegation/delivery.js';
import type { RunCaller } from '../harness/delegation/run-record.js';
import type { HarnessPty } from '../harness/input.js';
import type { RemoteProcesses } from './serve-processes.js';

// The far side's process table as the delegation's terminal gates read it. A process is live only
// while its entry is: the table removes an entry before its exit frame, exactly as a local tab
// stops being live when its PTY exits. The entry's own spawn description carries the harness name,
// and its detection pipeline carries the busy state and latest capture.
export function remoteTerminal(processes: RemoteProcesses, id: string): DeliveryTerminal | undefined {
  const spawned = processes.states().find((process) => process.id === id);
  if (spawned?.harness === undefined) return undefined;
  const busy = processes.busyStates().find((process) => process.id === id)?.busy ?? false;
  return {
    ptyId: id,
    harnessName: spawned.harness,
    busy,
    needsInput: processes.questions.has(id),
    capture: processes.latestCapture(id),
  };
}

// The PTY surface prompt writers reach on this host: the process table's input entry point.
export function remotePty(processes: RemoteProcesses): HarnessPty {
  return { input: (id, data) => processes.input(id, data), boundary: processes.boundary };
}

function processRunning(processes: RemoteProcesses, id: string): boolean {
  return processes.states().some((process) => process.id === id);
}

// One caller's terminal on this host, for its shared write queue and event drain.
export function callerTerminalDeps(processes: RemoteProcesses, caller: RunCaller): CallerWriteDeps {
  return {
    pty: remotePty(processes),
    terminal: () => remoteTerminal(processes, caller.label),
    gone: () => !processRunning(processes, caller.label),
  };
}
