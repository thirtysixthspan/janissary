import * as pty from 'node-pty';
import { sandboxSpawn, type SandboxOptions } from './sandbox/index.js';
import { shellCommandArgs } from './shell/startup.js';
import { withCodexWorkspaceTrust } from './harness/codex-workspace-trust.js';
import { reapProcessGroup } from './pty-reap.js';
import { withoutMcpEnvironment } from './mcp/environment.js';
import { withoutHarnessIdentity } from './harness/identity-env.js';

// A live pseudo-terminal backing an inline xterm.js card (an interactive program like vim/less
// or an AI harness like claude/codex). Bytes flow out through the manager's `onData`; keystrokes
// come back via `write`.
export type PtySession = {
  id: string;
  program: string;
  write: (data: string) => void | false;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
};

export type PtyHandlers = {
  onData: (id: string, data: string) => void;
  onExit: (id: string, exitCode: number) => void;
};

// Which shell runs the pseudo-terminal, and with what argv. Both default to the user's login shell
// run through `shellCommandArgs`; a caller that needs the shell itself rather than one command run
// through it supplies argv, and a caller that needs a particular shell names it. `args: []` is
// meaningfully different from omitting it — the first runs the shell as the user configured it, the
// second runs a single command through it.
export type PtyLaunch = {
  shell?: string;
  args?: string[];
};

export type LocalPtyLaunch = PtyLaunch & { harness?: true };

let counter = 0;

/**
 * Spawn `cmd` in a pseudo-terminal. `program` is the display label for the card. Unlike the old
 * output is delivered to a callback (the server forwards it to the client's xterm)
 * rather than written to the real stdout, so many can run concurrently across tabs.
 * `sandbox`, when given a `workspaceDir`, confines the process to that workspace (see src/sandbox/index.ts);
 * omitted or workspaceDir-less, the command runs exactly as before.
 * By default the command runs through an interactive, non-login shell (see `shellCommandArgs`), so a
 * harness binary installed by a version manager is found the way it is in the user's own terminal —
 * with the user's own PATH order intact, which a login shell's `path_helper` would rewrite.
 * `launch` replaces that choice: the shell to run and the argv to run it with.
 */
export function spawnPty(
  program: string,
  command: string,
  cwd: string,
  handlers: PtyHandlers,
  cols = 80,
  rows = 24,
  sandbox?: SandboxOptions,
  extraEnv?: NodeJS.ProcessEnv,
  launch?: LocalPtyLaunch,
): PtySession {
  const id = `pty${++counter}`;
  const shell = launch?.shell || process.env.SHELL || 'bash';
  const inheritedEnv = launch?.harness ? withoutHarnessIdentity(withoutMcpEnvironment(process.env)) : undefined;
  const workspaceDir = sandbox?.workspaceDir;
  const shellCommand = launch?.args === undefined && launch?.harness === true && program === 'codex' && workspaceDir
    ? withCodexWorkspaceTrust(command, workspaceDir)
    : command;
  const { command: file, args, env } = sandboxSpawn(
    { ...sandbox, selfBinaryHint: program }, shell, launch?.args ?? shellCommandArgs(shell, shellCommand), inheritedEnv,
  );
  const proc = pty.spawn(file, args, {
    name: 'xterm-256color',
    cols: Math.max(1, cols),
    rows: Math.max(1, rows),
    cwd: cwd || process.cwd(),
    env: extraEnv ? { ...env, ...extraEnv } : env,
  });

  let writable = true;
  // Whichever ends the PTY first — a kill or the program exiting on its own — takes the rest of its
  // process group with it (see `pty-reap.ts`); the other finds nothing left to do.
  let reaped = false;
  const reap = () => {
    if (reaped) return;
    reaped = true;
    reapProcessGroup(proc.pid);
  };
  proc.onData((d) => handlers.onData(id, d));
  proc.onExit(({ exitCode }) => {
    writable = false;
    reap();
    handlers.onExit(id, exitCode);
  });

  return {
    id,
    program,
    write: (data) => {
      if (!writable) return false;
      try {
        proc.write(data);
      } catch {
        writable = false;
        return false;
      }
    },
    resize: (c, r) => {
      try { proc.resize(Math.max(1, c), Math.max(1, r)); } catch { /* process may have exited */ }
    },
    kill: () => {
      writable = false;
      try { proc.kill(); } catch { /* already gone */ }
      reap();
    },
  };
}
