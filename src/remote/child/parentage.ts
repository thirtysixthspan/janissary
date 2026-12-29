import type { Managers } from '../../managers.js';
import { validateParentCandidate } from '../../tab/hierarchy.js';
import { tabIncarnation } from '../../tab/runtime.js';
import type { Tab } from '../../tab/types.js';
import type { RemoteEntry } from '../attach.js';
import type { ChildCreatedFrame } from '../frame/decode/child.js';
import type { KeepAliveSetting } from '../../harness/keep/alive/setting.js';

export type RetainedChild = {
  runId: string;
  processId: string;
  caller: string;
  title: string;
  harness: string;
  model?: string;
  effort?: string;
  keepAlive?: KeepAliveSetting;
  role?: string;
  autoApprove?: boolean;
  autoResume?: boolean;
  browser?: boolean;
  mcp?: boolean;
  memory?: boolean;
  directory?: string;
  label?: string;
};

const LAUNCH_FLAG_KEYS = ['autoApprove', 'autoResume', 'browser', 'mcp', 'memory'] as const;

export type ChildLaunchFlags = Pick<RetainedChild, (typeof LAUNCH_FLAG_KEYS)[number]>;

// The launch-flag fields a source carries, each present only when the source carries it: the one
// shape the projection frame, the retained record, and the process-state description share.
export function launchFlagFields(source: ChildLaunchFlags): ChildLaunchFlags {
  const fields: ChildLaunchFlags = {};
  for (const key of LAUNCH_FLAG_KEYS) {
    const value = source[key];
    if (value !== undefined) fields[key] = value;
  }
  return fields;
}

// Authoritatively merge one record's launch flags onto another: a flag the new record carries
// replaces the old value, and a flag it does not carry is cleared.
export function mergeLaunchFlags(target: ChildLaunchFlags, source: ChildLaunchFlags): void {
  for (const key of LAUNCH_FLAG_KEYS) {
    if (source[key] === undefined) delete target[key];
    else target[key] = source[key];
  }
}

export type VerifiedCaller = { tab: Tab; incarnation: string };

export type ParentageActions = {
  resolveVerified: (record: RetainedChild) => VerifiedCaller | 'rejected' | undefined;
  fallbackTab: () => Tab | undefined;
  project: (record: RetainedChild, placement: Tab, parentIncarnation: string | undefined) => string | undefined;
  assignParent: (record: RetainedChild, verified: VerifiedCaller) => void;
  isClosedRun: (runId: string) => boolean;
  isRunning: (processId: string) => boolean;
};

export function retainedChildOf(frame: ChildCreatedFrame, directory?: string, label?: string): RetainedChild {
  const dir = frame.directory ?? directory;
  return {
    runId: frame.runId, processId: frame.id, caller: frame.caller,
    title: frame.title, harness: frame.harness,
    ...(frame.model !== undefined && { model: frame.model }),
    ...(frame.effort !== undefined && { effort: frame.effort }),
    ...(frame.keepAlive !== undefined && { keepAlive: frame.keepAlive }),
    ...(frame.role !== undefined && { role: frame.role }),
    ...launchFlagFields(frame),
    ...(dir !== undefined && { directory: dir }),
    ...(label !== undefined && { label }),
  };
}

export function frameOfRetained(record: RetainedChild): ChildCreatedFrame {
  return {
    type: 'child-created', id: record.processId, runId: record.runId,
    title: record.title, harness: record.harness, caller: record.caller,
    ...(record.model !== undefined && { model: record.model }),
    ...(record.effort !== undefined && { effort: record.effort }),
    ...(record.keepAlive !== undefined && { keepAlive: record.keepAlive }),
    ...(record.role !== undefined && { role: record.role }),
    ...(record.directory !== undefined && { directory: record.directory }),
    ...launchFlagFields(record),
  };
}

export function resolveVerifiedCaller(
  managers: Managers, entry: RemoteEntry, record: RetainedChild,
): VerifiedCaller | 'rejected' | undefined {
  if (record.caller === record.processId) return 'rejected';
  const owner = managers.pty.ownerOf(record.caller);
  if (owner === undefined || managers.remote.entryOf(owner) !== entry) return undefined;
  const ownerTab = managers.tab.byLabel(owner);
  if (ownerTab === undefined) return 'rejected';
  const child = record.label === undefined ? undefined : managers.tab.byLabel(record.label);
  const valid = child === undefined
    ? validateParentCandidate(managers.tab.tabs, ownerTab)
    : validateParentCandidate(managers.tab.tabs, child, ownerTab);
  return valid ? { tab: ownerTab, incarnation: tabIncarnation(ownerTab) } : 'rejected';
}

