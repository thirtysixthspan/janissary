import { messageBus } from '../../../bus.js';
import { QUESTION_CANCELLED, type QuestionAnswer } from '../../../questions.js';
import { recordRunEvent } from '../events.js';
import type {
  HarnessRunEvent,
  RunChild,
  RunClarification,
  RunRecord,
  RunStatus,
  TerminalRunStatus,
} from './record.js';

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

// The event a status change reports: the first entry into running starts the stream, leaving a
// waiting status resumes it, and entering one blocks it. A repeated status reports nothing.
function transitionEvent(previous: RunStatus, next: RunStatus): HarnessRunEvent | undefined {
  if (next === 'running') {
    if (previous === 'provisioning') return 'started';
    if (previous === 'waiting_for_input' || previous === 'waiting_for_usage_limit') return 'resumed';
    return undefined;
  }
  if ((next === 'waiting_for_input' || next === 'waiting_for_usage_limit') && previous !== next) return 'blocked';
  return undefined;
}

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
  // A settled run takes no further write: stop the drain and drop the queue with the record.
  record.deliveryLoop?.stop();
  record.deliveryLoop = undefined;
  // Withdraw the usage-limit continuation too: its observer and any scheduled resume entry
  // must not outlive the run that owns them.
  record.continuationStop?.();
  record.continuationStop = undefined;
  if (record.delivery !== undefined) record.delivery.prompts.length = 0;
  releaseRunClarification(record);
  if (settlement.reason === undefined) delete record.reason;
  else record.reason = settlement.reason;
  if (settlement.answer !== undefined) record.answer = settlement.answer;
  // The terminal event is recorded last, with the answer and run link already on the record, and
  // before any teardown the settlement triggers closes the child.
  recordRunEvent(record, 'terminal');
  if (record.deadlineTimer !== undefined) {
    clearTimeout(record.deadlineTimer);
    record.deadlineTimer = undefined;
  }
  const waiters = [...record.settlementWaiters];
  record.settlementWaiters.clear();
  for (const notify of waiters) notify();
  messageBus.emit('delegation', {
    type: 'outstanding-changed',
    callerIncarnation: record.caller.incarnation,
    ...(record.childIncarnation !== undefined && { childIncarnation: record.childIncarnation }),
  });
  return true;
}

export function transitionRun(
  record: RunRecord,
  transition: RunTransition,
  beforeNotify?: () => void,
): boolean {
  if (record.terminalStatus !== undefined) return false;
  const previous = record.status;
  record.status = transition.status;
  record.updatedAt = transition.now;
  if (transition.reason === undefined) delete record.reason;
  else record.reason = transition.reason;
  if (transition.resumeAt === undefined) delete record.resumeAt;
  else record.resumeAt = transition.resumeAt;
  const event = transitionEvent(previous, transition.status);
  if (event !== undefined) recordRunEvent(record, event);
  if (beforeNotify !== undefined) {
    beforeNotify();
    if (record.status !== transition.status) return true;
  }
  messageBus.emit('delegation', {
    type: 'outstanding-changed',
    callerIncarnation: record.caller.incarnation,
    ...(record.childIncarnation !== undefined && { childIncarnation: record.childIncarnation }),
  });
  return true;
}

export function writeRunProgress(record: RunRecord, progress: string, now: string): boolean {
  if (record.terminalStatus !== undefined) return false;
  record.progress = progress;
  record.updatedAt = now;
  return true;
}

export function queueRunProgressEvent(record: RunRecord): void {
  if (!recordRunEvent(record, 'progress')) return;
  messageBus.emit('delegation', {
    type: 'outstanding-changed',
    callerIncarnation: record.caller.incarnation,
  });
}

export function setRunProgress(record: RunRecord, progress: string, now: string): boolean {
  if (!writeRunProgress(record, progress, now)) return false;
  queueRunProgressEvent(record);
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

// Clear the held question and release its waiting call exactly once. The answer path passes the
// validated answer; an abort, a failed delivery, a child exit, or terminal settlement leaves the
// cancellation. A settled run keeps its settlement timestamp.
export function releaseRunClarification(
  record: RunRecord,
  answer: QuestionAnswer = QUESTION_CANCELLED,
  now?: string,
): boolean {
  const pending = record.pendingClarification;
  if (pending === undefined) return false;
  delete record.pendingClarification;
  if (now !== undefined && record.terminalStatus === undefined) record.updatedAt = now;
  const waiters = record.clarificationWaiters;
  record.clarificationWaiters = undefined;
  if (waiters !== undefined) {
    for (const wake of waiters) wake();
  }
  pending.resolve(answer);
  return true;
}

export function attachRunChild(record: RunRecord, child: RunChild, now: string): boolean {
  if (record.terminalStatus !== undefined) return false;
  record.childLabel = child.label;
  record.childProcessId = child.processId;
  if (child.incarnation !== undefined) {
    const previous = record.childIncarnation;
    record.childIncarnation = child.incarnation;
    record.childIncarnationChanged?.(previous);
  }
  record.updatedAt = now;
  return true;
}

export function attachRunChildLabel(record: RunRecord, label: string, now: string): boolean {
  if (record.terminalStatus !== undefined) return false;
  record.childLabel = label;
  record.updatedAt = now;
  return true;
}
