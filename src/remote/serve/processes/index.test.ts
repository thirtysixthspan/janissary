import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initWorkspaceDir, workspacePath } from '../../../workspace/index.js';
import type { WorkspaceManager } from '../../../workspace/manager.js';
import { harnessSpawnEnv } from '../../../harness/scratch-dir.js';
import { ENTER_DELAY_MS, typeIntoHarness } from '../../../harness/input.js';
import { KEEP_ALIVE_PROMPT } from '../../../harness/keep/alive/index.js';
import type { KeepAliveSetting } from '../../../harness/keep/alive/setting.js';
import { DELIVERY_RETRY_MS } from '../../../harness/delegation/delivery.js';
import { buildHarnessCommand } from '../../../harness/index.js';
import { RESUME_PROMPT } from '../../../harness/auto/resume.js';
import { UNSCHEDULED_LIMITS } from '../../../harness/usage-limit-test-fixture.js';
import { spawnPty } from '../../../pty.js';
import { killShellGroup, spawnShell } from '../../../shell/index.js';
import { messageBus } from '../../../bus.js';
import { BUNDLED_MODEL_CATALOG } from '../../../models/catalog-file.js';
import { RemoteProcesses } from './index.js';
import { remotePty, remoteTerminal } from '../delegation/terminal.js';
import { RemoteDelegation } from '../delegation/index.js';
import { RemoteRunClones } from '../run-clones.js';
import type { ServerFrame } from '../../protocol-frames.js';
import type { ProcessDelegation } from './types.js';
import type { OpenCodeApiRunner } from '../../../harness/delegation/opencode-api.js';

vi.mock('../../../pty.js');
vi.mock('../../../shell/index.js');
vi.mock('../../../harness/scratch-dir.js', () => ({ harnessSpawnEnv: vi.fn() }));

const farSide = vi.hoisted(() => ({
  launch: vi.fn(),
  created: vi.fn(),
  constructedWith: vi.fn(),
  instances: [] as Array<{ revoke: (id: string) => void; revokeAll: () => void; restoreScope: (id: string, scope?: string) => void; dispose: () => void }>,
}));
vi.mock('../mcp.js', () => ({
  FarSideMcp: class {
    constructor(send: unknown, id: unknown, workspaceDir: unknown, disconnectedAt: unknown, tokens: unknown) {
      farSide.created();
      farSide.constructedWith(send, id, workspaceDir, disconnectedAt, tokens);
      farSide.instances.push({ revoke: this.revoke, revokeAll: this.revokeAll, restoreScope: this.restoreScope, dispose: this.dispose });
    }
    launch = farSide.launch;
    revoke = vi.fn();
    revokeAll = vi.fn();
    restoreScope = vi.fn();
    dispose = vi.fn();
    linkChanged = vi.fn();
  },
}));

const TOKEN = 'github_pat_forwarded';
const CLAUDE_TOKEN = 'sk-ant-oat01-forwarded';
const OPENCODE_TOKEN = 'oc_live_forwarded';
const GEMINI_TOKEN = 'AIzaSyForwarded';
const CREDENTIALS = {
  github: TOKEN, claude: CLAUDE_TOKEN, opencode: OPENCODE_TOKEN, gemini: GEMINI_TOKEN,
};

function fakeShell() {
  return {
    stdin: { writable: true, write: vi.fn() },
    stdout: { on: vi.fn() },
    stderr: { on: vi.fn() },
    on: vi.fn(),
    kill: vi.fn(),
  };
}

describe('RemoteProcesses forwarded credentials', () => {
  beforeEach(() => {
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    vi.mocked(spawnShell).mockReset().mockReturnValue(fakeShell() as never);
    vi.mocked(killShellGroup).mockReset();
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
  });

  it('passes every forwarded token to a remote PTY workspace', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude', CREDENTIALS);
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
    });

    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toEqual({
      workspaceDir: '/remote/workspace', offline: undefined, tokens: CREDENTIALS,
    });
  });

  it('passes every forwarded token to a remote persistent shell', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'agent', CREDENTIALS);
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pipe', cols: 80, rows: 24,
    });

    expect(vi.mocked(spawnShell)).toHaveBeenCalledWith(0, { JANUS_AGENT_NAME: 'agent' }, {
      workspaceDir: '/remote/workspace', tokens: CREDENTIALS,
    }, { detached: true });
  });

  // The hangup that parks a peer reaches the ssh session's whole process group, so a shell left in
  // it dies with the transport the detach exists to give up.
  it('spawns a persistent shell in a process group of its own', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'agent');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pipe', cols: 80, rows: 24,
    });

    expect(vi.mocked(spawnShell).mock.calls[0]?.[3]).toEqual({ detached: true });
  });

  it('ends a persistent shell together with the group it leads', () => {
    const shell = fakeShell();
    vi.mocked(spawnShell).mockReturnValue(shell as never);
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'agent');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pipe', cols: 80, rows: 24,
    });

    processes.kill('r1');

    expect(vi.mocked(killShellGroup)).toHaveBeenCalledWith(shell);
  });

  it('uses a joined tab\'s spawn name for its persistent shell', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'creator', CREDENTIALS);
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pipe', cols: 80, rows: 24,
      agentName: 'joined',
    });

    expect(vi.mocked(spawnShell).mock.calls[0]?.[1]).toEqual({ JANUS_AGENT_NAME: 'joined' });
  });

  // Each token stands on its own: a project that configures only one must not have the other's
  // absence suppress it.
  it('forwards a Claude token on its own when no GitHub token is configured', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude', { claude: CLAUDE_TOKEN });
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
    });

    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toEqual({
      workspaceDir: '/remote/workspace', offline: undefined, tokens: { claude: CLAUDE_TOKEN },
    });
  });

  it('forwards an OpenCode key on its own when no other token is configured', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'opencode', { opencode: OPENCODE_TOKEN });
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'opencode', command: 'opencode', mode: 'pty', cols: 80, rows: 24,
    });

    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toEqual({
      workspaceDir: '/remote/workspace', offline: undefined, tokens: { opencode: OPENCODE_TOKEN },
    });
  });
});

describe('RemoteProcesses interactive zsh', () => {
  beforeEach(() => {
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'zsh', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
  });

  it('starts zsh with hooks, sandbox settings, and an in-workspace cwd', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'shell');
    processes.spawn({
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      shell: { nonce: 'a'.repeat(32) }, cwd: '/remote/workspace/src', offline: true,
    });

    const spawn = vi.mocked(spawnPty).mock.calls[0];
    expect(spawn?.[2]).toBe('/remote/workspace/src');
    expect(spawn?.[6]).toMatchObject({ workspaceDir: '/remote/workspace', offline: true });
    expect(spawn?.[7]).toMatchObject({ ZDOTDIR: expect.any(String), JANUS_SHELL_SETUP: expect.stringContaining('a'.repeat(32)) });
    expect(existsSync(`${String(spawn?.[7]?.ZDOTDIR)}/.zshenv`)).toBe(true);
    expect(spawn?.[8]).toEqual({ shell: 'zsh', args: [] });

    processes.killAll();

    expect(existsSync(String(spawn?.[7]?.ZDOTDIR))).toBe(false);
  });

  it('forwards plugin shell arguments and env while keeping host zsh hooks authoritative', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'shell');
    processes.spawn({
      type: 'spawn', id: 'shell2', program: 'zsh', command: '', mode: 'pty', cols: 80, rows: 24,
      cwd: '/remote/workspace/src', shell: { nonce: 'b'.repeat(32) },
      launch: { shell: '/bin/zsh', args: ['-f'] },
      env: { PLUGIN_SETTING: 'enabled', ZDOTDIR: '/plugin/zsh', JANUS_SHELL_SETUP: 'plugin-value' },
    });

    const spawn = vi.mocked(spawnPty).mock.calls[0];
    expect(spawn?.[7]).toMatchObject({
      PLUGIN_SETTING: 'enabled', JANUS_USER_ZDOTDIR: '/plugin/zsh',
      JANUS_SHELL_SETUP: expect.stringContaining('b'.repeat(32)),
    });
    expect(spawn?.[7]?.ZDOTDIR).not.toBe('/plugin/zsh');
    expect(spawn?.[8]).toEqual({ shell: '/bin/zsh', args: ['-f'] });
    processes.killAll();
  });

  it('falls back to the workspace when a shell cwd escapes it', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'shell');
    processes.spawn({
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      shell: { nonce: 'b'.repeat(32) }, cwd: '/outside',
    });

    expect(vi.mocked(spawnPty).mock.calls[0]?.[2]).toBe('/remote/workspace');
    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ workspaceDir: '/remote/workspace' });
    processes.killAll();
  });

  it('starts a shell in a sibling run clone under the workspace base, confined to that clone', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'shell');
    processes.spawn({
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      shell: { nonce: 'b'.repeat(32) }, cwd: '/remote/run-1',
    });

    expect(vi.mocked(spawnPty).mock.calls[0]?.[2]).toBe('/remote/run-1');
    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ workspaceDir: '/remote/run-1' });
    processes.killAll();
  });

  it('starts a shell in a directory inside a sibling run clone, confined to that clone', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'shell');
    processes.spawn({
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      shell: { nonce: 'b'.repeat(32) }, cwd: '/remote/run-1/src',
    });

    expect(vi.mocked(spawnPty).mock.calls[0]?.[2]).toBe('/remote/run-1/src');
    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ workspaceDir: '/remote/run-1' });
    processes.killAll();
  });

  it('leaves a spawn without shell identity on the existing launch path', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'shell');
    processes.spawn({ type: 'spawn', id: 'pty1', program: 'vim', command: 'vim', mode: 'pty', cols: 80, rows: 24 });

    expect(vi.mocked(spawnPty).mock.calls[0]?.[2]).toBe('/remote/workspace');
    expect(vi.mocked(spawnPty).mock.calls[0]?.[8]).toBeUndefined();
  });
});

