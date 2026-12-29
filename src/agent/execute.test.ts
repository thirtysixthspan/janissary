import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AcpOptions } from '../acp/types.js';
import { MARKDOWN_INSTRUCTION } from '../acp/launch.js';
import type { CommandInvocationContext } from '../commands/types.js';
import { BUNDLED_MODEL_CATALOG } from '../models/catalog-file.js';
import { janissaryRoot } from '../janissary-root.js';
import { AgentRun } from './run.js';
import type { AgentSnapshot } from './types.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import type { AcpSessionListener } from '../remote/channel/acp.js';
import { NotificationQueue } from '../notifications/queue.js';
import { AcpSessionRecords } from '../acp-records/manager.js';
import { AgentRecordFeed } from './record-feed.js';
import type { AcpLoopDeps, AcpLoopHandlers } from '../acp/types.js';
import * as commandTools from './command/tools.js';
import * as fileRead from '../file/read/read.js';

const { connectAcp, runAcpToolLoop, sandboxWillConfine } = vi.hoisted(() => ({
  connectAcp: vi.fn(), runAcpToolLoop: vi.fn(), sandboxWillConfine: vi.fn(() => true),
}));
const OPENCODE_MODELS = BUNDLED_MODEL_CATALOG.opencode?.map(({ id }) => id) ?? [];
const modelManagers = () => ({ models: { modelsFor: (harness: string) => harness === 'opencode' ? OPENCODE_MODELS : [] } });
vi.mock('../acp/index.js', () => ({ connectAcp }));
vi.mock('../acp/loop.js', () => ({ runAcpToolLoop }));
vi.mock('../sandbox/confinement.js', () => ({ sandboxWillConfine }));

const { executeAgentRun } = await import('./execute.js');

