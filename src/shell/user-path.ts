import { execFileSync } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import path from 'node:path';
import { shellCommandArgs } from './startup.js';

// A harness tab finds its binary through an interactive shell, whose rc file is where version
// managers (nvm, mise, asdf, ...) add the directories the user's own terminal searches. A server
// that resolves a bare name against its own PATH can instead find a different copy: npm prefixes
// package scripts with `<install>/node_modules/.bin`, and Janissary bundles `@openai/codex` there
// for its ACP adapter. These helpers reuse the tab's resolution for commands run outside a tab.

const MARKER = '__JANISSARY_PATH__';
const TIMEOUT_MS = 10_000;

// Asked once per shell for the life of the process: the answer is the user's rc file, which does not
// change under a running server, and the lookup blocks while that rc file runs.
const shellPaths = new Map<string, string | undefined>();

export function interactiveShellPath(shell: string): string | undefined {
  if (shellPaths.has(shell)) return shellPaths.get(shell);
  let found: string | undefined;
  try {
    const output = execFileSync(shell, shellCommandArgs(shell, `printf '${MARKER}%s${MARKER}' "$PATH"`), {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: TIMEOUT_MS,
    });
    const parts = output.split(MARKER);
    found = parts.length >= 3 ? parts[1] : undefined;
  } catch {
    found = undefined;
  }
  shellPaths.set(shell, found);
  return found;
}

export function isExecutableFile(candidate: string): boolean {
  try {
    accessSync(candidate, constants.X_OK);
    return statSync(candidate).isFile();
  } catch {
    return false;
  }
}

export function findOnPath(command: string, searchPath: string): string | undefined {
  return searchPath.split(':').filter(Boolean)
    .map((dir) => path.join(dir, command))
    .find((candidate) => isExecutableFile(candidate));
}

// A dependency's `.bin` is added to PATH by npm for package scripts, not by the user's shell. Drop
// those directories so a locally installed copy of a harness cannot shadow the one the user uses in
// a terminal. Global npm installs live in a plain `bin/` and are kept.
export function withoutDependencyBins(searchPath: string): string {
  return searchPath.split(':').filter((dir) => {
    if (!dir) return false;
    const parts = path.normalize(dir).split(path.sep).filter(Boolean);
    return !(parts.at(-1) === '.bin' && parts.at(-2) === 'node_modules');
  }).join(':');
}

// Resolve a bare command the way a harness tab would: from the user's interactive shell PATH, with
// dependency bins removed. An explicit path and a binary only the caller's PATH knows are left alone,
// so a machine without a shell rc file can still run a provider that is on the server's PATH.
export function locateUserCommand(
  command: string,
  env: NodeJS.ProcessEnv,
): { command: string; env: NodeJS.ProcessEnv } {
  if (command.includes('/')) return { command, env };
  const shellPath = interactiveShellPath(process.env.SHELL || 'bash');
  if (!shellPath) return { command, env };
  const userPath = withoutDependencyBins(shellPath);
  const located = findOnPath(command, userPath);
  if (!located) return { command, env };
  return { command: located, env: { ...env, PATH: userPath } };
}
