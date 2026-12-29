import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { GIT_COMMAND_TIMEOUT_MS } from './timeouts.js';

const execFileAsync = promisify(execFile);

export type RunGitOptions = { signal?: AbortSignal; timeout?: number; env?: NodeJS.ProcessEnv };

export function runGit(
  args: string[], cwd: string, options: RunGitOptions = {},
): Promise<{ stdout: string; stderr: string }> {
  return execFileAsync('git', args, {
    cwd,
    env: { ...process.env, ...options.env, GIT_TERMINAL_PROMPT: '0' },
    signal: options.signal,
    timeout: options.timeout ?? GIT_COMMAND_TIMEOUT_MS,
    killSignal: 'SIGTERM',
  });
}
