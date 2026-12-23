import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRepo, git, gitEnv, writeFile } from './git-fixture.mjs';
import { scriptPath } from './script-path.mjs';

const runner = scriptPath('run.mjs');
const report = 'product/research/research report.md';
const backlog = 'product/backlog/research.md';
const reportText = '# Research result\n';
const backlogText = '## ready\n\n- Keep this question\n';

function run(repo, ...args) {
  return spawnSync(process.execPath, [runner, 'pr-commit', ...args], { cwd: repo, env: gitEnv, encoding: 'utf8' });
}

function blob(repo, bytes) {
  const result = spawnSync('git', ['hash-object', '--no-filters', '--stdin'], { cwd: repo, env: gitEnv, encoding: 'utf8', input: bytes });
  expect(result.status, `command failed: ${result.stderr}`).toBe(0);
  return result.stdout.trim();
}

describe('pr-commit guarded research publication', () => {
  let root;
  let repo;
  let remote;
  let base;
  let approvals;

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'pr-research-remote-'));
    remote = path.join(root, 'remote.git');
    repo = createRepo('pr-research-clone-', ['README.md', backlog]);
    git(root, ['init', '--quiet', '--bare', '--initial-branch=master', remote]);
    git(repo, ['remote', 'add', 'origin', remote]);
    git(repo, ['push', '--quiet', '-u', 'origin', 'master']);
    base = git(repo, ['rev-parse', 'HEAD']).trim();
    approvals = [base, report, blob(repo, reportText), blob(repo, backlogText)];
    writeFile(repo, report, reportText);
    writeFile(repo, backlog, backlogText);
  });

  afterEach(() => {
    if (repo) rmSync(repo, { recursive: true, force: true });
    if (root) rmSync(root, { recursive: true, force: true });
  });

  const subject = 'docs(research): answer a product question';
  const localHead = () => git(repo, ['rev-parse', 'HEAD']).trim();
  const publishedHead = () => git(remote, ['rev-parse', 'master']).trim();
  const commitResearch = () => run(repo, '--research', ...approvals, subject);
  const publishResearch = (original = localHead()) => run(repo, '--push-research', ...approvals, original);

  function expectRefused(result, reason, expectedLocal = base, expectedRemote = base) {
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(reason);
    expect(localHead()).toBe(expectedLocal);
    expect(publishedHead()).toBe(expectedRemote);
    expect(existsSync(path.join(repo, '.git/index.lock'))).toBe(false);
  }

  function advanceRemote(file, content) {
    const upstream = path.join(root, 'upstream');
    git(root, ['clone', '--quiet', remote, upstream]);
    writeFile(upstream, file, content);
    git(upstream, ['add', '--', file]);
    git(upstream, ['commit', '--quiet', '-m', 'docs: upstream change']);
    git(upstream, ['push', '--quiet', 'origin', 'master']);
    return publishedHead();
  }

  it('refuses a local master that moved since the approvals were captured', () => {
    git(repo, ['commit', '--quiet', '--allow-empty', '-m', 'chore: concurrent commit']);
    const concurrent = localHead();

    expectRefused(commitResearch(), 'local master head changed', concurrent);
    expect(git(repo, ['status', '--short'])).toContain('?? product/research/');
  });

  it('preserves an unrelated staged edit when the guarded commit stops', () => {
    writeFile(repo, 'README.md', 'concurrent staged edit\n');
    git(repo, ['add', 'README.md']);
    const index = readFileSync(path.join(repo, '.git/index'));

    expectRefused(commitResearch(), 'index already contains staged changes');
    expect(readFileSync(path.join(repo, '.git/index'))).toEqual(index);
    expect(git(repo, ['show', ':README.md'])).toBe('concurrent staged edit\n');
  });

  it('leaves an in-progress merge alone even when the index matches the original base', () => {
    writeFile(repo, '.git/MERGE_HEAD', `${base}\n`);

    expectRefused(commitResearch(), 'Git operation is already in progress');
    expect(readFileSync(path.join(repo, '.git/MERGE_HEAD'), 'utf8')).toBe(`${base}\n`);
  });

  it('refuses an unrelated file that arrived after preflight', () => {
    writeFile(repo, 'late.md', 'unrelated late edit\n');

    expectRefused(commitResearch(), 'outside the approved research paths');
    expect(git(repo, ['status', '--short'])).toContain('?? late.md');
    expect(git(repo, ['diff', '--cached', '--name-only'])).toBe('');
  });

  it.each([report, backlog])('refuses changed bytes at an approved path (%s)', (file) => {
    writeFile(repo, file, 'late edit to an approved path\n');

    expectRefused(commitResearch(), `approved contents changed at ${file}`);
    expect(readFileSync(path.join(repo, file), 'utf8')).toBe('late edit to an approved path\n');
    expect(git(repo, ['diff', '--cached', '--name-only'])).toBe('');
  });

  it('stops on a staging error without staging the backlog removal', () => {
    writeFile(repo, '.git/info/exclude', '/product/research/\n');

    expectRefused(commitResearch(), 'ignored');
    expect(git(repo, ['diff', '--cached', '--name-only'])).toBe('');
    expect(readFileSync(path.join(repo, backlog), 'utf8')).toBe(backlogText);
  });

  it('commits and publishes the exact report and backlog together', () => {
    const committed = commitResearch();
    expect(committed.status, `commit failed: ${committed.stderr}`).toBe(0);
    expect(committed.stdout).toContain(`Verified research commit: ${localHead()}`);
    expect(git(repo, ['status', '--porcelain'])).toBe('');
    expect(publishedHead()).toBe(base);
    const pushed = publishResearch();

    expect(pushed.status, `push failed: ${pushed.stderr}`).toBe(0);
    expect(pushed.stdout).toContain('Push: pushed');
    expect(publishedHead()).toBe(localHead());
    expect(git(remote, ['rev-parse', 'master^']).trim()).toBe(base);
    expect(git(remote, ['diff', '--name-only', base, 'master']).trim().split('\n')).toEqual([backlog, report]);
    expect(git(remote, ['show', `master:${report}`])).toBe(reportText);
    expect(git(remote, ['show', `master:${backlog}`])).toBe(backlogText);
  });

  it('retries a rejected publication with the same verified commit once the remote accepts writes', () => {
    const hook = path.join(remote, 'hooks', 'pre-receive');
    writeFile(remote, 'hooks/pre-receive', '#!/bin/sh\nexit 1\n');
    chmodSync(hook, 0o755);
    const committed = commitResearch();
    expect(committed.status, `commit failed: ${committed.stderr}`).toBe(0);
    const commit = localHead();

    const rejected = publishResearch(commit);
    expect(rejected.status).toBe(1);
    expect(localHead()).toBe(commit);
    expect(publishedHead()).toBe(base);

    rmSync(hook);
    const pushed = publishResearch(commit);
    expect(pushed.status, `push failed: ${pushed.stderr}`).toBe(0);
    expect(pushed.stdout).toContain('Push: pushed');
    expect(publishedHead()).toBe(commit);
    expect(git(remote, ['rev-parse', 'master^']).trim()).toBe(base);
    expect(git(remote, ['diff', '--name-only', base, 'master']).trim().split('\n')).toEqual([backlog, report]);
    expect(git(remote, ['show', `master:${report}`])).toBe(reportText);
    expect(git(remote, ['show', `master:${backlog}`])).toBe(backlogText);
  });

  it('publishes only the report when the run did not remove an entry', () => {
    writeFile(repo, backlog, git(repo, ['show', `HEAD:${backlog}`]));
    approvals[3] = '-';
    const committed = commitResearch();
    expect(committed.status, `commit failed: ${committed.stderr}`).toBe(0);
    const pushed = publishResearch();

    expect(pushed.status, `push failed: ${pushed.stderr}`).toBe(0);
    expect(git(remote, ['diff', '--name-only', base, 'master']).trim()).toBe(report);
  });

  it('publishes just the removal when the approved report already matches master', () => {
    git(repo, ['add', '--', report]);
    git(repo, ['commit', '--quiet', '-m', 'docs: save report']);
    git(repo, ['push', '--quiet', 'origin', 'master']);
    base = localHead();
    approvals[0] = base;
    const committed = commitResearch();
    expect(committed.status, `commit failed: ${committed.stderr}`).toBe(0);
    const pushed = publishResearch();

    expect(pushed.status, `push failed: ${pushed.stderr}`).toBe(0);
    expect(git(remote, ['diff', '--name-only', base, 'master']).trim()).toBe(backlog);
    expect(git(remote, ['show', `master:${report}`])).toBe(reportText);
  });

  it('preserves work arriving after staging and refuses to publish', () => {
    writeFile(repo, '.git/hooks/pre-commit', '#!/bin/sh\nprintf "late edit\\n" > late.md\n');
    git(repo, ['config', 'core.hooksPath', '.git/hooks']);
    chmodSync(path.join(repo, '.git/hooks/pre-commit'), 0o755);
    const committed = commitResearch();
    expect(committed.status, `commit failed: ${committed.stderr}`).toBe(0);
    const commit = localHead();
    expect(git(repo, ['diff', '--name-only', base, commit]).trim().split('\n')).toEqual([backlog, report]);

    expectRefused(publishResearch(), 'checkout changed before research publication', commit);
    expect(readFileSync(path.join(repo, 'late.md'), 'utf8')).toBe('late edit\n');
  });

  it('rolls back a guarded commit rejected after a hook stages an extra file', () => {
    writeFile(repo, '.git/hooks/pre-commit', '#!/bin/sh\nprintf "extra staged by hook\\n" > extra.md\ngit add -- extra.md\n');
    git(repo, ['config', 'core.hooksPath', '.git/hooks']);
    chmodSync(path.join(repo, '.git/hooks/pre-commit'), 0o755);
    const index = readFileSync(path.join(repo, '.git/index'));

    expectRefused(commitResearch(), 'commit or staging index differs from the verified tree');
    expect(readFileSync(path.join(repo, '.git/index'))).toEqual(index);
    expect(readFileSync(path.join(repo, report), 'utf8')).toBe(reportText);
    expect(readFileSync(path.join(repo, backlog), 'utf8')).toBe(backlogText);
    expect(readFileSync(path.join(repo, 'extra.md'), 'utf8')).toBe('extra staged by hook\n');
  });

  it('rebases over unrelated remote work and verifies the single outgoing commit', () => {
    const committed = commitResearch();
    expect(committed.status, `commit failed: ${committed.stderr}`).toBe(0);
    const upstream = advanceRemote('upstream.md', 'remote work\n');
    const pushed = publishResearch();

    expect(pushed.status, `push failed: ${pushed.stderr}`).toBe(0);
    expect(pushed.stdout).toContain('Push: rebased onto origin then pushed');
    expect(git(remote, ['rev-parse', 'master^']).trim()).toBe(upstream);
    expect(git(remote, ['diff', '--name-only', upstream, 'master']).trim().split('\n')).toEqual([backlog, report]);
    expect(git(remote, ['show', 'master:upstream.md'])).toBe('remote work\n');
  });

  it('aborts a guarded rebase stopped by a failing hook', () => {
    const committed = commitResearch();
    expect(committed.status, `commit failed: ${committed.stderr}`).toBe(0);
    const commit = localHead();
    const upstream = advanceRemote('upstream.md', 'remote work\n');
    writeFile(repo, '.git/hooks/prepare-commit-msg', '#!/bin/sh\necho "rebase blocked by hook" >&2\nexit 1\n');
    git(repo, ['config', 'core.hooksPath', '.git/hooks']);
    chmodSync(path.join(repo, '.git/hooks/prepare-commit-msg'), 0o755);

    expectRefused(publishResearch(), 'rebase blocked by hook', commit, upstream);
    expect(git(repo, ['status', '--porcelain'])).toBe('');
    expect(existsSync(path.join(repo, '.git/rebase-merge'))).toBe(false);
    expect(existsSync(path.join(repo, '.git/rebase-apply'))).toBe(false);
  });

  it('refuses to rebase over a remote change to an approved path', () => {
    const committed = commitResearch();
    expect(committed.status, `commit failed: ${committed.stderr}`).toBe(0);
    const commit = localHead();
    const upstream = advanceRemote(report, 'other research report\n');

    expectRefused(publishResearch(), 'remote changed an approved research path', commit, upstream);
    expect(git(remote, ['show', `master:${report}`])).toBe('other research report\n');
  });

  it('continues to stage all changes in ordinary Quick Commit mode', () => {
    writeFile(repo, 'extra.md', 'ordinary change\n');
    const result = run(repo, 'docs: update project notes', 'Update all local notes.');

    expect(result.status, `command failed: ${result.stderr}`).toBe(0);
    expect(git(repo, ['diff', '--name-only', base, 'HEAD']).trim().split('\n')).toEqual(['extra.md', backlog, report]);
    expect(git(repo, ['log', '-1', '--format=%s%n%b']).trim()).toBe('docs: update project notes\nUpdate all local notes.');
  });
});
