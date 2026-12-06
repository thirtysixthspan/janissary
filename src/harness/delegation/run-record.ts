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

// One owner-local record per child run. Every field stays JSON-compatible so the same shape can
// cross the remote channel: no functions, class instances, or undefined-only markers.
export type RunRecord = {
  readonly runId: string;
  readonly caller: RunCaller;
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
};

export type RunRecordInit = Readonly<{
  runId: string;
  caller: RunCaller;
  now: string;
  childLabel?: string;
  childProcessId?: string;
}>;

export function createRunRecord(init: RunRecordInit): RunRecord {
  return {
    runId: init.runId,
    caller: { ...init.caller },
    status: 'provisioning',
    updatedAt: init.now,
    ...(init.childLabel !== undefined && { childLabel: init.childLabel }),
    ...(init.childProcessId !== undefined && { childProcessId: init.childProcessId }),
  };
}
