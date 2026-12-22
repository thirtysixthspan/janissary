import { describe, it, expect, vi, beforeEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

function mockPtyProc() {
  const dataListeners = new Set<(data: string) => void>();
  const exitListeners = new Set<(result: { exitCode: number; signal?: number }) => void>();
  return {
    pid: 12_345,
    cols: 80,
    rows: 24,
    process: 'bash',
    handleFlowControl: false,
    onData: vi.fn((listener: (data: string) => void) => {
      dataListeners.add(listener);
      return { dispose: () => dataListeners.delete(listener) };
    }),
    onExit: vi.fn((listener: (result: { exitCode: number; signal?: number }) => void) => {
      exitListeners.add(listener);
      return { dispose: () => exitListeners.delete(listener) };
    }),
    write: vi.fn(),
    resize: vi.fn(),
    kill: vi.fn(),
    clear: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    emitData(data: string) {
      for (const l of dataListeners) l(data);
    },
    emitExit(exitCode: number, signal?: number) {
      for (const l of exitListeners) l({ exitCode, signal });
    },
    dispose() {},
  };
}

const mockPtySpawn = vi.hoisted(() => vi.fn(() => mockPtyProc()));
vi.mock('node-pty', () => ({ spawn: mockPtySpawn }));
vi.mock('./sandbox/index.js', () => ({
  sandboxSpawn: vi.fn((_options, command, args, env) => ({ command, args, env })),
}));
// Mocked so the fake proc's pid is never turned into a real signal to some unrelated group.
const reapProcessGroup = vi.hoisted(() => vi.fn());
vi.mock('./pty-reap.js', () => ({ reapProcessGroup }));

import { spawnPty } from './pty.js';
import { sandboxSpawn } from './sandbox/index.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('spawnPty', () => {
  it('spawns a pty via sandboxSpawn and node-pty', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    const session = spawnPty('bash', 'echo hi', '/tmp', handlers);

    expect(session).toMatchObject({
      id: expect.stringMatching(/^pty\d+$/),
      program: 'bash',
    });
    expect(typeof session.write).toBe('function');
    expect(typeof session.resize).toBe('function');
    expect(typeof session.kill).toBe('function');
    expect(mockPtySpawn).toHaveBeenCalledOnce();
  });

  it('runs the command through an interactive, non-login shell so the user\'s rc file and PATH order both apply', () => {
    const previous = process.env.SHELL;
    process.env.SHELL = '/bin/zsh';
    try {
      spawnPty('claude', 'claude', '/tmp', { onData: vi.fn(), onExit: vi.fn() });
      expect(mockPtySpawn).toHaveBeenCalledWith('/bin/zsh', ['-i', '-c', 'claude'], expect.any(Object));
    } finally {
      process.env.SHELL = previous;
    }
  });

  it('gives a shell whose flags are unverified the bare command form', () => {
    const previous = process.env.SHELL;
    process.env.SHELL = '/usr/bin/fish';
    try {
      spawnPty('claude', 'claude', '/tmp', { onData: vi.fn(), onExit: vi.fn() });
      expect(mockPtySpawn).toHaveBeenCalledWith('/usr/bin/fish', ['-c', 'claude'], expect.any(Object));
    } finally {
      process.env.SHELL = previous;
    }
  });

  it('lets an explicit launch replace the default shell and argv', () => {
    const previous = process.env.SHELL;
    process.env.SHELL = '/bin/zsh';
    try {
      spawnPty('zsh', 'zsh', '/tmp', { onData: vi.fn(), onExit: vi.fn() }, 80, 24, undefined, undefined, { shell: '/bin/bash', args: ['--no-rcs'] });
      expect(mockPtySpawn).toHaveBeenCalledWith('/bin/bash', ['--no-rcs'], expect.any(Object));
    } finally {
      process.env.SHELL = previous;
    }
  });

  it('passes the canonical workspace path to Codex as one scoped trust argument', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'codex-pty-'));
    const clone = path.join(root, 'repo.v1 "reviewer\'s clone"');
    const link = path.join(root, 'workspace link');
    mkdirSync(clone);
    symlinkSync(clone, link);
    try {
      const command = String.raw`codex() { printf '%s\n' "$@"; }; codex --model gpt-5`;
      spawnPty('codex', command, link, { onData: vi.fn(), onExit: vi.fn() },
        80, 24, { workspaceDir: link }, undefined, { shell: '/bin/sh', harness: true });

      const args = vi.mocked(sandboxSpawn).mock.calls[0]?.[2];
      const processed = args?.at(-1);
      if (processed === undefined) throw new Error('expected a shell command');
      const output = execFileSync('/bin/sh', ['-c', processed], { encoding: 'utf8' }).trimEnd();
      expect(output.split('\n')).toEqual([
        '--model', 'gpt-5', '-c',
        `projects={${JSON.stringify(realpathSync(clone))}={trust_level="trusted"}}`,
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it.each([
    { program: 'codex', workspaceDir: undefined, harness: true as const },
    { program: 'claude', workspaceDir: '/workspace', harness: true as const },
    { program: 'codex', workspaceDir: '/workspace', harness: undefined },
  ])('keeps the original command for $program with workspace $workspaceDir and harness $harness', ({
    program, workspaceDir, harness,
  }) => {
    spawnPty(program, program, '/project', { onData: vi.fn(), onExit: vi.fn() },
      80, 24, { workspaceDir }, undefined, { shell: '/bin/sh', harness });
    expect(vi.mocked(sandboxSpawn).mock.calls[0]?.[2].at(-1)).toBe(program);
  });

  // `args: []` is not the same as omitting it: the first runs the shell as the user configured it,
  // the second runs one command through it. A terminal a person types into needs the first.
  it('runs the named shell itself when launch names it with no argv', () => {
    const previous = process.env.SHELL;
    process.env.SHELL = '/bin/bash';
    try {
      spawnPty('zsh', '', '/tmp', { onData: vi.fn(), onExit: vi.fn() }, 80, 24, undefined, undefined, { shell: '/bin/zsh', args: [] });
      expect(mockPtySpawn).toHaveBeenCalledWith('/bin/zsh', [], expect.any(Object));
    } finally {
      process.env.SHELL = previous;
    }
  });

  it('defaults cols to 80 and rows to 24', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    spawnPty('bash', 'ls', '/tmp', handlers);

    expect(mockPtySpawn).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Array),
      expect.objectContaining({ cols: 80, rows: 24 }),
    );
  });

  it('clamps cols and rows to minimum of 1', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    spawnPty('bash', 'ls', '/tmp', handlers, -5, -10);

    expect(mockPtySpawn).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Array),
      expect.objectContaining({ cols: 1, rows: 1 }),
    );
  });

  it('uses provided cols and rows', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    spawnPty('vim', 'vim file', '/tmp', handlers, 120, 40);

    expect(mockPtySpawn).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Array),
      expect.objectContaining({ cols: 120, rows: 40 }),
    );
  });

  it('forwards onData from the proc to the handler', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    spawnPty('bash', 'echo hi', '/tmp', handlers);

    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    proc.emitData('hello\n');
    expect(handlers.onData).toHaveBeenCalledWith(expect.stringMatching(/^pty\d+$/), 'hello\n');
  });

  it('forwards onExit from the proc to the handler', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    spawnPty('bash', 'exit 42', '/tmp', handlers);

    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    proc.emitExit(42);
    expect(handlers.onExit).toHaveBeenCalledWith(expect.stringMatching(/^pty\d+$/), 42);
  });

  it('write delegates to proc.write', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    const session = spawnPty('bash', 'cat', '/tmp', handlers);

    session.write('hello');
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    expect(proc.write).toHaveBeenCalledWith('hello');
  });

  it('ignores writes after kill before the exit event arrives', () => {
    const session = spawnPty('ssh', 'ssh host', '/tmp', { onData: vi.fn(), onExit: vi.fn() });
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    session.kill();
    session.write('late shutdown');
    expect(proc.write).not.toHaveBeenCalled();
  });

  it('ignores writes from exit cleanup and afterwards', () => {
    const session = spawnPty('ssh', 'ssh host', '/tmp', {
      onData: vi.fn(), onExit: () => session.write('exit cleanup'),
    });
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    proc.emitExit(1);
    session.write('late input');
    expect(proc.write).not.toHaveBeenCalled();
  });

  it('reports a write error without throwing and stops accepting later input', () => {
    const session = spawnPty('ssh', 'ssh host', '/tmp', { onData: vi.fn(), onExit: vi.fn() });
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    proc.write.mockImplementationOnce(() => { throw new Error('EIO'); });

    expect(session.write('shutdown')).toBe(false);
    expect(session.write('late input')).toBe(false);

    expect(proc.write).toHaveBeenCalledTimes(1);
  });

  it('resize delegates to proc.resize with clamping', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    const session = spawnPty('bash', 'less', '/tmp', handlers);

    session.resize(100, 50);
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    expect(proc.resize).toHaveBeenCalledWith(100, 50);
  });

  it('resize clamps to minimum 1', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    const session = spawnPty('bash', 'less', '/tmp', handlers);

    session.resize(0, -1);
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    expect(proc.resize).toHaveBeenCalledWith(1, 1);
  });

  it('resize does not throw when proc has exited', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    const session = spawnPty('bash', 'less', '/tmp', handlers);

    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    proc.resize.mockImplementationOnce(() => { throw new Error('gone'); });
    expect(() => session.resize(80, 24)).not.toThrow();
  });

  it('kill delegates to proc.kill', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    const session = spawnPty('bash', 'sleep 10', '/tmp', handlers);

    session.kill();
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    expect(proc.kill).toHaveBeenCalledOnce();
  });

  it('kill reaps the rest of the PTY\'s process group', () => {
    const session = spawnPty('codex', 'codex', '/tmp', { onData: vi.fn(), onExit: vi.fn() });
    session.kill();
    expect(reapProcessGroup).toHaveBeenCalledExactlyOnceWith(12_345);
  });

  it('reaps the process group when the program exits on its own', () => {
    spawnPty('codex', 'codex', '/tmp', { onData: vi.fn(), onExit: vi.fn() });
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    proc.emitExit(0);
    expect(reapProcessGroup).toHaveBeenCalledExactlyOnceWith(12_345);
  });

  it('reaps once when a kill is followed by the exit it causes', () => {
    const session = spawnPty('codex', 'codex', '/tmp', { onData: vi.fn(), onExit: vi.fn() });
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    session.kill();
    proc.emitExit(0);
    session.kill();
    expect(reapProcessGroup).toHaveBeenCalledOnce();
  });

  it('still reaps when proc.kill throws', () => {
    const session = spawnPty('codex', 'codex', '/tmp', { onData: vi.fn(), onExit: vi.fn() });
    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    proc.kill.mockImplementationOnce(() => { throw new Error('already dead'); });
    session.kill();
    expect(reapProcessGroup).toHaveBeenCalledOnce();
  });

  it('kill does not throw when proc already exited', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    const session = spawnPty('bash', 'sleep 10', '/tmp', handlers);

    const proc = mockPtySpawn.mock.results[0].value as ReturnType<typeof mockPtyProc>;
    proc.kill.mockImplementationOnce(() => { throw new Error('already dead'); });
    expect(() => session.kill()).not.toThrow();
  });

  it('assigns incrementing ids', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    const a = spawnPty('bash', '', '/tmp', handlers);
    const b = spawnPty('zsh', '', '/tmp', handlers);

    const aNum = Number(a.id.slice(3));
    const bNum = Number(b.id.slice(3));
    expect(bNum).toBe(aNum + 1);
  });

  it('sets name to xterm-256color', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    spawnPty('bash', '', '/tmp', handlers);

    expect(mockPtySpawn).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Array),
      expect.objectContaining({ name: 'xterm-256color' }),
    );
  });

  it('uses cwd from argument or process.cwd fallback', () => {
    const handlers = { onData: vi.fn(), onExit: vi.fn() };
    spawnPty('bash', '', '/custom/path', handlers);

    expect(mockPtySpawn).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Array),
      expect.objectContaining({ cwd: '/custom/path' }),
    );
  });

  // A harness started from inside another harness's tab must not take its parent's model or
  // effort when it was launched without one: it runs on its own harness default.
  it('gives a harness launched without a model or effort neither of its parent\'s', () => {
    const saved = { ...process.env };
    Object.assign(process.env, { JANISSARY_HARNESS: 'codex', JANISSARY_MODEL: 'parent-model', JANISSARY_EFFORT: 'max' });
    try {
      spawnPty('claude', 'claude', '/tmp', { onData: vi.fn(), onExit: vi.fn() }, 80, 24, undefined, { JANISSARY_HARNESS: 'claude' }, { harness: true });
      const env = (mockPtySpawn.mock.calls[0] as unknown as [string, string[], { env: NodeJS.ProcessEnv }])[2].env;
      expect(env.JANISSARY_HARNESS).toBe('claude');
      expect(env).not.toHaveProperty('JANISSARY_MODEL');
      expect(env).not.toHaveProperty('JANISSARY_EFFORT');
    } finally {
      process.env = saved;
    }
  });
});
