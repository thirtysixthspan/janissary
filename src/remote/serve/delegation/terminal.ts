import { RESUME_ENTRY_ID, RESUME_PROMPT } from '../../../harness/auto/resume.js';
import type { CallerWriteDeps } from '../../../harness/delegation/caller-writes.js';
import { RunContinuation, type ContinuationLimitReporter } from '../../../harness/delegation/continuation.js';
import { Delivery, type DeliveryDeps, type DeliveryTerminal } from '../../../harness/delegation/delivery.js';
import type { RunCaller, RunRecord } from '../../../harness/delegation/run/record.js';
import { typeIntoHarness, type HarnessPty } from '../../../harness/input.js';
import type { ResumeHandlers } from '../processes/detect.js';
import type { RemoteProcesses } from '../processes/index.js';

// The far side's process table as the delegation's terminal gates read it. A process is live only
// while its entry is: the table removes an entry before its exit frame, exactly as a local tab
// stops being live when its PTY exits. The entry's own spawn description carries the harness name,
// and its detection pipeline carries the busy state.
export function remoteTerminal(processes: RemoteProcesses, id: string): DeliveryTerminal | undefined {
  const spawned = processes.states().find((process) => process.id === id);
  if (spawned?.harness === undefined) return undefined;
  const busy = processes.detectionFor(id)?.currentBusy() ?? false;
  return {
    ptyId: id,
    harnessName: spawned.harness,
    busy,
    needsInput: processes.questions.has(id),
  };
}

// The PTY surface prompt writers reach on this host: the process table's input entry point.
export function remotePty(processes: RemoteProcesses): HarnessPty {
  return { input: (id, data) => processes.input(id, data), boundary: processes.boundary };
}

export function startRemoteDelivery(
  record: RunRecord, processes: RemoteProcesses, processId: string, failStartup: (reason: string) => void,
  role?: Pick<DeliveryDeps, 'onFirstPromptShifted' | 'onWorking'>,
): void {
  new Delivery(record, {
    pty: remotePty(processes),
    terminal: () => remoteTerminal(processes, processId),
    startup: {
      screen: (id) => processes.latestCapture(id)?.text,
      fail: failStartup,
    },
    ...(role?.onFirstPromptShifted !== undefined && { onFirstPromptShifted: role.onFirstPromptShifted }),
    ...(role?.onWorking !== undefined && { onWorking: role.onWorking }),
  }).start();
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

export type RemoteContinuationOptions = Readonly<{
  processes: RemoteProcesses;
  record: RunRecord;
  processId: string;
  harnessName: string;
  now: () => Date;
  // The role attempt's reporter for a role record only: a pre-commit limit reports to the walker
  // instead of parking, while a committed attempt parks and resumes exactly as an explicit one.
  limit?: ContinuationLimitReporter;
}>;

// The far-side run continuation for a delegated child. The host that owns the run also owns its
// usage-limit resume: this feeds the same RunContinuation the local launch uses from the child's
// own capture stream, with one host-local timer standing in for the tab schedule. Supplying the
// returned handlers to the spawn redirects the auto-resumer here instead of the client frames, so
// the near-side tab schedule is never asked to resume this child and only one resumer can act.
export function startRemoteContinuation(
  options: RemoteContinuationOptions,
): Readonly<{ resume: ResumeHandlers; start: () => void }> {
  const { processes, record, processId, harnessName, now } = options;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: number | undefined;
  let unsubscribe: (() => void) | undefined;
  let active = true;

  const clear = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  // The one resume for this blockage, whichever machine owns it: the resumer's entry for OpenCode
  // and Codex, or the continuation's gated fallback for Claude. Writing it is an ordinary
  // automated prompt, serialized on the child's write boundary with delivery and human typing.
  const arm = (resumeAt: number, fired: () => void): void => {
    if (!active) return;
    clear();
    timer = setTimeout(() => {
      timer = undefined;
      pending = undefined;
      typeIntoHarness(remotePty(processes), processId, harnessName, RESUME_PROMPT);
      fired();
    }, Math.max(0, resumeAt - now().getTime()));
  };

  const resume: ResumeHandlers = {
    schedule: (resumeAt) => {
      arm(resumeAt, () => { processes.resumeDelivered(processId); });
      return RESUME_ENTRY_ID;
    },
    cancel: () => { pending = undefined; clear(); },
    scheduled: (resumeAt) => { pending = resumeAt; },
    settled: () => { pending = undefined; },
  };

  const continuation = new RunContinuation({
    record,
    harnessName,
    ...(options.limit !== undefined && { limit: options.limit }),
    now,
    parked: () => processes.detectionFor(processId)?.parked() ?? false,
    pending: () => (pending === undefined ? undefined : { nextRun: pending }),
    schedule: (resumeAt, settled) => { arm(resumeAt, settled); },
    cancel: () => { clear(); },
  });

  return {
    resume,
    start: () => {
      const detection = processes.detectionFor(processId);
      if (detection === undefined) return;
      unsubscribe = detection.observe((capture) => { continuation.observe(capture); });
      const stop = (): void => {
        if (record.continuationStop !== stop) return;
        record.continuationStop = undefined;
        active = false;
        unsubscribe?.();
        unsubscribe = undefined;
        pending = undefined;
        clear();
        continuation.stop();
      };
      record.continuationStop = stop;
    },
  };
}
