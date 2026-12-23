import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentResult } from '../agent/execute.js';
import type { AgentSnapshot } from '../agent/types.js';
import type { Managers } from '../managers.js';
import { messageBus } from '../bus.js';
import { createController } from '../controller.js';
import { seedRootTab } from '../tab/root-tab-test-fixture.js';
import type { CommandInvocationContext } from './types.js';
import { parseRemoteAddress } from '../remote/address.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import { command } from './agent.js';
import { makeTab } from '../tab/index.js';
import type { AgentRun } from '../agent/run.js';
import { AcpRecordStore } from '../acp-records/store.js';

const execute = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<AgentResult>>());
vi.mock('../agent/execute.js', () => {
  return {
    executeAgentRun: execute,
    agentFailure: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      return { status: 'failed', response: message.startsWith('Agent:') ? message : `Agent: ${message}`, cleanupWarnings: [] };
    },
  };
});

let controller: ReturnType<typeof createController>;
let workspace: string;
let cloneWorkspace: string;
let invocation: CommandInvocationContext;
let managers: Managers;
let callerAbort: AbortController;
let workspaceRelease: ReturnType<typeof vi.fn>;

beforeEach(() => {
  workspace = mkdtempSync(path.join(os.tmpdir(), 'janissary-agent-command-'));
  cloneWorkspace = mkdtempSync(path.join(os.tmpdir(), 'janissary-agent-clone-'));
  mkdirSync(path.join(workspace, 'ai', 'tasks'), { recursive: true });
  writeFileSync(path.join(workspace, 'ai', 'tasks', 'task.md'), 'Do the work.');
  mkdirSync(path.join(cloneWorkspace, 'ai', 'tasks'), { recursive: true });
  writeFileSync(path.join(cloneWorkspace, 'ai', 'tasks', 'task.md'), 'Cloned task.');
  controller = createController({ emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} }, workspace);
  const tab = seedRootTab(controller.managers.tab);
  tab.runtime!.cwd = workspace;
  managers = controller.managers;
  workspaceRelease = vi.fn(async () => {});
  vi.spyOn(managers.workspace, 'acquireAgentLease').mockImplementation((dir) => {
    if (dir === cloneWorkspace) return workspaceRelease;
    throw new Error(`Cannot borrow untracked workspace: ${dir}`);
  });
  vi.spyOn(managers.workspace, 'create').mockReturnValue({ dir: cloneWorkspace, ready: Promise.resolve() });
  vi.spyOn(managers.workspace, 'release').mockImplementation(() => {});
  callerAbort = new AbortController();
  invocation = {
    runId: 'outer-run',
    invocationId: 'outer-invocation',
    caller: managers.agent.captureCaller(tab),
    signal: callerAbort.signal,
  };
  execute.mockReset();
});

// Shutdown leaves no run open: every record has an outcome, and its stored copy has the same one.
function expectRecordsSettled(): void {
  const store = new AcpRecordStore({ projectDir: workspace });
  for (const row of managers.acpRecords.rows()) {
    expect(['Completed', 'Failed', 'Terminated']).toContain(row.status);
    expect(store.read(row.id)?.outcome).toBe(row.status);
  }
}

afterEach(async () => {
  try {
    await controller.shutdown();
    expectRecordsSettled();
  } finally {
    rmSync(workspace, { recursive: true, force: true });
    rmSync(cloneWorkspace, { recursive: true, force: true });
    vi.restoreAllMocks();
  }
});

async function run(line = 'agent execute task.md', context = invocation): Promise<AgentResult> {
  return await command.run(line, { label: 'janus', index: 0 }, managers, context) as AgentResult;
}

function establishedRemoteEntry(
  destination: string,
  channel: RemoteChannel,
  workspaceDir: string,
): ReturnType<Managers['remote']['liveEntries']>[number] {
  const address = parseRemoteAddress(destination);
  if ('error' in address) throw new Error(address.error);
  return { address, channel, workspaceDir, labels: new Set(['remote']) } as ReturnType<Managers['remote']['liveEntries']>[number];
}

function nestedContext(snapshot: AgentSnapshot): CommandInvocationContext {
  const parent = managers.agent.create({ caller: invocation.caller, snapshot });
  return { ...invocation, runId: parent.id, signal: parent.abortController.signal };
}

