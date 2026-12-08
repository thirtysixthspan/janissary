import type { RunRecord } from './run-record.js';
import type { RunServiceOptions } from './run-service.js';
import { transitionRun } from './run-settlement.js';

// Never called: every assignment below must stay a type error, and @ts-expect-error pins that.
function reassignIdentity(record: RunRecord): void {
  // @ts-expect-error A record's run id is its registry key and is fixed at publication.
  record.runId = 'run-2';
  // @ts-expect-error A record's caller owns it and is fixed at publication.
  record.caller = { label: 'other', incarnation: 'other-one' };
}
void reassignIdentity;

// Never called: a terminal outcome must stay a type error as a transition target.
function transitionToTerminal(record: RunRecord): void {
  // @ts-expect-error A terminal status is not a non-terminal transition target.
  transitionRun(record, { status: 'completed', now: '' });
}
void transitionToTerminal;

// @ts-expect-error The launch boundary requires capabilities.
const withoutCapabilities: RunServiceOptions = {};
void withoutCapabilities;
