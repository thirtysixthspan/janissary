import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { startCancellableGit } from '../git/cancellable.js';
import { runGit } from '../git/run.js';
import { GIT_READ_TIMEOUT_MS } from '../git/timeouts.js';
import {
  ensureWorkspaceDir, findRepoRoot, trustWorkspace, untrustWorkspace,
  workspaceClaudeConfigPath, workspacePath, type ProvisionHandle,
} from './index.js';
import { createWorkspaceScratch } from './scratch.js';

const REMOTE_HEAD = 'refs/remotes/origin/HEAD';
const SYNC_PATHS = ['product'];

async function startRef(source: string): Promise<string> {
  try {
    await runGit(['rev-parse', '--verify', '--quiet', REMOTE_HEAD], source, { timeout: GIT_READ_TIMEOUT_MS });
    return REMOTE_HEAD;
  } catch {
    return 'HEAD';
  }
}

function startAdd(source: string, target: string, ref: string) {
  return startCancellableGit(['-C', source, 'worktree', 'add', '--detach', target, ref], {
    operation: 'worktree add',
    keepStderr: true,
  });
}

function removeWorktree(source: string | undefined, dir: string): void {
  if (source !== undefined) {
    try {
      execFileSync('git', ['-C', source, 'worktree', 'remove', '--force', dir], {
        stdio: 'ignore',
        timeout: GIT_READ_TIMEOUT_MS,
      });
    } catch { /* no registration, or the directory was already removed */ }
  }
  try { untrustWorkspace(dir, workspaceClaudeConfigPath()); } catch { /* ignore */ }
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* keep the provisioning error */ }
  try { rmSync(`${dir}.tmp`, { recursive: true, force: true }); } catch { /* ignore */ }
}

// The shared git-sync workspace is a detached worktree of the project repository, not a second
// clone. It starts at the remote's default-branch tip when that ref is available, so unpushed local
// commits in the main checkout are never carried into a sync push.
export function provisionSyncWorktree(name: string, projectDir: string): ProvisionHandle {
  ensureWorkspaceDir();
  const target = workspacePath(name);
  const source = findRepoRoot(projectDir);
  if (source === undefined) {
    return {
      dir: target,
      ready: Promise.reject(new Error('No git repository found. Cannot create workspace.')),
      cancel: () => {},
    };
  }
  let add: ReturnType<typeof startAdd> | undefined;
  let cancelled = false;
  let oauthNotice: string | undefined;

  function checkCancelled(): void {
    if (cancelled) throw new Error('git worktree add cancelled.');
  }

  const ready = (async () => {
    try {
      const ref = await startRef(source);
      checkCancelled();
      add = startAdd(source, target, ref);
      await add.ready;
      checkCancelled();
      // In a linked worktree Git keeps sparse settings in that worktree's own config, so the main
      // checkout is never made sparse by this.
      await runGit(['sparse-checkout', 'set', ...SYNC_PATHS], target, { timeout: GIT_READ_TIMEOUT_MS });
      checkCancelled();
      trustWorkspace(target, workspaceClaudeConfigPath());
      oauthNotice = createWorkspaceScratch(target);
    } catch (error) {
      removeWorktree(source, target);
      throw error;
    }
  })();

  return {
    dir: target,
    ready,
    cancel: () => {
      cancelled = true;
      add?.cancel();
    },
    get oauthNotice() { return oauthNotice; },
  };
}

// Removing a worktree through Git drops its registration in the repository's common git directory;
// deleting the directory alone would leave a stale entry that blocks re-creating the same path.
export function removeSyncWorktree(dir: string, projectDir: string): void {
  removeWorktree(findRepoRoot(projectDir), dir);
}