// The far side builds a harness's identity variables itself, from the frame's own fields, and never
// lets copies shipped in the frame's environment reach the harness.
describe('RemoteProcesses harness identity', () => {
  beforeEach(() => {
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: { JANISSARY_HARNESS: 'claude' } });
  });

  it('builds the harness environment from the frame\'s model and effort', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', model: 'claude-opus-5-5', effort: 'high',
    });
    expect(vi.mocked(harnessSpawnEnv)).toHaveBeenCalledWith(expect.objectContaining({
      name: 'claude', model: 'claude-opus-5-5', effort: 'high',
    }));
    processes.killAll();
  });

  it('builds the harness environment with no model or effort for a frame that names neither', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24, harness: 'claude',
    });
    const options = vi.mocked(harnessSpawnEnv).mock.calls[0]?.[0];
    expect(options?.name).toBe('claude');
    expect(options?.model).toBeUndefined();
    expect(options?.effort).toBeUndefined();
    processes.killAll();
  });

  it('strips identity variables shipped in a harness frame\'s environment', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24, harness: 'claude',
      env: { PLUGIN_SETTING: 'enabled', JANISSARY_HARNESS: 'codex', JANISSARY_MODEL: 'parent-model', JANISSARY_EFFORT: 'max' },
    });
    expect(vi.mocked(spawnPty).mock.calls[0]?.[7]).toEqual({ PLUGIN_SETTING: 'enabled', JANISSARY_HARNESS: 'claude' });
    processes.killAll();
  });
});

// What an attaching janissary asks for. The local side knows what it once started; only this side
// knows what survived, so the table describing itself is the whole answer.
describe('RemoteProcesses session state', () => {
  beforeEach(() => {
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    vi.mocked(spawnShell).mockReset().mockReturnValue(fakeShell() as never);
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
  });

  it('describes nothing before anything has been spawned', () => {
    expect(new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude').states()).toEqual([]);
  });

  it('answers one entry per live process, carrying its program, mode, and harness or agent name', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude',
    });
    processes.spawn({
      type: 'spawn', id: 'r2', program: 'bash', command: 'bash', mode: 'pipe', cols: 80, rows: 24,
      agentName: 'bekir',
    });

    expect(processes.states()).toEqual([
      { id: 'r1', program: 'claude', mode: 'pty', harness: 'claude' },
      { id: 'r2', program: 'bash', mode: 'pipe', agentName: 'bekir' },
    ]);
  });

  it('carries a spawn frame\'s launch model and effort in its state, and neither when it names neither', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', model: 'claude-opus-5-5', effort: 'high',
    });
    processes.spawn({
      type: 'spawn', id: 'r2', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude',
    });

    expect(processes.states()).toEqual([
      { id: 'r1', program: 'claude', mode: 'pty', harness: 'claude', model: 'claude-opus-5-5', effort: 'high' },
      { id: 'r2', program: 'claude', mode: 'pty', harness: 'claude' },
    ]);
  });

  // The entry goes when the process does, so the answer is the live set rather than the launch
  // history — an empty one is what tells the local side to end the session instead of attaching.
  it('answers an empty list once every process has exited', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude',
    });
    const onExit = vi.mocked(spawnPty).mock.calls[0]?.[3] as { onExit: (id: string, code: number) => void };
    onExit.onExit('pty1', 0);

    expect(processes.states()).toEqual([]);
  });

  it('routes input and resize through the owning entry and still emits the resize event', () => {
    const write = vi.fn();
    const resize = vi.fn();
    vi.mocked(spawnPty).mockReturnValue({ id: 'pty1', program: 'claude', write, resize, kill: vi.fn() });
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    const seen: string[] = [];
    const subscription = messageBus.on('pty', 'resize', (event) => { if (event.type === 'resize') seen.push(event.id); });
    try {
      processes.spawn({ type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24 });
      processes.input('r1', 'command');
      processes.resize('r1', 100, 40);

      expect(write).toHaveBeenCalledWith('command');
      expect(resize).toHaveBeenCalledWith(100, 40);
      expect(seen).toEqual(['r1']);
    } finally { subscription.unsubscribe(); }
  });
});

