import type {
  RunChild,
  RunClarification,
  RunRecord,
  RunStatus,
  TerminalRunStatus,
} from './run-record.js';

export type NonTerminalRunStatus = Exclude<RunStatus, TerminalRunStatus>;

export type RunSettlement = Readonly<{
  status: TerminalRunStatus;
  now: string;
  reason?: string;
  answer?: string;
  from?: RunChild;
}>;

export type RunTransition = Readonly<{
  status: NonTerminalRunStatus;
  now: string;
  reason?: string;
  resumeAt?: string;
}>;

function isRecordedChild(record: RunRecord, from: RunChild | undefined): boolean {
  return from !== undefined
    && record.childLabel !== undefined
    && record.childProcessId !== undefined
    && record.childLabel === from.label
    && record.childProcessId === from.processId;
}

// The one settlement entry point every producer reports through. The first accepted terminal
// outcome latches; every later terminal report changes neither the status nor the result.
export function settleRun(record: RunRecord, settlement: RunSettlement): boolean {
  if (record.terminalStatus !== undefined) return false;
  if (settlement.status === 'completed' && !isRecordedChild(record, settlement.from)) return false;
  record.status = settlement.status;
  record.terminalStatus = settlement.status;
  record.updatedAt = settlement.now;
  delete record.resumeAt;
  delete record.pendingClarification;
  if (settlement.reason === undefined) delete record.reason;
  else record.reason = settlement.reason;
  if (settlement.answer !== undefined) record.answer = settlement.answer;
  if (record.deadlineTimer !== undefined) {
    clearTimeout(record.deadlineTimer);
    record.deadlineTimer = undefined;
  }
  const waiters = [...record.settlementWaiters];
  record.settlementWaiters.clear();
  for (const notify of waiters) notify();
  return true;
}

export function transitionRun(record: RunRecord, transition: RunTransition): boolean {
  if (record.terminalStatus !== undefined) return false;
  record.status = transition.status;
  record.updatedAt = transition.now;
  if (transition.reason === undefined) delete record.reason;
  else record.reason = transition.reason;
  if (transition.resumeAt === undefined) delete record.resumeAt;
  else record.resumeAt = transition.resumeAt;
  return true;
}

export function setRunProgress(record: RunRecord, progress: string, now: string): boolean {
  if (record.terminalStatus !== undefined) return false;
  record.progress = progress;
  record.updatedAt = now;
  return true;
}

export function setRunClarification(
  record: RunRecord,
  clarification: RunClarification | undefined,
  now: string,
): boolean {
  if (record.terminalStatus !== undefined) return false;
  if (clarification === undefined) delete record.pendingClarification;
  else record.pendingClarification = { ...clarification };
  record.updatedAt = now;
  return true;
}

export function attachRunChild(record: RunRecord, child: RunChild, now: string): boolean {
  if (record.terminalStatus !== undefined) return false;
  record.childLabel = child.label;
  record.childProcessId = child.processId;
  if (child.incarnation !== undefined) record.childIncarnation = child.incarnation;
  record.updatedAt = now;
  return true;
}

export function attachRunChildLabel(record: RunRecord, label: string, now: string): boolean {
  if (record.terminalStatus !== undefined) return false;
  record.childLabel = label;
  record.updatedAt = now;
  return true;
}