export class RemoteChildParentage {
  private readonly retained = new WeakMap<RemoteEntry, Map<string, RetainedChild>>();

  remember(entry: RemoteEntry, record: RetainedChild): RetainedChild {
    const records = this.recordsFor(entry);
    const existing = records.get(record.runId);
    if (existing === undefined) {
      records.set(record.runId, record);
      return record;
    }
    existing.processId = record.processId;
    existing.title = record.title;
    existing.harness = record.harness;
    if (record.model === undefined) delete existing.model;
    else existing.model = record.model;
    if (record.effort === undefined) delete existing.effort;
    else existing.effort = record.effort;
    if (record.keepAlive === undefined) delete existing.keepAlive;
    else existing.keepAlive = record.keepAlive;
    if (record.role === undefined) delete existing.role;
    else existing.role = record.role;
    mergeLaunchFlags(existing, record);
    if (record.caller !== '') existing.caller = record.caller;
    if (record.directory !== undefined) existing.directory = record.directory;
    if (record.label !== undefined) existing.label = record.label;
    return existing;
  }

  update(entry: RemoteEntry, record: RetainedChild): void {
    if (this.recordsFor(entry).has(record.runId)) this.remember(entry, record);
  }

  get(entry: RemoteEntry, runId: string): RetainedChild | undefined {
    return this.retained.get(entry)?.get(runId);
  }

  records(entry: RemoteEntry): RetainedChild[] {
    return [...this.recordsFor(entry).values()];
  }

  clear(entry: RemoteEntry, runId: string): void {
    this.retained.get(entry)?.delete(runId);
  }

  sweep(entry: RemoteEntry, actions: ParentageActions): void {
    for (;;) {
      let progress = false;
      for (const record of this.records(entry)) {
        if (this.step(entry, record, actions)) progress = true;
      }
      if (!progress) return;
    }
  }

  private step(entry: RemoteEntry, record: RetainedChild, actions: ParentageActions): boolean {
    if (this.get(entry, record.runId) === undefined) return false;
    if (actions.isClosedRun(record.runId)) {
      this.clear(entry, record.runId);
      return true;
    }
    const verified = actions.resolveVerified(record);
    return record.label === undefined
      ? this.stepUnprojected(entry, record, verified, actions)
      : this.stepProjected(entry, record, verified, actions);
  }

  private stepProjected(
    entry: RemoteEntry, record: RetainedChild,
    verified: VerifiedCaller | 'rejected' | undefined, actions: ParentageActions,
  ): boolean {
    if (verified === undefined) return false;
    if (verified !== 'rejected') actions.assignParent(record, verified);
    this.clear(entry, record.runId);
    return true;
  }

  private stepUnprojected(
    entry: RemoteEntry, record: RetainedChild,
    verified: VerifiedCaller | 'rejected' | undefined, actions: ParentageActions,
  ): boolean {
    if (actions.isRunning(record.processId)) {
      this.clear(entry, record.runId);
      return true;
    }
    if (verified !== undefined && verified !== 'rejected') {
      if (actions.project(record, verified.tab, verified.incarnation) === undefined) return false;
      if (this.get(entry, record.runId) !== undefined) this.clear(entry, record.runId);
      return true;
    }
    const placement = actions.fallbackTab();
    if (placement === undefined) return false;
    const label = actions.project(record, placement, undefined);
    if (label === undefined) return false;
    if (verified === 'rejected') this.clear(entry, record.runId);
    else if (this.get(entry, record.runId) !== undefined) this.remember(entry, { ...record, label });
    return true;
  }

  private recordsFor(entry: RemoteEntry): Map<string, RetainedChild> {
    const existing = this.retained.get(entry);
    if (existing !== undefined) return existing;
    const records = new Map<string, RetainedChild>();
    this.retained.set(entry, records);
    return records;
  }
}
