import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initWorkspaceDir } from '../workspace/index.js';
import { createControllerTestProject } from '../controller/test-project.js';
import { seedRootTab } from '../tab/root-tab-test-fixture.js';
import { writeRolesFile, type Role } from '../plugins/roles/roles-file.js';
import { RemoteChannel } from '../remote/channel/index.js';
import type { ChannelTransport } from '../remote/channel/types.js';
import { encodeFrame, encodeHandshake } from '../remote/protocol.js';
import type { AcpLoopHandlers } from '../acp/types.js';
import type { RemoteAcpHooks, RemoteAcpSession } from '../remote/acp-session.js';
import type * as RemoteAcpModule from '../remote/acp-session.js';
import { runSubagentCommand } from './command-policy.js';
import * as confinement from '../sandbox/confinement.js';

const mocks = vi.hoisted(() => ({
  createRemoteAcpSession: vi.fn(),
}));
vi.mock('../remote/acp-session.js', async (importOriginal) => {
  const actual = await importOriginal<typeof RemoteAcpModule>();
  return { ...actual, createRemoteAcpSession: (...args: unknown[]) => mocks.createRemoteAcpSession(...args) };
});

const project = createControllerTestProject();
const RESEARCH: Role = {
  name: 'research',
  description: 'Research role for remote integration coverage.',
  entries: [{ harness: 'opencode', model: 'model-a', effort: 'medium' }],
  commands: ['file read', 'file write', 'subagent'],
};

const LEAD_IN_END = 'only the contents reach the caller.\n\n';
const ABSOLUTE_PATH_REASON = 'The task path below is absolute, and your file commands accept only paths relative to your workspace, so you may not be able to open the other files that belong with this task. A project file that only shares a name with one of them is not a substitute. ';

let scratch: string;
let controller: ReturnType<typeof project.create>;
let caller: ReturnType<typeof seedRootTab>;
let channel: RemoteChannel;
let written: string[];
let releaseAck: () => Promise<boolean>;
let remoteHooks: RemoteAcpHooks[];
let remoteEvents: AcpLoopHandlers[];
let createOptions: Array<{ workspace?: string }>;
let cloneRequests: string[];

type ControlledRemote = RemoteAcpSession;

function controlledRemote(): ControlledRemote {
  return {
    remote: true,
    run: vi.fn((_text, _snapshot, _runCaller, events: AcpLoopHandlers) => { remoteEvents.push(events); }),
    ready: Promise.resolve(true),
    release: vi.fn(() => releaseAck()),
    cancel: vi.fn(async () => {}),
    kill: vi.fn(),
    shutdown: vi.fn(async () => {
      if (!await releaseAck()) throw new Error('Remote agent close was not acknowledged.');
    }),
  } as unknown as ControlledRemote;
}

beforeEach(() => {
  scratch = mkdtempSync(path.join(os.tmpdir(), 'subagent-remote-integration-'));
  initWorkspaceDir(scratch, path.join(scratch, '.claude.json'));
  controller = project.create();
  writeRolesFile(path.join(controller.managers.tab.launchDir, '.janissary', 'roles.json'), [RESEARCH]);
  caller = seedRootTab(controller.managers.tab);
  written = [];
  releaseAck = vi.fn(async () => true);
  remoteHooks = [];
  remoteEvents = [];
  createOptions = [];
  cloneRequests = [];

  const transport: ChannelTransport = {
    id: 'pty-remote',
    write: (data) => {
      written.push(data);
      const frame = JSON.parse(data.trim()) as { type: string; id: string; action: string };
      if (frame.type !== 'run-clone') return;
      cloneRequests.push(frame.action);
      queueMicrotask(() => {
        const result = frame.action === 'create' ? { dir: '/remote/clone/research' } : {};
        channel.receive(`${encodeFrame({ type: 'run-clone-result', id: frame.id, ...result })}\n`);
      });
    },
    kill: vi.fn(),
  };
  channel = new RemoteChannel(transport, {
    onTerminalData: () => {}, onAttached: () => {}, onFrame: () => {},
    onError: () => {}, onClose: () => {}, onTruncatedReplay: () => {},
  });
  channel.receive(`${encodeHandshake()}\n`);
  vi.spyOn(channel, 'resolveAgentSnapshot').mockResolvedValue({
    taskPath: 'task.md', taskText: 'REMOTE TASK', skills: [], grants: [],
  });

  vi.spyOn(controller.managers.models, 'isKnownModel').mockReturnValue(true);
  vi.spyOn(controller.managers.remote, 'get').mockReturnValue(channel);
  vi.spyOn(controller.managers.remote, 'addressOf').mockReturnValue({ host: 'devbox' } as never);
  vi.spyOn(controller.managers.remote, 'acquireAgentLease').mockReturnValue(vi.fn(async () => {}));

  mocks.createRemoteAcpSession.mockReset();
  mocks.createRemoteAcpSession.mockImplementation((_channel, options, hooks: RemoteAcpHooks) => {
    createOptions.push(options);
    remoteHooks.push(hooks);
    return controlledRemote();
  });
});

afterEach(async () => {
  await project.dispose();
  rmSync(scratch, { recursive: true, force: true });
  vi.restoreAllMocks();
});

async function drain(times = 120): Promise<void> {
  for (let index = 0; index < times; index += 1) await Promise.resolve();
}

