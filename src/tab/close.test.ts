import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { closeTabOp } from './close.js';
import { makeTab } from './index.js';
import type { Tab } from './types.js';
import { messageBus } from '../bus.js';
import { MANAGER_TAB_RELEASE, type Managers } from '../managers.js';
import { tabRuntime } from './runtime.js';

function makeManagers(): Managers {
  const managers: Record<string, unknown> = {
    agent: { closeCaller: vi.fn(), closeMonitor: vi.fn() },
    workspace: { release: vi.fn(), cancel: vi.fn() },
    tab: { deleteBusy: vi.fn() },
  };
  for (const name of MANAGER_TAB_RELEASE) managers[name] = { closeTab: vi.fn() };
  (managers.database as Record<string, unknown>).closeAll = vi.fn();
  return managers as unknown as Managers;
}

function close(
  tabs: Tab[], index: number, managers: Managers, members?: Tab[],
): { applied: boolean; nextTabs: Tab[] | undefined; promise: Promise<void> | undefined } {
  const result: { applied: boolean; nextTabs: Tab[] | undefined; promise: Promise<void> | undefined } = {
    applied: false, nextTabs: undefined, promise: undefined,
  };
  result.promise = closeTabOp(
    tabs, 0, index, managers, new Map(), () => {}, vi.fn<() => number | undefined>(),
    (nextTabs) => { result.applied = true; result.nextTabs = nextTabs; },
    undefined, members,
  );
  return result;
}

