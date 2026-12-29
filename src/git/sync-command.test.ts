import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SyncCommandRunner, SYNC_CANCEL_REASON, SYNC_COMMAND_TIMEOUT_MS } from './sync-command.js';
import { GIT_READ_TIMEOUT_MS } from './timeouts.js';

type Options = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
  timeout?: number;
  killSignal?: NodeJS.Signals;
};
const calls: { file: string; args: string[]; options: Options }[] = [];

vi.mock('node:child_process', () => ({
  execFile: (
    file: string, args: string[], options: Options,
    callback: (error: unknown, result: { stdout: string; stderr: string }) => void,
  ) => {
    calls.push({ file, args, options });
    callback(null, { stdout: 'done', stderr: '' });
  },
}));

beforeEach(() => {
  calls.length = 0;
});

describe('SyncCommandRunner', () => {
  it('bounds commands at the sync timeout with the inherited, prompt-free environment by default', async () => {
    const runner = new SyncCommandRunner();

    await expect(runner.run(['status'], '/repo')).resolves.toBe('done');

    expect(SYNC_COMMAND_TIMEOUT_MS).toBe(GIT_READ_TIMEOUT_MS);
    expect(calls[0]?.options.timeout).toBe(SYNC_COMMAND_TIMEOUT_MS);
    expect(calls[0]?.options.env).toEqual({ ...process.env, GIT_TERMINAL_PROMPT: '0' });
    expect(calls[0]?.options.signal).toBe(runner.signal);
  });

  it('adds the supplied token to the inherited environment with prompts disabled', async () => {
    const runner = new SyncCommandRunner();

    await runner.run(['pull'], '/repo', { GH_TOKEN: 'test-token' });

    expect(calls[0]?.options.env).toEqual({ ...process.env, GH_TOKEN: 'test-token', GIT_TERMINAL_PROMPT: '0' });
  });

  it('forwards a caller-supplied signal and deadline unchanged', async () => {
    const runner = new SyncCommandRunner();
    const signal = new AbortController().signal;

    await runner.run(['status'], '/repo', undefined, { signal, timeout: 1234 });

    expect(calls[0]?.options).toMatchObject({ signal, timeout: 1234 });
  });

  it('rejects after disposal without starting a process', async () => {
    const runner = new SyncCommandRunner();
    runner.dispose();

    await expect(runner.run(['status'], '/repo')).rejects.toThrow(SYNC_CANCEL_REASON);
    expect(calls).toHaveLength(0);
  });
});