// A delegated prompt is a paste burst plus a separately delayed Enter; typing that arrives between
// them must not be spliced into the prompt, exactly as the local PTY manager already guarantees.
describe('RemoteProcesses serialized writes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function spawnProcess(write: (data: string) => void): RemoteProcesses {
    vi.mocked(spawnPty).mockReturnValue({ id: 'pty1', program: 'claude', write, resize: vi.fn(), kill: vi.fn() });
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn({ type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24 });
    return processes;
  }

  it('holds typing during a delegated write and replays it after the submit', () => {
    const write = vi.fn();
    const processes = spawnProcess(write);

    typeIntoHarness(remotePty(processes), 'r1', 'claude', 'prompt');
    processes.humanInput('r1', 'typed');
    expect(write.mock.calls).toEqual([['\u{1B}[200~prompt\u{1B}[201~']]);

    vi.advanceTimersByTime(ENTER_DELAY_MS);

    expect(write.mock.calls).toEqual([['\u{1B}[200~prompt\u{1B}[201~'], ['\r'], ['typed']]);
  });

  it('raises human-input for held typing and does not raise again on replay or for the automated write', () => {
    const write = vi.fn();
    const processes = spawnProcess(write);
    const seen: Array<{ type: 'human-input'; id: string; data: string }> = [];
    const subscription = messageBus.on('pty', 'human-input', (event) => {
      if (event.type === 'human-input') seen.push(event);
    });

    try {
      typeIntoHarness(remotePty(processes), 'r1', 'claude', 'prompt');
      expect(seen).toEqual([]);

      processes.humanInput('r1', 'typed');

      expect(seen).toEqual([{ type: 'human-input', id: 'r1', data: 'typed' }]);
      expect(write.mock.calls).toEqual([['\u{1B}[200~prompt\u{1B}[201~']]);

      vi.advanceTimersByTime(ENTER_DELAY_MS);

      expect(write.mock.calls).toEqual([['\u{1B}[200~prompt\u{1B}[201~'], ['\r'], ['typed']]);
      expect(seen).toEqual([{ type: 'human-input', id: 'r1', data: 'typed' }]);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('raises human-input exactly once for unheld typing through the far-side human entry', () => {
    const write = vi.fn();
    const processes = spawnProcess(write);
    const seen: Array<{ type: 'human-input'; id: string; data: string }> = [];
    const subscription = messageBus.on('pty', 'human-input', (event) => {
      if (event.type === 'human-input') seen.push(event);
    });

    try {
      processes.humanInput('r1', 'typed');

      expect(write.mock.calls).toEqual([['typed']]);
      expect(seen).toEqual([{ type: 'human-input', id: 'r1', data: 'typed' }]);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('drops held typing when the process finishes before the submit', () => {
    const write = vi.fn();
    const processes = spawnProcess(write);
    const onExit = vi.mocked(spawnPty).mock.calls[0]?.[3] as { onExit: (id: string, code: number) => void };

    typeIntoHarness(remotePty(processes), 'r1', 'claude', 'prompt');
    processes.humanInput('r1', 'typed');
    onExit.onExit('pty1', 0);

    vi.advanceTimersByTime(ENTER_DELAY_MS);

    expect(write.mock.calls).toEqual([['\u{1B}[200~prompt\u{1B}[201~']]);
  });
});

// A missing or unexecutable `$SHELL` is reported by the child's `'error'` event rather than a throw,
// and an unheard `'error'` would take the whole server down with it.
describe('RemoteProcesses when a persistent shell cannot start', () => {
  function emittingShell() {
    const listeners = new Map<string, Array<(value: unknown) => void>>();
    return {
      stdin: { writable: true, write: vi.fn() },
      stdout: { on: vi.fn() },
      stderr: { on: vi.fn() },
      kill: vi.fn(),
      on: (event: string, listener: (value: unknown) => void) => {
        listeners.set(event, [...(listeners.get(event) ?? []), listener]);
      },
      emit: (event: string, value: unknown) => {
        const registered = listeners.get(event) ?? [];
        for (const listener of registered) listener(value);
      },
    };
  }

  function spawnFailingShell() {
    const shell = emittingShell();
    vi.mocked(spawnShell).mockReset().mockReturnValue(shell as never);
    const send = vi.fn();
    const processes = new RemoteProcesses(send, '/remote/workspace', 'agent');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pipe', cols: 80, rows: 24,
    });
    return { shell, send, processes };
  }

  it('ends the process with exit code 1 and drops it from the table', () => {
    const { shell, send, processes } = spawnFailingShell();

    shell.emit('error', new Error('spawn /bin/nope ENOENT'));

    expect(send).toHaveBeenCalledWith({ type: 'exit', id: 'r1', exitCode: 1 });
    expect(processes.states()).toEqual([]);
  });

  it('sends only one exit when the child also reports an exit after the error', () => {
    const { shell, send } = spawnFailingShell();

    shell.emit('error', new Error('spawn /bin/nope EACCES'));
    shell.emit('exit', -2);

    expect(send.mock.calls.filter(([frame]) => (frame as ServerFrame).type === 'exit')).toEqual([
      [{ type: 'exit', id: 'r1', exitCode: 1 }],
    ]);
  });
});

// The gate-detection/auto-approve/busy-status pipeline this plan moves onto the far side (decision 14
// of the auto-accept-while-detached plan). `HarnessScreenReader` is real here (not mocked), so these
// drive it through fake timers exactly the way `pty-session.test.ts` already does for the client side.
const GATE_TEXT = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';
const BUSY_TEXT = ' ✻ Deliberating…\n\n esc to interrupt';
const LIMIT_TEXT = '■ You’ve hit your usage limit. Upgrade to Pro, or try again at 1:20 PM.';
const READY_TEXT = ' Some earlier output\n\n ❯\n\n ? for shortcuts';

// Xterm's cursor position carries over between writes with no clear in between, so two identical
// gate captures back to back would render at different screen positions and read as two different
// gates rather than the same one redrawn — a full clear-and-home before each redraw is what makes a
// second identical draw produce identical captured text, the way a harness's own repeated
// full-screen redraw of an unchanged gate would.
const CLEAR = '\u{1B}[2J\u{1B}[H';
const CAPTURE_MS = 1000;

function outstandingChanged(callerIncarnation: string, childIncarnation?: string, delivered?: true): void {
  messageBus.emit('delegation', {
    type: 'outstanding-changed', callerIncarnation,
    ...(childIncarnation !== undefined && { childIncarnation }),
    ...(delivered === true && { delivered }),
  });
}

function idleFrame(id: string, unread: boolean, unreadIfClear?: true): ServerFrame {
  return { type: 'busy-transition', id, busy: false, unread, ...(unreadIfClear && { unreadIfClear }) };
}

describe('RemoteProcesses harness detection', () => {
  const claudeKeepAlive = `\u{1B}[200~${KEEP_ALIVE_PROMPT}\u{1B}[201~`;
  let write: ReturnType<typeof vi.fn>;
  let send: ReturnType<typeof vi.fn>;
  let onExitHandlers: Array<(id: string, code: number) => void>;
  let delegatedTables: RemoteProcesses[];

  beforeEach(() => {
    write = vi.fn();
    vi.mocked(spawnPty).mockReset().mockReturnValue({ id: 'pty1', program: 'claude', write, resize: vi.fn(), kill: vi.fn() });
    vi.mocked(spawnShell).mockReset().mockReturnValue(fakeShell() as never);
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
    send = vi.fn();
    onExitHandlers = [];
    delegatedTables = [];
    vi.useFakeTimers();
  });

  // Disposes every detection pipeline spawned this test (via a real exit, exactly as a live process
  // ending would) so an undisposed `HarnessScreenReader` from one test never keeps listening on the
  // shared `messageBus` and picking up the next test's bytes for the same spawn id.
  afterEach(() => {
    for (const processes of delegatedTables) processes.killAll();
    for (const onExit of onExitHandlers) onExit('pty1', 0);
    vi.useRealTimers();
  });

  function spawnHarness(
    name: string, autoApprove: boolean, autoResume = false,
    processes = new RemoteProcesses(send, '/remote/workspace', name), id = 'r1',
    keepAlive?: KeepAliveSetting,
  ) {
    processes.spawn({
      type: 'spawn', id, program: name, command: name, mode: 'pty', cols: 80, rows: 24,
      harness: name, autoApprove, autoResume,
      ...(keepAlive !== undefined && { keepAlive }),
    });
    const handlers = vi.mocked(spawnPty).mock.calls.at(-1)?.[3] as {
      onData: (id: string, data: string) => void; onExit: (id: string, code: number) => void;
    };
    onExitHandlers.push(handlers.onExit);
    return {
      processes, handlers,
      resumeDelivered: (id: string) => processes.resumeDelivered(id),
    };
  }

  function spawnClaude(autoApprove: boolean, autoResume = false) {
    return withFeed(spawnHarness('claude', autoApprove, autoResume));
  }

  function spawnCodex(autoResume: boolean) {
    return withFeed(spawnHarness('codex', false, autoResume));
  }

  // `\r\n`: a bare `\n` moves the cursor down without returning it to column 0, which a real PTY
  // never sends on its own — feeding it unconverted would render every line but the first padded
  // out to whatever column the previous line ended at.
  function withFeed(spawned: ReturnType<typeof spawnHarness>) {
    const { handlers, processes, resumeDelivered } = spawned;
    return {
      processes, handlers, resumeDelivered,
      feed: async (text: string) => {
        handlers.onData('pty1', CLEAR + text.replaceAll('\n', '\r\n'));
        await vi.advanceTimersByTimeAsync(1500);
      },
    };
  }

  // A counted submission and one real busy-to-ready turn: the countdown is armed and the
  // frame/write recorders are cleared so each case starts from the due time it drives itself.
  async function withActiveKeepAlive(
    keepAliveSetting?: KeepAliveSetting,
    variant?: { harnessName: string; autoResume: boolean; busyText: string; readyText: string },
  ) {
    const keepAlive = keepAliveSetting ?? { minutes: 1 };
    const spawned = withFeed(spawnHarness(
      variant?.harnessName ?? 'claude', false, variant?.autoResume ?? false, undefined, 'r1', keepAlive,
    ));
    spawned.processes.humanInput('r1', 'x\r');
    await spawned.feed(variant?.busyText ?? BUSY_TEXT);
    await spawned.feed(variant?.readyText ?? READY_TEXT);
    await spawned.feed(variant?.readyText ?? READY_TEXT);
    // The ready commit lands on the settled re-read, which the last feed's advance stops short of.
    for (let attempt = 0; attempt < 20 && spawned.processes.detectionFor('r1')?.keepAliveState() !== 'active'; attempt++) {
      await vi.advanceTimersByTimeAsync(500);
    }
    write.mockClear();
    send.mockClear();
    return spawned;
  }

  function attachOutstandingReader(processes: RemoteProcesses) {
    const outstanding = new Set(['r1', 'child']);
    const delegation: ProcessDelegation = {
      isOutstanding: (id) => outstanding.has(id),
      harness: vi.fn(), callerQuestion: vi.fn(), readRun: vi.fn(), readCatalog: vi.fn(),
      incarnationOf: (id) => id, questions: processes.questions,
      processFinished: vi.fn(), processClosed: vi.fn(), linkChanged: vi.fn(), dispose: vi.fn(),
    };
    processes.attachDelegation(delegation);
    delegatedTables.push(processes);
    return outstanding;
  }

  it('reads late-attached delegation and reports a stuck permission gate immediately', async () => {
    const { processes, feed } = spawnClaude(false);
    attachOutstandingReader(processes);
    await feed(READY_TEXT);
    await vi.advanceTimersByTimeAsync(CAPTURE_MS);
    expect(send).toHaveBeenCalledWith(idleFrame('r1', false));
    send.mockClear();

    await feed(GATE_TEXT);

    expect(send).toHaveBeenCalledWith(idleFrame('r1', true));
    send.mockClear();
    outstandingChanged('r1', undefined, true);
    await feed(GATE_TEXT);
    expect(send).not.toHaveBeenCalledWith(idleFrame('r1', true));
  });

  it('waits for synchronous continuation registration and only badges a child without one', async () => {
    const caller = spawnClaude(false);
    const outstanding = attachOutstandingReader(caller.processes);
    const child = withFeed(spawnHarness('claude', false, false, caller.processes, 'child'));
    await caller.feed(READY_TEXT);
    await child.feed(READY_TEXT);
    await vi.advanceTimersByTimeAsync(CAPTURE_MS);
    expect(send).toHaveBeenCalledWith(idleFrame('r1', false));
    expect(send).toHaveBeenCalledWith(idleFrame('child', false));
    send.mockClear();

    outstanding.delete('child');
    outstandingChanged('r1', 'child');
    outstanding.add('child');
    await Promise.resolve();
    expect(send).not.toHaveBeenCalledWith(idleFrame('child', true));

    outstanding.delete('child');
    outstandingChanged('r1', 'child', true);
    await Promise.resolve();
    expect(send).toHaveBeenCalledWith(idleFrame('child', true));
    expect(send).not.toHaveBeenCalledWith(idleFrame('r1', true));
  });

  type Spawned = ReturnType<typeof spawnClaude>;
  it.each([
    ['unknown', 'unknown', () => {}],
    ['removed', 'r1', ({ handlers }: Spawned) => { handlers.onExit('pty1', 0); }],
    ['replaced', 'r1', ({ processes, handlers }: Spawned) => {
      handlers.onExit('pty1', 0);
      return vi.spyOn(spawnHarness('claude', false, false, processes).processes.detectionFor('r1')!, 'recheck');
    }],
    ['disposed', 'r1', ({ processes }: Spawned) => { processes.killAll(); }],
  ] as const)('ignores a wake-up for a %s detection', async (_state, changedId, change) => {
    const spawned = spawnClaude(false);
    const { processes, feed } = spawned;
    const outstanding = attachOutstandingReader(processes);
    await feed(READY_TEXT);
    await vi.advanceTimersByTimeAsync(CAPTURE_MS);
    send.mockClear();
    const original = processes.detectionFor('r1');
    assert(original !== undefined, 'expected the caller detection');
    const recheck = vi.spyOn(original, 'recheck');
    outstanding.delete('r1');
    outstandingChanged(changedId);
    const replacement = change(spawned);
    await Promise.resolve();

    expect(recheck).not.toHaveBeenCalled();
    expect(replacement?.mock.calls ?? []).toEqual([]);
    expect(send).not.toHaveBeenCalledWith(idleFrame('r1', true));
  });

  it('uses the attach snapshot as the next idle report baseline', async () => {
    const { processes, feed } = spawnClaude(false);
    await feed(READY_TEXT);
    await vi.advanceTimersByTimeAsync(CAPTURE_MS);
    expect(send).toHaveBeenCalledWith(idleFrame('r1', true));
    const outstanding = attachOutstandingReader(processes);
    expect(processes.busyStates()).toEqual([{ id: 'r1', busy: false, unread: false }]);
    send.mockClear();

    await feed(READY_TEXT);
    expect(send).not.toHaveBeenCalledWith(idleFrame('r1', true));
    outstanding.delete('r1');
    outstandingChanged('r1');
    await Promise.resolve();
    expect(send).toHaveBeenCalledWith(idleFrame('r1', true));
  });

  // A reattaching near side reads the busy states, and the next report has to allow for that read.
  const reattachments = [
    [false, []],
    [true, [[{ id: 'r1', busy: false, unread: false }]]],
  ] as const;

  it.each(reattachments)('reports one fresh idle decision after delivery (snapshot during debounce: %s)', async (reattach, snapshots) => {
    const { processes, feed } = spawnClaude(false);
    await feed(READY_TEXT);
    await vi.advanceTimersByTimeAsync(CAPTURE_MS);
    expect(send).toHaveBeenCalledWith(idleFrame('r1', true));
    const outstanding = attachOutstandingReader(processes);
    send.mockClear();

    outstanding.delete('r1');
    outstandingChanged('r1', undefined, true);
    await feed(READY_TEXT);
    const status = expect.objectContaining({ type: 'busy-transition' });
    expect(send).not.toHaveBeenCalledWith(status);
    expect(reattach ? [processes.busyStates()] : []).toEqual(snapshots);
    await vi.advanceTimersByTimeAsync(CAPTURE_MS);

    expect(send).toHaveBeenCalledWith(idleFrame('r1', reattach, true));
    send.mockClear();
    await feed(READY_TEXT);
    expect(send).not.toHaveBeenCalledWith(status);
  });

  it.each(reattachments)('reports a distinct post-delivery permission prompt after quiet redraws (snapshot: %s)', async (reattach, snapshots) => {
    const { processes, feed } = spawnClaude(false);
    const prompt = (file: string) => `Bash command\n\n  cat ${file}\n\n${GATE_TEXT}\n\nEsc to cancel`;
    await feed(prompt('first.txt'));
    expect(send).toHaveBeenCalledWith(idleFrame('r1', true));
    attachOutstandingReader(processes);
    send.mockClear();

    outstandingChanged('r1', undefined, true);
    await Promise.resolve();
    expect(reattach ? [processes.busyStates()] : []).toEqual(snapshots);
    const status = expect.objectContaining({ type: 'busy-transition' });
    await feed(prompt('first.txt') + '\n  9 tasks (8 done)');
    expect(send).not.toHaveBeenCalledWith(status);
    await feed(prompt('second.txt'));
    expect(send).toHaveBeenCalledWith(idleFrame('r1', reattach, true));
    send.mockClear();
    await feed(prompt('second.txt') + '\n  9 tasks (8 done)');
    expect(send).not.toHaveBeenCalledWith(status);
  });

  // A subscription limit is reported rather than acted on: the resume belongs to the client's
  // scheduler and clock, so the far side sends the reset it parsed and stops there.
  it('reports a recognized usage limit as a resume-event, with its screen capture', async () => {
    const { feed } = spawnCodex(true);
    await feed(LIMIT_TEXT);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'resume-event', id: 'r1', reset: { kind: 'at', time: { hour: 13, minute: 20 } }, capture: LIMIT_TEXT,
    }));
  });

  it('reports no limit for a spawn with autoResume off', async () => {
    const { feed } = spawnCodex(false);
    await feed(LIMIT_TEXT);
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'resume-event' }));
  });

  it('stops reporting the same limit once the client acknowledges it', async () => {
    const { feed, resumeDelivered } = spawnCodex(true);
    await feed(LIMIT_TEXT);
    resumeDelivered('r1');
    send.mockClear();
    await feed(LIMIT_TEXT.replace('1:20 PM', '1:40 PM'));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'resume-event', reset: { kind: 'at', time: { hour: 13, minute: 40 } },
    }));
  });

  // The local resumer cancels its own entry when the limit clears early; the far side cannot reach
  // the client's schedule, so it says so with a frame instead.
  it('sends resume-cancel when a reported limit clears before its reset', async () => {
    const { feed } = spawnCodex(true);
    await feed(LIMIT_TEXT);
    send.mockClear();
    await feed(' Working on the task again');
    expect(send).toHaveBeenCalledWith({ type: 'resume-cancel', id: 'r1' });
  });

  it('sends no resume-cancel for a cleared screen with no limit pending', async () => {
    const { feed, resumeDelivered } = spawnCodex(true);
    await feed(LIMIT_TEXT);
    resumeDelivered('r1');
    send.mockClear();
    await feed(' Working on the task again');
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'resume-cancel' }));
  });

  it('detects a permission gate and injects the approval keystroke', async () => {
    const { feed } = spawnClaude(true);
    await feed(GATE_TEXT);
    expect(write).toHaveBeenCalledWith('\r');
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'gate-event', id: 'r1', message: 'Auto-approved a permission prompt', capture: GATE_TEXT,
    }));
  });

  // The same loop guard `HarnessAutoApprover` already has locally: a gate that stays unchanged through
  // three approvals is reported once as standing down rather than re-sending the keystroke forever.
  it('stands down on a gate that does not clear, without re-sending the keystroke, carrying its capture', async () => {
    const { feed } = spawnClaude(true);
    await feed(GATE_TEXT);
    await feed(GATE_TEXT);
    await feed(GATE_TEXT);
    expect(write).toHaveBeenCalledTimes(3);
    write.mockClear();
    send.mockClear();
    await feed(GATE_TEXT);
    expect(write).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'gate-event', id: 'r1', message: 'Auto-approve could not clear the permission prompt; standing down',
      capture: GATE_TEXT,
    }));
  });

  it('does not stand down when the screen goes quiet after an approved gate (the settle re-read skips the approver)', async () => {
    const { feed } = spawnClaude(true);
    await feed(GATE_TEXT);
    await vi.advanceTimersByTimeAsync(5000);
    expect(write).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({
      message: 'Auto-approve could not clear the permission prompt; standing down',
    }));
  });

  it('commits ready through the settle re-read when the harness goes quiet at its prompt', async () => {
    const { feed } = spawnClaude(false);
    await feed(BUSY_TEXT);
    send.mockClear();
    await feed(READY_TEXT);
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'busy-transition' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
  });

  it('injects nothing when auto-approve is off, but still reports busy/ready', async () => {
    const { feed } = spawnClaude(false);
    await feed(GATE_TEXT);
    expect(write).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'gate-event' }));
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
  });

  it('emits a live busy-transition frame while attached, sourced from the shared BusyTracker', async () => {
    const { feed } = spawnClaude(true);
    await feed(BUSY_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: true, unread: false });
    send.mockClear();
    await feed(READY_TEXT);
    await feed(READY_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
  });

  it('sends no busy-transition frame for a harness with no BUSY_TABLE entry, and reports it coarsely busy', async () => {
    const processes = new RemoteProcesses(send, '/remote/workspace', 'claude');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'mystery', command: 'mystery', mode: 'pty', cols: 80, rows: 24,
      harness: 'mystery', autoApprove: false,
    });
    const handlers = vi.mocked(spawnPty).mock.calls.at(-1)?.[3] as {
      onData: (id: string, data: string) => void; onExit: (id: string, code: number) => void;
    };
    onExitHandlers.push(handlers.onExit);
    handlers.onData('pty1', CLEAR + READY_TEXT.replaceAll('\n', '\r\n'));
    await vi.advanceTimersByTimeAsync(1500);
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'busy-transition' }));
    expect(processes.busyStates()).toEqual([{ id: 'r1', busy: true, unread: false }]);
  });

  it('feeds messageBus.emit(\'pty\', …) with the client-supplied spawn id, not spawnPty\'s own internal id', async () => {
    const seen: string[] = [];
    const subscription = messageBus.on('pty', 'data', (event) => { if (event.type === 'data') seen.push(event.id); });
    try {
      const { feed } = spawnClaude(false);
      await feed(BUSY_TEXT);
      expect(seen).toEqual(['r1']);
    } finally { subscription.unsubscribe(); }
  });

  it('exposes the latest capture for capture-request, and clears it once the process exits', async () => {
    const { processes, feed, handlers } = spawnClaude(false);
    await feed(READY_TEXT);
    expect(processes.latestCapture('r1')?.text.trim()).toBe(READY_TEXT.trim());
    handlers.onExit('pty1', 0);
    expect(processes.latestCapture('r1')).toBeUndefined();
  });

  it('reports every harness process\'s current busy state via busyStates()', async () => {
    const { processes, feed } = spawnClaude(false);
    await feed(BUSY_TEXT);
    expect(processes.busyStates()).toEqual([{ id: 'r1', busy: true, unread: false }]);
  });

  it('carries the keepUnread marker from a detection snapshot through busyStates()', async () => {
    const { processes, feed } = spawnClaude(false);
    await feed(BUSY_TEXT);
    const detection = processes.detectionFor('r1');
    assert(detection !== undefined, 'expected a detection for the spawned harness');
    const snapshot = vi.spyOn(detection, 'snapshot').mockReturnValue({ busy: true, unread: false, keepUnread: true });
    try {
      expect(processes.busyStates()).toEqual([{ id: 'r1', busy: true, unread: false, keepUnread: true }]);
    } finally {
      snapshot.mockRestore();
    }
  });

  it('disposes detection when killAll runs before a process exit callback', async () => {
    const { processes, handlers } = spawnClaude(false);
    processes.killAll();
    send.mockClear();
    handlers.onData('pty1', CLEAR + READY_TEXT.replaceAll('\n', '\r\n'));
    await vi.advanceTimersByTimeAsync(1500);

    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'busy-transition' }));
  });

  it('sends the initial waiting keep-alive-state frame at spawn with a setting and none without one', () => {
    withFeed(spawnHarness('claude', false, false, undefined, 'r1', { minutes: 1 }));
    expect(send).toHaveBeenCalledWith({ type: 'keep-alive-state', id: 'r1', state: 'waiting' });

    send.mockClear();
    spawnClaude(false);
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'keep-alive-state' }));
  });

  it('writes no keep-alive prompt before the first real turn ends', async () => {
    const { processes } = withFeed(spawnHarness('claude', false, false, undefined, 'r1', { minutes: 1 }));
    await vi.advanceTimersByTimeAsync(125_000);

    expect(write).not.toHaveBeenCalledWith(claudeKeepAlive);
    expect(processes.detectionFor('r1')?.keepAliveState()).toBe('waiting');
  });

  it('sends its own keep-alive prompt at the interval after a real turn ends, with no client attached', async () => {
    const { processes } = await withActiveKeepAlive();
    expect(processes.detectionFor('r1')?.keepAliveState()).toBe('active');

    await vi.advanceTimersByTimeAsync(62_000);
    expect(write).toHaveBeenCalledWith(claudeKeepAlive);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(write).toHaveBeenCalledWith('\r');
  });

  it('marks the keep-alive turn quiet and badges the next real turn', async () => {
    const { processes, feed } = await withActiveKeepAlive();
    await vi.advanceTimersByTimeAsync(62_000);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    send.mockClear();

    await feed(BUSY_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: true });
    await feed(READY_TEXT);
    await feed(READY_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: false });
    expect(send).not.toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
    send.mockClear();

    processes.humanInput('r1', 'again\r');
    await feed(BUSY_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: true, unread: false });
    await feed(READY_TEXT);
    await feed(READY_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
  });

  it('still alerts a permission gate reached during a keep-alive turn', async () => {
    const { feed } = await withActiveKeepAlive();
    await vi.advanceTimersByTimeAsync(62_000);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    await feed(BUSY_TEXT);
    send.mockClear();

    await feed(GATE_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
  });

  it('does not consume a pending ping\'s classification on a gate capture arriving before its busy stretch', async () => {
    const { feed } = await withActiveKeepAlive();
    await vi.advanceTimersByTimeAsync(62_000);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    send.mockClear();

    // The gate capture classifies busy, so only the gate half of the pre-observe condition holds the
    // feed back: the pending classification survives for the busy stretch, whose first capture then
    // carries the marker instead of a plain busy decision. (No gate frame is asserted here: the
    // tracker already reported this same not-busy unread decision for the real turn that armed the
    // countdown, so the gate decision is a suppressed repeat either way.)
    await feed(GATE_TEXT);

    await feed(BUSY_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: true });
    await feed(READY_TEXT);
    await feed(READY_TEXT);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: false });
    expect(send).not.toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
  });

  it('does not consume a pending ping\'s classification on a parked capture arriving before its busy stretch', async () => {
    // Codex classification rides the OSC title the reader retains: the spinner title classifies busy,
    // the idle title ready. The parked capture carries both signals at once — the spinner title over
    // the limit text the codex resumer recognizes in that same capture — so only the parked half of
    // the pre-observe condition holds the feed back.
    const busyTitle = '\u{1B}]0;⠹ scratchpad\u{7}';
    const idleTitle = '\u{1B}]0;scratchpad\u{7}';
    const { feed } = await withActiveKeepAlive(undefined, {
      harnessName: 'codex', autoResume: true,
      busyText: `${busyTitle}Working`, readyText: `${idleTitle}${READY_TEXT}`,
    });
    await vi.advanceTimersByTimeAsync(62_000);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    send.mockClear();

    await feed(`${busyTitle}${LIMIT_TEXT}`);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: false });
    send.mockClear();

    await feed(`${busyTitle}${BUSY_TEXT}`);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: true });
    await feed(`${idleTitle}${READY_TEXT}`);
    await feed(`${idleTitle}${READY_TEXT}`);
    expect(send).toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: false });
    expect(send).not.toHaveBeenCalledWith({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
  });

  it('holds a due prompt for an unsent far-side draft and drops it to paused after its window', async () => {
    const { processes } = await withActiveKeepAlive();
    processes.humanInput('r1', 'draft');
    write.mockClear();
    send.mockClear();

    await vi.advanceTimersByTimeAsync(62_000);
    expect(write).not.toHaveBeenCalledWith(claudeKeepAlive);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(send).toHaveBeenCalledWith({ type: 'keep-alive-state', id: 'r1', state: 'paused' });
    expect(write).not.toHaveBeenCalledWith(claudeKeepAlive);
  });

  it('reactivates a paused far-side countdown after a submitted turn seen only in ready captures', async () => {
    const { processes, feed } = await withActiveKeepAlive();
    processes.humanInput('r1', 'draft');
    await vi.advanceTimersByTimeAsync(62_000);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(processes.detectionFor('r1')?.keepAliveState()).toBe('paused');
    send.mockClear();

    // Submitting the held draft ends a real turn before any busy-classified capture:
    // only ready captures follow, and the far side reports active again.
    processes.humanInput('r1', '\r');
    await feed(READY_TEXT);
    await feed(READY_TEXT);
    for (let attempt = 0; attempt < 20 && processes.detectionFor('r1')?.keepAliveState() !== 'active'; attempt++) {
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(processes.detectionFor('r1')?.keepAliveState()).toBe('active');
    expect(send).toHaveBeenCalledWith({ type: 'keep-alive-state', id: 'r1', state: 'active' });
  });

  it('holds a due prompt while a far-side question is pending and sends it after the question releases', async () => {
    const { processes } = await withActiveKeepAlive();
    processes.questions.mark('r1');

    await vi.advanceTimersByTimeAsync(62_000);
    expect(write).not.toHaveBeenCalledWith(claudeKeepAlive);
    processes.questions.release('r1');
    await vi.advanceTimersByTimeAsync(2000);
    expect(write).toHaveBeenCalledWith(claudeKeepAlive);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(write).toHaveBeenCalledWith('\r');
  });

  it('ends keep-alive at its limit counted from the far-side start and sends no further prompt', async () => {
    await withActiveKeepAlive({ minutes: 1, limitMinutes: 2 });
    await vi.advanceTimersByTimeAsync(62_000);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(write.mock.calls.filter(([data]) => data === claudeKeepAlive)).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledWith({ type: 'keep-alive-state', id: 'r1', state: 'ended' });
    send.mockClear();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(write.mock.calls.filter(([data]) => data === claudeKeepAlive)).toHaveLength(1);
    expect(send).not.toHaveBeenCalledWith({ type: 'keep-alive-state', id: 'r1', state: 'ended' });
  });

  it('writes nothing and sends no state frame after the process exits', async () => {
    const { handlers } = await withActiveKeepAlive();
    handlers.onExit('pty1', 0);
    write.mockClear();
    send.mockClear();

    await vi.advanceTimersByTimeAsync(180_000);
    expect(write).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'keep-alive-state' }));
  });

  it('never sends for a harness outside BUSY_TABLE, holding waiting until its limit tick ends it', async () => {
    const spawned = withFeed(spawnHarness('mystery', false, false, undefined, 'r1', { minutes: 1, limitMinutes: 3 }));
    spawned.processes.humanInput('r1', 'x\r');
    await spawned.feed(BUSY_TEXT);
    await spawned.feed(READY_TEXT);
    await spawned.feed(READY_TEXT);
    write.mockClear();

    await vi.advanceTimersByTimeAsync(120_000);
    expect(write).not.toHaveBeenCalledWith(claudeKeepAlive);
    expect(spawned.processes.detectionFor('r1')?.keepAliveState()).toBe('waiting');
    expect(spawned.processes.busyStates()).toEqual([{ id: 'r1', busy: true, unread: false, keepAliveState: 'waiting' }]);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledWith({ type: 'keep-alive-state', id: 'r1', state: 'ended' });
    expect(write).not.toHaveBeenCalledWith(claudeKeepAlive);
  });

  it('includes keepAliveState in busyStates() only for a process with a setting', () => {
    const { processes } = withFeed(spawnHarness('claude', false, false, undefined, 'r1', { minutes: 1 }));
    expect(processes.busyStates()).toEqual([{ id: 'r1', busy: true, unread: false, keepAliveState: 'waiting' }]);
    expect(Object.hasOwn(processes.busyStates()[0]!, 'keepAliveState')).toBe(true);

    const plain = spawnClaude(false);
    expect(plain.processes.busyStates()).toEqual([{ id: 'r1', busy: true, unread: false }]);
    expect(Object.hasOwn(plain.processes.busyStates()[0]!, 'keepAliveState')).toBe(false);
    expect(plain.processes.detectionFor('r1')?.keepAliveState()).toBeUndefined();
  });
});

