import type { RunCaller, RunRecord } from './run-record.js';

// Launch and list are caller-scoped before any record exists. Every action that names a run has
// exactly one owner, decided here.
export type RunActionOwner = 'caller' | 'child';

export type OwnedRunAction =
  | 'status'
  | 'result'
  | 'send'
  | 'answer'
  | 'cancel'
  | 'progress'
  | 'complete';

const OWNER_BY_ACTION: Readonly<Record<OwnedRunAction, RunActionOwner>> = {
  status: 'caller',
  result: 'caller',
  send: 'caller',
  answer: 'caller',
  cancel: 'caller',
  progress: 'child',
  complete: 'child',
};

// Possessing a run ID is not authorization. The caller incarnation owns the caller actions and the
// child tab's incarnation owns progress and completion; a label never decides, so a rename keeps
// the owner and a reused label does not acquire it.
export function ownsRun(record: RunRecord, identity: RunCaller, action: OwnedRunAction): boolean {
  if (OWNER_BY_ACTION[action] === 'caller') return record.caller.incarnation === identity.incarnation;
  return record.childIncarnation !== undefined && record.childIncarnation === identity.incarnation;
}