describe('agent command', () => {
  it.each([false, true])('records remote launch provenance and completion (headed: %s)', async (headed) => {
    const address = parseRemoteAddress('devbox');
    assert(!('error' in address), JSON.stringify(address));
    const channel = { attached: true, resolveAgentSnapshot: vi.fn(async () => ({
      taskPath: '/remote/resolved/task.md', taskText: 'Remote task', skills: [], grants: [],
    })) } as unknown as RemoteChannel;
    vi.spyOn(managers.remote, 'addressOf').mockReturnValue(address);
    vi.spyOn(managers.remote, 'get').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'workspaceOf').mockReturnValue('/remote/workspace');
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(async () => {});
    execute.mockImplementation(async (value) => {
      const active = value as AgentRun;
      active.record!.prompt('Remote task');
      return { status: 'completed', response: 'Remote answer', cleanupWarnings: [] };
    });
    await run(`agent ${headed ? 'in a tab ' : ''}on devbox execute task.md`);
    const row = managers.acpRecords.rows()[0];
    expect(managers.acpRecords.window(row.id)).toMatchObject({
      status: 'Completed', source: { taskPath: 'task.md', ownerLabel: 'janus' },
      blocks: [{ answer: 'Remote answer' }],
    });
  });

  it('retains the launch selector on remote task resolution failure', async () => {
    const address = parseRemoteAddress('devbox');
    assert(!('error' in address), JSON.stringify(address));
    const channel = { attached: true, resolveAgentSnapshot: vi.fn(async () => { throw new Error('remote task missing'); }) } as unknown as RemoteChannel;
    vi.spyOn(managers.remote, 'addressOf').mockReturnValue(address);
    vi.spyOn(managers.remote, 'get').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'workspaceOf').mockReturnValue('/remote/workspace');
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(async () => {});
    await expect(run('agent on devbox execute missing.md')).resolves.toMatchObject({ status: 'failed' });
    expect(managers.acpRecords.window(managers.acpRecords.rows()[0].id)).toMatchObject({
      status: 'Failed', source: { taskPath: 'missing.md' }, blocks: [],
    });
  });
  it.each([false, true])('records local launch and exact final answer (headed: %s)', async (headed) => {
    execute.mockImplementation(async (value) => {
      const active = value as AgentRun;
      expect(managers.acpRecords.window(active.recordId!)).toMatchObject({ source: { taskPath: 'task.md' } });
      active.record!.prompt('exact logical task');
      active.reportActivity('message', 'partial ');
      return { status: 'completed', response: 'exact final\nanswer ', cleanupWarnings: [] };
    });
    await run(`agent ${headed ? 'in a tab ' : ''}execute task.md`);
    expect(managers.acpRecords.rows()).toHaveLength(1);
    expect(managers.acpRecords.window(managers.acpRecords.rows()[0].id)).toMatchObject({
      status: 'Completed', source: { ownerLabel: 'janus', taskPath: 'task.md' },
      blocks: [{ prompt: 'exact logical task', answer: 'exact final\nanswer ', entries: [{ text: 'partial ' }] }],
    });
  });

  it.each(['task', 'skill', 'monitor', 'provision'])('retains a failed header without fabricating a prompt on %s failure', async (phase) => {
    let line = 'agent execute missing-task.md';
    switch (phase) {
    case 'skill': { line = 'agent with skill missing-skill execute task.md'; break; }
    case 'monitor': {
      line = 'agent in a tab execute task.md';
      vi.spyOn(managers.tab, 'openPluginTab').mockImplementation(() => { throw new Error('monitor failed'); });
      break;
    }
    case 'provision': {
      line = 'agent execute task.md';
      vi.mocked(managers.workspace.create).mockReturnValue({ dir: cloneWorkspace, ready: Promise.reject(new Error('clone failed')) });
      break;
    }
    default: { break; }
    }
    const result = await run(line);
    expect(result.status).toBe('failed');
    expect(execute).not.toHaveBeenCalled();
    const row = managers.acpRecords.rows()[0];
    expect(managers.acpRecords.window(row.id)).toMatchObject({ status: 'Failed', blocks: [], source: { taskPath: phase === 'task' ? 'missing-task.md' : 'task.md' } });
  });

  it('captures the automatic model at creation even if the catalog changes during provisioning', async () => {
    const ready = Promise.withResolvers<void>();
    vi.mocked(managers.workspace.create).mockReturnValue({ dir: cloneWorkspace, ready: ready.promise });
    const catalog = vi.spyOn(managers.models, 'modelsFor').mockReturnValue(['provider/first']);
    execute.mockResolvedValue({ status: 'completed', response: 'Done.', cleanupWarnings: [] });
    const pending = run();
    await vi.waitFor(() => expect(managers.agent.runs.size).toBe(1));
    catalog.mockReturnValue(['provider/second']);
    ready.resolve();
    await pending;
    expect(execute.mock.calls[0][2]).toBe('provider/first');
    expect(managers.acpRecords.rows()[0].model).toBe('provider/first');
  });

  it('releases upstream workspace allocation if automatic model selection fails before creating a run', async () => {
    vi.spyOn(managers.models, 'modelsFor').mockReturnValue([]);
    await expect(run()).resolves.toMatchObject({ status: 'failed', response: 'Agent: unknown model "".' });
    expect(workspaceRelease).toHaveBeenCalledOnce();
    expect(managers.acpRecords.rows()).toEqual([]);
    expect(managers.agent.runs.size).toBe(0);
  });

  it('keeps termination when completion races and retains its record after headless map removal', async () => {
    let recordId: string | undefined;
    execute.mockImplementation(async (value) => {
      const active = value as AgentRun;
      recordId = active.recordId;
      active.record!.prompt('task');
      await managers.agent.finish(active.id, 'terminated');
      return { status: 'completed', response: 'late completed answer', cleanupWarnings: [] };
    });
    await expect(run()).resolves.toMatchObject({ status: 'terminated', response: 'Agent terminated.' });
    expect(managers.agent.runs.size).toBe(0);
    expect(managers.acpRecords.window(recordId!)).toMatchObject({ status: 'Terminated', blocks: [{ answer: 'Agent terminated.' }] });
  });
  it('runs headlessly and returns the structured result after cleanup', async () => {
    execute.mockImplementation(async (agentRun) => {
      expect(agentRun).toMatchObject({ executionDir: cloneWorkspace, snapshot: { taskText: 'Cloned task.' } });
      return { status: 'completed', response: 'Finished.', cleanupWarnings: [] };
    });

    await expect(run()).resolves.toEqual({ status: 'completed', response: 'Finished.', cleanupWarnings: [] });
    expect(managers.tab.tabs).toHaveLength(1);
    expect(managers.agent.runs.size).toBe(0);
    expect(execute.mock.calls[0]?.[1]).toMatchObject({ runId: expect.any(String), caller: invocation.caller });
    expect(execute.mock.calls[0]?.[1]).toHaveProperty('signal', expect.any(AbortSignal));
    expect(execute.mock.calls[0]?.[1]).toMatchObject({ caller: { cwd: workspace } });
    expect(managers.workspace.create).toHaveBeenCalledOnce();
    expect(vi.mocked(managers.workspace.create).mock.calls[0]?.[2]).toEqual({ depth: 10, allBranches: true });
    expect(workspaceRelease).toHaveBeenCalledOnce();
  });

  it('broadcasts its caller row under the resolved remote task title while the run is live', async () => {
    const address = parseRemoteAddress('devbox');
    assert(!('error' in address), JSON.stringify(address));
    const channel = { attached: true, resolveAgentSnapshot: vi.fn(async () => ({
      taskPath: '/remote/resolved/other.md', taskText: 'Remote task', skills: [], grants: [],
    })) } as unknown as RemoteChannel;
    vi.spyOn(managers.remote, 'addressOf').mockReturnValue(address);
    vi.spyOn(managers.remote, 'get').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'workspaceOf').mockReturnValue('/remote/workspace');
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(async () => {});
    const agentRows: string[][] = [];
    const subscription = messageBus.on('state', 'dirty', () => {
      agentRows.push(
        managers.connection.connectionsFor('janus')
          .filter((row) => row.text.startsWith('Agent: '))
          .map((row) => row.text),
      );
    });
    let runningRows: string[] = [];
    execute.mockImplementation(async () => {
      runningRows = managers.connection.connectionsFor('janus')
        .filter((row) => row.text.startsWith('Agent: '))
        .map((row) => row.text);
      return { status: 'completed', response: 'Finished.', cleanupWarnings: [] };
    });
    try {
      await expect(run('agent on devbox execute task.md')).resolves.toMatchObject({ status: 'completed' });
    } finally {
      subscription.unsubscribe();
    }

    expect(agentRows[0]).toEqual(['Agent: task.md']);
    expect(agentRows).toContainEqual(['Agent: other.md']);
    expect(agentRows.at(-1)).toEqual([]);
    expect(runningRows).toEqual(['Agent: other.md']);
  });

  it('cancels provisioning and releases its workspace before a terminated result settles', async () => {
    const ready = Promise.withResolvers<void>();
    const cancel = vi.fn(() => ready.resolve());
    vi.mocked(managers.workspace.create).mockReturnValue({ dir: cloneWorkspace, ready: ready.promise, cancel });
    vi.spyOn(managers.workspace, 'cancel').mockImplementation(() => { cancel(); });
    execute.mockResolvedValue({ status: 'completed', response: 'unexpected', cleanupWarnings: [] });

    const pending = run();
    await Promise.resolve();
    callerAbort.abort();
    await expect(pending).resolves.toMatchObject({ status: 'terminated', response: 'Agent terminated.' });

    expect(cancel).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
    expect(workspaceRelease).toHaveBeenCalledOnce();
  });

  it('uses a tracked caller workspace and releases only the borrowed reference', async () => {
    const borrowedRelease = vi.fn(async () => {});
    vi.mocked(managers.workspace.acquireAgentLease).mockImplementation((dir) => {
      if (dir === workspace) return borrowedRelease;
      return workspaceRelease;
    });
    execute.mockResolvedValue({ status: 'completed', response: 'Finished.', cleanupWarnings: [] });

    await expect(run()).resolves.toMatchObject({ status: 'completed' });
    expect(managers.workspace.create).not.toHaveBeenCalled();
    expect(execute.mock.calls[0]?.[0]).toMatchObject({ executionDir: workspace });
    expect(borrowedRelease).toHaveBeenCalledOnce();
  });

  it('borrows the explicitly named local workspace instead of cloning or using the caller directory', async () => {
    const namedRelease = vi.fn(async () => {});
    vi.spyOn(managers.workspace, 'acquireAgentWorkspace').mockReturnValue({
      dir: cloneWorkspace, ready: Promise.resolve(), release: namedRelease,
    });
    execute.mockResolvedValue({ status: 'completed', response: 'Finished.', cleanupWarnings: [] });

    await expect(run('agent in workspace docs execute task.md')).resolves.toMatchObject({ status: 'completed' });

    expect(managers.workspace.acquireAgentWorkspace).toHaveBeenCalledWith('docs');
    expect(managers.workspace.create).not.toHaveBeenCalled();
    expect(execute.mock.calls[0]?.[0]).toMatchObject({
      executionDir: cloneWorkspace,
      snapshot: { taskText: 'Cloned task.' },
    });
    expect(namedRelease).toHaveBeenCalledOnce();
  });

  it('rejects an unknown named local workspace without cloning a fallback', async () => {
    vi.spyOn(managers.workspace, 'acquireAgentWorkspace').mockReturnValue(undefined);

    await expect(run('agent in workspace missing execute task.md')).resolves.toEqual({
      status: 'failed', response: 'Agent: unknown workspace "missing".', cleanupWarnings: [],
    });

    expect(managers.workspace.create).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('refuses an ordinary run when workspace creation is refused synchronously', async () => {
    vi.mocked(managers.workspace.create).mockReturnValue({
      error: 'No git repository found. Cannot create workspace.',
    });

    await expect(run()).resolves.toEqual({
      status: 'failed',
      response: 'Agent: No git repository found. Cannot create workspace.',
      cleanupWarnings: [],
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it('cancels and releases a prepared workspace when run creation fails', async () => {
    const cancel = vi.fn();
    vi.mocked(managers.workspace.create).mockReturnValue({ dir: cloneWorkspace, ready: Promise.resolve(), cancel });
    vi.spyOn(managers.agent, 'create').mockImplementation(() => { throw new Error('record refused'); });

    await expect(run()).resolves.toEqual({
      status: 'failed', response: 'Agent: record refused', cleanupWarnings: [],
    });
    expect(cancel).toHaveBeenCalledOnce();
    expect(workspaceRelease).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
  });

  it('releases the explicitly borrowed local workspace after provider failure', async () => {
    const namedRelease = vi.fn(async () => {});
    vi.spyOn(managers.workspace, 'acquireAgentWorkspace').mockReturnValue({
      dir: cloneWorkspace, ready: Promise.resolve(), release: namedRelease,
    });
    execute.mockRejectedValue(new Error('provider failed'));

    await expect(run('agent in workspace docs execute task.md')).resolves.toMatchObject({
      status: 'failed', response: 'Agent: provider failed',
    });
    expect(namedRelease).toHaveBeenCalledOnce();
  });

  it('releases the explicitly borrowed local workspace when the caller terminates', async () => {
    const namedRelease = vi.fn(async () => {});
    vi.spyOn(managers.workspace, 'acquireAgentWorkspace').mockReturnValue({
      dir: cloneWorkspace, ready: Promise.resolve(), release: namedRelease,
    });
    execute.mockImplementation(async (_agentRun, context) => await new Promise<AgentResult>((resolve) => {
      (context as CommandInvocationContext).signal.addEventListener('abort', () => {
        resolve({ status: 'terminated', response: 'Agent terminated.', cleanupWarnings: [] });
      }, { once: true });
    }));

    const pending = run('agent in workspace docs execute task.md');
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    callerAbort.abort();

    await expect(pending).resolves.toMatchObject({ status: 'terminated' });
    expect(namedRelease).toHaveBeenCalledOnce();
  });

  it('releases a failed provisioning workspace and preserves cleanup warnings', async () => {
    vi.mocked(managers.workspace.create).mockReturnValue({
      dir: cloneWorkspace,
      ready: Promise.reject(new Error('clone failed')),
    });
    workspaceRelease.mockRejectedValueOnce(new Error('workspace removal failed'));

    await expect(run()).resolves.toMatchObject({
      status: 'failed',
      response: 'Agent: clone failed',
      cleanupWarnings: ['workspace removal failed'],
    });
    expect(workspaceRelease).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
  });

  it('turns provider failures into failed results and still releases run resources', async () => {
    const released = vi.fn();
    execute.mockImplementation(async (agentRun) => {
      (agentRun as { addResource: (id: string, cleanup: () => void) => void }).addResource('owned', released);
      throw new Error('provider went away');
    });

    await expect(run()).resolves.toMatchObject({ status: 'failed', response: 'Agent: provider went away' });
    expect(released).toHaveBeenCalledOnce();
    expect(managers.agent.runs.size).toBe(0);
  });

  it('retains caller termination and reports cleanup failures separately', async () => {
    const cleanupError = vi.fn(() => { throw new Error('session close failed'); });
    execute.mockImplementation(async (agentRun) => {
      const runRecord = agentRun as { addResource: (id: string, cleanup: () => void) => void };
      runRecord.addResource('owned', cleanupError);
      managers.agent.closeCaller(managers.tab.byLabel('janus')!);
      return { status: 'terminated', response: 'Agent terminated.', cleanupWarnings: [] };
    });

    await expect(run()).resolves.toEqual({
      status: 'terminated', response: 'Agent terminated.', cleanupWarnings: ['session close failed'],
    });
    expect(cleanupError).toHaveBeenCalledOnce();
  });

  it('retains a completed result and reports bounded ACP shutdown failure as a cleanup warning', async () => {
    let runRecord: { addResource: (id: string, cleanup: () => Promise<void>) => void } | undefined;
    execute.mockImplementation(async (agentRun) => {
      runRecord = agentRun as typeof runRecord;
      runRecord.addResource('acp:timeout', async () => { throw new Error('ACP process tree shutdown timed out.'); });
      return { status: 'completed', response: 'Finished.', cleanupWarnings: [] };
    });

    await expect(run()).resolves.toEqual({
      status: 'completed',
      response: 'Finished.',
      cleanupWarnings: ['ACP process tree shutdown timed out.'],
    });
    expect(runRecord).toBeDefined();
    expect(workspaceRelease).toHaveBeenCalledOnce();
    expect(managers.agent.runs.size).toBe(0);
  });

  it('opens a run-bound monitor for headed local runs and detaches it when closed', async () => {
    const gate = Promise.withResolvers<AgentResult>();
    execute.mockReturnValue(gate.promise);
    const pending = run('agent in a tab execute task.md');
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    const monitor = managers.tab.tabs.find((tab) => tab.plugin?.id === 'agent-monitor');
    expect(monitor).toBeDefined();
    expect(monitor?.title).toBe('Agent: task.md');
    const runId = monitor?.plugin?.agentRunId;
    expect(runId).toBeDefined();
    expect(managers.agent.runs.get(runId!)?.view()).toMatchObject({ host: 'Local', workspace: cloneWorkspace });
    managers.tab.closeTab(managers.tab.tabs.indexOf(monitor!));
    expect(managers.agent.runs.has(runId!)).toBe(true);
    gate.resolve({ status: 'completed', response: 'Finished.', cleanupWarnings: [] });
    await expect(pending).resolves.toMatchObject({ status: 'completed' });
    expect(managers.tab.tabs.some((tab) => tab.plugin?.id === 'agent-monitor')).toBe(false);
  });

  it('titles the monitor of a task module with its directory name', async () => {
    mkdirSync(path.join(cloneWorkspace, 'ai', 'tasks', 'demo'));
    writeFileSync(path.join(cloneWorkspace, 'ai', 'tasks', 'demo', 'task.md'), 'Module task.');
    const gate = Promise.withResolvers<AgentResult>();
    execute.mockReturnValue(gate.promise);
    const pending = run('agent in a tab execute ai/tasks/demo/task.md');
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    const monitor = managers.tab.tabs.find((tab) => tab.plugin?.id === 'agent-monitor');
    expect(monitor?.title).toBe('Agent: demo');
    gate.resolve({ status: 'completed', response: 'Finished.', cleanupWarnings: [] });
    await expect(pending).resolves.toMatchObject({ status: 'completed' });
  });

  it('titles the monitor of a task.md outside the task folder by its file name when the clone is beneath another ai/tasks', async () => {
    const nestedClone = path.join(cloneWorkspace, 'ai', 'tasks', 'proj');
    mkdirSync(path.join(nestedClone, 'docs'), { recursive: true });
    writeFileSync(path.join(nestedClone, 'docs', 'task.md'), 'Ordinary task.');
    vi.mocked(managers.workspace.create).mockReturnValue({ dir: nestedClone, ready: Promise.resolve() });
    vi.mocked(managers.workspace.acquireAgentLease).mockImplementation((dir) => {
      if (dir === nestedClone) return workspaceRelease;
      throw new Error(`Cannot borrow untracked workspace: ${dir}`);
    });
    const gate = Promise.withResolvers<AgentResult>();
    execute.mockReturnValue(gate.promise);
    const pending = run('agent in a tab execute ./docs/task.md');
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    const monitor = managers.tab.tabs.find((tab) => tab.plugin?.id === 'agent-monitor');
    expect(monitor?.title).toBe('Agent: task.md');
    gate.resolve({ status: 'completed', response: 'Finished.', cleanupWarnings: [] });
    await expect(pending).resolves.toMatchObject({ status: 'completed' });
  });

  it('keeps monitor termination visible after pending execution and cleanup settle', async () => {
    execute.mockImplementation((agentRun) => new Promise((resolve) => {
      const activeRun = agentRun as { abortController: AbortController };
      activeRun.abortController.signal.addEventListener('abort', () => {
        resolve({ status: 'terminated', response: 'Agent terminated.', cleanupWarnings: [] });
      }, { once: true });
    }));
    const pending = run('agent in a tab execute task.md');
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    const monitor = managers.tab.tabs.find((tab) => tab.plugin?.id === 'agent-monitor');
    assert(monitor?.plugin?.agentRunId, 'Monitor run binding missing.');
    const runId = monitor.plugin.agentRunId;

    await managers.plugins.intent(monitor.label, 'terminate', null);
    await expect(pending).resolves.toEqual({
      status: 'terminated', response: 'Agent terminated.', cleanupWarnings: [],
    });

    expect(workspaceRelease).toHaveBeenCalledOnce();
    expect(managers.agent.runs.get(runId)?.view().status).toBe('Terminated');
  });

  it('preserves workspace cleanup warnings when headed monitor creation fails', async () => {
    workspaceRelease.mockRejectedValueOnce(new Error('workspace removal failed'));
    vi.spyOn(managers.tab, 'openPluginTab').mockImplementation(() => {
      throw new Error('monitor allocation failed');
    });

    await expect(run('agent in a tab execute task.md')).resolves.toEqual({
      status: 'failed',
      response: 'Agent: monitor allocation failed',
      cleanupWarnings: ['workspace removal failed'],
    });
    expect(workspaceRelease).toHaveBeenCalledOnce();
    expect(managers.agent.runs.size).toBe(0);
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    ['Review', 4],
    ['4', 4],
  ])('places a headed monitor in existing group selector %s', async (selector, groupId) => {
    managers.tab.tabs.push(makeTab('review-member', '#444', 2, [], [], undefined, groupId, '#444', 'Review'));
    execute.mockResolvedValue({ status: 'completed', response: 'Finished.', cleanupWarnings: [] });

    await expect(run(`agent in a tab in group "${selector}" execute task.md`)).resolves.toMatchObject({ status: 'completed' });

    expect(managers.tab.tabs.find((tab) => tab.plugin?.id === 'agent-monitor')).toMatchObject({
      group: groupId, groupName: 'Review',
    });
  });

  it.each(['missing', '0', '9007199254740992'])('rejects invalid group %s before creating headed or headless runs', async (selector) => {
    for (const launch of [`agent in group "${selector}" execute task.md`, `agent in a tab in group "${selector}" execute task.md`]) {
      await expect(run(launch)).resolves.toMatchObject({
        status: 'failed', response: `Agent: group "${selector}" does not exist.`,
      });
    }

    expect(managers.agent.runs.size).toBe(0);
    expect(managers.workspace.create).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('defaults a headed monitor to the caller group when no group is selected', async () => {
    const callerTab = managers.tab.byLabel('janus');
    assert(callerTab, 'Caller tab not found.');
    callerTab.group = 4;
    callerTab.groupName = 'Review';
    execute.mockResolvedValue({ status: 'completed', response: 'Finished.', cleanupWarnings: [] });

    await expect(run('agent in a tab execute task.md')).resolves.toMatchObject({ status: 'completed' });

    expect(managers.tab.tabs.find((tab) => tab.plugin?.id === 'agent-monitor')).toMatchObject({
      group: 4, groupName: 'Review',
    });
  });

  it('opens a run-only remote target for a local caller and keeps Janissary commands in caller context', async () => {
    const parsed = parseRemoteAddress('build-box');
    assert(!('error' in parsed), JSON.stringify(parsed));
    const snapshot = { taskPath: '/remote/project/ai/tasks/task.md', taskText: 'Remote task.', skills: [], grants: [] };
    const channel = { attached: true, resolveAgentSnapshot: vi.fn(async () => snapshot) } as unknown as RemoteChannel;
    const release = vi.fn(async () => {});
    vi.spyOn(managers.remote, 'create').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'readyOf').mockReturnValue(Promise.resolve('/remote/project'));
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(release);
    vi.spyOn(managers.remote, 'release').mockReturnValue(true);
    execute.mockImplementation(async (_run, context) => {
      expect(context).toMatchObject({ caller: invocation.caller });
      return { status: 'completed', response: 'Remote done.', cleanupWarnings: [] };
    });

    await expect(run('agent on build-box execute task.md')).resolves.toMatchObject({ status: 'completed' });

    expect(managers.remote.create).toHaveBeenCalledWith(
      expect.stringMatching(/^agent-/), parsed, workspace, expect.any(Object), undefined, { nonInteractive: true, depth: 10 },
    );
    expect(channel.resolveAgentSnapshot).toHaveBeenCalledWith('task.md', []);
    expect(execute.mock.calls[0]?.[0]).toMatchObject({ snapshot });
    expect(execute.mock.calls[0]?.[1]).toMatchObject({ caller: invocation.caller });
    expect(release).toHaveBeenCalledOnce();
  });

  it('switches from an established remote caller to a distinct requested host', async () => {
    const original = parseRemoteAddress('devbox');
    const target = parseRemoteAddress('build-box');
    assert(!('error' in original) && !('error' in target), 'Invalid test remote host.');
    const currentChannel = { attached: true } as RemoteChannel;
    const targetChannel = { attached: true, resolveAgentSnapshot: vi.fn(async () => ({
      taskPath: '/build/project/task.md', taskText: 'Target task.', skills: [], grants: [],
    })) } as unknown as RemoteChannel;
    vi.spyOn(managers.remote, 'addressOf').mockReturnValue(original);
    vi.spyOn(managers.remote, 'get').mockReturnValue(currentChannel);
    vi.spyOn(managers.remote, 'workspaceOf').mockReturnValue('/dev/project');
    vi.spyOn(managers.remote, 'create').mockReturnValue(targetChannel);
    vi.spyOn(managers.remote, 'readyOf').mockReturnValue(Promise.resolve('/build/project'));
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(vi.fn(async () => {}));
    vi.spyOn(managers.remote, 'release').mockReturnValue(true);
    execute.mockResolvedValue({ status: 'completed', response: 'Done.', cleanupWarnings: [] });

    await expect(run('agent on build-box execute task.md')).resolves.toMatchObject({ status: 'completed' });

    expect(managers.remote.create).toHaveBeenCalledWith(
      expect.stringMatching(/^agent-/), target, workspace, expect.any(Object), undefined, { nonInteractive: true, depth: 10 },
    );
    expect(targetChannel.resolveAgentSnapshot).toHaveBeenCalledOnce();
  });

  it('does not borrow a matching host reached through a different SSH user', async () => {
    const established = parseRemoteAddress('admin@build-box');
    const requested = parseRemoteAddress('build-box');
    assert(!('error' in established) && !('error' in requested), 'Invalid test remote host.');
    const currentChannel = { attached: true } as RemoteChannel;
    const targetChannel = { attached: true, resolveAgentSnapshot: vi.fn(async () => ({
      taskPath: '/build/project/task.md', taskText: 'Target task.', skills: [], grants: [],
    })) } as unknown as RemoteChannel;
    vi.spyOn(managers.remote, 'addressOf').mockReturnValue(established);
    vi.spyOn(managers.remote, 'get').mockReturnValue(currentChannel);
    vi.spyOn(managers.remote, 'workspaceOf').mockReturnValue('/build/project');
    vi.spyOn(managers.remote, 'liveEntries').mockReturnValue([
      establishedRemoteEntry(established.destination, currentChannel, '/build/project'),
    ]);
    vi.spyOn(managers.remote, 'create').mockReturnValue(targetChannel);
    vi.spyOn(managers.remote, 'readyOf').mockReturnValue(Promise.resolve('/build/project'));
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(vi.fn(async () => {}));
    vi.spyOn(managers.remote, 'release').mockReturnValue(true);
    execute.mockResolvedValue({ status: 'completed', response: 'Done.', cleanupWarnings: [] });

    await expect(run('agent on build-box execute task.md')).resolves.toMatchObject({ status: 'completed' });

    expect(managers.remote.create).toHaveBeenCalledWith(
      expect.stringMatching(/^agent-/), requested, workspace, expect.any(Object), undefined, { nonInteractive: true, depth: 10 },
    );
    expect(currentChannel.resolveAgentSnapshot).toBeUndefined();
  });

  it('does not borrow a default-user workspace for a user-qualified destination', async () => {
    const established = parseRemoteAddress('build-box');
    const requested = parseRemoteAddress('admin@build-box');
    assert(!('error' in established) && !('error' in requested), 'Invalid test remote host.');
    const currentChannel = { attached: true } as RemoteChannel;
    const targetChannel = { attached: true, resolveAgentSnapshot: vi.fn(async () => ({
      taskPath: '/build/project/task.md', taskText: 'Target task.', skills: [], grants: [],
    })) } as unknown as RemoteChannel;
    vi.spyOn(managers.remote, 'liveEntries').mockReturnValue([
      establishedRemoteEntry(established.destination, currentChannel, '/build/project'),
    ]);
    vi.spyOn(managers.remote, 'create').mockReturnValue(targetChannel);
    vi.spyOn(managers.remote, 'readyOf').mockReturnValue(Promise.resolve('/build/project'));
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(vi.fn(async () => {}));
    vi.spyOn(managers.remote, 'release').mockReturnValue(true);
    execute.mockResolvedValue({ status: 'completed', response: 'Done.', cleanupWarnings: [] });

    await expect(run('agent on admin@build-box execute task.md')).resolves.toMatchObject({ status: 'completed' });

    expect(managers.remote.create).toHaveBeenCalledWith(
      expect.stringMatching(/^agent-/), requested, workspace, expect.any(Object), undefined, { nonInteractive: true, depth: 10 },
    );
    expect(currentChannel.resolveAgentSnapshot).toBeUndefined();
  });

  it('borrows an established workspace with the exact full SSH destination', async () => {
    const established = parseRemoteAddress('admin@build-box');
    assert(!('error' in established), JSON.stringify(established));
    const channel = { attached: true, resolveAgentSnapshot: vi.fn(async () => ({
      taskPath: '/build/project/task.md', taskText: 'Target task.', skills: [], grants: [],
    })) } as unknown as RemoteChannel;
    const lease = vi.fn(async () => {});
    vi.spyOn(managers.remote, 'liveEntries').mockReturnValue([
      establishedRemoteEntry(established.destination, channel, '/build/project'),
    ]);
    vi.spyOn(managers.remote, 'create').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'get').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'workspaceOf').mockReturnValue('/build/project');
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(lease);
    execute.mockResolvedValue({ status: 'completed', response: 'Done.', cleanupWarnings: [] });

    await expect(run('agent on admin@build-box execute task.md')).resolves.toMatchObject({ status: 'completed' });

    expect(managers.remote.create).not.toHaveBeenCalled();
    expect(channel.resolveAgentSnapshot).toHaveBeenCalledOnce();
    expect(lease).toHaveBeenCalledOnce();
  });

  it('provisions a run-only target when the selector includes an explicit project path', async () => {
    const established = parseRemoteAddress('admin@build-box');
    const requested = parseRemoteAddress('admin@build-box:/other/project');
    assert(!('error' in established) && !('error' in requested), 'Invalid test remote host.');
    const currentChannel = { attached: true } as RemoteChannel;
    const targetChannel = { attached: true, resolveAgentSnapshot: vi.fn(async () => ({
      taskPath: '/other/project/task.md', taskText: 'Target task.', skills: [], grants: [],
    })) } as unknown as RemoteChannel;
    vi.spyOn(managers.remote, 'liveEntries').mockReturnValue([
      establishedRemoteEntry(established.destination, currentChannel, '/build/project'),
    ]);
    vi.spyOn(managers.remote, 'create').mockReturnValue(targetChannel);
    vi.spyOn(managers.remote, 'readyOf').mockReturnValue(Promise.resolve('/other/project'));
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(vi.fn(async () => {}));
    vi.spyOn(managers.remote, 'release').mockReturnValue(true);
    execute.mockResolvedValue({ status: 'completed', response: 'Done.', cleanupWarnings: [] });

    await expect(run('agent on admin@build-box:/other/project execute task.md')).resolves.toMatchObject({ status: 'completed' });

    expect(managers.remote.create).toHaveBeenCalledWith(
      expect.stringMatching(/^agent-/), requested, workspace, expect.any(Object), undefined, { nonInteractive: true, depth: 10 },
    );
    expect(currentChannel.resolveAgentSnapshot).toBeUndefined();
  });

  it('fails an unavailable remote target without falling back to local execution', async () => {
    const channel = { attached: false } as RemoteChannel;
    vi.spyOn(managers.remote, 'create').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'readyOf').mockReturnValue(Promise.reject(new Error('SSH target unavailable.')));
    const release = vi.spyOn(managers.remote, 'release').mockReturnValue(true);

    await expect(run('agent on missing-host execute task.md')).resolves.toMatchObject({
      status: 'failed', response: 'Agent: SSH target unavailable.',
    });

    expect(release).toHaveBeenCalledOnce();
    expect(managers.workspace.create).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('releases a remote target when the caller aborts during target resolution', async () => {
    const ready = Promise.withResolvers<string>();
    const channel = { attached: true } as RemoteChannel;
    vi.spyOn(managers.remote, 'create').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'readyOf').mockReturnValue(ready.promise);
    const release = vi.spyOn(managers.remote, 'release').mockReturnValue(true);

    const pending = run('agent on build-box execute task.md');
    await vi.waitFor(() => expect(managers.remote.create).toHaveBeenCalledOnce());
    callerAbort.abort();

    await expect(pending).resolves.toEqual({
      status: 'failed', response: 'Agent: Agent terminated.', cleanupWarnings: [],
    });
    expect(release).toHaveBeenCalledOnce();
    expect(managers.agent.runs.size).toBe(0);
    expect(managers.workspace.create).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('resolves remote task snapshots and holds a run-only workspace reference through cleanup', async () => {
    const parsed = parseRemoteAddress('devbox');
    assert(!('error' in parsed), JSON.stringify(parsed));
    const snapshot = { taskPath: '/remote/ai/tasks/task.md', taskText: 'Remote task.', skills: [], grants: [] };
    const channel = { attached: true, resolveAgentSnapshot: vi.fn(async () => snapshot) } as unknown as RemoteChannel;
    const release = vi.fn(async () => {});
    vi.spyOn(managers.remote, 'addressOf').mockReturnValue(parsed);
    vi.spyOn(managers.remote, 'get').mockReturnValue(channel);
    vi.spyOn(managers.remote, 'workspaceOf').mockReturnValue('/remote/workspace');
    vi.spyOn(managers.remote, 'acquireAgentLease').mockReturnValue(release);
    execute.mockImplementation(async (agentRun) => {
      const activeRun = [...managers.agent.runs.values()][0];
      expect(activeRun?.view()).toMatchObject({ host: 'devbox', workspace: '/remote/workspace' });
      expect(agentRun).toMatchObject({ executionDir: workspace });
      (agentRun as { addResource: (id: string, cleanup: () => Promise<void>) => void }).addResource(
        'remote-close', async () => { throw new Error('Remote agent close was not acknowledged.'); },
      );
      return { status: 'completed', response: 'Remote done.', cleanupWarnings: [] };
    });

    await expect(run('agent on devbox execute task.md')).resolves.toMatchObject({
      status: 'completed', cleanupWarnings: ['Remote agent close was not acknowledged.'],
    });

    expect(channel.resolveAgentSnapshot).toHaveBeenCalledWith('task.md', []);
    expect(execute.mock.calls[0]?.[0]).toMatchObject({ snapshot });
    expect(execute.mock.calls[0]?.[6]).toEqual({ channel, host: 'devbox', offline: undefined });
    expect(release).toHaveBeenCalledOnce();
  });

  it('routes malformed agent syntax to the launch parser', async () => {
    await expect(run('agent worker')).resolves.toEqual({
      status: 'failed', response: 'Agent: expected launch clause or final execute, got "worker".', cleanupWarnings: [],
    });
  });

  it.each([
    ['unselected', { source: 'project', name: 'other', instructions: 'same instructions' }],
    ['different source', { source: 'janissary', name: 'allowed', instructions: 'same instructions' }],
    ['changed instructions', { source: 'project', name: 'allowed', instructions: 'changed instructions' }],
  ] as const)('rejects a nested skill that is %s', async (_reason, selected) => {
    const skillsDir = path.join(cloneWorkspace, 'skills', 'allowed');
    mkdirSync(skillsDir, { recursive: true });
    writeFileSync(path.join(skillsDir, 'SKILL.md'), 'same instructions');
    const context = nestedContext({
      taskPath: '/parent.md', taskText: 'parent',
      skills: [{ source: selected.source, name: selected.name, path: '/parent/SKILL.md', instructions: selected.instructions }],
      grants: ['agent'],
    });

    await expect(run('agent with skill allowed execute task.md', context)).resolves.toMatchObject({
      status: 'failed', response: 'Agent: nested skill "allowed" is outside the parent policy.',
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it('intersects nested skill grants with the parent effective grants', async () => {
    const skillsDir = path.join(cloneWorkspace, 'skills', 'allowed');
    mkdirSync(skillsDir, { recursive: true });
    writeFileSync(path.join(skillsDir, 'SKILL.md'), 'same instructions');
    writeFileSync(path.join(skillsDir, 'janissary.json'), '{"version":1,"commands":["agent","question"]}');
    const context = nestedContext({
      taskPath: '/parent.md', taskText: 'parent',
      skills: [{ source: 'project', name: 'allowed', path: '/parent/SKILL.md', instructions: 'same instructions' }],
      grants: ['agent'],
    });
    execute.mockImplementation(async (agentRun) => {
      expect(agentRun).toMatchObject({ snapshot: { grants: ['agent'] } });
      return { status: 'completed', response: 'Child done.', cleanupWarnings: [] };
    });

    await expect(run('agent with skill allowed execute task.md', context)).resolves.toMatchObject({ status: 'completed' });
    expect(execute).toHaveBeenCalledOnce();
  });

  it('does not trust a live run id with an unrelated abort signal', async () => {
    const skillsDir = path.join(cloneWorkspace, 'skills', 'added');
    mkdirSync(skillsDir, { recursive: true });
    writeFileSync(path.join(skillsDir, 'SKILL.md'), 'unselected instructions');
    const context = nestedContext({ taskPath: '/parent.md', taskText: 'parent', skills: [], grants: [] });
    const untrusted = { ...context, signal: new AbortController().signal };
    execute.mockResolvedValue({ status: 'completed', response: 'Ran without parent identity.', cleanupWarnings: [] });

    await expect(run('agent with skill added execute task.md', untrusted)).resolves.toMatchObject({ status: 'completed' });
    expect(execute.mock.calls[0]?.[0]).toMatchObject({ snapshot: { skills: [{ name: 'added' }] } });
  });

  it('parent termination aborts and awaits nested execution cleanup', async () => {
    const context = nestedContext({ taskPath: '/parent.md', taskText: 'parent', skills: [], grants: ['agent'] });
    const parent = managers.agent.runs.get(context.runId);
    assert(parent, 'Parent run not found.');
    execute.mockImplementation(async (agentRun) => new Promise((resolve) => {
      const child = agentRun as { abortController: AbortController };
      child.abortController.signal.addEventListener('abort', () => {
        resolve({ status: 'terminated', response: 'Agent terminated.', cleanupWarnings: [] });
      }, { once: true });
    }));

    const child = run('agent execute task.md', context);
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    const cleanup = managers.agent.finish(parent.id, 'terminated');
    await expect(cleanup).resolves.toBeUndefined();
    await expect(child).resolves.toMatchObject({ status: 'terminated' });
    expect(managers.agent.runs.size).toBe(0);
  });
});
