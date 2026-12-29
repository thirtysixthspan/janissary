import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { WorkspaceManager } from '../workspace/manager.js';

type Call = { args: string[]; options: { cwd?: string; env?: NodeJS.ProcessEnv; signal?: AbortSignal; timeout?: number } };

let calls: Call[] = [];
let failPatterns: string[][] = [];
let hardFailPatterns: string[][] = [];
let stdoutFor: Record<string, string> = {};
let heldCommands = new Set<string>();
let held: ((error?: Error) => void)[] = [];

const ORIGIN_HEAD = 'symbolic-ref refs/remotes/origin/HEAD';
const CURRENT_BRANCH = 'rev-parse --abbrev-ref HEAD';

vi.mock('node:child_process', () => ({
  execFile: (
    _file: string, args: string[], options: Call['options'],
    callback: (err: unknown, result: { stdout: string; stderr: string }) => void,
  ) => {
    calls.push({ args, options });
    const shouldFail = failPatterns.some((pattern) => pattern.every((value, i) => args[i] === value));
    const shouldHardFail = hardFailPatterns.some((pattern) => pattern.every((value, i) => args[i] === value));
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      callback(error ?? null, { stdout: error ? '' : stdoutFor[args.join(' ')] ?? '', stderr: '' });
    };
    if (heldCommands.has(args[0])) {
      held.push(finish);
      options.signal?.addEventListener('abort', () => finish(new Error('aborted')), { once: true });
      return;
    }
    if (shouldFail || shouldHardFail) {
      const error = Object.assign(new Error(`git ${args.join(' ')} failed`), { code: shouldFail && args[0] === 'diff' ? 1 : 2 });
      finish(error);
    } else finish();
  },
}));

vi.mock('../project/tokens.js', () => ({ getProjectTokens: () => ({ github: 'test-token' }) }));
vi.mock('../workspace/index.js', () => ({ workspacePath: (name: string) => `/repo/.janissary/workspace/${name}` }));

const { GitSync, SYNC_WORKSPACE_NAME } = await import('./sync.js');

function makeWorkspace(dir = '/repo/.janissary/workspace/git-sync', ready: Promise<void> = Promise.resolve()) {
  const createWorktree = vi.fn().mockReturnValue({ dir, ready });
  return { createWorktree, remove: vi.fn() } as unknown as WorkspaceManager;
}

function argLists(): string[][] {
  return calls.map((c) => c.args);
}

function commandLines(): string[] {
  return argLists().map((a) => a.join(' '));
}

beforeEach(() => {
  calls = [];
  failPatterns = [];
  hardFailPatterns = [];
  stdoutFor = {};
  heldCommands = new Set();
  held = [];
});

