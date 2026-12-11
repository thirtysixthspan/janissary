import { execFile } from 'node:child_process';
import { workspaceOpencodeDataHome } from '../../sandbox/opencode-data.js';

const OPEN_CODE_API_TIMEOUT_MS = 10_000;

export type OpenCodeApiResult = Readonly<{ ok: boolean; data?: unknown }>;

// One request to the private server, run from the child's own directory so the installed CLI finds
// the lock of the server that child started. The child's spawn runs OpenCode with a
// workspace-private data home when one was prepared for its workspace, and that home is where its
// server lock and session store live, so the request enters the same home; without one the child
// itself used the ambient home and the request inherits it unchanged. The run's signal kills the
// CLI on cancellation. Tests inject a fake instead of starting OpenCode.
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
  const dataHome = workspaceOpencodeDataHome(cwd);
  const env = { ...process.env, PWD: cwd, ...(dataHome !== undefined && { XDG_DATA_HOME: dataHome }) };
  return new Promise((resolve) => {
    execFile('opencode', ['api', '--standalone', ...args], {
      cwd, env, encoding: 'utf8', timeout: OPEN_CODE_API_TIMEOUT_MS, signal,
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
