import { TERMINAL_RUN_STATUSES, type RunRecord, type RunStatus, type TerminalRunStatus } from './run-record.js';
import type { RoleAttempt, RoleWalkEntry } from './role-walk.js';

export type RunStatusView = Readonly<{
  runId: string;
  status: RunStatus;
  reason: string;
  updatedAt: string;
  resumeAt?: string;
  progress?: string;
  attempts?: RoleAttempt[];
  servedBy?: RoleWalkEntry;
  questionId?: string;
  question?: string;
}>;

export type RunResultView = RunStatusView & Readonly<{ answer?: string; runLink?: string }>;

export type RunList = Readonly<{ runs: RunStatusView[] }>;

export function isTerminalRunStatus(status: RunStatus): status is TerminalRunStatus {
  return (TERMINAL_RUN_STATUSES as readonly RunStatus[]).includes(status);
}

export function runLink(runId: string): string {
  return `harness://runs/${runId}`;
}

export const RUN_RESOURCE_TEMPLATE = runLink('{runId}');

// The one status projection every surface uses. Unknown fields are omitted, never sent as
// undefined or null, and reason is always present so the shape never varies by key. The latest
// progress and the pending clarification ride along when present, so a polling caller can learn
// the questionId it must answer without relying on an event.
export function projectRunStatus(record: RunRecord): RunStatusView {
  const pending = record.pendingClarification;
  return {
    runId: record.runId,
    status: record.status,
    reason: record.reason ?? '',
    updatedAt: record.updatedAt,
    ...(record.resumeAt !== undefined && { resumeAt: record.resumeAt }),
    ...(record.progress !== undefined && { progress: record.progress }),
    ...(record.attempts !== undefined && { attempts: record.attempts }),
    ...(record.roleWalk?.servedBy !== undefined && { servedBy: record.roleWalk.servedBy }),
    ...(pending !== undefined && { questionId: pending.questionId, question: pending.question }),
  };
}

// The result projection adds the answer and, once terminal, the run link to the same status shape.
export function projectRunResult(record: RunRecord): RunResultView {
  return {
    ...projectRunStatus(record),
    ...(isTerminalRunStatus(record.status) && { runLink: runLink(record.runId) }),
    ...(record.answer !== undefined && { answer: record.answer }),
  };
}

export function projectRunList(records: Iterable<RunRecord>): RunList {
  return { runs: [...records].map((record) => projectRunStatus(record)) };
}