describe('GitSync', () => {
  it('waits for the first pull before starting a concurrent open', async () => {
    heldCommands.add('pull');
    const sync = new GitSync(makeWorkspace());
    const first = sync.openSync();
    const second = sync.openSync();
    await vi.waitFor(() => expect(held).toHaveLength(1));
    expect(argLists().filter(([command]) => command === 'pull')).toHaveLength(1);
    heldCommands.clear();
    held[0]();
    expect(await Promise.all([first, second])).toEqual([
      { dir: '/repo/.janissary/workspace/git-sync' }, { dir: '/repo/.janissary/workspace/git-sync' },
    ]);
    expect(argLists().filter(([command]) => command === 'pull')).toHaveLength(2);
  });

  it('holds the whole save cycle before another save and open can run', async () => {
    failPatterns = [['diff', '--cached', '--quiet']];
    heldCommands.add('commit');
    const sync = new GitSync(makeWorkspace());
    const first = sync.saveSync('first.md');
    const second = sync.saveSync('second.md');
    const opened = sync.openSync();
    await vi.waitFor(() => expect(held).toHaveLength(1));
    expect(argLists().filter(([command]) => command === 'add')).toEqual([['add', '-A', '--', 'first.md']]);
    expect(argLists().some(([command]) => command === 'pull')).toBe(false);
    heldCommands.clear();
    held[0]();
    await Promise.all([first, second, opened]);
    expect(argLists().map(([command]) => command).filter((command) => !['symbolic-ref', 'rev-parse'].includes(command)))
      .toEqual(['add', 'diff', 'commit', 'pull', 'push', 'add', 'diff', 'commit', 'pull', 'push', 'pull']);
  });

  it('cancels the active command on disposal and prevents queued cycles from starting', async () => {
    heldCommands.add('pull');
    const sync = new GitSync(makeWorkspace());
    const active = sync.openSync();
    const queued = sync.openSync();
    await vi.waitFor(() => expect(held).toHaveLength(1));
    sync.dispose();
    expect(await active).toEqual({ error: expect.any(String) });
    expect(await queued).toEqual({ error: expect.any(String) });
    expect(argLists().filter(([command]) => command === 'pull')).toHaveLength(1);
    expect(await sync.openSync()).toEqual({ error: expect.any(String) });
  });

  it('finishes failed pull recovery before releasing the queue to a later save', async () => {
    heldCommands = new Set(['pull', 'rebase']);
    const sync = new GitSync(makeWorkspace());
    const first = sync.openSync();
    const second = sync.saveSync('later.md');
    await vi.waitFor(() => expect(held).toHaveLength(1));
    held[0](new Error('pull refused'));
    await vi.waitFor(() => expect(held).toHaveLength(2));
    expect(argLists().some(([command]) => command === 'add')).toBe(false);
    expect(argLists().at(-1)).toEqual(['rebase', '--abort']);
    heldCommands.clear();
    held[1]();
    expect(await first).toEqual({ error: 'pull refused' });
    expect(await second).toEqual({ ok: true });
    expect(argLists().map(([command]) => command).filter((command) => !['symbolic-ref', 'rev-parse'].includes(command)))
      .toEqual(['pull', 'rebase', 'add', 'diff', 'pull', 'push']);
  });

  it('resolves a synced file\'s path inside the shared workspace', () => {
    const sync = new GitSync(makeWorkspace());
    expect(sync.workspaceFilePath('notes/todo.md')).toBe(`/repo/.janissary/workspace/${SYNC_WORKSPACE_NAME}/notes/todo.md`);
  });

  it('provisions the shared worktree lazily exactly once for concurrent opens', async () => {
    const workspace = makeWorkspace();
    const sync = new GitSync(workspace);
    const [a, b] = await Promise.all([sync.openSync(), sync.openSync()]);
    expect(workspace.createWorktree).toHaveBeenCalledTimes(1);
    expect(workspace.createWorktree).toHaveBeenCalledWith('git-sync');
    expect(a).toEqual({ dir: '/repo/.janissary/workspace/git-sync' });
    expect(b).toEqual(a);
  });

  it('retries a synchronous workspace creation error', async () => {
    const createWorktree = vi.fn()
      .mockReturnValueOnce({ error: 'no repo' })
      .mockReturnValue({ dir: '/repo/.janissary/workspace/git-sync', ready: Promise.resolve() });
    const workspace = { createWorktree, remove: vi.fn() } as unknown as WorkspaceManager;
    const sync = new GitSync(workspace);
    expect(await sync.openSync()).toEqual({ error: 'no repo' });
    expect(calls).toHaveLength(0);
    expect(await sync.openSync()).toEqual({ dir: '/repo/.janissary/workspace/git-sync' });
    expect(createWorktree).toHaveBeenCalledTimes(2);
  });

  it('cleans up a shared worktree failure once and provisions again on retry', async () => {
    const dir = '/repo/.janissary/workspace/git-sync';
    const createWorktree = vi.fn()
      .mockReturnValueOnce({ dir, ready: Promise.reject(new Error('worktree failed')) })
      .mockReturnValue({ dir, ready: Promise.resolve() });
    const remove = vi.fn();
    const workspace = { createWorktree, remove } as unknown as WorkspaceManager;
    const sync = new GitSync(workspace);
    const results = await Promise.all([sync.openSync(), sync.openSync()]);
    expect(results).toEqual([{ error: 'worktree failed' }, { error: 'worktree failed' }]);
    expect(createWorktree).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledExactlyOnceWith(dir);
    expect(await sync.openSync()).toEqual({ dir });
    expect(createWorktree).toHaveBeenCalledTimes(2);
  });

  it('the pull-only cycle pulls/rebases without committing or pushing', async () => {
    const sync = new GitSync(makeWorkspace());
    const result = await sync.openSync();
    expect(result).toEqual({ dir: '/repo/.janissary/workspace/git-sync' });
    const commands = argLists().map((a) => a[0]);
    expect(commands).toContain('pull');
    expect(commands).not.toContain('commit');
    expect(commands).not.toContain('push');
  });

  it('a save cycle commits with sync: <filename>, pulls/rebases, then pushes, in order', async () => {
    failPatterns = [['diff', '--cached', '--quiet']];
    const summary = '1 file changed, 1 insertion(+)';
    stdoutFor = { 'commit -m sync: bugs.md -- bugs.md': `[detached HEAD abc1234] sync: bugs.md\n ${summary}\n` };
    const sync = new GitSync(makeWorkspace());
    expect(await sync.saveSync('bugs.md')).toEqual({ ok: true, commitSummary: summary });
    const commands = argLists().map((a) => a.join(' '));
    const commitIndex = commands.findIndex((c) => c.startsWith('commit'));
    const pullIndex = commands.findIndex((c) => c.startsWith('pull'));
    const pushIndex = commands.findIndex((c) => c.startsWith('push'));
    expect(commands[commitIndex]).toContain('sync: bugs.md');
    expect(commitIndex).toBeLessThan(pullIndex);
    expect(pullIndex).toBeLessThan(pushIndex);
  });

  it('uses the saved file\'s name in the commit message', async () => {
    failPatterns = [['diff', '--cached', '--quiet']];
    const sync = new GitSync(makeWorkspace());
    await sync.saveSync('/repo/.janissary/workspace/git-sync/product/notes.md');
    const commands = argLists().map((a) => a.join(' '));
    const commitCommand = commands.find((c) => c.startsWith('commit'));
    expect(commitCommand).toContain('sync: notes.md');
  });

  it('stages, checks, and commits only the saved file, never the rest of the shared worktree', async () => {
    const file = '/repo/.janissary/workspace/git-sync/product/backlog/bugs.md';
    failPatterns = [['diff', '--cached', '--quiet']];
    const sync = new GitSync(makeWorkspace());
    await sync.saveSync(file);
    const lists = argLists();
    expect(lists).toContainEqual(['add', '-A', '--', file]);
    expect(lists).toContainEqual(['diff', '--cached', '--quiet', '--', file]);
    expect(lists).toContainEqual(['commit', '-m', 'sync: bugs.md', '--', file]);
    expect(lists.some((args) => args[0] === 'add' && !args.includes(file))).toBe(false);
  });

  it('skips the commit when there is nothing staged', async () => {
    const sync = new GitSync(makeWorkspace());
    expect(await sync.saveSync('bugs.md')).toEqual({ ok: true });
    const commands = argLists().map((a) => a[0]);
    expect(commands).not.toContain('commit');
    expect(commands).toContain('push');
  });

  it('does not treat a failed diff command as evidence that changes need committing', async () => {
    hardFailPatterns = [['diff', '--cached', '--quiet']];
    const sync = new GitSync(makeWorkspace());
    expect(await sync.saveSync('bugs.md')).toEqual({ error: expect.stringContaining('diff') });
    expect(argLists().map(([command]) => command)).not.toContain('commit');
    expect(argLists().map(([command]) => command)).not.toContain('pull');
  });

  it('bounds every git command, including branch discovery and recovery', async () => {
    failPatterns = [['diff', '--cached', '--quiet'], ['pull', '--rebase', '--autostash', 'origin', 'master']];
    const sync = new GitSync(makeWorkspace());
    await sync.saveSync('bugs.md');
    expect(calls.every(({ options }) => options.timeout === 60_000)).toBe(true);
  });

  it('preserves the local commit and reports an error when a save pull fails', async () => {
    failPatterns = [['diff', '--cached', '--quiet'], ['pull', '--rebase', '--autostash', 'origin', 'master']];
    const sync = new GitSync(makeWorkspace());
    const result = await sync.saveSync('bugs.md');
    const commands = argLists().map((a) => a.join(' '));
    expect(result).toEqual({ error: expect.stringContaining('pull') });
    expect(commands.some((command) => command.startsWith('commit'))).toBe(true);
    expect(commands).toContain('rebase --abort');
    expect(commands.some((command) => command.startsWith('fetch'))).toBe(false);
    expect(commands.some((command) => command.startsWith('reset'))).toBe(false);
    expect(commands.some((command) => command.startsWith('push'))).toBe(false);
  });

  it('surfaces a push failure as an error result', async () => {
    failPatterns = [['diff', '--cached', '--quiet'], ['push', '--no-verify', 'origin', 'HEAD:master']];
    const sync = new GitSync(makeWorkspace());
    const result = await sync.saveSync('bugs.md');
    expect(result).toEqual({ error: expect.stringContaining('push') });
  });

  it('pushes with --no-verify so the project\'s push hooks are skipped', async () => {
    failPatterns = [['diff', '--cached', '--quiet']];
    const sync = new GitSync(makeWorkspace());
    expect(await sync.saveSync('bugs.md')).toEqual({ ok: true, commitSummary: '' });
    const pushCall = calls.find((c) => c.args[0] === 'push');
    expect(pushCall?.args).toEqual(['push', '--no-verify', 'origin', 'HEAD:master']);
  });

  it('passes GH_TOKEN and disables terminal prompts for both pull and push', async () => {
    failPatterns = [['diff', '--cached', '--quiet']];
    const sync = new GitSync(makeWorkspace());
    await sync.saveSync('bugs.md');
    const pullCall = calls.find((c) => c.args[0] === 'pull');
    const pushCall = calls.find((c) => c.args[0] === 'push');
    expect(pullCall?.options.env).toMatchObject({ GH_TOKEN: 'test-token', GIT_TERMINAL_PROMPT: '0' });
    expect(pushCall?.options.env).toMatchObject({ GH_TOKEN: 'test-token', GIT_TERMINAL_PROMPT: '0' });
  });
});

