import { realpathSync } from 'node:fs';
import path from 'node:path';
import { janissaryRoot } from '../janissary-root.js';
import { findOnPath, interactiveShellPath } from '../shell/user-path.js';
import { BUNDLED_ACP_ADAPTERS } from './bundled-adapters.js';

// An ACP agent is spawned directly, not through a shell, so it is found only on the server's own
// PATH. A harness tab finds the same binary through an interactive shell (see `user-path.ts`),
// whose rc file is where a version manager such as nvm adds its directory. A server started without
// that rc file — from a launcher, or from a tab shell that skips startup files — therefore failed
// with `spawn opencode ENOENT` for an agent the user's own terminal runs fine. The interactive
// shell's PATH is the fallback for exactly that case.
//
// Ahead of both PATH lookups comes the install's own `node_modules/.bin`. The ACP adapters Janissary
// bundles as dependencies (the Claude Agent and Codex adapters a role entry runs) are found there by
// their `bin` name, so a role launch runs the installed copy whatever PATH holds. A bundled adapter
// missing there targets its expected absolute install-local path, so spawn fails instead of finding
// an unrelated same-named command on PATH that could bypass the role's built-in-tool denial. Other
// names still use the PATH lookups below.
// Both adapters start with `#!/usr/bin/env node`, and a `.bin` hit skips the shell fallback that
// would have supplied its PATH, so a server whose own PATH holds no `node` could not start them. A
// bundled adapter is therefore given the node running the server, put ahead of a PATH that neither
// lists the server's node directory nor resolves `node` to the server's own node.

const BUNDLED_ADAPTER_COMMANDS = new Set<string>(Object.values(BUNDLED_ACP_ADAPTERS));

function resolvesToServerNode(searchPath: string): boolean {
  const node = findOnPath('node', searchPath);
  if (!node) return false;
  try {
    return realpathSync(node) === realpathSync(process.execPath);
  } catch {
    return false;
  }
}

function withServerNode(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const nodeDir = path.dirname(process.execPath);
  const searchPath = env.PATH ?? '';
  if (searchPath.split(':').includes(nodeDir) || resolvesToServerNode(searchPath)) return env;
  return { ...env, PATH: searchPath ? `${nodeDir}:${searchPath}` : nodeDir };
}

// The command and environment to spawn an agent with. A path is left alone. A name the install's
// `node_modules/.bin` holds becomes that absolute path, with the server's node directory added to the
// front of PATH when PATH neither lists the server's node directory nor resolves `node` to the
// server's own node, and the environment otherwise unchanged. A name the given PATH already
// resolves is left alone. A bundled adapter missing from `.bin` targets its expected absolute path
// with the environment unchanged, so spawn cannot resolve a PATH substitute. A name only the user's
// interactive shell resolves becomes that absolute path, and the agent gets the shell's PATH too, so
// whatever it runs in turn (an nvm `node` behind its shebang, most often) is found the same way.
export function locateAcpCommand(command: string, env: NodeJS.ProcessEnv): { command: string; env: NodeJS.ProcessEnv } {
  if (command.includes('/')) return { command, env };
  const binDir = path.join(janissaryRoot(), 'node_modules', '.bin');
  const bundled = findOnPath(command, binDir);
  if (bundled) return { command: bundled, env: withServerNode(env) };
  if (BUNDLED_ADAPTER_COMMANDS.has(command)) return { command: path.join(binDir, command), env };
  if (findOnPath(command, env.PATH ?? '')) return { command, env };
  const shellPath = interactiveShellPath(process.env.SHELL || 'bash');
  const located = shellPath ? findOnPath(command, shellPath) : undefined;
  if (!located) return { command, env };
  return { command: located, env: { ...env, PATH: shellPath } };
}
