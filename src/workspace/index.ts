import { existsSync, mkdirSync, renameSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { atomicWritePrivateFile } from '../atomic-write.js';
import { hasErrorCode } from '../error-text.js';
import { isRecord } from '../value-guards.js';
import { toHttpsUrl } from '../git/repository-url.js';
import { startGitClone, type GitCloneOptions } from '../git/clone.js';
import { runGit } from '../git/run.js';
import { GIT_READ_TIMEOUT_MS } from '../git/timeouts.js';
import { createWorkspaceScratch } from './scratch.js';
import { workspaceDirectories } from './directories.js';

let workspaceClaudeConfig = '';

export function initWorkspaceDir(
  projectDir: string,
  claudeJson: string = path.join(homedir(), '.claude.json'),
): void {
  workspaceDirectories.root = projectDir;
  workspaceDirectories.workspace = path.join(projectDir, '.janissary', 'workspace');
  workspaceClaudeConfig = claudeJson;
}

// The project root the workspace base was initialized against, for the siblings of that base under
// `.janissary/` (a detached peer's records live in `.janissary/remote/`).
export function workspaceProjectDir(): string {
  if (!workspaceDirectories.root) throw new Error('Workspace dir not initialized. Call initWorkspaceDir first.');
  return workspaceDirectories.root;
}

// The Claude configuration provisioning trusts clones through, so removal untrusts the same file.
export function workspaceClaudeConfigPath(): string {
  return workspaceClaudeConfig || path.join(homedir(), '.claude.json');
}

export function ensureWorkspaceDir(): void {
  mkdirSync(workspaceDirectories.workspace, { recursive: true });
}

export function workspacePath(name: string): string {
  if (!workspaceDirectories.workspace) throw new Error('Workspace dir not initialized. Call initWorkspaceDir first.');
  return path.join(workspaceDirectories.workspace, name);
}

export function findRepoRoot(from: string): string | undefined {
  let directory = from;
  while (true) {
    if (existsSync(path.join(directory, '.git'))) return directory;
    const parent = path.dirname(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

function readClaudeConfig(claudeJson: string): Record<string, unknown> {
  let raw: string;
  try {
    raw = readFileSync(claudeJson, 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) return {};
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Failed to parse Claude configuration at ${claudeJson}.`, { cause: error });
  }
  if (!isRecord(parsed)) throw new Error(`Claude configuration at ${claudeJson} is not an object.`);
  return parsed;
}

export function trustWorkspace(
  workspaceDir: string,
  claudeJson: string = path.join(homedir(), '.claude.json'),
): void {
  const data = readClaudeConfig(claudeJson);
  const existingProjects = data['projects'];
  if (existingProjects !== undefined && !isRecord(existingProjects)) {
    throw new Error(`Claude configuration projects at ${claudeJson} is not an object.`);
  }
  const projects = existingProjects ?? {};
  const existingWorkspace = projects[workspaceDir];
  if (existingWorkspace !== undefined && !isRecord(existingWorkspace)) {
    throw new Error(`Claude configuration project ${workspaceDir} is not an object.`);
  }
  projects[workspaceDir] = { ...existingWorkspace, hasTrustDialogAccepted: true };
  data['projects'] = projects;
  atomicWritePrivateFile(claudeJson, `${JSON.stringify(data, null, 2)}\n`);
}

// The workspace's private scratch dir, a sibling of the clone (`<name>.tmp`) — exported as
// `TMPDIR` for a sandboxed workspace so scratch writes don't need to share global `/tmp` across
// agents (see `src/sandbox/index.ts`).
export function workspaceTempPath(name: string): string {
  return `${workspacePath(name)}.tmp`;
}

// Where an attempt clones into before it is moved into place. A sibling of the final directory
// under the same workspace base, unique to the attempt, so cancelling one attempt can only remove
// its own partial clone and never one a newer launch under the same name has already made.
function provisioningPath(target: string): string {
  return `${target}.clone-${randomUUID()}`;
}

export function getRemoteUrl(repoPath: string): string {
  const url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: repoPath, stdio: 'pipe', timeout: GIT_READ_TIMEOUT_MS }).toString().trim();
  if (!url) throw new Error(`No "origin" remote configured for ${repoPath}`);
  return url;
}

export type ProvisionHandle = {
  // The workspace's target directory — known up front, before the clone starts.
  dir: string;
  // Resolves once the clone and its follow-up setup have finished.
  ready: Promise<void>;
  // Kills the clone if it's still running. A no-op once the clone has already settled.
  cancel: () => void;
  readonly oauthNotice?: string;
};

// Kick off a workspace clone asynchronously so it never blocks the event loop, unlike the old
// single synchronous `createWorkspace`. `remoteUrl` must already be resolved (via `getRemoteUrl`,
// which stays synchronous — see `WorkspaceManager.create`) since it's needed to even start the
// clone; only the slow parts (the clone itself, plus the setup that has to run after it) are
// asynchronous here. Exposes `cancel()` so a caller can kill an in-flight clone (e.g. the tab
// it belongs to was closed before it finished) instead of only being able to wait for it.
//
// A local `-w` clone passes no `githubToken` and clones over whatever transport already works on
// the host (this runs unsandboxed, so SSH is fine here) — intentional: user-driven workspace
// creation; only local-user commands reach this sink. A remote workspace passes the forwarded
// GitHub credential, which `startGitClone` applies to a github.com origin only.
export function provisionWorkspace(
  name: string,
  remoteUrl: string,
  githubToken?: string,
  cloneOptions?: Omit<GitCloneOptions, 'githubToken'>,
): ProvisionHandle {
  ensureWorkspaceDir();
  const target = workspacePath(name);
  const staging = provisioningPath(target);
  const clone = startGitClone(remoteUrl, staging, { ...cloneOptions, githubToken });
  let oauthNotice: string | undefined;

  function discardStaging(): void {
    try { rmSync(staging, { recursive: true, force: true }); } catch { /* keep the clone error */ }
  }

  async function run(): Promise<void> {
    try {
      await clone.ready;
    } catch (error) {
      // The kill can land after git has created its staging directory, and git leaves a partial
      // clone behind. Remove only this attempt's own directory: a newer launch under the same name
      // may already own the target, and a folder that was there before this attempt is not ours.
      discardStaging();
      throw error;
    }
    try {
      // Move the finished clone into place in one step, so the named directory only ever appears
      // complete. Never replace something already there: a newer launch, or a folder that predates
      // this attempt, is not ours to delete.
      if (existsSync(target)) throw new Error(`A workspace folder already exists at ${target}.`);
      renameSync(staging, target);
    } catch (error) {
      discardStaging();
      throw error;
    }
    oauthNotice = await finishProvisioning(target, remoteUrl);
  }

  return {
    dir: target,
    ready: run(),
    cancel: () => clone.cancel(),
    get oauthNotice() { return oauthNotice; },
  };
}

async function finishProvisioning(target: string, remoteUrl: string): Promise<string | undefined> {
  // Rewrite the clone's own origin to HTTPS: later git operations from *inside* the workspace run
  // in the Seatbelt sandbox, which denies `~/.ssh` and scrubs `SSH_AUTH_SOCK`, so SSH can't
  // authenticate there — only HTTPS + the injected `GH_TOKEN` can (see src/sandbox/index.ts).
  await runGit(['remote', 'set-url', 'origin', toHttpsUrl(remoteUrl)], target);
  // A single-branch clone also limits what `origin` tracks to that branch. Track every branch again,
  // without downloading any: otherwise a branch pushed from here gets no `origin/<branch>`, which
  // `git push --force-with-lease` needs, and `gh pr checkout` fails to set up its upstream.
  await runGit(['config', '--local', '--replace-all', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*'], target);
  // Local-only credential helper (never touches global git config) — `gh auth git-credential`
  // checks `GH_TOKEN` in its environment before falling back to its keychain-stored OAuth token,
  // so once the sandbox injects `GH_TOKEN` (see src/sandbox/index.ts), `git push` authenticates via it.
  //
  // Reset the inherited helper list before adding ours: git accumulates `credential.helper` across
  // the system, global, and local scopes and the *first* helper to answer a query wins, so a
  // system/global `osxkeychain` entry (the macOS default, commonly holding a since-revoked token
  // `gh` stored on an earlier login) answers first and `gh` is never consulted — the push fails
  // with a 403 even though `GH_TOKEN` is present and valid. Setting the key to the empty string
  // clears the accumulated list for this repo only; the `--add` below then makes `gh` the sole
  // helper. Both scoping and ordering matter here: `--replace-all` on its own would only replace
  // the local scope's own entries, leaving the inherited ones ahead of us.
  await runGit(['config', '--local', '--replace-all', 'credential.helper', ''], target);
  await runGit(['config', '--local', '--add', 'credential.helper', '!gh auth git-credential'], target);
  trustWorkspace(target, workspaceClaudeConfig);
  return createWorkspaceScratch(target);
}

export function untrustWorkspace(
  workspaceDir: string,
  claudeJson: string = path.join(homedir(), '.claude.json'),
): void {
  let data: Record<string, unknown>;
  try {
    data = readClaudeConfig(claudeJson);
  } catch { return; }
  const projects = data['projects'];
  if (!isRecord(projects) || !Object.hasOwn(projects, workspaceDir)) return;
  delete projects[workspaceDir];
  atomicWritePrivateFile(claudeJson, `${JSON.stringify(data, null, 2)}\n`);
}

export function removeWorkspace(directory: string): void {
  try { untrustWorkspace(directory, workspaceClaudeConfigPath()); } catch { /* ignore */ }
  try { rmSync(directory, { recursive: true, force: true }); } catch { /* ignore */ }
  try { rmSync(`${directory}.tmp`, { recursive: true, force: true }); } catch { /* ignore */ }
}

export function removeWorkspaceStrict(directory: string): void {
  untrustWorkspace(directory, workspaceClaudeConfigPath());
  rmSync(directory, { recursive: true, force: true });
  rmSync(`${directory}.tmp`, { recursive: true, force: true });
}

export function clearWorkspaceDir(): void {
  if (!workspaceDirectories.workspace) return;
  try {
    const entries = readdirSync(workspaceDirectories.workspace);
    for (const entry of entries) {
      rmSync(path.join(workspaceDirectories.workspace, entry), { recursive: true, force: true });
    }
  } catch { /* ignore */ }
}
