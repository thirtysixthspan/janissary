import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changedPaths, currentBranch, defaultBranch, remoteUrl } from './status.js';
import { GIT_READ_TIMEOUT_MS } from './timeouts.js';

type Options = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
  timeout?: number;
  killSignal?: NodeJS.Signals;
};
const calls: { file: string; args: string[]; options: Options }[] = [];
let shouldFail = false;

vi.mock('node:child_process', () => ({
  execFile: (
    file: string, args: string[], options: Options,
    callback: (error: unknown, result: { stdout: string; stderr: string }) => void,
  ) => {
    calls.push({ file, args, options });
    if (shouldFail) {
      callback(new Error('git failed'), { stdout: '', stderr: 'failure' });
      return;
    }
    const stdout = args[0] === 'status' ? ' M a.txt\0'
      : args.includes('--show-prefix') ? ''
        : args.includes('--abbrev-ref') ? 'feature\n'
          : args[0] === 'symbolic-ref' ? 'refs/remotes/origin/main\n'
            : 'https://example.com/repo.git\n';
    callback(null, { stdout, stderr: '' });
  },
}));

beforeEach(() => {
  calls.length = 0;
  shouldFail = false;
});

describe('status readers through the bounded runner', () => {
  it('runs changedPaths under the read bound and parses its output', async () => {
    await expect(changedPaths('/repo')).resolves.toEqual(new Map([['a.txt', 'changed']]));

    expect(calls).toHaveLength(2);
    expect(calls.every(({ options }) => options.timeout === GIT_READ_TIMEOUT_MS)).toBe(true);
  });

  it('runs currentBranch under the read bound by default', async () => {
    await expect(currentBranch('/repo')).resolves.toBe('feature');

    expect(calls[0]?.options.timeout).toBe(GIT_READ_TIMEOUT_MS);
  });

  it('forwards a caller-supplied signal and deadline unchanged', async () => {
    const signal = new AbortController().signal;

    await expect(currentBranch('/repo', { signal, timeout: 1234 })).resolves.toBe('feature');

    expect(calls[0]?.options).toMatchObject({ signal, timeout: 1234 });
  });

  it('runs defaultBranch under the read bound by default', async () => {
    await expect(defaultBranch('/repo')).resolves.toBe('main');

    expect(calls[0]?.options.timeout).toBe(GIT_READ_TIMEOUT_MS);
  });

  it('runs remoteUrl under the read bound by default', async () => {
    await expect(remoteUrl('/repo')).resolves.toBe('https://example.com/repo.git');

    expect(calls[0]?.options.timeout).toBe(GIT_READ_TIMEOUT_MS);
  });

  it('still swallows every failure to empty or undefined, now including runner failures', async () => {
    shouldFail = true;

    await expect(changedPaths('/repo')).resolves.toEqual(new Map());
    await expect(currentBranch('/repo')).resolves.toBeUndefined();
    await expect(defaultBranch('/repo')).resolves.toBeUndefined();
    await expect(remoteUrl('/repo')).resolves.toBeUndefined();
  });
});
