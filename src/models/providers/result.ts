import { execFile } from 'node:child_process';
import { errorFirstLine, hasErrorCode } from '../../error-text.js';
import { isTimeout } from '../../provider-attempts/error-text.js';
import { locateUserCommand } from '../../shell/user-path.js';

export const PROVIDER_TIMEOUT_MS = 30_000;

export type ProviderRecord = { id: string; name?: string };
export type ProviderOutcome =
  | { status: 'ok'; records: ProviderRecord[] }
  | { status: 'skipped' | 'failed'; reason: string };

export type ProviderCommandOptions = { signal: AbortSignal; timeout: number; env?: NodeJS.ProcessEnv };
export type ProviderCommand = (
  command: string,
  args: readonly string[],
  options: ProviderCommandOptions,
) => Promise<string>;

export function runProviderCommand(
  command: string,
  args: readonly string[],
  options: ProviderCommandOptions,
): Promise<string> {
  // Refresh runs outside a tab, so resolve the binary the way a tab would. Without this, npm's
  // `<install>/node_modules/.bin` prefix can put Janissary's bundled `@openai/codex` ahead of the
  // system CLI the user installed, and the catalog reports an older model list than a tab does.
  const located = locateUserCommand(command, options.env ?? process.env);
  return new Promise((resolve, reject) => {
    execFile(located.command, [...args], {
      signal: options.signal,
      timeout: options.timeout,
      encoding: 'utf8',
      env: located.env,
    }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

export function commandFailure(error: unknown, binary: string): ProviderOutcome {
  if (hasErrorCode(error, 'ENOENT')) return { status: 'skipped', reason: `${binary} is not installed` };
  if (isTimeout(error)) return { status: 'failed', reason: 'timed out after 30 s' };
  return { status: 'failed', reason: errorFirstLine(error, 'provider request failed') };
}