describe('agent execution record capture', () => {
  let root: string;
  let records: AcpSessionRecords;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'execute-agent-records-'));
    records = new AcpSessionRecords({ projectDir: root });
    runAcpToolLoop.mockReset();
    sandboxWillConfine.mockReturnValue(true);
  });
  afterEach(() => { records.dispose(); rmSync(root, { recursive: true, force: true }); vi.restoreAllMocks(); });

  // Starts a run with its provider, tool loop and remote channel held open, for a test to drive.
  function startRun({ host, effort }: { host?: string; effort?: string } = {}) {
    const model = OPENCODE_MODELS[0];
    const caller = { label: 'janus', incarnation: 'one', cwd: root, context: [] };
    const run = new AgentRun(caller, {
      taskPath: 'task.md', taskText: 'Task\nverbatim ',
      skills: [{ source: 'project', name: 'skill', path: '/skill.md', instructions: 'Skill\nverbatim ' }], grants: ['help'],
    }, undefined, undefined, root);
    run.record = new AgentRecordFeed(records, { model, ownerLabel: 'janus', ownerName: 'Caller', taskPath: 'task.md' }, run.id);
    const invocation: CommandInvocationContext = { runId: run.id, invocationId: 'one', caller, signal: run.abortController.signal };
    let options: AcpOptions | undefined;
    connectAcp.mockImplementation((value: AcpOptions) => {
      options = value;
      expect(records.window(run.recordId!)?.totalBlocks).toBe(1);
      return { prompt: vi.fn(), kill: vi.fn(), shutdown: async () => {}, cancel: async () => {} };
    });
    let listener: AcpSessionListener | undefined;
    const sent: { type: string; [key: string]: unknown }[] = [];
    const channel = {
      attachAcp: (_id: string, value: AcpSessionListener) => { listener = value; }, detachAcp: vi.fn(),
      send: (frame: { type: string }) => {
        sent.push(frame);
        if (frame.type === 'acp-close') listener?.onClosed(true);
      },
    } as unknown as RemoteChannel;
    let dependencies: AcpLoopDeps | undefined;
    let handlers: AcpLoopHandlers | undefined;
    runAcpToolLoop.mockImplementation((session, prompt, deps, h) => {
      dependencies = deps;
      handlers = h;
      session.prompt(prompt, { onChunk: vi.fn(), onEnd: vi.fn(), onError: vi.fn() });
    });
    const execution = executeAgentRun(
      run,
      invocation,
      { model, effort, parameters: 'Parameters\nverbatim ' },
      modelManagers() as never,
      host === undefined ? undefined : { channel, host },
    );
    vi.spyOn(commandTools, 'runGrantedAgentCommand').mockResolvedValue('host result');
    return { run, model, execution, sent, options: options!, listener: listener!, dependencies: dependencies!, handlers: handlers! };
  }

  function expectPromptRecorded(run: AgentRun) {
    expect(records.window(run.recordId!)?.blocks[0].prompt).toBe(`${commandTools.agentPrimer(run.snapshot)}\nParameters\nverbatim `);
    expect(records.window(run.recordId!)?.blocks[0].preamble).toBe(MARKDOWN_INSTRUCTION);
  }

  async function finishRun(run: AgentRun, execution: ReturnType<typeof executeAgentRun>) {
    const result = await execution;
    run.setStatus('Cleaning up', result.response);
    await run.finish(result.status);
  }

  function expectActivityRecorded(run: AgentRun) {
    expect(records.window(run.recordId!)).toMatchObject({ status: 'Completed', blocks: [{ answer: 'Final answer', entries: [
      { kind: 'thought', text: ' ' }, { kind: 'tool', text: 'native tool' },
      { kind: 'tool', text: 'help' }, { kind: 'tool', text: 'host result' },
    ] }] });
    expect(run.view().activity).toEqual([{ id: 1, kind: 'tool', text: 'native tool' }]);
  }

  it('sends the explicit effort and model to the session and records the parameter tail verbatim', async () => {
    const { run, model, execution, options, handlers } = startRun({ effort: 'high' });
    expect(options.effort).toEqual({ level: 'high', model });
    expectPromptRecorded(run);
    handlers.endTurn('Finished.');
    handlers.finished('answered', Infinity);
    await finishRun(run, execution);
  });

  it('captures exact task/skills/parameters, native and host activity (remote: false)', async () => {
    const { run, model, execution, options, dependencies, handlers } = startRun();
    expectPromptRecorded(run);
    expect(options.env).toEqual({ OPENCODE_CONFIG_CONTENT: JSON.stringify({ model }) });
    expect(options.effort).toEqual({ level: 'medium', model });
    options.onActivity?.({ sessionUpdate: 'agent_thought_chunk', content: ' ' });
    options.onActivity?.({ sessionUpdate: 'tool_call', content: 'native tool' });
    await expect(dependencies.runCommand('help')).resolves.toBe('host result');
    handlers.ranCommand('help', 'host result');
    handlers.endTurn('Final answer');
    handlers.finished('answered', Infinity);
    await finishRun(run, execution);

    options.onActivity?.({ sessionUpdate: 'agent_message_chunk', content: 'late' });
    await expect(dependencies.runCommand('help')).rejects.toThrow('Agent terminated.');
    expectActivityRecorded(run);
  });

  it('captures exact task/skills/parameters, native and host activity (remote: true)', async () => {
    const { run, execution, sent, listener } = startRun({ host: 'build-box' });
    expectPromptRecorded(run);
    expect(runAcpToolLoop).not.toHaveBeenCalled();
    listener.onReady(true);
    await vi.waitFor(() => expect(sent.some((frame) => frame.type === 'acp-run')).toBe(true));
    expect(sent.find((frame) => frame.type === 'acp-run')).toMatchObject({
      snapshot: { kind: 'agent', grants: ['help'], askUser: false },
    });
    listener.onActivity('thought', ' ');
    listener.onActivity('tool', 'native tool');
    listener.onToolRequest({ type: 'acp-tool-request', id: 'agent', request: 1, command: 'help' });
    await vi.waitFor(() => expect(sent.at(-1)).toMatchObject({
      type: 'acp-tool-result', request: 1, output: 'host result',
    }));
    listener.onTurn({ type: 'acp-turn', id: 'agent', phase: 'start', first: true });
    listener.onTurn({ type: 'acp-turn', id: 'agent', phase: 'end', display: 'Final answer' });
    listener.onRunEnd('answered');
    await finishRun(run, execution);

    listener.onActivity('message', 'late');
    const results = sent.filter((frame) => frame.type === 'acp-tool-result').length;
    listener.onToolRequest({ type: 'acp-tool-request', id: 'agent', request: 2, command: 'help' });
    await Promise.resolve();
    await Promise.resolve();
    expect(sent.filter((frame) => frame.type === 'acp-tool-result')).toHaveLength(results);
    expectActivityRecorded(run);
  });

  it('records each non-empty turn reply in one block', async () => {
    const model = OPENCODE_MODELS[0];
    const caller = { label: 'janus', incarnation: 'one', cwd: root, context: [] };
    const run = new AgentRun(caller, {
      taskPath: 'task.md', taskText: 'Task', skills: [], grants: ['help'],
    }, undefined, undefined, root);
    run.record = new AgentRecordFeed(records, { model, ownerLabel: 'janus', ownerName: 'Caller', taskPath: 'task.md' }, run.id);
    const invocation: CommandInvocationContext = { runId: run.id, invocationId: 'one', caller, signal: run.abortController.signal };
    connectAcp.mockReturnValue({ prompt: vi.fn(), kill: vi.fn(), shutdown: async () => {}, cancel: async () => {} });
    let handlers: AcpLoopHandlers | undefined;
    runAcpToolLoop.mockImplementation((_session, _prompt, _deps, h) => { handlers = h; });

    const execution = executeAgentRun(run, invocation, { model, parameters: '' }, modelManagers() as never);
    handlers!.endTurn('early reply');
    handlers!.endTurn('');
    handlers!.endTurn('final reply');
    handlers!.finished('answered', Infinity);
    const result = await execution;
    run.setStatus('Cleaning up', result.response);
    await run.finish(result.status);

    expect(records.window(run.recordId!)).toMatchObject({
      status: 'Completed',
      blocks: [{ replies: ['early reply', 'final reply'], answer: 'final reply' }],
    });
  });
});