describe('RemoteProcesses memory decision', () => {
  const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';

  function harnessFrame(flags: { mcp?: boolean; memory?: boolean }): Parameters<RemoteProcesses['spawn']>[0] {
    return {
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude',
      cols: 80, rows: 24, ...flags,
    };
  }

  beforeEach(() => {
    farSide.launch.mockReset().mockImplementation(async (_id: string, memory: boolean) => (
      memory ? { url: 'http://127.0.0.1:1/mcp', token: 't', memory: STORE } : { url: 'http://127.0.0.1:1/mcp', token: 't' }
    ));
    farSide.created.mockClear();
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
  });

  it('asks the endpoint for a store id and hands it to the harness environment when mcp and memory are both set', async () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    await processes.spawn(harnessFrame({ mcp: true, memory: true }));

    expect(farSide.launch).toHaveBeenCalledWith('r1', true, undefined, undefined);
    expect(vi.mocked(harnessSpawnEnv).mock.calls[0]?.[0].mcp).toMatchObject({ memory: STORE });
  });

  it('retains the far-minted store id and publishes readiness for the owning process', async () => {
    const send = vi.fn();
    const processes = new RemoteProcesses(send, '/remote/workspace', 'claude');
    await processes.spawn(harnessFrame({ mcp: true, memory: true }));

    expect(processes.storeFor('r1')).toBe(STORE);
    expect(send).toHaveBeenCalledWith({ type: 'store-ready', id: 'r1', store: STORE });
  });

  it('reports the far-minted store id in its process state', async () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    await processes.spawn(harnessFrame({ mcp: true, memory: true }));

    expect(processes.states().find((state) => state.id === 'r1')).toMatchObject({ memory: true, store: STORE });
  });

  it('publishes readiness again after a far-side memory action closes its store', async () => {
    const send = vi.fn();
    const processes = new RemoteProcesses(send, '/remote/workspace', 'claude');
    await processes.spawn(harnessFrame({ mcp: true, memory: true }));
    send.mockClear();

    messageBus.emit('memory', { type: 'store-ready', memory: STORE });

    expect(send).toHaveBeenCalledWith({ type: 'store-ready', id: 'r1', store: STORE });
    processes.killAll();
  });

  it('retains no store id for a memory-less harness', async () => {
    const send = vi.fn();
    const processes = new RemoteProcesses(send, '/remote/workspace', 'claude');
    await processes.spawn(harnessFrame({ mcp: true }));

    expect(processes.storeFor('r1')).toBeUndefined();
    expect(send).not.toHaveBeenCalledWith({ type: 'store-ready', id: 'r1', store: expect.any(String) });
  });

  it('asks for no store id when the frame has mcp but no memory', async () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    await processes.spawn(harnessFrame({ mcp: true }));

    expect(farSide.launch).toHaveBeenCalledWith('r1', false, undefined, undefined);
    expect(Object.hasOwn(vi.mocked(harnessSpawnEnv).mock.calls[0]?.[0].mcp ?? {}, 'memory')).toBe(false);
  });

  it('creates no endpoint and mints no id for a frame with memory but no mcp', async () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    await processes.spawn(harnessFrame({ memory: true }));

    expect(farSide.created).not.toHaveBeenCalled();
    expect(farSide.launch).not.toHaveBeenCalled();
    expect(vi.mocked(harnessSpawnEnv).mock.calls[0]?.[0].mcp).toBeUndefined();
  });
});

