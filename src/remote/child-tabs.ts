import { messageBus } from '../bus.js';
import type { SpawnTabOptions } from '../harness/spawn-options.js';
import type { Managers } from '../managers.js';
import { distinctColor } from '../tab/colors.js';
import type { Tab } from '../tab/types.js';
import { uniqueLabel } from '../tab/utils.js';
import type { RemoteEntry } from './attach.js';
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
    const closed = this.closedRuns.get(entry);
    for (const [runId, process] of live) {
      if (process.harness === undefined || closed?.has(runId) === true) continue;
      this.created(entry, {
        type: 'child-created', id: process.id, runId,
        title: process.title ?? process.agentName ?? process.id,
        harness: process.harness,
        caller: process.caller ?? entry.launchLabel ?? '',
      }, process.cwd);
    }
    for (const [runId, child] of children) if (!live.has(runId)) this.close(entry, runId, child);
  }

  // A projected tab's own label was released by the ordinary close walk: drop the map entry so a
  // later frame for the same run cannot address a tab that is gone.
  tabReleased(label: string, entry: RemoteEntry): void {
    const children = this.projected.get(entry);
    if (children === undefined) return;
    for (const [runId, child] of children) {
      if (child.label !== label) continue;
      children.delete(runId);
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
      this.refresh(existing.label, frame);
      return;
    }
    if (this.managers.pty.isRunning(frame.id)) return;
    const caller = this.callerTab(entry, frame.caller);
    if (caller === undefined) return;
    const label = uniqueLabel(this.managers.tab.tabs, frame.title);
    children.set(frame.runId, { processId: frame.id, label, ...(directory !== undefined && { directory }) });
    if (!this.managers.remote.attach(label, caller.label)) { children.delete(frame.runId); return; }
    this.managers.harness.attachRemote(this.options(entry, frame, label, caller, directory));
    // A replayed close claimed while the PTY registered above can close the tab before the session
    // is recorded: reap the session it left behind rather than clearing busy on a tab that is gone.
    if (!children.has(frame.runId)) { this.managers.pty.closeTab(label); return; }
    this.managers.tab.clearBusy(label);
  }

  private refresh(label: string, frame: ChildCreatedFrame): void {
    const tab = this.managers.tab.byLabel(label);
    if (tab?.harness === undefined) return;
    tab.harness.name = frame.harness;
    tab.harness.status = 'running';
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
    if (child !== undefined) this.close(entry, frame.runId, child);
  }

  private close(entry: RemoteEntry, runId: string, child: ProjectedChild): void {
    this.children(entry).delete(runId);
    const closed = this.closedRuns.get(entry) ?? new Set<string>();
    closed.add(runId);
    this.closedRuns.set(entry, closed);
    entry.channel.detach(child.processId);
    const index = this.managers.tab.findIndex(child.label);
    if (index !== -1) void this.managers.tab.closeTab(index);
  }

  // The far host names the caller by its process id there, which is the PTY id this side registered
  // it under. Only a tab holding this same entry can be the caller; anything else is the launch tab.
  private callerTab(entry: RemoteEntry, caller: string): Tab | undefined {
    const owner = this.managers.pty.ownerOf(caller);
    if (owner !== undefined && this.managers.remote.entryOf(owner) === entry) return this.managers.tab.byLabel(owner);
    return entry.launchLabel === undefined ? undefined : this.managers.tab.byLabel(entry.launchLabel);
  }

  private options(
    entry: RemoteEntry, frame: ChildCreatedFrame, label: string, caller: Tab, directory?: string,
  ): SpawnTabOptions {
    return {
      name: frame.harness, label,
      cwd: directory ?? this.managers.tab.cwdOf(caller.label) ?? this.managers.tab.launchDir,
      workspaceDir: undefined, offline: false,
      group: caller.group, groupColor: caller.groupColor,
      dotColor: distinctColor(this.managers.tab.tabs.map((tab) => tab.dotColor)),
      autoApprove: false, autoResume: false, browser: false,
      remote: entry.address,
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