function notificationManagers() {
  const callerTab = { label: 'janus', view: 'harness', log: [] as { output: string }[] };
  const feed = { label: 'notifications', view: 'notifications', log: [] as { output: string }[] };
  const managers = {
    models: { modelsFor: (harness: string) => harness === 'opencode' ? OPENCODE_MODELS : [] },
    tab: {
      tabs: [callerTab, feed],
      cur: () => feed,
      byLabel: (label: string) => label === callerTab.label ? callerTab : undefined,
      append: (label: string, entry: { output: string }) => {
        if (label === feed.label) feed.log.push(entry);
      },
    },
    notifications: new NotificationQueue(),
  };
  return { managers, callerTab, feed };
}

describe('agent shared driver host', () => {
  let root: string;
  let run: AgentRun;
  let invocation: CommandInvocationContext;
  let dependencies: AcpLoopDeps;
  let handlers: AcpLoopHandlers;
  let listener: AcpSessionListener | undefined;
  let sent: { type: string; [key: string]: unknown }[];
  const channel = {
    attachAcp: (_id: string, value: AcpSessionListener) => { listener = value; },
    detachAcp: vi.fn(),
    send: (frame: { type: string }) => {
      sent.push(frame);
      if (frame.type === 'acp-close') listener?.onClosed(true);
    },
  } as unknown as RemoteChannel;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'agent-workspace-'));
    mkdirSync(path.join(root, 'notes'));
    writeFileSync(path.join(root, 'notes/a.md'), 'workspace\n');
    const caller = { label: 'janus', incarnation: 'one', cwd: '/distinct-caller', context: [] };
    run = new AgentRun(caller, { taskPath: 'task.md', taskText: 'Read', skills: [], grants: ['file', 'db', 'question'] }, undefined, undefined, root);
    invocation = { runId: run.id, invocationId: 'one', caller, signal: run.abortController.signal };
    connectAcp.mockReturnValue({ prompt: vi.fn(), shutdown: async () => {} });
    sandboxWillConfine.mockReturnValue(true);
    runAcpToolLoop.mockClear();
    runAcpToolLoop.mockImplementation((_session, _prompt, deps, events) => { dependencies = deps; handlers = events; });
    sent = [];
    listener = undefined;
  });
  afterEach(async () => {
    if (!run.outcome) await run.finish('completed');
    rmSync(root, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  function start(remote = false, managers = modelManagers()) {
    const execution = executeAgentRun(run, invocation, { model: OPENCODE_MODELS[0], parameters: '' }, managers as never, remote ? { channel, host: 'build-box' } : undefined);
    return execution;
  }

  function finish() {
    handlers.endTurn('Done');
    handlers.finished('answered', Infinity);
  }

  it.each(['file read notes/a.md', '/file read notes/a.md'])('reads the execution workspace through %s', async (command) => {
    const execution = start();
    const activity = vi.fn();
    run.record = { activity, reply: vi.fn() } as unknown as AgentRecordFeed;
    const result = await dependencies.runCommand(command);
    handlers.ranCommand(command, result);
    expect(result).toBe('1\tworkspace');
    expect(activity.mock.calls).toEqual([['tool', command, 'command'], ['tool', result, 'reply', command]]);
    finish();
    await execution;
    run.record = undefined;
  });

  it('refuses a read without the file grant and records its result', async () => {
    run.setSnapshot({ ...run.snapshot, grants: [] });
    const execution = start();
    const activity = vi.fn();
    run.record = { activity, reply: vi.fn() } as unknown as AgentRecordFeed;
    const command = 'file read notes/a.md';
    const result = await dependencies.runCommand(command);
    handlers.ranCommand(command, result);
    expect(result).toBe('Agent: command not permitted: file read notes/a.md.');
    expect(activity.mock.calls).toEqual([['tool', command, 'command'], ['tool', result, 'reply', command]]);
    finish();
    await execution;
    run.record = undefined;
  });

  it('dispatches caller commands and changes status while a question is pending', async () => {
    const dispatch = vi.spyOn(commandTools, 'runGrantedAgentCommand').mockResolvedValue('db result');
    const execution = start();
    await expect(dependencies.runCommand('db sqlite list')).resolves.toBe('db result');
    expect(dispatch).toHaveBeenCalledWith('db sqlite list', run.snapshot, expect.anything(), invocation);
    const question = Promise.withResolvers<string>();
    dispatch.mockReturnValue(question.promise);
    const pending = dependencies.runCommand('question ask "x"');
    expect(run.view().status).toBe('Waiting for answer');
    question.resolve('answer');
    await expect(pending).resolves.toBe('answer');
    expect(run.view().status).toBe('Running');
    finish();
    await execution;
  });

  it('sends the agent snapshot to the far side and renders its workspace step', async () => {
    connectAcp.mockClear();
    const execution = start(true);
    expect(sent).toEqual([expect.objectContaining({
      type: 'acp-open', id: `agent-${run.id}`, autonomous: true, effort: { level: 'medium', model: OPENCODE_MODELS[0] },
    })]);
    listener!.onReady(true);
    await vi.waitFor(() => expect(sent.some((frame) => frame.type === 'acp-run')).toBe(true));
    expect(sent.find((frame) => frame.type === 'acp-run')).toMatchObject({
      text: expect.stringContaining('Read'),
      snapshot: { kind: 'agent', grants: ['file', 'db', 'question'], askUser: false },
    });
    expect(connectAcp).not.toHaveBeenCalled();
    expect(runAcpToolLoop).not.toHaveBeenCalled();

    const activity = vi.fn();
    run.record = { activity, reply: vi.fn() } as unknown as AgentRecordFeed;
    listener!.onToolStep({
      type: 'acp-tool-step', id: 'agent', command: 'file read notes/a.md', result: '1\tworkspace', workspace: true,
    });
    expect(activity.mock.calls).toEqual([
      ['tool', '[build-box] file read notes/a.md', 'command'],
      ['tool', '[build-box] 1\tworkspace', 'reply', '[build-box] file read notes/a.md'],
    ]);

    listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'start', first: true });
    listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'end', display: 'Done' });
    listener!.onRunEnd('answered');
    await execution;
    run.record = undefined;
  });

  it('terminates the run when its remote transport is lost during execution', async () => {
    const execution = start(true);
    listener!.onReady(true);
    await vi.waitFor(() => expect(sent.some((frame) => frame.type === 'acp-run')).toBe(true));
    listener!.onTransportLost?.();
    await expect(execution).resolves.toMatchObject({ status: 'terminated', response: 'Agent terminated.' });
    expect(run.abortController.signal.aborted).toBe(true);
    await expect(run.finish('terminated')).rejects.toMatchObject({
      errors: [new Error('Remote agent close was not acknowledged.')],
    });
  });

  it('runs a remote run\'s caller tool locally and writes its result back', async () => {
    const dispatch = vi.spyOn(commandTools, 'runGrantedAgentCommand').mockResolvedValue('db result');
    const execution = start(true);
    listener!.onReady(true);
    await vi.waitFor(() => expect(sent.some((frame) => frame.type === 'acp-run')).toBe(true));

    listener!.onToolRequest({ type: 'acp-tool-request', id: 'agent', request: 7, command: 'db sqlite list' });
    await vi.waitFor(() => expect(sent.at(-1)).toMatchObject({
      type: 'acp-tool-result', id: 'agent', request: 7, output: 'db result',
    }));
    expect(dispatch).toHaveBeenCalledWith('db sqlite list', run.snapshot, expect.anything(), invocation);

    listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'start', first: true });
    listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'end', display: 'Done' });
    listener!.onRunEnd('answered');
    await execution;
  });

  it('leaves a remote run\'s caller-side step untagged', async () => {
    vi.spyOn(commandTools, 'runGrantedAgentCommand').mockResolvedValue('db result');
    const execution = start(true);
    listener!.onReady(true);
    await vi.waitFor(() => expect(sent.some((frame) => frame.type === 'acp-run')).toBe(true));
    const activity = vi.fn();
    run.record = { activity, reply: vi.fn() } as unknown as AgentRecordFeed;

    listener!.onToolRequest({ type: 'acp-tool-request', id: 'agent', request: 9, command: 'db sqlite list' });
    await vi.waitFor(() => expect(sent.at(-1)).toMatchObject({
      type: 'acp-tool-result', id: 'agent', request: 9, output: 'db result',
    }));

    expect(activity.mock.calls).toEqual([
      ['tool', 'db sqlite list', 'command'],
      ['tool', 'db result', 'reply', 'db sqlite list'],
    ]);

    listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'start', first: true });
    listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'end', display: 'Done' });
    listener!.onRunEnd('answered');
    await execution;
    run.record = undefined;
  });

  it.each([
    ['granted', ['file', 'db', 'question']],
    ['ungranted', []],
  ])('refuses a caller-delivered file grep without dispatch or a workspace read when %s', async (_label, grants) => {
    run.setSnapshot({ ...run.snapshot, grants });
    const dispatch = vi.fn();
    const managers = { ...modelManagers(), command: { dispatchLineInInvocation: dispatch } };
    const execution = start(true, managers);
    listener!.onReady(true);
    await vi.waitFor(() => expect(sent.some((frame) => frame.type === 'acp-run')).toBe(true));
    const activity = vi.fn();
    run.record = { activity, reply: vi.fn() } as unknown as AgentRecordFeed;
    const read = vi.spyOn(fileRead, 'readWorkspaceCommand');
    try {
      const command = '  /FiLe   GrEp   TODO  ';
      const refusal = `Agent: command not permitted: ${command}.`;
      listener!.onToolRequest({ type: 'acp-tool-request', id: 'agent', request: 4, command });
      await vi.waitFor(() => expect(sent.at(-1)).toStrictEqual({
        type: 'acp-tool-result', id: 'agent', request: 4, output: refusal,
      }));
      expect(dispatch).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
      expect(activity.mock.calls).toEqual([['tool', command, 'command'], ['tool', refusal, 'reply', command]]);

      listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'start', first: true });
      listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'end', display: 'Done' });
      listener!.onRunEnd('answered');
      await execution;
    } finally {
      read.mockRestore();
      run.record = undefined;
    }
  });

  it('drops tool records and workspace work after termination', async () => {
    const execution = start();
    const activity = vi.fn();
    run.record = { activity, reply: vi.fn() } as unknown as AgentRecordFeed;
    run.abortController.abort();
    expect(() => dependencies.runCommand('file read notes/a.md')).toThrow('Agent terminated.');
    handlers.ranCommand('file read notes/a.md', 'late');
    handlers.endTurn('late');
    expect(activity).not.toHaveBeenCalled();
    await expect(execution).resolves.toMatchObject({ status: 'terminated', response: 'Agent terminated.' });
    run.record = undefined;
  });

  it.each([
    ['with a granting skill', [{ name: 'subagent-skill', path: '/skill.md', instructions: 'subagent' }], ['subagent']],
    ['without a granting skill', [], []],
  ])('refuses a local subagent command at the gate %s', async (_label, skills, grants) => {
    run.setSnapshot({ ...run.snapshot, skills, grants });
    const dispatch = vi.fn();
    const managers = { ...modelManagers(), command: { dispatchLineInInvocation: dispatch } };
    const execution = start(false, managers);
    const command = 'subagent --role research --task task.md';
    const refusal = `Agent: command not permitted: ${command}.`;
    expect(dependencies.runCommand(command)).toBe(refusal);
    expect(dispatch).not.toHaveBeenCalled();
    finish();
    await execution;
  });

  it.each([
    ['with a granting skill', [{ name: 'subagent-skill', path: '/skill.md', instructions: 'subagent' }], ['subagent']],
    ['without a granting skill', [], []],
  ])('refuses a remote subagent callback through the real delegate %s', async (_label, skills, grants) => {
    run.setSnapshot({ ...run.snapshot, skills, grants });
    const dispatch = vi.fn();
    const managers = { ...modelManagers(), command: { dispatchLineInInvocation: dispatch } };
    const execution = start(true, managers);
    listener!.onReady(true);
    await vi.waitFor(() => expect(sent.some((frame) => frame.type === 'acp-run')).toBe(true));
    const command = '  /SuBaGeNt   --role research  ';
    const refusal = `Agent: command not permitted: ${command}.`;
    listener!.onToolRequest({ type: 'acp-tool-request', id: 'agent', request: 11, command });
    await vi.waitFor(() => expect(sent.at(-1)).toStrictEqual({
      type: 'acp-tool-result', id: 'agent', request: 11, output: refusal,
    }));
    expect(dispatch).not.toHaveBeenCalled();
    listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'start', first: true });
    listener!.onTurn({ type: 'acp-turn', id: 'agent', phase: 'end', display: 'Done' });
    listener!.onRunEnd('answered');
    await execution;
  });
});

