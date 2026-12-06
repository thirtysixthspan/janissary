import { deferred, type Deferred } from '../../deferred.js';

export const NON_TERMINAL_RUN_STATUSES = [
  'provisioning',
  'running',
  'waiting_for_input',
  'waiting_for_usage_limit',
] as const;

export const TERMINAL_RUN_STATUSES = ['completed', 'failed', 'cancelled', 'timed_out'] as const;

export const RUN_STATUSES = [...NON_TERMINAL_RUN_STATUSES, ...TERMINAL_RUN_STATUSES] as const;

export type RunStatus = (typeof RUN_STATUSES)[number];

export type TerminalRunStatus = (typeof TERMINAL_RUN_STATUSES)[number];

export type RunCaller = Readonly<{ label: string; incarnation: string }>;

export type RunChild = Readonly<{ label: string; processId: string }>;

export type RunClarification = Readonly<{ questionId: string; question: string }>;

// The in-flight workspace request for a run: cancelling aborts the clone, releasing hands back a
// clone that became ready after the run settled. The launch path supplies both from the workspace
// manager it owns.
export type RunWorkspaceRequest = {
  cancel: () => void;
  release: () => void | Promise<void>;
};

// One owner-local record per child run. The status fields stay JSON-compatible so the projection
// can cross the remote channel; the runtime handles at the end stay on the host that owns the run
// and are never projected.
export type RunRecord = {
  readonly runId: string;
  readonly caller: RunCaller;
  callerRunId?: string;
  childLabel?: string;
  childProcessId?: string;
  status: RunStatus;
  reason?: string;
  updatedAt: string;
  resumeAt?: string;
  progress?: string;
  pendingClarification?: RunClarification;
  answer?: string;
  terminalStatus?: TerminalRunStatus;
  deadlineAt?: string;
  readonly settled: Deferred<void>;
  readonly abortController: AbortController;
  deadlineTimer?: ReturnType<typeof setTimeout>;
  workspaceRequest?: RunWorkspaceRequest;
  stopChild?: () => void | Promise<void>;
};

export type RunRecordInit = Readonly<{
  runId: string;
  caller: RunCaller;
  now: string;
  callerRunId?: string;
  childLabel?: string;
  childProcessId?: string;
  deadlineAt?: string;
}>;

export function createRunRecord(init: RunRecordInit): RunRecord {
  return {
    runId: init.runId,
    caller: { ...init.caller },
    status: 'provisioning',
    updatedAt: init.now,
    settled: deferred<void>(),
    abortController: new AbortController(),
    ...(init.callerRunId !== undefined && { callerRunId: init.callerRunId }),
    ...(init.childLabel !== undefined && { childLabel: init.childLabel }),
    ...(init.childProcessId !== undefined && { childProcessId: init.childProcessId }),
    ...(init.deadlineAt !== undefined && { deadlineAt: init.deadlineAt }),
  };
}
