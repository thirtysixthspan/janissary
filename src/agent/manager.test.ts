import { afterEach, describe, expect, it, vi } from 'vitest';
import { messageBus } from '../bus.js';
import { createControllerTestProject } from '../controller/test-project.js';
import { tabRuntime } from '../tab/runtime.js';
import { seedRootTab } from '../tab/root-tab-test-fixture.js';
import { makeTab } from '../tab/index.js';
import type { AgentRunView, AgentSnapshot } from './types.js';
import { AgentRun, type AgentAcpCaller } from './run.js';
import { createRunCompletion, trackChildRun } from './nested-run.js';

const snapshot: AgentSnapshot = Object.freeze({ taskPath: '/task.md', taskText: 'captured task', skills: [], grants: [] });
const project = createControllerTestProject();
afterEach(async () => { await project.dispose(); });

function setup() {
  const controller = project.create();
  const caller = seedRootTab(controller.managers.tab);
  const captured = controller.managers.agent.captureCaller(caller);
  const acpCaller: AgentAcpCaller = { role: 'ask', sessionIdentity: 'acp-session-1', callerId: 'provider-caller-1' };
  return { controller, caller, captured, acpCaller, manager: controller.managers.agent };
}

describe('AgentRunManager', () => {
  it('validates record provenance before acquiring an optional workspace lease', () => {
    const { manager, captured, controller } = setup();
    const acquire = vi.spyOn(controller.managers.workspace, 'acquireAgentLease');
    expect(() => manager.create({ caller: captured, snapshot: { ...snapshot, taskPath: '' }, workspaceDir: '/unused' }))
      .toThrow('Invalid ACP record source.');
    expect(acquire).not.toHaveBeenCalled();
    expect(manager.runs.size).toBe(0);
    expect(controller.managers.acpRecords.rows()).toEqual([]);
  });

  it('copies caller name and original task selector before later renames and snapshot resolution', async () => {
    const { manager, caller, controller } = setup();
    caller.title = 'Original';
    const captured = manager.captureCaller(caller);
    caller.title = 'Renamed';
    const run = manager.create({ caller: captured, snapshot, model: 'explicit/unknown' });
    run.setSnapshot({ ...snapshot, taskPath: '/resolved/other.md' });
    await manager.finish(run.id, 'failed');
    expect(controller.managers.acpRecords.window(run.recordId!)).toMatchObject({
      status: 'Failed', ownerName: 'Original', model: 'explicit/unknown', runId: run.id,
      source: { taskPath: '/task.md' }, blocks: [],
    });
  });

  it('captures the execution host on a remote run record and none on a local one', async () => {
    const { manager, captured, controller } = setup();
    const remote = manager.create({ caller: captured, snapshot, executionHost: 'build-box' });
    const local = manager.create({ caller: captured, snapshot });
    const rows = controller.managers.acpRecords.rows();
    expect(rows.find((row) => row.id === remote.recordId)).toMatchObject({ host: 'build-box' });
    expect(rows.find((row) => row.id === local.recordId)).not.toHaveProperty('host');
    await manager.finish(remote.id, 'terminated');
    await manager.finish(local.id, 'terminated');
  });

  it('records each run as owned by its caller tab, after the run ends too', async () => {
    const { manager, caller, captured } = setup();
    const run = manager.create({ caller: captured, snapshot });
    await manager.finish(run.id, 'completed');
    expect(tabRuntime(caller).acpRecordIds?.has(run.recordId!)).toBe(true);
  });

  it('does not terminate an old caller run when a reused label closes', async () => {
    const { manager, caller, captured, controller } = setup();
    const run = manager.create({ caller: captured, snapshot });
    const replacement = makeTab(caller.label, '#abc');
    controller.managers.tab.tabs = [replacement];
    manager.captureCaller(replacement);
    manager.closeCaller(replacement);
    expect(run.outcome).toBeUndefined();
    expect(controller.managers.acpRecords.window(run.recordId!)?.status).toBe('Running');
    await manager.finish(run.id, 'terminated');
  });
  it('gives concurrent runs distinct ids and independent snapshots and abort state', () => {
    const { manager, captured } = setup();
    const first = manager.create({ caller: captured, snapshot });
    const second = manager.create({ caller: captured, snapshot });

    expect(first.id).not.toBe(second.id);
    expect(first.recordId).not.toBe(second.recordId);
    expect(first.recordId).not.toBe(first.id);
    expect(first.snapshot).toEqual(snapshot);
    expect(first.snapshot).not.toBe(snapshot);
    expect(Object.isFrozen(first.snapshot)).toBe(true);
    expect(first.abortController).not.toBe(second.abortController);
    expect(manager.runs.size).toBe(2);
  });

  it('keeps the first completion, failure, or termination outcome and cleans once', async () => {
    const { manager, captured } = setup();
    const run = manager.create({ caller: captured, snapshot });
    const cleanup = vi.fn();
    run.addResource('resource-1', cleanup);

    const completed = manager.finish(run.id, 'completed');
    const failed = manager.finish(run.id, 'failed');
    await Promise.all([completed, failed]);

    expect(run.outcome).toBe('completed');
    expect(manager['managers'].acpRecords.window(run.recordId!)?.status).toBe('Completed');
    expect(cleanup).toHaveBeenCalledOnce();
    expect(manager.runs).toHaveProperty('size', 0);
  });

  it('settles a partial outcome once through the manager and cleans once', async () => {
    const { manager, captured, controller } = setup();
    const run = manager.create({ caller: captured, snapshot });
    const cleanup = vi.fn();
    run.addResource('resource-1', cleanup);

    const partial = manager.finish(run.id, 'partial');
    const failed = manager.finish(run.id, 'failed');
    await Promise.all([partial, failed]);

    expect(run.outcome).toBe('partial');
    expect(run.view().status).toBe('Partial');
    expect(controller.managers.acpRecords.window(run.recordId!)?.status).toBe('Partial');
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it('broadcasts a caller-owned run when it starts and again when it finishes', async () => {
    const { manager, captured, controller } = setup();
    const rowsAtBroadcast: string[][] = [];
    const subscription = messageBus.on('state', 'dirty', () => {
      rowsAtBroadcast.push(
        controller.managers.connection.connectionsFor(captured.label)
          .filter((row) => row.text.startsWith('Agent: '))
          .map((row) => row.text),
      );
    });
    try {
      const run = manager.create({ caller: captured, snapshot });
      expect(rowsAtBroadcast).toEqual([['Agent: task.md']]);
      expect(controller.managers.connection.connectionsFor(captured.label)).toContainEqual({
        text: 'Agent: task.md', kind: 'acp', recordId: run.recordId,
      });

      await manager.finish(run.id, 'completed');
      expect(rowsAtBroadcast).toEqual([['Agent: task.md'], []]);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('broadcasts a subagent caller-owned popup row titled from its captured task', async () => {
    const { manager, captured, controller } = setup();
    const rowsAtBroadcast: string[][] = [];
    const subscription = messageBus.on('state', 'dirty', () => {
      rowsAtBroadcast.push(
        controller.managers.connection.connectionsFor(captured.label)
          .filter((row) => row.text.startsWith('Subagent: '))
          .map((row) => row.text),
      );
    });
    try {
      const run = manager.create({ caller: captured, snapshot, subagentRole: 'research' });
      expect(rowsAtBroadcast).toEqual([['Subagent: task.md']]);
      expect(controller.managers.connection.connectionsFor(captured.label)).toContainEqual({
        text: 'Subagent: task.md', kind: 'acp', recordId: run.recordId,
      });
      await manager.finish(run.id, 'completed');
      expect(rowsAtBroadcast.at(-1)).toEqual([]);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('names a live task module run after its directory in the caller row and the default command', async () => {
    const { manager, captured, controller } = setup();
    const run = manager.create({ caller: captured, snapshot: { ...snapshot, taskPath: 'ai/tasks/demo/task.md' } });
    expect(controller.managers.connection.connectionsFor(captured.label)).toContainEqual({
      text: 'Agent: demo', kind: 'acp', recordId: run.recordId,
    });
    expect(run.view().command).toBe('agent execute demo');
    await manager.finish(run.id, 'completed');
  });

  it('broadcasts the caller row gone when a monitored run finishes and stays retained for the monitor', async () => {
    const { manager, captured, controller } = setup();
    const rowsAtBroadcast: string[][] = [];
    const subscription = messageBus.on('state', 'dirty', () => {
      rowsAtBroadcast.push(
        controller.managers.connection.connectionsFor(captured.label)
          .filter((row) => row.text.startsWith('Agent: '))
          .map((row) => row.text),
      );
    });
    try {
      const run = manager.create({ caller: captured, snapshot });
      manager.attachMonitor(run.id, 'monitor-1');

      await manager.finish(run.id, 'completed');

      expect(manager.runs.has(run.id)).toBe(true);
      expect(rowsAtBroadcast.at(-1)).toEqual([]);
    } finally {
      subscription.unsubscribe();
    }
  });

  it.each(['completed', 'failed', 'terminated'] as const)('closes only run-created tabs after %s', async (outcome) => {
    const { manager, caller, controller } = setup();
    const run = manager.create({ caller: manager.captureCaller(caller), snapshot });
    const created = makeTab(`created-${outcome}`, '#ccc', 2);
    controller.managers.tab.insertTabInGroup(created);
    manager.trackCreatedTab(run.id, created.label);

    await manager.finish(run.id, outcome);

    expect(controller.managers.tab.byLabel(created.label)).toBeUndefined();
    expect(controller.managers.tab.byLabel(caller.label)?.label).toBe(caller.label);
  });

  it('leaves an existing tab and its runtime usable after the run ends', async () => {
    const { manager, caller, controller } = setup();
    const run = manager.create({ caller: manager.captureCaller(caller), snapshot });
    const existing = makeTab('existing-tab', '#bbb', 2);
    controller.managers.tab.tabs.push(existing);

    await manager.finish(run.id, 'completed');

    expect(controller.managers.tab.byLabel(existing.label)?.runtime?.closing).toBeUndefined();
    expect(controller.managers.tab.byLabel(caller.label)?.label).toBe(caller.label);
  });

  it('does not close a later tab that reuses an owned tab label', async () => {
    const { manager, caller, controller } = setup();
    const run = manager.create({ caller: manager.captureCaller(caller), snapshot });
    const created = makeTab('reused-label', '#ccc', 2);
    controller.managers.tab.tabs.push(created);
    manager.trackCreatedTab(run.id, created.label);
    const createdIndex = controller.managers.tab.tabs.findIndex((tab) => tab.label === created.label);
    controller.managers.tab.tabs.splice(createdIndex, 1);
    const replacement = makeTab(created.label, '#bbb', 2);
    controller.managers.tab.tabs.push(replacement);

    await manager.finish(run.id, 'completed');

    expect(controller.managers.tab.byLabel(created.label)?.runtime).toBe(replacement.runtime);
  });

  it('waits for an owned tab workspace release before run cleanup settles', async () => {
    const { manager, caller, controller } = setup();
    const run = manager.create({ caller: manager.captureCaller(caller), snapshot });
    const created = makeTab('owned-workspace', '#ccc', 2, [], [], '/repo/clone');
    controller.managers.tab.tabs.push(created);
    manager.trackCreatedTab(run.id, created.label);
    const release = Promise.withResolvers<void>();
    const releaseWorkspace = vi.fn(() => release.promise);
    Object.assign(controller.managers.workspace, { release: releaseWorkspace });
    const finishing = manager.finish(run.id, 'completed');
    let settled = false;
    const observeSettlement = async () => {
      await finishing;
      settled = true;
    };
    const observed = observeSettlement();

    await vi.waitFor(() => expect(controller.managers.tab.byLabel(created.label)).toBeUndefined());
    await vi.waitFor(() => expect(releaseWorkspace).toHaveBeenCalledWith('/repo/clone'));
    expect(settled).toBe(false);

    release.resolve();
    await observed;
    expect(settled).toBe(true);
  });

  it('terminates runs when their captured caller closes, including the last tab', async () => {
    const { manager, captured, caller, controller } = setup();
    const run = manager.create({ caller: captured, snapshot });
    const released = vi.fn();
    run.addResource('process-1', released);

    manager.closeCaller(caller);
    await run.finish('terminated');
    expect(run.abortController.signal.aborted).toBe(true);
    expect(released).toHaveBeenCalledOnce();
    controller.shutdown();
  });

  it('aborts child runs and awaits their operation cleanup before finishing the parent', async () => {
    const { manager, captured } = setup();
    const parent = manager.create({ caller: captured, snapshot });
    const child = manager.create({ caller: captured, snapshot });
    const completion = createRunCompletion();
    trackChildRun(parent, child, manager['managers'], completion.promise);
    let settled = false;

    const cleanup = (async () => {
      await manager.finish(parent.id, 'terminated');
      settled = true;
    })();
    await Promise.resolve();
    expect(child.abortController.signal.aborted).toBe(true);
    expect(manager['managers'].acpRecords.window(child.recordId!)?.status).toBe('Terminated');
    expect(settled).toBe(false);

    completion.resolve();
    await cleanup;
    expect(settled).toBe(true);
    expect(manager.runs.has(child.id)).toBe(false);
  });

  it('does not terminate a run when its monitor detaches', async () => {
    const { manager, captured } = setup();
    const run = manager.create({ caller: captured, snapshot });
    manager.attachMonitor(run.id, 'monitor-1');
    manager.closeMonitor('monitor-1');

    expect(run.monitorIds.size).toBe(0);
    expect(run.outcome).toBeUndefined();
    expect(manager['managers'].acpRecords.window(run.recordId!)?.status).toBe('Running');
    expect(run.abortController.signal.aborted).toBe(false);
    await manager.finish(run.id, 'completed');
  });

  it('retains the final run projection until its monitor detaches', async () => {
    const { manager, captured } = setup();
    const run = manager.create({ caller: captured, snapshot });
    manager.attachMonitor(run.id, 'monitor-1');
    run.reportActivity('message', 'Done.');
    run.setStatus('Cleaning up', 'Done.');

    await manager.finish(run.id, 'completed');
    expect(manager.runs.get(run.id)?.view()).toMatchObject({
      status: 'Completed', response: 'Done.', activity: [{ text: 'Done.' }],
    });

    manager.closeMonitor('monitor-1');
    expect(manager.runs.has(run.id)).toBe(false);
  });

  it('publishes an ordered run-scoped projection with increasing revisions', async () => {
    const { manager, captured } = setup();
    const run = manager.create({ caller: captured, snapshot, command: 'agent in a tab execute task.md', model: 'openai/test', effort: 'high' });
    const updates: number[] = [];
    run.subscribe((view) => { updates.push(view.revision); });

    run.reportActivity('thinking', 'Considering the task.');
    run.reportActivity('tool', 'read_file: task.md');
    run.setStatus('Cleaning up', 'Finished.');

    expect(run.view()).toMatchObject({
      task: 'task.md', command: 'agent in a tab execute task.md', model: 'openai/test', effort: 'high',
      status: 'Cleaning up', response: 'Finished.',
      activity: [
        { id: 1, kind: 'thinking', text: 'Considering the task.' },
        { id: 2, kind: 'tool', text: 'read_file: task.md' },
      ],
    });
    expect(updates).toEqual([1, 2, 3]);
    await manager.finish(run.id, 'completed');
  });

  it('rejects stale or recycled caller incarnations before starting a run', () => {
    const { manager, captured, caller } = setup();
    tabRuntime(caller).incarnation = 'recycled-incarnation';

    expect(() => manager.create({ caller: captured, snapshot })).toThrow('Agent caller is stale: janus');
    expect(manager.runs.size).toBe(0);
  });

  it('disposes and rejects late resources while containing async disposer failures', async () => {
    const { manager, captured } = setup();
    const run = manager.create({ caller: captured, snapshot });
    const firstCleanup = vi.fn(() => { throw new Error('cleanup failed'); });
    const secondCleanup = vi.fn();
    run.addResource('first', firstCleanup);
    run.addResource('second', secondCleanup);
    await expect(manager.finish(run.id, 'terminated')).rejects.toThrow('Agent run');

    const lateCleanup = vi.fn(async () => { throw new Error('late cleanup failed'); });
    expect(() => run.addResource('late', lateCleanup)).toThrow('Agent run has already ended.');
    await Promise.resolve();

    expect(firstCleanup).toHaveBeenCalledOnce();
    expect(secondCleanup).toHaveBeenCalledOnce();
    expect(lateCleanup).toHaveBeenCalledOnce();
    await expect(run.finish('failed')).rejects.toMatchObject({
      errors: [expect.objectContaining({ message: 'cleanup failed' })],
    });
    expect(run.outcome).toBe('terminated');
    expect(manager['managers'].acpRecords.window(run.recordId!)?.status).toBe('Terminated');
    expect(manager.runs.has(run.id)).toBe(false);
  });

  it('acquires only tracked borrowed workspaces and releases its own lease', async () => {
    const { controller, manager, captured } = setup();
    const release = vi.fn(async () => {});
    const acquire = vi.fn((dir: string) => {
      if (dir !== '/tracked') throw new Error(`Cannot borrow untracked workspace: ${dir}`);
      return release;
    });
    Object.assign(controller.managers.workspace, { acquireAgentLease: acquire });

    expect(() => manager.create({ caller: captured, snapshot, workspaceDir: '/unknown' }))
      .toThrow('Cannot borrow untracked workspace: /unknown');
    const run = manager.create({ caller: captured, snapshot, workspaceDir: '/tracked' });
    await manager.finish(run.id, 'completed');

    expect(acquire).toHaveBeenCalledTimes(2);
    expect(release).toHaveBeenCalledOnce();
    await controller.shutdown();
  });

  it('attempts cleanup for every active run when one cleanup fails during disposal', async () => {
    const { manager } = setup();
    const failed = manager.create({ caller: manager.captureCaller(manager['managers'].tab.cur()), snapshot });
    const completed = manager.create({ caller: manager.captureCaller(manager['managers'].tab.cur()), snapshot });
    const clean = vi.fn();
    failed.addResource('bad', () => { throw new Error('bad cleanup'); });
    completed.addResource('good', clean);

    await expect(manager.dispose()).rejects.toThrow('Agent run shutdown failed.');
    expect(clean).toHaveBeenCalledOnce();
    expect(manager.runs.size).toBe(0);
  });

  it('forwards a subagent role to the record with its supplied spelling', async () => {
    const { manager, captured, controller } = setup();
    const run = manager.create({ caller: captured, snapshot, subagentRole: 'Research' });
    expect(controller.managers.acpRecords.window(run.recordId!)).toMatchObject({
      title: 'Subagent: task.md', source: { subagentRole: 'Research' },
    });
    expect(controller.managers.acpRecords.rows().find((row) => row.id === run.recordId))
      .toMatchObject({ subagentRole: 'Research' });
    await manager.finish(run.id, 'completed');
  });

  it.each(['', ' '.repeat(3)])('rejects a %j subagent role before record or lease creation', (subagentRole) => {
    const { manager, captured, controller } = setup();
    const acquire = vi.spyOn(controller.managers.workspace, 'acquireAgentLease');
    expect(() => manager.create({ caller: captured, snapshot, subagentRole, workspaceDir: '/unused' }))
      .toThrow('Invalid ACP record source.');
    expect(acquire).not.toHaveBeenCalled();
    expect(manager.runs.size).toBe(0);
    expect(controller.managers.acpRecords.rows()).toEqual([]);
  });

  it('rejects a non-string subagent role before record creation', () => {
    const { manager, captured, controller } = setup();
    expect(() => manager.create({ caller: captured, snapshot, subagentRole: 7 as unknown as string }))
      .toThrow('Invalid ACP record source.');
    expect(manager.runs.size).toBe(0);
    expect(controller.managers.acpRecords.rows()).toEqual([]);
  });

  it('leaves ordinary metadata without a subagent role field', () => {
    const { manager, captured, controller } = setup();
    const run = manager.create({ caller: captured, snapshot });
    expect(controller.managers.acpRecords.window(run.recordId!)).toMatchObject({
      title: 'Agent: task.md', source: { taskPath: '/task.md' },
    });
    expect(controller.managers.acpRecords.window(run.recordId!)?.source).not.toHaveProperty('subagentRole');
    expect(controller.managers.acpRecords.rows().find((row) => row.id === run.recordId))
      .not.toHaveProperty('subagentRole');
  });

  it('captures the subagent title from the original selector before renames and resolution', async () => {
    const { manager, caller, controller } = setup();
    caller.title = 'Original caller';
    const captured = manager.captureCaller(caller);
    caller.title = 'Renamed caller';
    const run = manager.create({
      caller: captured, snapshot: { ...snapshot, taskPath: 'ai/tasks/my-subagent.md' }, subagentRole: 'research',
    });
    run.setSnapshot({ ...snapshot, taskPath: '/resolved/other.md' });
    await manager.finish(run.id, 'failed');
    expect(controller.managers.acpRecords.window(run.recordId!)).toMatchObject({
      title: 'Subagent: my-subagent.md',
      source: { taskPath: 'ai/tasks/my-subagent.md', subagentRole: 'research' },
    });
  });

  it('captures a distinct frozen ACP caller snapshot that ignores later mutation', async () => {
    const { manager, captured } = setup();
    const supplied = { role: 'tell' as const, sessionIdentity: 'acp-session-7', callerId: 'provider-caller-7' };
    const run = manager.create({ caller: captured, snapshot, acpCaller: supplied });

    supplied.sessionIdentity = 'changed-after-launch';
    supplied.callerId = 'changed-after-launch';

    expect(run.acpCaller).toEqual({ role: 'tell', sessionIdentity: 'acp-session-7', callerId: 'provider-caller-7' });
    expect(run.acpCaller).not.toBe(supplied);
    expect(Object.isFrozen(run.acpCaller)).toBe(true);
    await manager.finish(run.id, 'completed');
  });

  it('keeps ACP caller data out of record provenance and run and monitor views', async () => {
    const { manager, captured, acpCaller, controller } = setup();
    const monitorViews: AgentRunView[] = [];
    const subscription = messageBus.on('agent', 'run-updated', (event) => {
      if (event.tab === 'monitor-acp') monitorViews.push(event.view);
    });
    try {
      const run = manager.create({ caller: captured, snapshot, subagentRole: 'research', acpCaller });
      manager.attachMonitor(run.id, 'monitor-acp');
      run.reportActivity('message', 'A visible line.');
      await Promise.resolve();

      const source = controller.managers.acpRecords.window(run.recordId!)?.source;
      expect(source).toMatchObject({ taskPath: '/task.md', subagentRole: 'research' });
      expect(source).not.toHaveProperty('acpCaller');
      expect(JSON.stringify(source)).not.toContain('acp-session-1');
      expect(JSON.stringify(source)).not.toContain('provider-caller-1');

      expect(monitorViews.length).toBeGreaterThan(0);
      for (const view of [run.view(), ...monitorViews]) {
        expect(JSON.stringify(view)).not.toContain('acpCaller');
        expect(JSON.stringify(view)).not.toContain('acp-session-1');
        expect(JSON.stringify(view)).not.toContain('provider-caller-1');
      }
      await manager.finish(run.id, 'completed');
    } finally {
      subscription.unsubscribe();
    }
  });

  it('leaves ACP caller data absent for ordinary runs and legacy direct construction', async () => {
    const { manager, captured } = setup();
    const viaManager = manager.create({ caller: captured, snapshot });
    const direct = new AgentRun(captured, snapshot);
    const legacy = new AgentRun(captured, snapshot, undefined, {
      command: 'agent execute task.md', model: 'test', effort: 'medium', host: 'Local', workspace: captured.cwd,
    }, captured.cwd);

    expect(viaManager.acpCaller).toBeUndefined();
    expect(direct.acpCaller).toBeUndefined();
    expect(legacy.acpCaller).toBeUndefined();
    await manager.finish(viaManager.id, 'completed');
    await direct.finish('completed');
    await legacy.finish('completed');
  });

  it('marks disposing synchronously for an empty manager and on repeated disposal', async () => {
    const { manager } = setup();
    expect(manager.disposing).toBe(false);

    const disposing = manager.dispose();
    expect(manager.disposing).toBe(true);
    await disposing;
    expect(manager.disposing).toBe(true);
    expect(manager.dispose()).toBeUndefined();
    expect(manager.disposing).toBe(true);
  });

  it('marks disposing during pending cleanup and after a cleanup rejection', async () => {
    const { manager, captured } = setup();
    const run = manager.create({ caller: captured, snapshot });
    const release = Promise.withResolvers<void>();
    run.addResource('pending', () => release.promise);

    const disposing = manager.dispose();
    expect(manager.disposing).toBe(true);
    let settled = false;
    const observeSettlement = async () => {
      try {
        await disposing;
      } finally {
        settled = true;
      }
    };
    const observed = observeSettlement();
    await Promise.resolve();
    expect(settled).toBe(false);
    release.resolve();
    await observed;
    expect(manager.disposing).toBe(true);

    const rejecting = setup();
    const failing = rejecting.manager.create({ caller: rejecting.captured, snapshot });
    failing.addResource('bad', () => { throw new Error('bad cleanup'); });
    await expect(rejecting.manager.dispose()).rejects.toThrow('Agent run shutdown failed.');
    expect(rejecting.manager.disposing).toBe(true);
    expect(rejecting.manager.dispose()).toBeUndefined();
  });
});