function launch() {
  return runSubagentCommand(
    'subagent --role research --task task.md --context "remote query"',
    caller, controller.managers,
  );
}
function frames(): Array<{ type: string; action?: string }> {
  return written.map((chunk) => JSON.parse(chunk.trim()) as { type: string; action?: string });
}
function answer(text: string): void {
  const events = remoteEvents.at(-1)!;
  events.endTurn(text);
  events.finished('answered', 8);
}

describe('subagent remote integration — established channel clone lifecycle', () => {
  it.each([false, true])('uses remote confinement %s across retries and ignores late reports', async (sandboxed) => {
    const local = vi.spyOn(confinement, 'sandboxWillConfine').mockReturnValue(!sandboxed);
    const role = { ...RESEARCH, entries: [...RESEARCH.entries, { harness: 'opencode', model: 'model-b' }] };
    writeRolesFile(path.join(controller.managers.tab.launchDir, '.janissary', 'roles.json'), [role]);
    launch();
    await drain();
    remoteHooks[0]!.onConnect(sandboxed);
    remoteEvents[0]!.error('first entry failed');
    await drain();
    remoteHooks[1]!.onConnect(sandboxed);
    answer('remote result');
    await drain();
    remoteHooks[1]!.onConnect(false);

    expect(local).not.toHaveBeenCalled();
    const notices = controller.managers.notifications.all.filter(({ message }) => message === 'Agent: sandboxing is disabled.');
    expect(notices.map(({ entry }) => entry.output)).toEqual(sandboxed ? [] : ['Agent: sandboxing is disabled.']);
    expect(caller.log?.map(({ output }) => output)).toEqual(['Subagent research completed.\n\nremote result']);
  });

  it('creates a fresh remote clone, resolves and executes there, then releases clone before its lease', async () => {
    const receipt = launch()!;
    expect(receipt).toHaveProperty('recordId');
    await drain();

    const run = [...controller.managers.agent.runs.values()][0]!;
    expect(cloneRequests).toEqual(['create']);
    expect(frames().some((frame) => frame.type === 'run-clone' && frame.action === 'create')).toBe(true);
    expect(channel.resolveAgentSnapshot).toHaveBeenCalledWith('task.md', [], `subagent-${run.id}`);
    expect(createOptions[0]!.workspace).toBe(`subagent-${run.id}`);

    remoteHooks[0]!.onSessionStarted?.('provider-remote');
    answer('remote distilled result');
    await drain();

    const replies = caller.log ?? [];
    expect(replies.map((entry) => entry.output)).toContain('Subagent research started.');
    expect(replies.at(-1)!.output).toBe('Subagent research completed.\n\nremote distilled result');
    expect(cloneRequests).toEqual(['create', 'release']);
  });

  it.each([
    ['the workspace-relative path, without saying that other task files may not open,', { workspaceTaskPath: 'ai/tasks/review/task.md' }, 'ai/tasks/review/task.md', LEAD_IN_END],
    ['the absolute path, with the reason that file commands refuse such a path,', {}, '/remote/clone/research/ai/tasks/review/task.md', `${LEAD_IN_END}${ABSOLUTE_PATH_REASON}`],
  ])('names %s that the remote host sent above the task text', async (_label, sent, named, beforeRequest) => {
    vi.mocked(channel.resolveAgentSnapshot).mockResolvedValue({
      taskPath: '/remote/clone/research/ai/tasks/review/task.md', taskText: 'REMOTE TASK', skills: [], grants: [], ...sent,
    });
    launch();
    await drain();
    const session = mocks.createRemoteAcpSession.mock.results[0]!.value as ControlledRemote;
    const prompt = vi.mocked(session.run).mock.calls[0]![0];
    expect(prompt).toContain(`\n\nTask (${named}):\nREMOTE TASK\n\nremote query`);
    expect(prompt).toContain(`${beforeRequest}If the task tells you to follow an instruction file you cannot open`);
  });

  it('retains a ready clone when execution reports a cleanup warning, releasing only the lease', async () => {
    launch();
    await drain();
    remoteHooks[0]!.onSessionStarted?.('provider-remote');
    releaseAck = vi.fn(async () => { throw new Error('close failed'); });
    answer('result despite warning');
    await drain();

    expect(cloneRequests).toEqual(['create']);
    expect(frames().some((frame) => frame.type === 'run-clone' && frame.action === 'release')).toBe(false);
  });

  it('retains the clone when the close acknowledgement is false', async () => {
    releaseAck = vi.fn(async () => false);
    launch();
    await drain();
    remoteHooks[0]!.onSessionStarted?.('provider-remote');
    answer('acknowledged result');
    await drain();

    expect(cloneRequests).toEqual(['create']);
    expect(frames().some((frame) => frame.type === 'run-clone' && frame.action === 'release')).toBe(false);
  });

  it('starts no clone or remote session when the run is terminated before startup', async () => {
    launch();
    const run = [...controller.managers.agent.runs.values()][0]!;
    await controller.managers.agent.finish(run.id, 'terminated');
    await drain();

    expect(cloneRequests).toEqual([]);
    expect(mocks.createRemoteAcpSession).not.toHaveBeenCalled();
    expect((caller.log ?? []).at(-1)!.output).toContain('Subagent terminated.');
  });

  it('records the remote host and uses the returned clone directory, never the caller path', async () => {
    const receipt = launch()!;
    await drain();
    const record = controller.managers.acpRecords.window(receipt.recordId)!;
    expect(record.host).toBe('devbox');
    expect(controller.managers.remote.get).toHaveBeenCalledWith(caller.label);
    remoteHooks[0]!.onSessionStarted?.('provider-remote');
    answer('done');
    await drain();
    expect(cloneRequests).toContain('release');
  });
});
