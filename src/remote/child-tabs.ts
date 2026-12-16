import { messageBus } from '../bus.js';
import type { SpawnTabOptions } from '../harness/spawn-options.js';
import type { Managers } from '../managers.js';
import { distinctColor } from '../tab/colors.js';
import { centerPane, isCenterActionTab } from '../tab/placement.js';
import type { Tab } from '../tab/types.js';
import { uniqueLabel } from '../tab/utils.js';
import type { RemoteEntry } from './attach.js';
import { placeBranchUnderCaller } from '../tab/branch-placement.js';
import {
  RemoteChildParentage, frameOfRetained, retainedChildOf, resolveVerifiedCaller, type RetainedChild, type VerifiedCaller,
} from './child-parentage.js';
import type { ChildClosedFrame, ChildCreatedFrame, ChildStateFrame, RemoteChildFrame } from './frame/decode-child.js';
import type { RemoteProcessState } from './protocol-frames.js';

// The caller-side projection of delegated children. The far side owns each run's record; this side
// owns only a view: one harness tab per run, keyed by the stable run id, whose terminal is the
// child's far-side process id carried over the caller's existing channel. A creation frame for a
// run that is already projected updates that tab, and the Attach inventory is the authoritative
// set, so reconciliation adds what is missing, updates what matches, and closes what is absent.

export type ProjectedChild = { processId: string; label: string; directory?: string };

export class RemoteChildTabs {
  private readonly projected = new WeakMap<RemoteEntry, Map<string, ProjectedChild>>();
  // Runs whose projected tab this side already closed: an inventory read before their child's
  // process exited must not open them again.
  private readonly closedRuns = new WeakMap<RemoteEntry, Set<string>>();
  private readonly parentage = new RemoteChildParentage();

  constructor(private readonly managers: Managers) {}

  frame(entry: RemoteEntry, frame: RemoteChildFrame): void {
    if (frame.type === 'child-created') { this.created(entry, frame); return; }
    if (frame.type === 'child-state') { this.state(entry, frame); return; }
    this.closed(entry, frame);
  }

  reconcile(entry: RemoteEntry, processes: readonly RemoteProcessState[]): void {
    const children = this.children(entry);
    const live = new Map<string, RemoteProcessState>();
    for (const process of processes) if (process.runId !== undefined) live.set(process.runId, process);
    for (const record of this.parentage.records(entry)) {
      if (!live.has(record.runId)) this.parentage.clear(entry, record.runId);
    }
    const closed = this.closedRuns.get(entry);
    for (const [runId, process] of live) {
      if (process.harness === undefined || closed?.has(runId) === true) continue;
      this.created(entry, {
        type: 'child-created', id: process.id, runId,
        title: process.title ?? process.agentName ?? process.id,
        harness: process.harness,
        caller: process.caller ?? entry.launchLabel ?? '',
        ...(process.model !== undefined && { model: process.model }),
        ...(process.effort !== undefined && { effort: process.effort }),
        ...(process.role !== undefined && { role: process.role }),
      }, process.cwd);
    }
    for (const [runId, child] of children) if (!live.has(runId)) this.close(entry, runId, child);
    this.sweepParentage(entry);
  }

  // A projected tab's own label was released by the ordinary close walk: drop the map entry so a
  // later frame for the same run cannot address a tab that is gone.
  tabReleased(label: string, entry: RemoteEntry): void {
    const children = this.projected.get(entry);
    if (children === undefined) return;
    for (const [runId, child] of children) {
      if (child.label !== label) continue;
      children.delete(runId);
      this.parentage.clear(entry, runId);
      entry.channel.detach(child.processId);
      return;
    }
  }

  // The projection's record for one tab label: the child it stands for and the run clone the
  // Attach inventory has named, when one was ever read. Undefined for the caller's own tab.
  childOf(entry: RemoteEntry, label: string): ProjectedChild | undefined {
    const children = this.projected.get(entry);
    if (children === undefined) return undefined;
    for (const child of children.values()) if (child.label === label) return child;
    return undefined;
  }

  private created(entry: RemoteEntry, frame: ChildCreatedFrame, directory?: string): void {
    const children = this.children(entry);
    const existing = children.get(frame.runId);
    if (existing !== undefined) {
      if (directory !== undefined) {
        existing.directory = directory;
        this.managers.tab.setCwd(existing.label, directory);
      }
      this.parentage.update(entry, retainedChildOf(frame, directory, existing.label));
      this.refresh(existing.label, frame);
      this.sweepParentage(entry);
      return;
    }
    if (this.managers.pty.isRunning(frame.id)) return;
    this.parentage.remember(entry, retainedChildOf(frame, directory));
    this.sweepParentage(entry);
  }

  private project(
    entry: RemoteEntry, record: RetainedChild, placement: Tab, parentIncarnation: string | undefined,
  ): string | undefined {
    const children = this.children(entry);
    const existing = children.get(record.runId);
    if (existing !== undefined) return existing.label;
    const frame = frameOfRetained(record);
    const label = uniqueLabel(this.managers.tab.tabs, record.title);
    children.set(record.runId, {
      processId: record.processId, label,
      ...(record.directory !== undefined && { directory: record.directory }),
    });
    if (!this.managers.remote.attach(label, placement.label)) { children.delete(record.runId); return undefined; }
    this.managers.harness.attachRemote(this.options(entry, frame, label, placement, record.directory, parentIncarnation));
    // A replayed close claimed while the PTY registered above can close the tab before the session
    // is recorded: reap the session it left behind rather than clearing busy on a tab that is gone.
    if (!children.has(record.runId)) { this.managers.pty.closeTab(label); return undefined; }
    this.managers.tab.clearBusy(label);
    return label;
  }

