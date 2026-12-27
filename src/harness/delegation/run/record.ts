import type { QuestionArgs } from '../../../mcp/question-tool.js';
import type { QuestionAnswer } from '../../../questions.js';
import type { NormalizedLaunch } from '../admission.js';
import type { RoleAttempt, RoleWalk } from '../role-walk.js';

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

// The lifecycle event kinds the run reports to its original caller. A transition projects one of
// these with the status snapshot it leaves behind.
export type HarnessRunEvent = 'started' | 'blocked' | 'resumed' | 'progress' | 'clarification' | 'terminal';

export type RunCaller = Readonly<{ label: string; incarnation: string }>;

// The child tab's identity. Its label is display data, its incarnation is the never-reused
// identity the child's scoped bearer resolves to, and the process id names the PTY it settles.
export type RunChild = Readonly<{ label: string; processId: string; incarnation?: string }>;

// The child's one pending caller-routed question. The arguments are the validated question call,
// kept so the caller's answer can be checked against the same kind and batch rules the panel uses,
// and the resolver releases the child's waiting call exactly once.
export type RunClarification = Readonly<{
  questionId: string;
  question: string;
  arguments: QuestionArgs;
  resolve: (answer: QuestionAnswer) => void;
}>;

// The in-flight workspace request for a run: cancelling aborts the clone, releasing hands back a
// clone that became ready after the run settled. The launch path supplies both from the workspace
// manager it owns.
export type RunWorkspaceRequest = {
  cancel: () => void;
  release: () => void | Promise<void>;
};

// The delegated child's prompt queue: the first prompt and every follow-up in arrival order, the
// one write in flight. It is plain data so it can be discarded with the record; the loop that
// drains it is a separate host-local handle.
export type RunDelivery = {
  prompts: string[];
  inFlight: boolean;
};

// The drain loop's host-local handle. `send` kicks it awake, and settlement or a tab close stops it
// so no timer outlives the record.
export type RunDeliveryLoop = Readonly<{ kick: () => void; stop: () => void }>;

// The one pending usage-limit continuation: a native wait the harness owns, or the single resume
// Janissary scheduled. Setting one suppresses the other, so two resumptions can never race. Host-
// local, like the other runtime handles: the projection carries only status and resumeAt.
export type RunContinuation =
  | Readonly<{ kind: 'native'; resumeAt?: string }>
  | Readonly<{ kind: 'scheduled'; resumeAt: string }>;

// One event queued for the original caller: its kind and the exact prompt rendered when it was
// appended, so a later transition cannot rewrite what an earlier event reported. A progress entry
// is the one replaceable slot; every other kind keeps its arrival order.
export type RunEventEntry = Readonly<{ event: HarnessRunEvent; prompt: string }>;

// The caller's event queue: the ordered entries and the index of the single undelivered progress
// entry. Plain data, discarded with the record; the caller terminal's shared write queue owns the
// write in flight.
export type RunEventQueue = {
  entries: RunEventEntry[];
  progressIndex?: number;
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
  childIncarnation?: string;
  status: RunStatus;
  reason?: string;
  updatedAt: string;
  resumeAt?: string;
  progress?: string;
  attempts?: RoleAttempt[];
  pendingClarification?: RunClarification;
  answer?: string;
  terminalStatus?: TerminalRunStatus;
  deadlineAt?: string;
  readonly settlementWaiters: Set<() => void>;
  readonly abortController: AbortController;
  deadlineTimer?: ReturnType<typeof setTimeout>;
  workspaceRequest?: RunWorkspaceRequest;
  stopChild?: () => void | Promise<void>;
  // The queue of later questions stays host-local like the other runtime handles; the
  // clarification's arguments stay here for answer validation, and only its ID and text are ever
  // projected.
  clarificationWaiters?: Set<() => void>;
  delivery?: RunDelivery;
  deliveryLoop?: RunDeliveryLoop;
  continuation?: RunContinuation;
  // The continuation's host-local stop: it unsubscribes the child capture observer and
  // withdraws the entry this machine scheduled. Settlement calls it so no resume outlives
  // the run; it is never projected.
  continuationStop?: () => void;
  roleWalk?: RoleWalk;
  // The admitted snapshot launch, retained host-locally for requeueing the first prompt and
  // building the next entry's explicit launch. Absent on explicit records, never projected.
  retainedLaunch?: NormalizedLaunch;
  // The events queued for the original caller outlive the child's own prompt queue: settlement
  // stops the child drain but leaves the terminal event to be delivered, and ending the caller
  // session stops this loop and drops the record together.
  events: RunEventQueue;
  // `events` names the queue above, so the per-run opt-out needs a distinct field name. It is
  // copied from the admitted launch only when that launch opts out.
  eventsOff?: true;
  eventLoop?: RunDeliveryLoop;
  // The registry's hook for keeping its child index current. A child identity write calls it with
  // the incarnation it replaced; it stays host-local and is never projected.
  childIncarnationChanged?: (previous: string | undefined) => void;
};

export type RunRecordInit = Readonly<{
  runId: string;
  caller: RunCaller;
  now: string;
  callerRunId?: string;
  childLabel?: string;
  childProcessId?: string;
  deadlineAt?: string;
  eventsOff?: true;
}>;

// The child identity a run has recorded, once its child tab is known.
export function recordedChild(record: RunRecord): RunChild | undefined {
  if (record.childLabel === undefined || record.childProcessId === undefined) return undefined;
  return {
    label: record.childLabel,
    processId: record.childProcessId,
    ...(record.childIncarnation !== undefined && { incarnation: record.childIncarnation }),
  };
}

export function createRunRecord(init: RunRecordInit): RunRecord {
  return {
    runId: init.runId,
    caller: { ...init.caller },
    status: 'provisioning',
    updatedAt: init.now,
    settlementWaiters: new Set(),
    abortController: new AbortController(),
    events: { entries: [] },
    ...(init.callerRunId !== undefined && { callerRunId: init.callerRunId }),
    ...(init.childLabel !== undefined && { childLabel: init.childLabel }),
    ...(init.childProcessId !== undefined && { childProcessId: init.childProcessId }),
    ...(init.deadlineAt !== undefined && { deadlineAt: init.deadlineAt }),
    ...(init.eventsOff !== undefined && { eventsOff: init.eventsOff }),
  };
}
