import {
  createRunRecord,
  type RunCaller,
  type RunRecord,
  type RunRecordInit,
} from './run-record.js';
import { projectRunList, type RunList } from './run-status.js';

const NO_RECORDS: ReadonlySet<RunRecord> = new Set();

// The owner-local run store. One record per runId, and every status read or terminal write goes
// through the record this registry holds. Lookups by caller or child incarnation go through the
// two indexes, so a capture's outstanding check never visits unrelated retained records.
export class RunRegistry {
  private readonly runs = new Map<string, RunRecord>();
  private readonly byCaller = new Map<string, Set<RunRecord>>();
  private readonly byChild = new Map<string, RunRecord>();

  publish(init: RunRecordInit): RunRecord {
    if (this.runs.has(init.runId)) throw new Error(`Run ${init.runId} is already published.`);
    const record = createRunRecord(init);
    this.runs.set(record.runId, record);
    const owned = this.byCaller.get(record.caller.incarnation);
    if (owned === undefined) this.byCaller.set(record.caller.incarnation, new Set([record]));
    else owned.add(record);
    record.childIncarnationChanged = (previous) => { this.reindexChild(record, previous); };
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

  // The records whose caller is this incarnation, read in place without a copy. A caller's
  // incarnation is never reused, so the label needs no second check here.
  callerRecords(incarnation: string): Iterable<RunRecord> {
    return this.byCaller.get(incarnation) ?? NO_RECORDS;
  }

  // The records whose direct caller is this run. Following these links recursively reaches every
  // descendant without storing a full ancestor list on any record.
  directChildren(runId: string): RunRecord[] {
    return [...this.runs.values()].filter((record) => record.callerRunId === runId);
  }

  // The run whose child tab is this incarnation. A child asks as itself, so the lookup uses the
  // never-reused incarnation and never a label that a later tab could take over.
  childRun(incarnation: string): RunRecord | undefined {
    const record = this.byChild.get(incarnation);
    return record?.childIncarnation === incarnation ? record : undefined;
  }

  all(): RunRecord[] {
    return [...this.runs.values()];
  }

  // Ending or replacing the caller session discards every record it owns. A later tab that reuses
  // the caller's label has a new incarnation, so it can never see these records again.
  discardCallerSession(caller: RunCaller): number {
    let removed = 0;
    for (const record of this.owned(caller)) {
      record.eventLoop?.stop();
      record.eventLoop = undefined;
      this.remove(record);
      removed += 1;
    }
    return removed;
  }

  // Closing the child tab retires its live identity but never removes the record: retention follows
  // the original caller session. Only discardCallerSession removes anything.
  closeChildTab(runId: string): RunRecord | undefined {
    const record = this.runs.get(runId);
    if (record === undefined) return undefined;
    const previous = record.childIncarnation;
    delete record.childLabel;
    delete record.childProcessId;
    delete record.childIncarnation;
    this.reindexChild(record, previous);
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
      record.childIncarnationChanged = undefined;
    }
    this.runs.clear();
    this.byCaller.clear();
    this.byChild.clear();
    return records;
  }

  private *owned(caller: RunCaller): Iterable<RunRecord> {
    for (const record of this.callerRecords(caller.incarnation)) {
      if (record.caller.label === caller.label) yield record;
    }
  }

  private reindexChild(record: RunRecord, previous: string | undefined): void {
    if (previous !== undefined && this.byChild.get(previous) === record) this.byChild.delete(previous);
    if (record.childIncarnation !== undefined) this.byChild.set(record.childIncarnation, record);
  }

  private remove(record: RunRecord): void {
    this.runs.delete(record.runId);
    const owned = this.byCaller.get(record.caller.incarnation);
    owned?.delete(record);
    if (owned?.size === 0) this.byCaller.delete(record.caller.incarnation);
    if (record.childIncarnation !== undefined && this.byChild.get(record.childIncarnation) === record) {
      this.byChild.delete(record.childIncarnation);
    }
    record.childIncarnationChanged = undefined;
  }
}
