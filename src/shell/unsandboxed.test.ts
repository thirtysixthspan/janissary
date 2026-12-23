// Spawns a real child shell process and calls ChildProcess#kill() on it. Seatbelt denies the
// `signal` operation by default, so kill() throws EPERM when the test runner itself is executing
// inside a sandboxed workspace. Kept out of `npm test` / `npm run check` for that reason — run via
// `npm run test:unsandboxed` on the host.
import { describe, it, expect, afterAll, vi } from 'vitest';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { shellStartupArgs } from './startup.js';
import { executeShellCmd } from './index.js';
import { ShellManager } from './manager.js';
import { TabManager } from '../tab/manager.js';
import { seedRootTab } from '../tab/root-tab-test-fixture.js';
import type { Managers } from '../managers.js';

// The output a command reports on completing. Gives up before the test itself times out, so the
// caller's cleanup still runs and no shell is left behind.
async function completed(onComplete: ReturnType<typeof vi.fn<(result: string) => void>>): Promise<string> {
  await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce(), { timeout: 10_000 });
  return onComplete.mock.calls[0][0];
}

// Drives the real `executeShellCmd` rather than re-implementing what it writes, so the format the
// shell actually receives is the one under test.
function runCommand(shell: ChildProcess, command: string, tabIndex: number): Promise<string> {
  const onComplete = vi.fn<(result: string) => void>();
  executeShellCmd(shell, command, tabIndex, () => {}, onComplete);
  return completed(onComplete);
}

function spawnRealShell(): ChildProcess {
  const shellPath = process.env.SHELL || 'bash';
  const shell = spawn(shellPath, shellStartupArgs(shellPath), { stdio: ['pipe', 'pipe', 'pipe'] });
  shell.stdout!.setEncoding('utf8');
  shell.stderr!.setEncoding('utf8');
  return shell;
}

describe('persistent shell', () => {
  const tmpDir = mkdtempSync(path.join(tmpdir(), 'janus-test-'));
  const markerFile = 'i_was_here.txt';
  writeFileSync(path.join(tmpDir, markerFile), 'hello');

  afterAll(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('cd persists so ls shows the new directory contents', async () => {
    const shell = spawnRealShell();

    try {
      const result1 = await runCommand(shell, `cd "${tmpDir}"`, 1);
      expect(result1).toBe('');

      const result2 = await runCommand(shell, 'ls', 2);
      expect(result2).toContain(markerFile);
    } finally {
      shell.kill();
    }
  }, 15_000);

  // The regression this file exists to catch: a command that reads its own stdin used to consume the
  // delimiter line written after it, so the command never completed and its agent stayed busy — the
  // hang seen when such a command was promoted to a terminal.
  it('completes a command that reads its own stdin', async () => {
    const shell = spawnRealShell();

    try {
      const pending = runCommand(shell, 'read -r LINE; echo "read=[$LINE]"', 3);
      shell.stdin!.write('typed by the user\n');

      expect(await pending).toBe('read=[typed by the user]');
    } finally {
      shell.kill();
    }
  }, 15_000);

  it('starts a captured shell in a path with shell syntax as literal directory data', async () => {
    const cwd = path.join(tmpDir, '$dollar`tick"quote\nnewline');
    mkdirSync(cwd);
    const managers = {} as Managers;
    managers.tab = new TabManager(managers, tmpDir);
    seedRootTab(managers.tab);
    managers.tab.setCwd('janus', cwd);
    const shellManager = new ShellManager(managers);

    try {
      const onComplete = vi.fn<(result: string) => void>();
      shellManager.run('janus', 'pwd', { onComplete });
      expect(await completed(onComplete)).toBe(cwd);
    } finally {
      shellManager.closeAll();
    }
  }, 15_000);
});
