import type { Managers } from '../../managers.js';
import { validateParentCandidate } from '../../tab/hierarchy.js';
import { tabIncarnation } from '../../tab/runtime.js';
import type { Tab } from '../../tab/types.js';
import type { RemoteEntry } from '../attach.js';
import type { ChildCreatedFrame } from '../frame/decode/child.js';
import { childOptionFields, childOptionKeys, replaceChildOptions, type ChildDescriptor } from './descriptor.js';

export type RetainedChild = ChildDescriptor & {
  runId: string;
  processId: string;
  label?: string;
};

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
    ...childOptionFields({ ...frame, directory: dir }),
    ...(label !== undefined && { label }),
  };
}

export function frameOfRetained(record: RetainedChild): ChildCreatedFrame {
  return {
    type: 'child-created', id: record.processId, runId: record.runId,
    title: record.title, harness: record.harness, caller: record.caller,
    ...childOptionFields(record),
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
    replaceChildOptions(existing, { ...record, directory: record.directory ?? existing.directory }, childOptionKeys);
    if (record.caller !== '') existing.caller = record.caller;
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