describe('RemoteProcesses offline spawn and endpoint tokens', () => {
  const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';

  function frame(extra: Partial<Parameters<RemoteProcesses['spawn']>[0]> = {}): Parameters<RemoteProcesses['spawn']>[0] {
    return {
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, ...extra,
    };
  }

  beforeEach(() => {
    farSide.launch.mockReset().mockImplementation(async (_id: string, memory: boolean) => (
      memory ? { url: 'http://127.0.0.1:1/mcp', token: 't', memory: STORE } : { url: 'http://127.0.0.1:1/mcp', token: 't' }
    ));
    farSide.created.mockClear();
    farSide.constructedWith.mockClear();
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    vi.mocked(spawnShell).mockReset().mockReturnValue(fakeShell() as never);
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
  });

  it('creates no endpoint, mints no id, and records no MCP for an offline frame asking for both', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn(frame({ offline: true, mcp: true, memory: true }));

    expect(farSide.created).not.toHaveBeenCalled();
    expect(farSide.launch).not.toHaveBeenCalled();
    expect(processes.states()).toEqual([
      { id: 'r1', program: 'claude', mode: 'pty', harness: 'claude', mcp: false, offline: true },
    ]);
    expect(Object.hasOwn(processes.states()[0]!, 'memory')).toBe(false);
    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ offline: true });
    expect(vi.mocked(harnessSpawnEnv).mock.calls[0]?.[0].mcp).toBeUndefined();
  });

  it('mints no store id for an offline frame carrying memory', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    processes.spawn(frame({ offline: true, memory: true }));

    expect(farSide.created).not.toHaveBeenCalled();
    expect(farSide.launch).not.toHaveBeenCalled();
    expect(vi.mocked(harnessSpawnEnv).mock.calls[0]?.[0].mcp).toBeUndefined();
  });

  it('gives no MCP to an offline frame even when an endpoint already exists', async () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    await processes.spawn(frame({ mcp: true }));
    processes.spawn(frame({ id: 'r2', offline: true, mcp: true, memory: true }));

    expect(farSide.created).toHaveBeenCalledTimes(1);
    expect(vi.mocked(harnessSpawnEnv).mock.calls.at(-1)?.[0].mcp).toBeUndefined();
    expect(processes.states().find((state) => state.id === 'r2')).toEqual({
      id: 'r2', program: 'claude', mode: 'pty', harness: 'claude', mcp: false, offline: true,
    });
  });

  it('passes the merged workspace tokens to the far-side endpoint', () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude', CREDENTIALS);
    processes.spawn(frame({ mcp: true }));

    expect(farSide.constructedWith).toHaveBeenCalledWith(expect.any(Function), 'r1', '/remote/workspace', undefined, CREDENTIALS);
  });
});