describe('GitSync sync branch', () => {
  it('pulls from and pushes to the remote\'s detected default branch', async () => {
    stdoutFor = { [ORIGIN_HEAD]: 'refs/remotes/origin/main\n' };
    failPatterns = [['diff', '--cached', '--quiet']];
    const sync = new GitSync(makeWorkspace());
    expect(await sync.saveSync('bugs.md')).toMatchObject({ ok: true });
    const commands = commandLines();
    expect(commands).toContain('pull --rebase --autostash origin main');
    expect(commands).toContain('push --no-verify origin HEAD:main');
    expect(commands.some((c) => c.includes('master'))).toBe(false);
    const pullCall = calls.find((c) => c.args[0] === 'pull');
    const pushCall = calls.find((c) => c.args[0] === 'push');
    expect(pullCall?.options.env?.GH_TOKEN).toBe('test-token');
    expect(pushCall?.options.env?.GH_TOKEN).toBe('test-token');
  });

  it('falls back to the worktree\'s checked-out branch when origin/HEAD is not set', async () => {
    stdoutFor = { [CURRENT_BRANCH]: 'trunk\n' };
    const sync = new GitSync(makeWorkspace());
    await sync.saveSync('bugs.md');
    const commands = commandLines();
    expect(commands).toContain('pull --rebase --autostash origin trunk');
    expect(commands).toContain('push --no-verify origin HEAD:trunk');
  });

  it('falls back to master for a detached worktree with no origin/HEAD', async () => {
    stdoutFor = { [CURRENT_BRANCH]: 'HEAD\n' };
    const sync = new GitSync(makeWorkspace());
    await sync.saveSync('bugs.md');
    const commands = commandLines();
    expect(commands).toContain('pull --rebase --autostash origin master');
    expect(commands).toContain('push --no-verify origin HEAD:master');
  });

  it('resolves the branch once for every later cycle on the same worktree', async () => {
    stdoutFor = { [ORIGIN_HEAD]: 'refs/remotes/origin/main\n' };
    const sync = new GitSync(makeWorkspace());
    await Promise.all([sync.openSync(), sync.openSync()]);
    await sync.saveSync('bugs.md');
    const commands = commandLines();
    expect(commands.filter((c) => c === ORIGIN_HEAD)).toHaveLength(1);
    expect(commands.filter((c) => c === 'pull --rebase --autostash origin main')).toHaveLength(3);
  });

  it('resolves the branch of a retried worktree after a failed provision', async () => {
    stdoutFor = { [ORIGIN_HEAD]: 'refs/remotes/origin/main\n' };
    const dir = '/repo/.janissary/workspace/git-sync';
    const createWorktree = vi.fn()
      .mockReturnValueOnce({ dir, ready: Promise.reject(new Error('worktree failed')) })
      .mockReturnValue({ dir, ready: Promise.resolve() });
    const sync = new GitSync({ createWorktree, remove: vi.fn() } as unknown as WorkspaceManager);
    expect(await sync.openSync()).toEqual({ error: 'worktree failed' });
    expect(commandLines()).not.toContain(ORIGIN_HEAD);
    expect(await sync.openSync()).toEqual({ dir });
    expect(commandLines()).toEqual([ORIGIN_HEAD, 'pull --rebase --autostash origin main']);
  });
});