describe('executeAgentRun', () => {
  it.each([false, true])('reports the local confinement result: %s', async (sandboxed) => {
    sandboxWillConfine.mockReturnValue(sandboxed);
    const { managers, callerTab, feed } = notificationManagers();
    connectAcp.mockReturnValue({ prompt: vi.fn(), kill: vi.fn(), shutdown: vi.fn(async () => {}) });
    runAcpToolLoop.mockImplementation((_session, _prompt, _dependencies, handlers) => {
      handlers.endTurn('Finished.');
      handlers.finished('answered', Infinity);
    });
    const model = OPENCODE_MODELS[0];
    assert(model, 'No OpenCode model is available for this test.');
    const caller = { label: 'janus', incarnation: 'caller-1', cwd: '/source', context: [] };
    const run = new AgentRun(caller, { taskPath: '/clone/task.md', taskText: 'Task', skills: [], grants: [] }, undefined, undefined, '/clone');
    const invocation: CommandInvocationContext = {
      runId: run.id, invocationId: 'invocation-1', caller, signal: run.abortController.signal,
    };

    await expect(executeAgentRun(run, invocation, { model, parameters: '' }, managers as never)).resolves.toMatchObject({
      status: 'completed', response: 'Finished.',
    });
    await run.finish('completed');

    expect(sandboxWillConfine).toHaveBeenCalledWith('/clone');
    expect(managers.notifications.all.map(({ message }) => message)).toEqual(
      sandboxed ? [] : ['Agent: sandboxing is disabled.'],
    );
    expect(feed.log.map(({ output }) => output)).toEqual(sandboxed ? [] : ['Agent: sandboxing is disabled.']);
    expect(callerTab.log).toEqual([]);
    expect(run.view().activity.some(({ text }) => text.includes('sandboxing is disabled'))).toBe(false);
  });

  it.each([false, true])('uses remote readiness confinement state: %s', async (sandboxed) => {
    runAcpToolLoop.mockReset();
    sandboxWillConfine.mockClear();
    let listener: AcpSessionListener | undefined;
    const sent: { type: string; [key: string]: unknown }[] = [];
    const channel = {
      attachAcp: (_id: string, value: AcpSessionListener) => { listener = value; },
      detachAcp: vi.fn(),
      send: (frame: { type: string }) => {
        sent.push(frame);
        if (frame.type === 'acp-close') listener?.onClosed(true);
      },
    } as unknown as RemoteChannel;
    const model = OPENCODE_MODELS[0];
    assert(model, 'No OpenCode model is available for this test.');
    const caller = { label: 'janus', incarnation: 'caller-1', cwd: '/source', context: [] };
    const run = new AgentRun(caller, { taskPath: '/remote/task.md', taskText: 'Task', skills: [], grants: [] });
    const { managers, callerTab, feed } = notificationManagers();
    const invocation: CommandInvocationContext = {
      runId: run.id, invocationId: 'invocation-1', caller, signal: run.abortController.signal,
    };
    const execution = executeAgentRun(run, invocation, { model, parameters: '' }, managers as never, { channel, host: 'build-box' });

    await vi.waitFor(() => expect(listener).toBeDefined());
    listener?.onReady(sandboxed);
    await vi.waitFor(() => expect(sent.some((frame) => frame.type === 'acp-run')).toBe(true));
    listener?.onTurn({ type: 'acp-turn', id: 'agent', phase: 'start', first: true });
    listener?.onTurn({ type: 'acp-turn', id: 'agent', phase: 'end', display: 'Finished.' });
    listener?.onRunEnd('answered');
    await expect(execution).resolves.toMatchObject({ status: 'completed', response: 'Finished.' });
    await run.finish('completed');

    expect(runAcpToolLoop).not.toHaveBeenCalled();
    expect(managers.notifications.all.map(({ message }) => message)).toEqual(
      sandboxed ? [] : ['Agent: sandboxing is disabled.'],
    );
    expect(feed.log.map(({ output }) => output)).toEqual(sandboxed ? [] : ['Agent: sandboxing is disabled.']);
    expect(callerTab.log).toEqual([]);
    expect(run.view().activity.some(({ text }) => text.includes('sandboxing is disabled'))).toBe(false);
    expect(sandboxWillConfine).not.toHaveBeenCalled();
  });

  it('starts local ACP in the execution workspace while retaining caller context', async () => {
    const shutdown = vi.fn(async () => {});
    connectAcp.mockReturnValue({ prompt: vi.fn(), kill: vi.fn(), shutdown });
    runAcpToolLoop.mockImplementation((_session, _prompt, _dependencies, handlers) => {
      handlers.endTurn('Finished.');
      handlers.finished('answered', Infinity);
    });
    const model = OPENCODE_MODELS[0];
    assert(model, 'No OpenCode model is available for this test.');
    const snapshot: AgentSnapshot = { taskPath: '/clone/ai/tasks/task.md', taskText: 'Task', skills: [], grants: [] };
    const caller = { label: 'janus', incarnation: 'caller-1', cwd: '/source', context: [] };
    const run = new AgentRun(caller, snapshot, undefined, undefined, '/clone');
    const invocation: CommandInvocationContext = {
      runId: run.id, invocationId: 'invocation-1', caller, signal: run.abortController.signal,
    };

    await expect(executeAgentRun(run, invocation, { model, parameters: '' }, modelManagers() as never)).resolves.toMatchObject({
      status: 'completed', response: 'Finished.',
    });
    expect(connectAcp).toHaveBeenCalledWith(expect.objectContaining({
      cwd: '/clone',
      workspaceDir: '/clone',
    } satisfies Partial<AcpOptions>));
    expect(run.caller.cwd).toBe('/source');
    await run.finish('completed');
    expect(shutdown).toHaveBeenCalledOnce();
  });

  it('passes only selected installed skill directories to local ACP', async () => {
    const skillFile = path.join(janissaryRoot(), 'skills', 'ask-user', 'SKILL.md');
    connectAcp.mockReturnValue({ prompt: vi.fn(), kill: vi.fn(), shutdown: vi.fn(async () => {}) });
    runAcpToolLoop.mockImplementation((_session, _prompt, _dependencies, handlers) => {
      handlers.endTurn('Finished.');
      handlers.finished('answered', Infinity);
    });
    const model = OPENCODE_MODELS[0];
    assert(model, 'No OpenCode model is available for this test.');
    const snapshot: AgentSnapshot = {
      taskPath: '/clone/ai/tasks/task.md',
      taskText: 'Task',
      skills: [
        { source: 'janissary', name: 'ask-user', path: skillFile, instructions: 'Ask' },
        { source: 'project', name: 'project-skill', path: '/clone/skills/project-skill/SKILL.md', instructions: 'Project' },
        { source: 'janissary', name: 'outside', path: '/etc/passwd', instructions: 'Outside' },
      ],
      grants: [],
    };
    const caller = { label: 'janus', incarnation: 'caller-1', cwd: '/source', context: [] };
    const run = new AgentRun(caller, snapshot, undefined, undefined, '/clone');
    const invocation: CommandInvocationContext = {
      runId: run.id, invocationId: 'invocation-1', caller, signal: run.abortController.signal,
    };

    await executeAgentRun(run, invocation, { model, parameters: '' }, modelManagers() as never);

    expect(connectAcp).toHaveBeenCalledWith(expect.objectContaining({
      installedSkillDirs: [path.dirname(skillFile)],
    } satisfies Partial<AcpOptions>));
    await run.finish('completed');
  });

  it('waits for local ACP shutdown before releasing the run workspace', async () => {
    const shutdown = Promise.withResolvers<void>();
    const shutdownStarted = Promise.withResolvers<void>();
    const releaseWorkspace = vi.fn(async () => {});
    connectAcp.mockReturnValue({
      prompt: vi.fn(),
      kill: vi.fn(),
      shutdown: vi.fn(() => {
        shutdownStarted.resolve();
        return shutdown.promise;
      }),
    });
    runAcpToolLoop.mockImplementation((_session, _prompt, _dependencies, handlers) => {
      handlers.endTurn('Finished.');
      handlers.finished('answered', Infinity);
    });
    const model = OPENCODE_MODELS[0];
    assert(model, 'No OpenCode model is available for this test.');
    const caller = { label: 'janus', incarnation: 'caller-1', cwd: '/source', context: [] };
    const run = new AgentRun(caller, { taskPath: '/clone/task.md', taskText: 'Task', skills: [], grants: [] },
      releaseWorkspace, undefined, '/clone');
    const invocation: CommandInvocationContext = {
      runId: run.id, invocationId: 'invocation-1', caller, signal: run.abortController.signal,
    };
    await executeAgentRun(run, invocation, { model, parameters: '' }, modelManagers() as never);

    const finishing = run.finish('completed');
    await shutdownStarted.promise;
    expect(releaseWorkspace).not.toHaveBeenCalled();

    shutdown.resolve();
    await finishing;
    expect(releaseWorkspace).toHaveBeenCalledOnce();
  });
});

