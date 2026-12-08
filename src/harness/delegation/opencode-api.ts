import { execFile } from 'node:child_process';

const OPEN_CODE_API_TIMEOUT_MS = 10_000;

export type OpenCodeApiResult = Readonly<{ ok: boolean; data?: unknown }>;

// One request to the private server, run from the child's own directory so the installed CLI finds
// the lock of the server that child started. The run's signal kills the CLI on cancellation.
// Tests inject a fake instead of starting OpenCode.
export type OpenCodeApiRunner = (
  args: readonly string[],
  cwd: string,
  signal?: AbortSignal,
) => Promise<OpenCodeApiResult>;

export function runOpenCodeApi(
  args: readonly string[],
  cwd: string,
  signal?: AbortSignal,
): Promise<OpenCodeApiResult> {
  return new Promise((resolve) => {
    execFile('opencode', ['api', '--standalone', ...args], {
      cwd, encoding: 'utf8', timeout: OPEN_CODE_API_TIMEOUT_MS, signal,
    }, (error, output) => {
      if (error !== null) {
        resolve({ ok: false });
        return;
      }
      const text = output.trim();
      if (text === '') {
        resolve({ ok: true });
        return;
      }
      try {
        resolve({ ok: true, data: JSON.parse(text) as unknown });
      } catch {
        resolve({ ok: false });
      }
    });
  });
}
