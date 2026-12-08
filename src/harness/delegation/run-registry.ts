import {
  createRunRecord,
  type RunCaller,
  type RunRecord,
  type RunRecordInit,
} from './run-record.js';
import { projectRunList, type RunList } from './run-status.js';

// The owner-local run store. One record per runId, and every status read or terminal write goes
// through the record this registry holds.
export class RunRegistry {
  private readonly runs = new Map<string, RunRecord>();

  publish(init: RunRecordInit): RunRecord {
    if (this.runs.has(init.runId)) throw new Error(`Run ${init.runId} is already published.`);
    const record = createRunRecord(init);
    this.runs.set(record.runId, record);
    return record;
  }

  get(runId: string): RunRecord | undefined {
    return this.runs.get(runId);
  }

  list(caller: RunCaller): RunList {
    return projectRunList(this.owned(caller));
  }

  ownedRecords(caller: RunCaller): RunRecord[] {
    return [...this.owned(caller)];
  }

  // The records whose direct caller is this run. Following these links recursively reaches every
  // descendant without storing a full ancestor list on any record.
  directChildren(runId: string): RunRecord[] {
    return [...this.runs.values()].filter((record) => record.callerRunId === runId);
  }

  // The run whose child tab is this incarnation. A child asks as itself, so the lookup uses the
  // never-reused incarnation and never a label that a later tab could take over.
  childRun(incarnation: string): RunRecord | undefined {
    for (const record of this.runs.values()) {
      if (record.childIncarnation === incarnation) return record;
    }
    return undefined;
  }

  all(): RunRecord[] {
    return [...this.runs.values()];
  }

  // Ending or replacing the caller session discards every record it owns. A later tab that reuses
  // the caller's label has a new incarnation, so it can never see these records again.
  discardCallerSession(caller: RunCaller): number {
    let removed = 0;
    for (const [runId, record] of this.runs) {
      if (record.caller.label !== caller.label || record.caller.incarnation !== caller.incarnation) continue;
      record.eventLoop?.stop();
      record.eventLoop = undefined;
      this.runs.delete(runId);
      removed += 1;
    }
    return removed;
  }

  // Closing the child tab retires its live identity but never removes the record: retention follows
  // the original caller session. Only discardCallerSession removes anything.
  closeChildTab(runId: string): RunRecord | undefined {
    const record = this.runs.get(runId);
    if (record === undefined) return undefined;
    delete record.childLabel;
    delete record.childProcessId;
    delete record.childIncarnation;
    return record;
  }

  // Server shutdown drops every record after its owner has cancelled it. The returned records are
  // the ones that were still held, so a shutdown path can finish any teardown the cancellation left
  // behind.
  dispose(): RunRecord[] {
    const records = this.all();
    for (const record of records) {
      record.eventLoop?.stop();
      record.eventLoop = undefined;
    }
    this.runs.clear();
    return records;
  }

  private *owned(caller: RunCaller): Iterable<RunRecord> {
    for (const record of this.runs.values()) {
      if (record.caller.label === caller.label && record.caller.incarnation === caller.incarnation) yield record;
    }
  }
}