// Closing the last non-docked tab is `quit` by another name: it exits before releasing anything.
describe('closeTabOp', () => {
  let emit: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    emit = vi.spyOn(messageBus, 'emit');
  });

  afterEach(() => {
    emit.mockRestore();
  });

  it('exits on the last non-docked tab without releasing it', () => {
    const managers = makeManagers();

    const { applied } = close([makeTab('main', 'red')], 0, managers);

    expect(managers.agent.closeCaller).toHaveBeenCalledWith(expect.objectContaining({ label: 'main' }));
    expect(emit).toHaveBeenCalledWith('app', { type: 'exit' });
    expect(applied).toBe(false);
    for (const name of MANAGER_TAB_RELEASE) expect(managers[name].closeTab).not.toHaveBeenCalled();
  });

  it('destructively releases a hidden system tab without treating it as the last user tab', () => {
    const managers = makeManagers();
    const system: Tab = { ...makeTab('system', 'blue'), hidden: true, systemShell: true };

    const { applied } = close([makeTab('main', 'red'), system], 1, managers);

    expect(emit).not.toHaveBeenCalledWith('app', { type: 'exit' });
    expect(applied).toBe(true);
    expect(managers.shell.closeTab).toHaveBeenCalledWith('system');
  });

  it('releases a tab that is not the last, without exiting', () => {
    const managers = makeManagers();

    const { applied } = close([makeTab('main', 'red'), makeTab('bob', 'blue')], 1, managers);

    expect(emit).not.toHaveBeenCalledWith('app', { type: 'exit' });
    expect(applied).toBe(true);
    expect(managers.shell.closeTab).toHaveBeenCalledWith('bob');
  });

  it('detaches a closing monitor without terminating its owning run', () => {
    const managers = makeManagers();
    const monitor: Tab = { ...makeTab('agent-monitor', 'blue'), view: 'monitor' };

    close([makeTab('main', 'red'), monitor], 1, managers);

    expect(managers.agent.closeMonitor).toHaveBeenCalledWith('agent-monitor');
    expect(managers.agent.closeCaller).toHaveBeenCalledWith(monitor);
  });

  // A docked tab never counts toward the last-tab rule, so one center tab remaining is no reason to
  // close the app-wide SQLite connections.
  it('closes a docked tab beside the one center tab without exiting or closing every database', () => {
    const managers = makeManagers();
    const docked: Tab = { ...makeTab('files', 'green'), dock: 'left' };

    const { applied } = close([makeTab('main', 'red'), docked], 1, managers);

    expect(emit).not.toHaveBeenCalledWith('app', { type: 'exit' });
    expect(applied).toBe(true);
    expect(managers.database.closeAll).not.toHaveBeenCalled();
    expect(managers.fileNavigator.closeTab).toHaveBeenCalledWith('files');
  });

  it('closes every member passed in, in member order, and leaves siblings alone', async () => {
    const managers = makeManagers();
    const root = makeTab('root', 'red');
    const child: Tab = { ...makeTab('child', 'blue'), parentIncarnation: 'root-incarnation' };
    const grandchild: Tab = {
      ...makeTab('grandchild', 'green'), parentIncarnation: 'child-incarnation', view: 'monitor',
    };
    const sibling = makeTab('sibling', 'yellow');
    const tabs = [root, child, grandchild, sibling];

    const { applied, nextTabs, promise } = close(tabs, 1, managers, [child, grandchild]);
    await promise;

    expect(applied).toBe(true);
    expect(nextTabs?.map((tab) => tab.label)).toEqual(['root', 'sibling']);
    expect(managers.agent.closeCaller.mock.calls.map((call) => call[0].label)).toEqual(['child', 'grandchild']);
    expect(managers.agent.closeMonitor).toHaveBeenCalledWith('grandchild');
    expect(managers.shell.closeTab.mock.calls.map((call) => call[0])).toEqual(['child', 'grandchild']);
    expect(managers.pty.closeTab.mock.calls.map((call) => call[0])).toEqual(['child', 'grandchild']);
  });

  it('releases every member and applies the removal before rejecting with one flattened aggregate', async () => {
    const managers = makeManagers();
    const root = makeTab('root', 'red');
    const child: Tab = { ...makeTab('child', 'blue'), parentIncarnation: 'root-incarnation' };
    const grandchild: Tab = { ...makeTab('grandchild', 'green'), parentIncarnation: 'child-incarnation' };
    const sibling = makeTab('sibling', 'yellow');
    const tabs = [root, child, grandchild, sibling];
    vi.mocked(managers.shell.closeTab).mockImplementation((label) => {
      if (label === 'child') throw new Error('child shell failed');
    });
    vi.mocked(managers.pty.closeTab).mockImplementation((label) => {
      if (label === 'grandchild') throw new Error('grandchild pty failed');
    });

    const { applied, nextTabs, promise } = close(tabs, 1, managers, [child, grandchild]);

    expect(applied).toBe(true);
    expect(nextTabs?.map((tab) => tab.label)).toEqual(['root', 'sibling']);
    let failure: unknown;
    try {
      await promise;
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors.map((error) => (error as Error).message))
      .toEqual(['child shell failed', 'grandchild pty failed']);
    expect(managers.shell.closeTab).toHaveBeenCalledWith('grandchild');
    expect(managers.pty.closeTab).toHaveBeenCalledWith('child');
  });

  it('does not call agents or release an already-claimed member, but still removes it', async () => {
    const managers = makeManagers();
    const root = makeTab('root', 'red');
    const child: Tab = { ...makeTab('child', 'blue'), parentIncarnation: 'root-incarnation' };
    const grandchild: Tab = { ...makeTab('grandchild', 'green'), parentIncarnation: 'child-incarnation' };
    tabRuntime(grandchild).closing = true;
    const sibling = makeTab('sibling', 'yellow');
    const tabs = [root, child, grandchild, sibling];

    const { nextTabs, promise } = close(tabs, 1, managers, [child, grandchild]);
    await promise;

    expect(managers.agent.closeCaller.mock.calls.map((call) => call[0].label)).toEqual(['child']);
    expect(managers.shell.closeTab.mock.calls.map((call) => call[0])).toEqual(['child']);
    expect(nextTabs?.map((tab) => tab.label)).toEqual(['root', 'sibling']);
  });

  it('does not release a member twice when a release walk reentrantly closes it', async () => {
    const managers = makeManagers();
    const root = makeTab('root', 'red');
    const child: Tab = { ...makeTab('child', 'blue'), parentIncarnation: 'root-incarnation' };
    const grandchild: Tab = { ...makeTab('grandchild', 'green'), parentIncarnation: 'child-incarnation' };
    const sibling = makeTab('sibling', 'yellow');
    const tabs = [root, child, grandchild, sibling];
    let innerApplied = false;
    let innerResult: Promise<void> | undefined;
    let innerAttempted = false;
    vi.mocked(managers.shell.closeTab).mockImplementation((label) => {
      if (label !== 'child' || innerAttempted) return;
      innerAttempted = true;
      innerResult = closeTabOp(
        tabs, 0, tabs.findIndex((tab) => tab.label === 'grandchild'), managers, new Map(),
        () => {}, vi.fn<() => number | undefined>(), () => { innerApplied = true; }, undefined, [grandchild],
      );
    });

    const { applied, nextTabs, promise } = close(tabs, 1, managers, [child, grandchild]);
    await promise;

    expect(innerResult).toBeUndefined();
    expect(innerApplied).toBe(false);
    expect(applied).toBe(true);
    expect(nextTabs?.map((tab) => tab.label)).toEqual(['root', 'sibling']);
    expect(managers.agent.closeCaller.mock.calls.map((call) => call[0].label)).toEqual(['child', 'grandchild']);
    expect(managers.shell.closeTab.mock.calls.map((call) => call[0])).toEqual(['child', 'grandchild']);
  });

  it('runs agent calls for the whole subtree, then exits on the last qualifying root without releasing', () => {
    const managers = makeManagers();
    const root = makeTab('root', 'red');
    const child: Tab = { ...makeTab('child', 'blue'), parentIncarnation: 'root-incarnation' };
    const grandchild: Tab = { ...makeTab('grandchild', 'green'), parentIncarnation: 'child-incarnation' };
    const tabs = [root, child, grandchild];

    const { applied, promise } = close(tabs, 0, managers, [root, child, grandchild]);

    expect(promise).toBeUndefined();
    expect(managers.agent.closeCaller.mock.calls.map((call) => call[0].label))
      .toEqual(['root', 'child', 'grandchild']);
    expect(emit).toHaveBeenCalledWith('app', { type: 'exit' });
    expect(applied).toBe(false);
    for (const name of MANAGER_TAB_RELEASE) expect(managers[name].closeTab).not.toHaveBeenCalled();
  });

  it('cancels a provisioning descendant workspace once when its ancestor closes', async () => {
    const managers = makeManagers();
    const root = makeTab('root', 'red');
    const child: Tab = {
      ...makeTab('child', 'blue'),
      parentIncarnation: 'root-incarnation',
      workspaceDir: '/tmp/child-clone',
      workspaceCancel: vi.fn(),
    };
    const sibling = makeTab('sibling', 'yellow');
    const tabs = [root, child, sibling];

    const { nextTabs, promise } = close(tabs, 0, managers, [root, child]);
    await promise;

    expect(child.workspaceCancel).toHaveBeenCalledTimes(1);
    expect(managers.workspace.cancel).not.toHaveBeenCalledWith('child');
    expect(managers.workspace.release).toHaveBeenCalledTimes(1);
    expect(managers.workspace.release).toHaveBeenCalledWith('/tmp/child-clone');
    expect(nextTabs?.map((tab) => tab.label)).toEqual(['sibling']);
  });
});