describe('RemoteProcesses far-side scoped bearer lifecycle', () => {
  function frame(id: string): Parameters<RemoteProcesses['spawn']>[0] {
    return {
      type: 'spawn', id, program: 'claude', command: 'claude', mode: 'pty', harness: 'claude',
      cols: 80, rows: 24, mcp: true,
    };
  }

  beforeEach(() => {
    farSide.instances.length = 0;
    farSide.launch.mockReset().mockImplementation(async (id: string) => (
      { url: 'http://127.0.0.1:1/mcp', token: 't', scope: `scope-${id}` }
    ));
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
  });

  it('revokes only the finished spawn and leaves its sibling registered', async () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    await processes.spawn(frame('r1'));
    await processes.spawn(frame('r2'));
    const handlers = vi.mocked(spawnPty).mock.calls[0]?.[3] as { onExit: (id: string, code: number) => void };

    handlers.onExit('r1', 0);

    expect(farSide.instances[0]?.revoke).toHaveBeenCalledWith('r1');
    expect(farSide.instances[0]?.revokeAll).not.toHaveBeenCalled();
    expect(vi.mocked(harnessSpawnEnv).mock.calls.map(([options]) => options.mcp?.scope)).toEqual(['scope-r1', 'scope-r2']);
  });

  it('revokes the scoped bearer of a spawn killed before its bind settles', async () => {
    type Launch = { url: string; token: string; scope: string };
    const releases = new Map<string, (launch: Launch) => void>();
    farSide.launch.mockReset().mockImplementation((id: string) => new Promise<Launch>((resolve) => releases.set(id, resolve)));
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');

    const cancelled = processes.spawn(frame('r1'));
    const sibling = processes.spawn(frame('r2'));
    processes.kill('r1');
    releases.get('r1')?.({ url: 'http://127.0.0.1:1/mcp', token: 't', scope: 'scope-r1' });
    await expect(cancelled).rejects.toThrow('Spawn r1 was cancelled before it started.');
    releases.get('r2')?.({ url: 'http://127.0.0.1:1/mcp', token: 't', scope: 'scope-r2' });
    await sibling;

    expect(farSide.instances[0]?.revoke).toHaveBeenCalledWith('r1');
    expect(farSide.instances[0]?.revoke).not.toHaveBeenCalledWith('r2');
    expect(vi.mocked(spawnPty)).toHaveBeenCalledOnce();
  });

  it('restores the recorded credential when an adopted spawn id is resent', async () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    await processes.spawn(frame('r1'));

    processes.spawn({ ...frame('r1'), mcpScope: 'recorded-scope' });

    expect(farSide.instances[0]?.restoreScope).toHaveBeenCalledWith('r1', 'recorded-scope');
    expect(farSide.launch).toHaveBeenCalledOnce();
    expect(vi.mocked(spawnPty)).toHaveBeenCalledOnce();
  });

  it('clears every remaining credential when the session is killed', async () => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'claude');
    await processes.spawn(frame('r1'));
    await processes.spawn(frame('r2'));

    processes.killAll();

    expect(farSide.instances[0]?.revokeAll).toHaveBeenCalledOnce();
    expect(farSide.instances[0]?.dispose).toHaveBeenCalledOnce();
  });
});