  private sweepParentage(entry: RemoteEntry): void {
    this.parentage.sweep(entry, {
      resolveVerified: (record) => resolveVerifiedCaller(this.managers, entry, record),
      fallbackTab: () => this.launchFallbackTab(entry),
      project: (record, placement, parentIncarnation) => this.project(entry, record, placement, parentIncarnation),
      assignParent: (record, verified) => this.assignParent(record, verified),
      isClosedRun: (runId) => this.closedRuns.get(entry)?.has(runId) === true,
      isRunning: (processId) => this.managers.pty.isRunning(processId),
    });
  }

  private assignParent(record: RetainedChild, verified: VerifiedCaller): void {
    if (record.label === undefined) return;
    if (!placeBranchUnderCaller(this.managers.tab, record.label, verified.tab.label, verified.incarnation)) return;
    const tab = this.managers.tab.byLabel(record.label);
    if (tab?.harness !== undefined) {
      tab.harness.name = frameOfRetained(record).harness;
      tab.harness.status = 'running';
    }
    messageBus.emit('state', { type: 'dirty' });
  }

  private refresh(label: string, frame: ChildCreatedFrame): void {
    const tab = this.managers.tab.byLabel(label);
    if (tab?.harness === undefined) return;
    tab.harness.name = frame.harness;
    tab.harness.status = 'running';
    if (frame.model === undefined) delete tab.harness.model;
    else tab.harness.model = frame.model;
    if (frame.effort === undefined) delete tab.harness.effort;
    else tab.harness.effort = frame.effort;
    if (frame.role === undefined) delete tab.harness.role;
    else tab.harness.role = frame.role;
    messageBus.emit('state', { type: 'dirty', tab: label });
  }

  private state(entry: RemoteEntry, frame: ChildStateFrame): void {
    const child = this.children(entry).get(frame.runId);
    if (child === undefined) return;
    const tab = this.managers.tab.byLabel(child.label);
    if (tab === undefined) return;
    if (frame.state === 'blocked') this.managers.tab.addBusy(child.label);
    else this.managers.tab.clearBusy(child.label);
    if (tab.harness !== undefined) tab.harness.status = 'running';
    messageBus.emit('state', { type: 'dirty', tab: child.label });
  }

  private closed(entry: RemoteEntry, frame: ChildClosedFrame): void {
    const child = this.children(entry).get(frame.runId);
    if (child !== undefined) {
      this.close(entry, frame.runId, child);
      return;
    }
    if (this.parentage.get(entry, frame.runId) === undefined) return;
    this.parentage.clear(entry, frame.runId);
    this.recordClosed(entry, frame.runId);
  }

  private close(entry: RemoteEntry, runId: string, child: ProjectedChild): void {
    this.parentage.clear(entry, runId);
    this.children(entry).delete(runId);
    this.recordClosed(entry, runId);
    entry.channel.detach(child.processId);
    const index = this.managers.tab.findIndex(child.label);
    if (index !== -1) void this.managers.tab.closeTab(index);
  }

  private recordClosed(entry: RemoteEntry, runId: string): void {
    const closed = this.closedRuns.get(entry) ?? new Set<string>();
    closed.add(runId);
    this.closedRuns.set(entry, closed);
  }

  private launchFallbackTab(entry: RemoteEntry): Tab | undefined {
    return entry.launchLabel === undefined ? undefined : this.managers.tab.byLabel(entry.launchLabel);
  }

  private options(
    entry: RemoteEntry, frame: ChildCreatedFrame, label: string, caller: Tab,
    directory?: string, parentIncarnation?: string,
  ): SpawnTabOptions {
    return {
      name: frame.harness, label,
      cwd: directory ?? this.managers.tab.cwdOf(caller.label) ?? this.managers.tab.launchDir,
      workspaceDir: undefined, offline: false,
      group: caller.group, groupColor: caller.groupColor,
      dotColor: distinctColor(this.managers.tab.tabs.map((tab) => tab.dotColor)),
      autoApprove: false, autoResume: false, browser: false,
      ...(frame.model !== undefined && { model: frame.model }),
      ...(frame.effort !== undefined && { effort: frame.effort }),
      ...(frame.role !== undefined && { role: frame.role }),
      remote: entry.address,
      ...(parentIncarnation !== undefined && { parentIncarnation }),
      ...(parentIncarnation !== undefined && isCenterActionTab(caller) && { pane: centerPane(caller) }),
      projection: { channel: entry.channel, processId: frame.id },
      background: { report: () => {} },
    };
  }

  private children(entry: RemoteEntry): Map<string, ProjectedChild> {
    const existing = this.projected.get(entry);
    if (existing !== undefined) return existing;
    const children = new Map<string, ProjectedChild>();
    this.projected.set(entry, children);
    return children;
  }
}