// The branches a successful run never takes: a remote agent that never reports ready, a run
// terminated while waiting, a connection that fails before or during the tool loop, and an answer
// with nothing in it. Each has to end the run with its own message rather than hang it.
describe('executeAgentRun failure paths', () => {
  beforeEach(() => {
    connectAcp.mockReset();
    runAcpToolLoop.mockReset();
    sandboxWillConfine.mockReturnValue(true);
  });

  function openCodeModel(): string {
    const model = OPENCODE_MODELS[0];
    if (!model) throw new Error('No OpenCode model is available for this test.');
    return model;
  }

  function newRun() {
    const caller = { label: 'janus', incarnation: 'caller-1', cwd: '/source', context: [] };
    const run = new AgentRun(caller, { taskPath: '/clone/task.md', taskText: 'Task', skills: [], grants: [] },
      undefined, undefined, '/clone');
    const invocation: CommandInvocationContext = {
      runId: run.id, invocationId: 'invocation-1', caller, signal: run.abortController.signal,
    };
    return { run, invocation };
  }

  // A channel whose far side never answers the session it is asked to open.
  function silentChannel(): RemoteChannel {
    return { attachAcp: vi.fn(), detachAcp: vi.fn(), send: vi.fn() } as unknown as RemoteChannel;
  }

  // The local session's options, captured so a test can play the connection's side of the run.
  function capturedSession(): { options: () => AcpOptions } {
    let options: AcpOptions | undefined;
    connectAcp.mockImplementation((value: AcpOptions) => {
      options = value;
      return { prompt: vi.fn(), kill: vi.fn(), shutdown: vi.fn(async () => {}) };
    });
    return {
      options: () => {
        if (!options) throw new Error('the session was never opened');
        return options;
      },
    };
  }

  it('fails a remote run whose agent never reports ready within fifteen seconds', async () => {
    vi.useFakeTimers();
    try {
      const { run, invocation } = newRun();
      const execution = executeAgentRun(run, invocation, { model: openCodeModel(), parameters: '' }, modelManagers() as never, { channel: silentChannel(), host: 'build-box' });
      await Promise.all([
        expect(execution).rejects.toThrow('Agent: remote agent readiness timed out.'),
        vi.advanceTimersByTimeAsync(15_000),
      ]);
      expect(runAcpToolLoop).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ends a remote run terminated while its agent is still getting ready', async () => {
    const { run, invocation } = newRun();
    const execution = executeAgentRun(run, invocation, { model: openCodeModel(), parameters: '' }, modelManagers() as never, { channel: silentChannel(), host: 'build-box' });
    run.abortController.abort();
    await expect(execution).rejects.toThrow('Agent terminated.');
    expect(runAcpToolLoop).not.toHaveBeenCalled();
  });

  it('fails with the connection\'s error when the agent fails before the tool loop starts', async () => {
    connectAcp.mockImplementation((options: AcpOptions) => {
      options.onError('agent failed to start');
      return { prompt: vi.fn(), kill: vi.fn(), shutdown: vi.fn(async () => {}) };
    });
    const { run, invocation } = newRun();
    await expect(executeAgentRun(run, invocation, { model: openCodeModel(), parameters: '' }, modelManagers() as never))
      .rejects.toThrow('Agent: agent failed to start');
    expect(runAcpToolLoop).not.toHaveBeenCalled();
  });

  it('fails with the connection\'s error when the agent fails during the tool loop', async () => {
    const session = capturedSession();
    runAcpToolLoop.mockImplementation(() => { session.options().onError('agent exited'); });
    const { run, invocation } = newRun();
    await expect(executeAgentRun(run, invocation, { model: openCodeModel(), parameters: '' }, modelManagers() as never))
      .rejects.toThrow('Agent: agent exited');
  });

  it('fails a run whose final answer is empty', async () => {
    capturedSession();
    runAcpToolLoop.mockImplementation((_session, _prompt, _dependencies, handlers) => {
      handlers.endTurn(' '.repeat(3));
      handlers.finished('answered', Infinity);
    });
    const { run, invocation } = newRun();
    await expect(executeAgentRun(run, invocation, { model: openCodeModel(), parameters: '' }, modelManagers() as never))
      .rejects.toThrow('Agent: task returned an empty response.');
  });

  // The local run reports what a remote one does: the spec's kinds with plain text, and nothing for
  // session bookkeeping.
  it('reports a local thought chunk as a thought with plain text', async () => {
    const session = capturedSession();
    runAcpToolLoop.mockImplementation((_session, _prompt, _dependencies, handlers) => {
      session.options().onActivity?.({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'Planning.' } });
      session.options().onActivity?.({ sessionUpdate: 'available_commands_update', availableCommands: [] });
      handlers.endTurn('Finished.');
      handlers.finished('answered', Infinity);
    });
    const { run, invocation } = newRun();
    await executeAgentRun(run, invocation, { model: openCodeModel(), parameters: '' }, modelManagers() as never);
    expect(run.view().activity).toEqual([{ id: 1, kind: 'thought', text: 'Planning.' }]);
    await run.finish('completed');
  });
});