// The run host on the far side leases each delegated child's workspace from RemoteRunClones and
// stops the child before giving the lease back. The stub workspace below tracks a directory from
// creation until removal, the same documented create/tracks/cancel/remove contract
// run-clones.test.ts stubs.
describe('RemoteProcesses run-host leases', () => {
  const CALLER = { sourceId: 'r1', incarnation: 'r1' };
  const CHILD = { sourceId: 'run-1', incarnation: 'run-1' };
  const signal = (): AbortSignal => new AbortController().signal;
  let root: string;
  type PtyHandlers = { onData: (id: string, data: string) => void; onExit: (id: string, code: number) => void };
  let handlers: PtyHandlers[];
  let tables: RemoteProcesses[];

  function workspaceFixture() {
    const tracked = new Set<string>();
    const removed: string[] = [];
    const deferred = Promise.withResolvers<void>();
    const workspaces = {
      create: vi.fn((label: string) => {
        const dir = workspacePath(label);
        tracked.add(dir);
        return { dir, ready: deferred.promise, cancel: vi.fn() };
      }),
      tracks: vi.fn((dir: string) => tracked.has(dir)),
      remove: vi.fn((dir: string) => { if (tracked.delete(dir)) removed.push(dir); }),
      cancel: vi.fn(),
    } as unknown as WorkspaceManager;
    return { workspaces, tracked, removed, ready: deferred.promise, settle: () => deferred.resolve() };
  }

  function fixture(openCodeApi?: OpenCodeApiRunner) {
    const workspace = workspaceFixture();
    const clones = new RemoteRunClones(workspace.workspaces, {}, 'main');
    const send = vi.fn<(frame: ServerFrame) => void>();
    const processes = new RemoteProcesses(send, '/remote/workspace', 'main');
    let next = 0;
    const delegation = new RemoteDelegation({
      processes, runClones: clones, send, catalog: BUNDLED_MODEL_CATALOG,
      newRunId: () => `run-${++next}`,
      now: () => '2026-12-07T00:00:00.000Z',
      ...(openCodeApi !== undefined && { openCodeApi }),
    });
    processes.attachDelegation(delegation);
    tables.push(processes);
    return { processes, clones, delegation, workspace, send };
  }

  function launch(delegation: RemoteDelegation, events?: boolean, harness = 'claude'): ReturnType<RemoteDelegation['harness']> {
    return delegation.harness(
      'harness', { action: 'launch', launch: { harness, command: 'go', events } }, signal(), CALLER,
    );
  }

  async function spawnCaller(processes: RemoteProcesses): Promise<void> {
    await processes.spawn({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: true,
    });
  }

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'serve-processes-run-'));
    initWorkspaceDir(root, path.join(root, '.claude.json'));
    handlers = [];
    tables = [];
    vi.mocked(spawnPty).mockReset().mockImplementation((...args: unknown[]) => {
      handlers.push(args[3] as PtyHandlers);
      return { id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
    });
    vi.mocked(harnessSpawnEnv).mockReset().mockReturnValue({ env: undefined });
    farSide.launch.mockReset().mockResolvedValue({ url: 'http://127.0.0.1:1/mcp', token: 't', scope: 's' });
  });

  afterEach(() => {
    for (const processes of tables) processes.killAll();
    vi.useRealTimers();
    rmSync(root, { recursive: true, force: true });
  });

  async function running(events: boolean, harness?: string) {
    vi.useFakeTimers();
    const f = fixture();
    await spawnCaller(f.processes);
    const reply = await launch(f.delegation, events, harness);
    expect(reply.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    f.workspace.settle();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.processes.states().map(({ id }) => id)).toEqual(['r1', 'run-1']);
    const callerWrite = vi.mocked(spawnPty).mock.results[0]?.value.write as ReturnType<typeof vi.fn>;
    return { ...f, callerWrite };
  }

  async function feedAt(index: number, text: string, settle = true): Promise<void> {
    const pty = handlers[index];
    if (pty === undefined) throw new Error(`expected PTY ${index}`);
    pty.onData('pty1', CLEAR + text.replaceAll('\n', '\r\n'));
    await vi.advanceTimersByTimeAsync((settle ? 2 : 1) * CAPTURE_MS + 1);
  }

  async function cancel(delegation: RemoteDelegation): Promise<void> {
    const reply = await delegation.harness('harness', { action: 'cancel', runId: 'run-1' }, signal(), CALLER);
    expect(reply.isError).toBe(false);
  }

  it('suppresses both idle captures and wakes the caller on the last events-off settlement', async () => {
    const f = await running(false);
    await feedAt(0, READY_TEXT);
    await feedAt(1, READY_TEXT);
    expect(f.send).toHaveBeenCalledWith(idleFrame('r1', false));
    expect(f.send).toHaveBeenCalledWith(idleFrame('run-1', false));
    expect(f.send).not.toHaveBeenCalledWith(idleFrame('r1', true));
    expect(f.send).not.toHaveBeenCalledWith(idleFrame('run-1', true));

    await cancel(f.delegation);

    expect(f.send).toHaveBeenCalledWith(idleFrame('r1', true));
    expect(f.callerWrite).not.toHaveBeenCalled();
    expect(remoteTerminal(f.processes, 'r1')?.busy).toBe(false);
    outstandingChanged('r1');
    await Promise.resolve();
    expect(f.send.mock.calls.filter(([frame]) => frame.type === 'busy-transition'
      && frame.id === 'r1' && frame.unread)).toHaveLength(1);
  });

  it.each(UNSCHEDULED_LIMITS)('reports a far-host %s child badge at an unscheduled limit and keeps its caller quiet', async (name, limit) => {
    const f = await running(false, name);
    await feedAt(0, READY_TEXT);
    await feedAt(1, `\u{1B}]0;child\u{7}${limit}`);

    const status = await f.delegation.harness('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(status.structuredContent).toMatchObject({ status: 'waiting_for_usage_limit' });
    expect(status.structuredContent).not.toHaveProperty('resumeAt');
    expect(f.processes.detectionFor('run-1')?.parked()).toBe(false);
    expect(f.send).toHaveBeenCalledWith(expect.objectContaining(idleFrame('run-1', true)));
    expect(f.send).toHaveBeenCalledWith(idleFrame('r1', false));
    expect(f.send).not.toHaveBeenCalledWith(expect.objectContaining(idleFrame('r1', true)));
  });

  it('keeps a far-host Codex child and its caller quiet while the host owns the scheduled resume', async () => {
    const f = await running(false, 'codex');
    vi.setSystemTime(new Date('2026-12-07T00:00:00.000Z'));
    const childWrite = vi.mocked(spawnPty).mock.results[1]?.value.write as ReturnType<typeof vi.fn>;
    await feedAt(0, READY_TEXT);
    await feedAt(1, '\u{1B}]0;child\u{7}■ You’ve hit your usage limit. Try again in 2 minutes.');

    const status = await f.delegation.harness('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(status.structuredContent).toMatchObject({ status: 'waiting_for_usage_limit', resumeAt: expect.any(String) });
    expect(f.processes.detectionFor('run-1')?.parked()).toBe(true);
    expect(f.send).not.toHaveBeenCalledWith(expect.objectContaining(idleFrame('run-1', true)));
    expect(f.send).not.toHaveBeenCalledWith(expect.objectContaining(idleFrame('r1', true)));
    expect(f.send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'resume-event', id: 'run-1' }));
    expect(childWrite).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(3 * 60_000 + 2 * CAPTURE_MS + ENTER_DELAY_MS);
    expect(childWrite.mock.calls.filter(([text]) => String(text).includes(RESUME_PROMPT))).toHaveLength(1);
    await feedAt(1, READY_TEXT);
    const resumed = await f.delegation.harness('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(resumed.structuredContent).toMatchObject({ status: 'running' });
  });

  it('keeps the caller quiet through the terminal paste and restarts the ready debounce on Enter', async () => {
    const f = await running(true);
    await feedAt(0, READY_TEXT);
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS + ENTER_DELAY_MS);
    expect(f.callerWrite).toHaveBeenCalledWith(expect.stringContaining('event started'));
    f.callerWrite.mockClear();
    await feedAt(0, READY_TEXT);
    const unread = expect.objectContaining(idleFrame('r1', true));
    f.processes.linkChanged(performance.now());
    await cancel(f.delegation);
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS);
    expect(f.callerWrite).not.toHaveBeenCalled();
    expect(f.send).not.toHaveBeenCalledWith(unread);

    f.processes.linkChanged(undefined);
    await vi.advanceTimersToNextTimerAsync();
    expect(f.callerWrite).toHaveBeenCalledWith(expect.stringContaining('event terminal'));
    expect(f.callerWrite).not.toHaveBeenCalledWith('\r');
    expect(f.send).not.toHaveBeenCalledWith(unread);
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
    expect(f.callerWrite).toHaveBeenLastCalledWith('\r');
    expect(f.send).not.toHaveBeenCalledWith(unread);
    await feedAt(0, READY_TEXT, false);
    expect(f.send).not.toHaveBeenCalledWith(unread);
    await vi.advanceTimersByTimeAsync(CAPTURE_MS);
    expect(f.send).toHaveBeenCalledWith(idleFrame('r1', true, true));
  });

  it.each([
    ['thrown paste', [expect.stringContaining('event terminal')]],
    ['rejected paste', [expect.stringContaining('event terminal')]],
    ['rejected Enter', [expect.stringContaining('event terminal'), '\r']],
  ])('rechecks an idle caller when its last event write fails (%s)', async (failure, writesTried) => {
    const f = await running(true);
    await feedAt(0, READY_TEXT);
    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS + ENTER_DELAY_MS);
    expect(f.callerWrite).toHaveBeenCalledWith(expect.stringContaining('event started'));
    f.callerWrite.mockClear();
    await feedAt(0, READY_TEXT);
    f.callerWrite.mockImplementation((data: string) => {
      if (failure === 'thrown paste') throw new Error('paste failed');
      if ((data === '\r') === (failure === 'rejected Enter')) return false;
    });
    await cancel(f.delegation);
    expect(f.send).not.toHaveBeenCalledWith(idleFrame('r1', true));

    await vi.advanceTimersByTimeAsync(DELIVERY_RETRY_MS + ENTER_DELAY_MS);

    expect(f.callerWrite.mock.calls.map(([data]) => data)).toEqual(writesTried);
    expect(f.send).toHaveBeenCalledWith(idleFrame('r1', true));
  });

  it('suppresses a caller-routed question through submission and badges at the next ready commit', async () => {
    const f = await running(false);
    f.processes.linkChanged(performance.now());
    const controller = new AbortController();
    const pending = f.delegation.callerQuestion('question', {
      tab: 'claude run-1', kind: 'ask', question: 'Which port?', audience: 'caller',
    }, controller.signal, CHILD);
    const unread = expect.objectContaining(idleFrame('r1', true));
    try {
      await feedAt(0, READY_TEXT);
      expect(f.send).toHaveBeenCalledWith(idleFrame('r1', false));
      expect(f.send).not.toHaveBeenCalledWith(unread);
      expect(f.callerWrite).not.toHaveBeenCalled();

      f.processes.linkChanged(undefined);
      expect(f.callerWrite).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('Which port?'));
      expect(f.send).not.toHaveBeenCalledWith(unread);
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);
      expect(f.callerWrite).toHaveBeenLastCalledWith('\r');
      await feedAt(0, READY_TEXT, false);
      expect(f.send).not.toHaveBeenCalledWith(unread);
      await vi.advanceTimersByTimeAsync(CAPTURE_MS);
      expect(f.send).toHaveBeenCalledWith(idleFrame('r1', true, true));
    } finally {
      controller.abort();
      await pending;
    }
  });

  it.each([
    ['paste', [expect.stringContaining('Which port?')]],
    ['Enter', [expect.stringContaining('Which port?'), '\r']],
  ])('releases an events-off question without badging after far-host %s failure', async (stage, writesTried) => {
    const f = await running(false);
    f.processes.linkChanged(performance.now());
    const controller = new AbortController();
    const pending = f.delegation.callerQuestion('question', {
      tab: 'claude run-1', kind: 'ask', question: 'Which port?', audience: 'caller',
    }, controller.signal, CHILD);
    const reads: unknown[] = [];
    const subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
      if (event.callerIncarnation === 'r1') {
        reads.push({ outstanding: f.delegation.isOutstanding('r1'), delivered: event.delivered });
      }
    });

    try {
      await feedAt(0, READY_TEXT);
      expect(f.send).toHaveBeenCalledWith(idleFrame('r1', false));
      expect(f.callerWrite).not.toHaveBeenCalled();
      f.callerWrite.mockImplementation((data: string) => {
        if ((data === '\r') === (stage === 'Enter')) return false;
      });
      f.processes.linkChanged(undefined);
      await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS);

      expect(f.callerWrite.mock.calls.map(([data]) => data)).toEqual(writesTried);
      expect(reads.length).toBeGreaterThan(0);
      for (const read of reads) expect(read).toEqual({ outstanding: true, delivered: undefined });
      const status = await f.delegation.harness('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
      expect(status.structuredContent).toMatchObject({ status: 'running' });
      expect(status.structuredContent).not.toHaveProperty('questionId');
      expect(status.structuredContent).not.toHaveProperty('question');
      await expect(pending).resolves.toEqual({ text: 'The delegated caller is not reachable.', isError: true });
      expect(f.send).toHaveBeenCalledWith({ type: 'child-state', id: 'run-1', runId: 'run-1', state: 'resumed' });
      await feedAt(0, READY_TEXT);
      expect(f.send).not.toHaveBeenCalledWith(expect.objectContaining(idleFrame('r1', true)));
    } finally {
      subscription.unsubscribe();
      controller.abort();
      await pending;
    }
  });

  it('releases a ready lease exactly once after its child stops', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    await launch(f.delegation);
    await vi.waitFor(() => expect(f.workspace.workspaces.create).toHaveBeenCalledOnce());
    f.workspace.settle();
    await vi.waitFor(() => expect(vi.mocked(spawnPty)).toHaveBeenCalledTimes(2));
    const child = handlers.at(-1);
    assert(child !== undefined, 'expected the child PTY handlers');

    child.onExit('run-1', 0);
    await vi.waitFor(() => expect(f.workspace.workspaces.remove).toHaveBeenCalledWith(workspacePath('run-1')));
    child.onExit('run-1', 0);

    expect(f.workspace.workspaces.remove).toHaveBeenCalledTimes(1);
    expect(f.clones.lookup('run-1')).toBeUndefined();
    f.processes.killAll();
  });

  it('gives a delegated Codex child every input its session trust needs', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    await f.delegation.harness(
      'harness', { action: 'launch', launch: { harness: 'codex', command: 'go' } }, signal(), CALLER,
    );
    await vi.waitFor(() => expect(f.workspace.workspaces.create).toHaveBeenCalledOnce());
    f.workspace.settle();
    await vi.waitFor(() => expect(vi.mocked(spawnPty)).toHaveBeenCalledTimes(2));

    const child = vi.mocked(spawnPty).mock.calls[1];
    const clone = workspacePath('run-1');
    expect(child?.[0]).toBe('codex');
    expect(child?.[1]).toBe(buildHarnessCommand('codex', undefined, undefined, { mcp: true, delegated: true }));
    expect(child?.[2]).toBe(clone);
    expect(child?.[6]?.workspaceDir).toBe(clone);
    expect(child?.[8]).toEqual({ harness: true });
    f.processes.killAll();
  });

  it('puts a delegated child\'s model and effort on its spawn frame', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    await f.delegation.harness(
      'harness', { action: 'launch', launch: { harness: 'claude', command: 'go', model: 'claude-opus-5-5', effort: 'high' } }, signal(), CALLER,
    );
    await vi.waitFor(() => expect(f.workspace.workspaces.create).toHaveBeenCalledOnce());
    f.workspace.settle();
    await vi.waitFor(() => expect(vi.mocked(spawnPty)).toHaveBeenCalledTimes(2));

    expect(vi.mocked(harnessSpawnEnv).mock.calls[1]?.[0]).toMatchObject({
      name: 'claude', model: 'claude-opus-5-5', effort: 'high',
    });
    f.processes.killAll();
  });

  it('admits and spawns a delegated OpenCode child with a model and effort, naming the effort as its variant', async () => {
    const model = 'opencode-go/glm-5.2';
    const clone = workspacePath('run-1');
    const apiCalls: string[] = [];
    const openCodeApi: OpenCodeApiRunner = async (args) => {
      apiCalls.push(args[0] ?? '');
      if (args[0] === 'session.list') {
        return { ok: true, data: { data: [{ id: 'ses-1', location: { directory: clone }, time: { created: Date.now() } }] } };
      }
      if (args[0] === 'session.get') return { ok: true, data: { data: { model: { id: 'glm-5.2', providerID: 'opencode-go' } } } };
      return { ok: true };
    };
    const f = fixture(openCodeApi);
    await spawnCaller(f.processes);
    const launched = await f.delegation.harness(
      'harness', { action: 'launch', launch: { harness: 'opencode', command: 'go', model, effort: 'high' } }, signal(), CALLER,
    );
    expect(JSON.stringify(launched)).not.toContain('invalid_request');
    await vi.waitFor(() => expect(f.workspace.workspaces.create).toHaveBeenCalledOnce());
    f.workspace.settle();
    await vi.waitFor(() => expect(vi.mocked(spawnPty)).toHaveBeenCalledTimes(2));

    expect(vi.mocked(spawnPty).mock.calls[1]?.[1]).toBe(buildHarnessCommand('opencode', model, 'high', { mcp: true, delegated: true }));
    expect(vi.mocked(spawnPty).mock.calls[1]?.[1]).toContain(`${model}#high`);
    await vi.waitFor(() => expect(apiCalls).toContain('session.get'));
    // The read-back is selection's last OpenCode call; what remains of it is promise continuations,
    // which have all run once the event loop reaches its next check phase.
    await new Promise<void>((resolve) => { setImmediate(resolve); });
    const status = await f.delegation.harness('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(status.structuredContent).toMatchObject({ runId: 'run-1', status: 'running' });
    f.processes.killAll();
  });

  it('releases the lease and fails the run when the delegated child cannot spawn', async () => {
    const f = fixture();
    const release = vi.spyOn(f.clones, 'release');
    await spawnCaller(f.processes);
    vi.mocked(spawnPty).mockImplementationOnce(() => { throw new Error('spawn failed'); });
    await launch(f.delegation);
    await vi.waitFor(() => expect(f.workspace.workspaces.create).toHaveBeenCalledOnce());
    f.workspace.settle();

    await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
    expect(release).toHaveBeenCalledWith('run-1');

    expect(f.clones.lookup('run-1')).toBeUndefined();
    await vi.waitFor(async () => {
      const status = await f.delegation.harness('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
      expect(status.structuredContent).toMatchObject({ runId: 'run-1', status: 'failed' });
    });
    f.processes.killAll();
  });

  it('cancels an unfinished reservation on teardown and leaves no clone tracked', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    await launch(f.delegation);
    await vi.waitFor(() => expect(f.workspace.workspaces.create).toHaveBeenCalledOnce());

    f.processes.killAll();
    f.workspace.settle();
    await vi.waitFor(() => expect(f.workspace.workspaces.remove).toHaveBeenCalledWith(workspacePath('run-1')));

    expect(f.clones.lookup('run-1')).toBeUndefined();
  });

  it('releases nothing for a cancelled run whose clone never started', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    const started = launch(f.delegation);
    const cancelled = f.delegation.harness('harness', { action: 'cancel', runId: 'run-1' }, signal(), CALLER);
    await Promise.all([started, cancelled]);
    await Promise.resolve();

    expect(f.workspace.workspaces.create).not.toHaveBeenCalled();
    expect(f.workspace.workspaces.remove).not.toHaveBeenCalled();
    f.processes.killAll();
  });

  it('forwards a link change to the run host beside the MCP endpoint', async () => {
    const f = fixture();
    const linkChanged = vi.spyOn(f.delegation, 'linkChanged');

    f.processes.linkChanged(1234);
    expect(linkChanged).toHaveBeenLastCalledWith(1234);
    f.processes.linkChanged(undefined);
    expect(linkChanged).toHaveBeenLastCalledWith(undefined);
    f.processes.killAll();
  });

  it('cancels a provisioning run and releases its clone when the reconnect window expires', async () => {
    vi.useFakeTimers();
    try {
      const f = fixture();
      await spawnCaller(f.processes);
      await launch(f.delegation);
      await vi.advanceTimersByTimeAsync(0);
      expect(f.workspace.workspaces.create).toHaveBeenCalledOnce();

      f.processes.linkChanged(performance.now());
      await vi.advanceTimersByTimeAsync(60_000);
      f.workspace.settle();
      await vi.advanceTimersByTimeAsync(0);

      expect(f.workspace.workspaces.remove).toHaveBeenCalledWith(workspacePath('run-1'));
      expect(f.clones.lookup('run-1')).toBeUndefined();
      expect(vi.mocked(spawnPty)).toHaveBeenCalledTimes(1);
      f.processes.killAll();
    } finally {
      vi.useRealTimers();
    }
  });
});
