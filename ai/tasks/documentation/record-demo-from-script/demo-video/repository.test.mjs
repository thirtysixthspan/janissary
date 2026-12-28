import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { commitFiles, createRepo, git, gitEnv, writeFile } from '../../../../../scripts/git-fixture.mjs';
import { checkPrerequisites, ensureDemosIgnored, listDemos, pullDemos, pushDemos, resolveRepository } from './repository.mjs';

const REPOSITORY = 'testowner/testdemos';
const CANONICAL_URL = `https://github.com/${REPOSITORY}.git`;
const ENDPOINT_SECRET = 'browser-endpoint-secret-value';
const NO_DEFAULT_MESSAGE = 'No demo repository is set, and this project\'s origin isn\'t on GitHub. Add "demos": { "repository": "owner/name" } to .janissary/config.json and restart Janissary.';
const ACCESS_MESSAGE = `Can't read and write ${REPOSITORY}. Create it if it doesn't exist, and give the project's GitHub token read and write access to its contents.`;
const CANNOT_READ_MESSAGE = 'Can\'t read the attached Playwright version. Update Janissary, install the matching Chromium and restart.';

const cleanups = [];

function track(root) {
  cleanups.push(root);
  return root;
}

function makePlaywrightClient(version) {
  const root = track(mkdtempSync(path.join(os.tmpdir(), 'demo-video-playwright-')));
  const packageDirectory = path.join(root, 'node_modules', 'playwright');
  mkdirSync(packageDirectory, { recursive: true });
  writeFileSync(path.join(packageDirectory, 'package.json'), `${JSON.stringify({ name: 'playwright', version })}\n`);
  const entry = path.join(packageDirectory, 'index.js');
  writeFileSync(entry, '// playwright client entry\n');
  return entry;
}

function makeNestedPlaywrightClient(nearestPackageText) {
  const root = track(mkdtempSync(path.join(os.tmpdir(), 'demo-video-playwright-nested-')));
  const outerDirectory = path.join(root, 'node_modules');
  const packageDirectory = path.join(outerDirectory, 'playwright');
  const entryDirectory = path.join(packageDirectory, 'lib');
  mkdirSync(entryDirectory, { recursive: true });
  writeFileSync(path.join(outerDirectory, 'package.json'), `${JSON.stringify({ name: 'above-playwright', version: '1.66.1' })}\n`);
  writeFileSync(path.join(packageDirectory, 'package.json'), nearestPackageText);
  const entry = path.join(entryDirectory, 'index.js');
  writeFileSync(entry, '// playwright client entry\n');
  return entry;
}


function baseEnv(overrides = {}) {
  return {
    ...gitEnv,
    JANISSARY_BROWSER_WS_ENDPOINT: `ws://127.0.0.1:9/${ENDPOINT_SECRET}`,
    JANISSARY_DEMOS_REPOSITORY: REPOSITORY,
    JANISSARY_PLAYWRIGHT: makePlaywrightClient('1.66.1'),
    ...overrides,
  };
}

function withoutEnv(env, key) {
  const copy = { ...env };
  delete copy[key];
  return copy;
}

function thrownBy(action) {
  try {
    action();
  } catch (error) {
    return error;
  }
  throw new Error('expected the action to throw');
}

function realGit(args, options = {}) {
  const result = spawnSync('git', args, { cwd: options.cwd, env: gitEnv, encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', error: result.error };
}

function makeRunner(config = {}) {
  const calls = [];
  const runner = (command, args, options = {}) => {
    calls.push({ args: [...args], command, cwd: options.cwd });
    if (command === 'ffmpeg' || command === 'ffprobe') {
      const status = config.tools?.[command];
      return { status: status ?? 0, stdout: `${command} version fake\n`, stderr: '' };
    }
    if (command !== 'git') return { status: 0, stdout: '', stderr: '' };
    if (args.includes('ls-remote')) return config.lsRemote ?? { status: 0, stdout: '0123456789abcdef0123456789abcdef01234567\tHEAD\n', stderr: '' };
    if (args.includes('push')) {
      if (config.push) return config.push;
      if (config.realPush) return realGit(args.map((arg) => (arg === CANONICAL_URL ? `file://${config.bare}` : arg)), options);
      return { status: 0, stdout: '', stderr: '' };
    }
    if (args.includes('clone')) {
      if (config.cloneFails) return { status: 128, stdout: '', stderr: 'clone failed with secret stderr' };
      return realGit(args.map((arg) => (arg === CANONICAL_URL ? `file://${config.bare}` : arg)), options);
    }
    if (args.includes('fetch')) return realGit(args.map((arg) => (arg === 'origin' ? `file://${config.bare}` : arg)), options);
    if (args.includes('remote.origin.url')) {
      return config.demosOrigin === null ? { status: 1, stdout: '', stderr: '' } : { status: 0, stdout: `${config.demosOrigin ?? CANONICAL_URL}\n`, stderr: '' };
    }
    if (args.includes('remote') && args.includes('get-url')) {
      if (args.includes('-C')) {
        const expandedOrigin = config.demosExpandedOrigin ?? config.demosOrigin;
        return expandedOrigin === null ? { status: 1, stdout: '', stderr: '' } : { status: 0, stdout: `${expandedOrigin ?? CANONICAL_URL}\n`, stderr: '' };
      }
      return config.workspaceOrigin ? { status: 0, stdout: `${config.workspaceOrigin}\n`, stderr: '' } : { status: 1, stdout: '', stderr: '' };
    }
    if (args.includes('add') && config.addFails) return { status: 1, stdout: '', stderr: 'add failed' };
    if (args.includes('diff') && config.diffFails) return { status: 1, stdout: '', stderr: 'diff failed' };
    if (args.includes('commit') && config.commitFails) return { status: 1, stdout: '', stderr: 'commit failed' };
    return realGit(args, options);
  };
  runner.calls = calls;
  return runner;
}

function fakeOriginRunner(origin) {
  const calls = [];
  const runner = (command, args) => {
    calls.push({ args: [...args], command });
    if (command === 'git' && args.includes('get-url')) {
      return origin === null ? { status: 1, stdout: '', stderr: '' } : { status: 0, stdout: `${origin}\n`, stderr: '' };
    }
    return { status: 0, stdout: '', stderr: '' };
  };
  runner.calls = calls;
  return runner;
}

function makeBareRemote(files = ['README.md', 'alpha/script.md'], branch = 'master') {
  const src = track(createRepo('demo-video-remote-src-', files));
  const parent = track(mkdtempSync(path.join(os.tmpdir(), 'demo-video-remote-')));
  const bare = path.join(parent, 'bare.git');
  git(parent, ['init', '--bare', '--quiet', `--initial-branch=${branch}`, bare]);
  git(src, ['push', '--quiet', bare, `master:${branch}`]);
  return { bare, branch, src };
}

function advanceRemote(remote, files) {
  commitFiles(remote.src, files, 'feat: advance remote');
  git(remote.src, ['push', '--quiet', remote.bare, `master:${remote.branch}`]);
  return git(remote.bare, ['rev-parse', 'HEAD']).trim();
}

function makeWorkspace() {
  return track(createRepo('demo-video-workspace-', ['README.md']));
}

function plainRoot() {
  return track(mkdtempSync(path.join(os.tmpdir(), 'demo-video-root-')));
}

function cloneInto(root, bare, shallow = true) {
  const demos = path.join(root, 'demos');
  git(root, shallow ? ['clone', '--depth', '1', '--quiet', `file://${bare}`, demos] : ['clone', '--quiet', `file://${bare}`, demos]);
  return demos;
}

function headOf(directory) {
  return git(directory, ['rev-parse', 'HEAD']).trim();
}

function latestSubject(directory) {
  return git(directory, ['log', '-1', '--format=%s']).trim();
}

function latestFiles(directory) {
  return git(directory, ['show', '--name-only', '--format=', 'HEAD']).split('\n').map((line) => line.trim()).filter((line) => line !== '');
}

function isShallow(directory) {
  return git(directory, ['rev-parse', '--is-shallow-repository']).trim() === 'true';
}

afterEach(() => {
  for (const root of cleanups) rmSync(root, { force: true, recursive: true });
  cleanups.length = 0;
});

describe('repository resolution', () => {
  it('lets the set repository win over an absent origin', () => {
    const runner = fakeOriginRunner(null);
    const resolved = resolveRepository(plainRoot(), baseEnv(), runner);
    expect(resolved).toEqual({ name: 'testdemos', owner: 'testowner', repository: REPOSITORY, url: CANONICAL_URL });
    expect(runner.calls.filter((call) => call.args.includes('get-url'))).toEqual([]);
  });

  it('lets the set repository win over an off-GitHub origin', () => {
    const runner = fakeOriginRunner('https://gitlab.com/someone/project.git');
    const resolved = resolveRepository(plainRoot(), baseEnv(), runner);
    expect(resolved.repository).toBe(REPOSITORY);
  });

  it('treats a malformed setting as absent and derives from origin', () => {
    const runner = fakeOriginRunner('git@github.com:downowner/down-project.git');
    const resolved = resolveRepository(plainRoot(), baseEnv({ JANISSARY_DEMOS_REPOSITORY: 'not-a-repository' }), runner);
    expect(resolved).toEqual({ name: 'down-project-demos', owner: 'downowner', repository: 'downowner/down-project-demos', url: 'https://github.com/downowner/down-project-demos.git' });
  });

  it('treats a dot-only owner setting as absent and derives from origin', () => {
    for (const owner of ['.', '..', '...']) {
      const runner = fakeOriginRunner('git@github.com:downowner/down-project.git');
      const resolved = resolveRepository(plainRoot(), baseEnv({ JANISSARY_DEMOS_REPOSITORY: `${owner}/evil` }), runner);
      expect(resolved).toEqual({ name: 'down-project-demos', owner: 'downowner', repository: 'downowner/down-project-demos', url: 'https://github.com/downowner/down-project-demos.git' });
    }
  });

  it('stops with the pinned message for an origin with a dot-only owner', () => {
    const origins = [
      'git@github.com:./evil.git',
      'git@github.com:../evil.git',
      'git@github.com:.../evil.git',
      'https://github.com/.../evil.git',
    ];
    for (const origin of origins) {
      const error = thrownBy(() => resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), fakeOriginRunner(origin)));
      expect(error.message).toBe(NO_DEFAULT_MESSAGE);
    }
  });

  it('accepts an owner containing dots but not made only of dots', () => {
    for (const owner of ['.a', 'a.', 'a.b']) {
      const runner = fakeOriginRunner(null);
      const resolved = resolveRepository(plainRoot(), baseEnv({ JANISSARY_DEMOS_REPOSITORY: `${owner}/evil` }), runner);
      expect(resolved).toEqual({ name: 'evil', owner, repository: `${owner}/evil`, url: `https://github.com/${owner}/evil.git` });
    }
  });

  it('derives the default from an HTTPS origin with .git stripped', () => {
    const runner = fakeOriginRunner('https://github.com/DownOwner/down-project.git');
    const resolved = resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), runner);
    expect(resolved).toEqual({ name: 'down-project-demos', owner: 'DownOwner', repository: 'DownOwner/down-project-demos', url: 'https://github.com/DownOwner/down-project-demos.git' });
  });

  it('derives the default from an HTTPS origin without a .git suffix', () => {
    const runner = fakeOriginRunner('https://github.com/owner/project');
    const resolved = resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), runner);
    expect(resolved).toEqual({ name: 'project-demos', owner: 'owner', repository: 'owner/project-demos', url: 'https://github.com/owner/project-demos.git' });
  });

  it('derives the default from an HTTPS origin with a trailing slash', () => {
    const runner = fakeOriginRunner('https://github.com/owner/project.git/');
    const resolved = resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), runner);
    expect(resolved.repository).toBe('owner/project-demos');
  });

  it('derives the default from a scp-like SSH origin', () => {
    const runner = fakeOriginRunner('git@github.com:owner/project.git');
    const resolved = resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), runner);
    expect(resolved.repository).toBe('owner/project-demos');
  });

  it('derives the default from an ssh:// origin', () => {
    const runner = fakeOriginRunner('ssh://git@github.com/owner/project.git');
    const resolved = resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), runner);
    expect(resolved.repository).toBe('owner/project-demos');
  });

  it('stops with the pinned message when origin is absent', () => {
    const error = thrownBy(() => resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), fakeOriginRunner(null)));
    expect(error.message).toBe(NO_DEFAULT_MESSAGE);
  });

  it('stops with the pinned message for a non-GitHub host', () => {
    const error = thrownBy(() => resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), fakeOriginRunner('https://gitlab.com/owner/project.git')));
    expect(error.message).toBe(NO_DEFAULT_MESSAGE);
  });

  it('stops with the pinned message for extra origin path segments', () => {
    const error = thrownBy(() => resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), fakeOriginRunner('https://github.com/owner/project/extra')));
    expect(error.message).toBe(NO_DEFAULT_MESSAGE);
  });

  it('stops with the pinned message for an origin with an invalid character in the owner', () => {
    const origins = [
      'https://github.com/own+er/project.git',
      'git@github.com:own+er/project.git',
    ];
    for (const origin of origins) {
      const error = thrownBy(() => resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), fakeOriginRunner(origin)));
      expect(error.message).toBe(NO_DEFAULT_MESSAGE);
    }
  });

  it('stops with the pinned message for an origin with an invalid character in the repository name', () => {
    const origins = [
      'https://github.com/owner/pro+ject.git',
      'git@github.com:owner/pro+ject.git',
    ];
    for (const origin of origins) {
      const error = thrownBy(() => resolveRepository(plainRoot(), withoutEnv(baseEnv(), 'JANISSARY_DEMOS_REPOSITORY'), fakeOriginRunner(origin)));
      expect(error.message).toBe(NO_DEFAULT_MESSAGE);
    }
  });
});

describe('pull prerequisites', () => {
  it('stops naming a missing ffmpeg and clones nothing', () => {
    const root = plainRoot();
    const remote = makeBareRemote();
    const runner = makeRunner({ bare: remote.bare, tools: { ffmpeg: 1 } });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe('ffmpeg is missing from PATH. Install ffmpeg and try again.');
    expect(existsSync(path.join(root, 'demos'))).toBe(false);
    expect(runner.calls.filter((call) => call.args.includes('clone'))).toEqual([]);
  });

  it('stops naming a missing ffprobe and clones nothing', () => {
    const root = plainRoot();
    const remote = makeBareRemote();
    const runner = makeRunner({ bare: remote.bare, tools: { ffprobe: 127 } });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe('ffprobe is missing from PATH. Install ffprobe and try again.');
    expect(existsSync(path.join(root, 'demos'))).toBe(false);
  });

  it('stops with the relaunch remedy when JANISSARY_PLAYWRIGHT is missing and never prints the endpoint', () => {
    const root = plainRoot();
    const runner = makeRunner({ bare: makeBareRemote().bare });
    const error = thrownBy(() => pullDemos(root, withoutEnv(baseEnv(), 'JANISSARY_PLAYWRIGHT'), runner));
    expect(error.message).toContain('JANISSARY_BROWSER_WS_ENDPOINT');
    expect(error.message).toContain('JANISSARY_PLAYWRIGHT');
    expect(error.message).toContain('Relaunch this tab with -b');
    expect(error.message).not.toContain(ENDPOINT_SECRET);
    expect(existsSync(path.join(root, 'demos'))).toBe(false);
  });

  it('stops with the relaunch remedy when the browser endpoint is missing', () => {
    const root = plainRoot();
    const runner = makeRunner({ bare: makeBareRemote().bare });
    const error = thrownBy(() => pullDemos(root, withoutEnv(baseEnv(), 'JANISSARY_BROWSER_WS_ENDPOINT'), runner));
    expect(error.message).toContain('Relaunch this tab with -b');
    expect(existsSync(path.join(root, 'demos'))).toBe(false);
  });

  it('stops naming an attached Playwright below 1.64 with the update remedy', () => {
    const root = plainRoot();
    const runner = makeRunner({ bare: makeBareRemote().bare });
    const env = baseEnv({ JANISSARY_PLAYWRIGHT: makePlaywrightClient('1.63.0') });
    const error = thrownBy(() => pullDemos(root, env, runner));
    expect(error.message).toBe('Attached Playwright version 1.63.0 is below 1.64. Update Janissary, install the matching Chromium and restart.');
    expect(error.message).not.toContain(ENDPOINT_SECRET);
    expect(existsSync(path.join(root, 'demos'))).toBe(false);
  });

  it('accepts an attached Playwright at the 1.64 boundary', () => {
    const runner = (command) => ({ status: 0, stdout: `${command} version\n`, stderr: '' });
    const env = baseEnv({ JANISSARY_PLAYWRIGHT: makePlaywrightClient('1.64.0') });
    expect(checkPrerequisites(env, runner).version).toBe('1.64.0');
  });

  it('accepts an attached Playwright whose entry sits below its package.json', () => {
    const runner = (command) => ({ status: 0, stdout: `${command} version\n`, stderr: '' });
    const nearest = `${JSON.stringify({ name: 'playwright', version: '1.66.1' })}\n`;
    const env = baseEnv({ JANISSARY_PLAYWRIGHT: makeNestedPlaywrightClient(nearest) });
    expect(checkPrerequisites(env, runner).version).toBe('1.66.1');
  });

  it('stops with the cannot-read remedy when the nearest package.json does not parse', () => {
    const runner = (command) => ({ status: 0, stdout: `${command} version\n`, stderr: '' });
    const env = baseEnv({ JANISSARY_PLAYWRIGHT: makeNestedPlaywrightClient('{ not json\n') });
    const error = thrownBy(() => checkPrerequisites(env, runner));
    expect(error.message).toBe(CANNOT_READ_MESSAGE);
    expect(error.message).not.toContain(ENDPOINT_SECRET);
  });

  it('stops with the cannot-read remedy when the nearest version is missing, empty, not a string or not a version', () => {
    const runner = (command) => ({ status: 0, stdout: `${command} version\n`, stderr: '' });
    const nearestManifests = [
      { name: 'playwright' },
      { name: 'playwright', version: '' },
      { name: 'playwright', version: 1661 },
      { name: 'playwright', version: 'unknown' },
    ];
    for (const nearestManifest of nearestManifests) {
      const nearest = `${JSON.stringify(nearestManifest)}\n`;
      const env = baseEnv({ JANISSARY_PLAYWRIGHT: makeNestedPlaywrightClient(nearest) });
      const error = thrownBy(() => checkPrerequisites(env, runner));
      expect(error.message).toBe(CANNOT_READ_MESSAGE);
      expect(error.message).not.toContain(ENDPOINT_SECRET);
    }
  });

});

describe('pull with a local bare remote', () => {
  it('shallow-clones a missing demos/ at the bare remote HEAD with the credential pair', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const runner = makeRunner({ bare: remote.bare });
    const result = pullDemos(root, baseEnv(), runner);
    const demos = path.join(root, 'demos');
    expect(result.action).toBe('cloned');
    expect(result.repository).toBe(REPOSITORY);
    expect(result.demos).toEqual(['alpha']);
    expect(headOf(demos)).toBe(headOf(remote.bare));
    expect(isShallow(demos)).toBe(true);
    expect(readFileSync(path.join(demos, 'alpha', 'script.md'), 'utf8')).toContain('alpha/script.md');
    expect(git(demos, ['config', '--local', '--get-all', 'credential.helper'])).toBe('\n!gh auth git-credential\n');
    const cloneCall = runner.calls.find((call) => call.args.includes('clone'));
    expect(cloneCall.args.slice(0, 5)).toEqual(['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'clone']);
    expect(JSON.stringify(result)).not.toContain(ENDPOINT_SECRET);
  });

  it('updates a clean shallow clone to a newer remote HEAD and stays shallow', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const before = headOf(demos);
    const newer = advanceRemote(remote, ['beta/script.md']);
    expect(newer).not.toBe(before);
    const runner = makeRunner({ bare: remote.bare });
    const result = pullDemos(root, baseEnv(), runner);
    expect(result.action).toBe('updated');
    expect(result.demos).toEqual(['alpha', 'beta']);
    expect(headOf(demos)).toBe(newer);
    expect(isShallow(demos)).toBe(true);
    expect(git(demos, ['remote', 'get-url', 'origin']).trim()).toBe(CANONICAL_URL);
    const fetchCall = runner.calls.find((call) => call.args.includes('fetch'));
    expect(fetchCall.args.slice(0, 4)).toEqual(['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential']);
  });

  it('updates a clean shallow clone whose origin is an SSH URL', () => {
    for (const demosOrigin of ['git@github.com:testowner/testdemos.git', 'ssh://git@github.com/testowner/testdemos.git']) {
      const root = makeWorkspace();
      const remote = makeBareRemote();
      const demos = cloneInto(root, remote.bare);
      const newer = advanceRemote(remote, ['beta/script.md']);
      const runner = makeRunner({ bare: remote.bare, demosOrigin });
      const result = pullDemos(root, baseEnv(), runner);
      expect(result.action).toBe('updated');
      expect(result.demos).toEqual(['alpha', 'beta']);
      expect(headOf(demos)).toBe(newer);
      expect(isShallow(demos)).toBe(true);
      expect(git(demos, ['remote', 'get-url', 'origin']).trim()).toBe(CANONICAL_URL);
      const pushCall = runner.calls.find((call) => call.args.includes('push'));
      expect(pushCall.args).toContain(CANONICAL_URL);
      expect(pushCall.args).not.toContain('origin');
    }
  });

  it('pulls a clean shallow clone whose origin is stored through an insteadOf alias', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const before = headOf(demos);
    const runner = makeRunner({ bare: remote.bare, demosOrigin: 'gh:testowner/testdemos.git', demosExpandedOrigin: CANONICAL_URL });
    const result = pullDemos(root, baseEnv(), runner);
    expect(result.action).toBe('current');
    expect(result.demos).toEqual(['alpha']);
    expect(headOf(demos)).toBe(before);
    expect(git(demos, ['remote', 'get-url', 'origin']).trim()).toBe(CANONICAL_URL);
  });

  it('stops untouched when the expanded origin names another repository', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const before = headOf(demos);
    const runner = makeRunner({ bare: remote.bare, demosOrigin: CANONICAL_URL, demosExpandedOrigin: 'https://github.com/someone/other.git' });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPOSITORY}. Leaving it untouched.`);
    expect(headOf(demos)).toBe(before);
    expect(runner.calls.filter((call) => call.args.includes('fetch') || call.args.includes('clone'))).toEqual([]);
  });

  it('leaves the remote refs unchanged on a successful pull of an existing clone', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const newer = advanceRemote(remote, ['beta/script.md']);
    const refsBefore = git(remote.bare, ['show-ref']);
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const result = pullDemos(root, baseEnv(), runner);
    expect(result.action).toBe('updated');
    expect(result.demos).toEqual(['alpha', 'beta']);
    expect(headOf(demos)).toBe(newer);
    const pushCalls = runner.calls.filter((call) => call.args.includes('push'));
    expect(pushCalls).toHaveLength(1);
    expect(pushCalls[0].args).toContain('--dry-run');
    expect(pushCalls[0].args).toContain(CANONICAL_URL);
    expect(pushCalls[0].args).toContain('HEAD:refs/heads/demo-video-access-check');
    expect(git(remote.bare, ['show-ref'])).toBe(refsBefore);
    expect(() => git(remote.bare, ['show-ref', '--verify', 'refs/heads/demo-video-access-check'])).toThrow();
  });

  it('leaves the remote refs unchanged on a successful fresh clone', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const refsBefore = git(remote.bare, ['show-ref']);
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const result = pullDemos(root, baseEnv(), runner);
    const demos = path.join(root, 'demos');
    expect(result.action).toBe('cloned');
    expect(result.demos).toEqual(['alpha']);
    expect(headOf(demos)).toBe(headOf(remote.bare));
    const pushCalls = runner.calls.filter((call) => call.args.includes('push'));
    expect(pushCalls).toHaveLength(1);
    expect(pushCalls[0].args).toContain('--dry-run');
    expect(pushCalls[0].args).toContain(CANONICAL_URL);
    expect(pushCalls[0].args).toContain('HEAD:refs/heads/demo-video-access-check');
    expect(git(remote.bare, ['show-ref'])).toBe(refsBefore);
    expect(() => git(remote.bare, ['show-ref', '--verify', 'refs/heads/demo-video-access-check'])).toThrow();
  });

  it('reports current and moves nothing on a rerun at the remote HEAD', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const before = headOf(demos);
    const result = pullDemos(root, baseEnv(), makeRunner({ bare: remote.bare }));
    expect(result.action).toBe('current');
    expect(headOf(demos)).toBe(before);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
  });

  it('updates a clean shallow clone of a remote whose default branch is main', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'alpha/script.md'], 'main');
    const demos = cloneInto(root, remote.bare);
    expect(git(demos, ['branch', '--show-current']).trim()).toBe('main');
    const before = headOf(demos);
    const newer = advanceRemote(remote, ['beta/script.md']);
    expect(newer).not.toBe(before);
    const runner = makeRunner({ bare: remote.bare });
    const result = pullDemos(root, baseEnv(), runner);
    expect(result.action).toBe('updated');
    expect(result.demos).toEqual(['alpha', 'beta']);
    expect(headOf(demos)).toBe(newer);
    expect(headOf(demos)).toBe(headOf(remote.bare));
    expect(isShallow(demos)).toBe(true);
    expect(git(demos, ['branch', '--show-current']).trim()).toBe('main');
    const fetchCall = runner.calls.find((call) => call.args.includes('fetch'));
    expect(fetchCall.args).toContain('main');
    expect(fetchCall.args).not.toContain('master');
  });

  it('reports current for a shallow clone of a remote whose default branch is main at the remote HEAD', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'alpha/script.md'], 'main');
    const demos = cloneInto(root, remote.bare);
    const before = headOf(demos);
    expect(before).toBe(headOf(remote.bare));
    const runner = makeRunner({ bare: remote.bare });
    const result = pullDemos(root, baseEnv(), runner);
    expect(result.action).toBe('current');
    expect(headOf(demos)).toBe(before);
    expect(isShallow(demos)).toBe(true);
    expect(git(demos, ['branch', '--show-current']).trim()).toBe('main');
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    const fetchCall = runner.calls.find((call) => call.args.includes('fetch'));
    expect(fetchCall.args).toContain('main');
    expect(fetchCall.args).not.toContain('master');
  });

  it('stops untouched for a wrong-origin clone', () => {
    const root = makeWorkspace();
    const expectedRemote = makeBareRemote();
    const otherRemote = makeBareRemote();
    const demos = cloneInto(root, otherRemote.bare);
    const before = headOf(demos);
    const runner = makeRunner({ bare: expectedRemote.bare, demosOrigin: 'https://github.com/someone/other.git' });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPOSITORY}. Leaving it untouched.`);
    expect(headOf(demos)).toBe(before);
    expect(runner.calls.filter((call) => call.args.includes('fetch') || call.args.includes('clone'))).toEqual([]);
  });

  it('stops untouched for a plain non-git demos/ directory', () => {
    const root = makeWorkspace();
    const demos = path.join(root, 'demos');
    mkdirSync(demos, { recursive: true });
    writeFileSync(path.join(demos, 'keep.txt'), 'keep me\n');
    const runner = makeRunner({ bare: makeBareRemote().bare });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPOSITORY}. Leaving it untouched.`);
    expect(readFileSync(path.join(demos, 'keep.txt'), 'utf8')).toBe('keep me\n');
    expect(existsSync(path.join(demos, '.git'))).toBe(false);
    expect(runner.calls.filter((call) => call.args.includes('clone') || call.args.includes('fetch'))).toEqual([]);
  });

  it('stops untouched for a full non-shallow clone', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare, false);
    expect(isShallow(demos)).toBe(false);
    const before = headOf(demos);
    const runner = makeRunner({ bare: remote.bare });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toContain('not a shallow clone');
    expect(headOf(demos)).toBe(before);
    expect(runner.calls.filter((call) => call.args.includes('fetch'))).toEqual([]);
  });

  it('stops naming an uncommitted file with clone refs unchanged', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    writeFile(demos, 'uncommitted.txt', 'hello\n');
    const beforeHead = headOf(demos);
    const beforeRefs = git(demos, ['show-ref']);
    const runner = makeRunner({ bare: remote.bare });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe('demos/uncommitted.txt has uncommitted changes. Commit, stash or remove it before pulling demos.');
    expect(headOf(demos)).toBe(beforeHead);
    expect(git(demos, ['show-ref'])).toBe(beforeRefs);
    expect(existsSync(path.join(demos, 'uncommitted.txt'))).toBe(true);
    expect(runner.calls.filter((call) => call.args.includes('fetch'))).toEqual([]);
  });

  it('stops for an unpushed local commit with nothing fetched', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    commitFiles(demos, ['local-only.txt'], 'feat: local only');
    const beforeHead = headOf(demos);
    const beforeRefs = git(demos, ['show-ref']);
    const runner = makeRunner({ bare: remote.bare });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe('demos/ has unpushed commits. Push them before pulling demos.');
    expect(headOf(demos)).toBe(beforeHead);
    expect(git(demos, ['show-ref'])).toBe(beforeRefs);
    expect(runner.calls.filter((call) => call.args.includes('fetch'))).toEqual([]);
  });

  it('does not treat a clone behind its upstream tracking ref as unpushed', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const newer = advanceRemote(remote, ['beta/script.md']);
    git(demos, ['fetch', '--depth', '2', 'origin', 'master']);
    expect(git(demos, ['rev-parse', 'origin/master']).trim()).toBe(newer);
    const result = pullDemos(root, baseEnv(), makeRunner({ bare: remote.bare }));
    expect(result.action).toBe('updated');
    expect(headOf(demos)).toBe(newer);
  });

  it('stops naming the repository when there is no read access', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const before = headOf(demos);
    const runner = makeRunner({ bare: remote.bare, lsRemote: { status: 128, stdout: '', stderr: 'fatal: secret-token-stderr' } });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe(ACCESS_MESSAGE);
    expect(error.message).not.toContain('secret-token-stderr');
    expect(headOf(demos)).toBe(before);
    expect(runner.calls.filter((call) => call.args.includes('fetch') || call.args.includes('push'))).toEqual([]);
  });

  it('stops naming the repository when ls-remote reports no HEAD', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const before = headOf(demos);
    const runner = makeRunner({ bare: remote.bare, lsRemote: { status: 0, stdout: '', stderr: '' } });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe(ACCESS_MESSAGE);
    expect(headOf(demos)).toBe(before);
  });

  it('stops naming the repository when the dry-run push has no write access', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    const before = headOf(demos);
    const runner = makeRunner({ bare: remote.bare, push: { status: 1, stdout: '', stderr: 'remote: token-secret rejected' } });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe(ACCESS_MESSAGE);
    expect(error.message).not.toContain('token-secret');
    expect(headOf(demos)).toBe(before);
    expect(git(demos, ['remote', 'get-url', 'origin']).trim()).toBe(`file://${remote.bare}`);
    expect(runner.calls.filter((call) => call.args.includes('fetch'))).toEqual([]);
  });

  it('leaves a fresh clone in place when the dry-run push has no write access', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const runner = makeRunner({ bare: remote.bare, push: { status: 1, stdout: '', stderr: 'remote: token-secret rejected' } });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe(ACCESS_MESSAGE);
    const demos = path.join(root, 'demos');
    expect(isShallow(demos)).toBe(true);
    expect(headOf(demos)).toBe(headOf(remote.bare));
    expect(git(demos, ['config', '--local', '--get-all', 'credential.helper'])).toBe('\n!gh auth git-credential\n');
  });

  it('stops naming the repository when a missing clone fails on read', () => {
    const root = makeWorkspace();
    const runner = makeRunner({ bare: makeBareRemote().bare, cloneFails: true });
    const error = thrownBy(() => pullDemos(root, baseEnv(), runner));
    expect(error.message).toBe(ACCESS_MESSAGE);
    expect(error.message).not.toContain('secret stderr');
    expect(existsSync(path.join(root, 'demos'))).toBe(false);
  });
});

describe('containing-repository ignore fallback', () => {
  it('writes the anchored line only to the containing exclude file', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const demos = cloneInto(root, remote.bare);
    expect(() => git(root, ['check-ignore', '--quiet', '--', 'demos/'])).toThrow();
    const result = pullDemos(root, baseEnv(), makeRunner({ bare: remote.bare }));
    expect(result.action).toBe('current');
    const containingExclude = readFileSync(path.join(root, '.git', 'info', 'exclude'), 'utf8');
    expect(containingExclude.split('\n')).toContain('/demos/');
    expect(readFileSync(path.join(demos, '.git', 'info', 'exclude'), 'utf8')).not.toContain('/demos/');
    expect(existsSync(path.join(root, '.gitignore'))).toBe(false);
    expect(git(root, ['ls-files', '--', 'demos'])).toBe('');
    expect(git(root, ['status', '--porcelain'])).toBe('');
  });

  it('writes the anchored subdir line only to the containing exclude file when the root is below the worktree root', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    const subdir = path.join(root, 'subdir');
    mkdirSync(subdir, { recursive: true });
    const demos = cloneInto(subdir, remote.bare);
    const result = pullDemos(subdir, baseEnv(), makeRunner({ bare: remote.bare }));
    expect(result.action).toBe('current');
    const containingExclude = readFileSync(path.join(root, '.git', 'info', 'exclude'), 'utf8');
    expect(containingExclude.split('\n')).toContain('/subdir/demos/');
    expect(containingExclude.split('\n')).not.toContain('/demos/');
    expect(readFileSync(path.join(demos, '.git', 'info', 'exclude'), 'utf8')).not.toContain('/subdir/demos/');
    expect(git(root, ['status', '--porcelain'])).toBe('');
  });

  it('puts the anchored line on its own line when the containing exclude has no trailing newline', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    cloneInto(root, remote.bare);
    const exclude = path.join(root, '.git', 'info', 'exclude');
    writeFileSync(exclude, '# existing exclude text');
    const result = pullDemos(root, baseEnv(), makeRunner({ bare: remote.bare }));
    expect(result.action).toBe('current');
    expect(readFileSync(exclude, 'utf8')).toBe('# existing exclude text\n/demos/\n');
  });

  it('adds no duplicate line when demos/ is already ignored', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote();
    cloneInto(root, remote.bare);
    const exclude = path.join(root, '.git', 'info', 'exclude');
    writeFileSync(exclude, `${readFileSync(exclude, 'utf8')}/demos/\n`);
    const result = pullDemos(root, baseEnv(), makeRunner({ bare: remote.bare }));
    expect(result.action).toBe('current');
    expect(readFileSync(exclude, 'utf8').split('\n').filter((line) => line === '/demos/')).toHaveLength(1);
  });

  it('skips the ignore step when the root is in no Git worktree', () => {
    const root = plainRoot();
    const remote = makeBareRemote();
    const result = pullDemos(root, baseEnv(), makeRunner({ bare: remote.bare }));
    expect(result.action).toBe('cloned');
    expect(existsSync(path.join(root, '.git'))).toBe(false);
    expect(readFileSync(path.join(root, 'demos', '.git', 'info', 'exclude'), 'utf8')).not.toContain('/demos/');
  });

  it('stops when the containing repository already tracks demos/', () => {
    const root = makeWorkspace();
    commitFiles(root, ['demos/tracked.txt'], 'feat: tracked demo file');
    const exclude = path.join(root, '.git', 'info', 'exclude');
    const before = readFileSync(exclude, 'utf8');
    const error = thrownBy(() => ensureDemosIgnored(root, baseEnv(), makeRunner({})));
    expect(error.message).toBe('demos/ is tracked by the containing repository. Untrack demos/ before pulling the demo repository.');
    expect(readFileSync(exclude, 'utf8')).toBe(before);
  });
});

describe('demo listing', () => {
  it('returns sorted valid demo directories holding script.md only', () => {
    const demos = track(mkdtempSync(path.join(os.tmpdir(), 'demo-video-list-')));
    writeFile(demos, 'beta/script.md', '# Beta\n');
    writeFile(demos, 'alpha/script.md', '# Alpha\n');
    writeFile(demos, 'demo2/script.md', '# Demo2\n');
    writeFile(demos, 'invalid_name/script.md', '# Invalid\n');
    writeFile(demos, 'Gamma/script.md', '# Gamma\n');
    writeFile(demos, 'no-script/readme.md', '# No script\n');
    writeFileSync(path.join(demos, 'delta'), 'plain file\n');
    symlinkSync(path.join(demos, 'beta'), path.join(demos, 'linked'), 'dir');
    expect(listDemos(demos)).toEqual(['alpha', 'beta', 'demo2']);
  });

  it('returns none for an empty clone', () => {
    const demos = track(mkdtempSync(path.join(os.tmpdir(), 'demo-video-list-empty-')));
    expect(listDemos(demos)).toEqual([]);
  });
});

describe('push with a local bare remote', () => {
  const CLIP = 'aaaaaaaaaaaaaaaa.mp3';
  const DRIVER = 'export default async () => {};\n';
  const UNUSED_CLIP = 'bbbbbbbbbbbbbbbb.mp3';
  const MISSING_CLIP = 'cccccccccccccccc.mp3';

  function waitingClip(root, fileName, content) {
    writeFile(root, `temp/demos/example/narration/${fileName}`, content);
  }

  function waitingCaptions(root, content) {
    writeFile(root, 'temp/demos/example/captions.vtt', content);
  }

  it('commits and pushes an in-use waiting clip with no captions waiting, containing only that path', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    const bareBefore = headOf(remote.bare);
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const result = pushDemos(root, baseEnv(), runner, 'example', [CLIP]);
    expect(result).toEqual({
      action: 'pushed',
      files: [`example/narration/${CLIP}`],
      name: 'example',
      subject: 'chore(example): add narration',
    });
    expect(headOf(remote.bare)).not.toBe(bareBefore);
    expect(headOf(demos)).toBe(headOf(remote.bare));
    expect(latestSubject(demos)).toBe('chore(example): add narration');
    expect(latestFiles(demos)).toEqual([`example/narration/${CLIP}`]);
    expect(readFileSync(path.join(demos, 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(git(remote.bare, ['show', `HEAD:example/narration/${CLIP}`])).toBe('clip audio\n');
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    const pushCalls = runner.calls.filter((call) => call.args.includes('push'));
    expect(pushCalls).toHaveLength(1);
    expect(pushCalls[0].args).toContain('origin');
    expect(pushCalls[0].args).not.toContain('--force');
    expect(pushCalls[0].args).not.toContain('-f');
  });

  it('does not copy an unused waiting clip and leaves it in temp/', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    waitingClip(root, UNUSED_CLIP, 'unused audio\n');
    const result = pushDemos(root, baseEnv(), makeRunner({ bare: remote.bare, realPush: true }), 'example', [CLIP]);
    expect(result.files).toEqual([`example/narration/${CLIP}`]);
    expect(latestFiles(demos)).not.toContain(`example/narration/${UNUSED_CLIP}`);
    expect(existsSync(path.join(demos, 'example', 'narration', UNUSED_CLIP))).toBe(false);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', UNUSED_CLIP), 'utf8')).toBe('unused audio\n');
  });

  it('commits and pushes a waiting captions file with the captions-only subject when no clip changed', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md', `example/narration/${CLIP}`]);
    const demos = cloneInto(root, remote.bare);
    waitingCaptions(root, 'WEBVTT\n\ncaptions\n');
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const result = pushDemos(root, baseEnv(), runner, 'example', [CLIP]);
    expect(result).toEqual({
      action: 'pushed',
      files: ['example/captions.vtt'],
      name: 'example',
      subject: 'chore(example): add captions',
    });
    expect(latestSubject(demos)).toBe('chore(example): add captions');
    expect(latestFiles(demos)).toEqual(['example/captions.vtt']);
    expect(readFileSync(path.join(demos, 'example', 'captions.vtt'), 'utf8')).toBe('WEBVTT\n\ncaptions\n');
    expect(git(remote.bare, ['show', 'HEAD:example/captions.vtt'])).toBe('WEBVTT\n\ncaptions\n');
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(true);
    expect(runner.calls.filter((call) => call.args.includes('push'))).toHaveLength(1);
  });

  it('lands a new clip and new captions together in one commit with the combined subject', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    waitingCaptions(root, 'WEBVTT\n\ncaptions\n');
    const countBefore = git(remote.bare, ['rev-list', '--count', 'HEAD']).trim();
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const result = pushDemos(root, baseEnv(), runner, 'example', [CLIP]);
    expect(result.subject).toBe('chore(example): add narration and captions');
    expect(result.files).toEqual(['example/captions.vtt', `example/narration/${CLIP}`]);
    expect(git(remote.bare, ['rev-list', '--count', 'HEAD']).trim()).toBe(String(Number(countBefore) + 1));
    expect(latestSubject(demos)).toBe('chore(example): add narration and captions');
    expect(latestFiles(demos)).toEqual(['example/captions.vtt', `example/narration/${CLIP}`]);
    expect(runner.calls.filter((call) => call.args.includes('push'))).toHaveLength(1);
  });

  it('makes no commit and no push on a second run whose waiting files are identical', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    waitingCaptions(root, 'WEBVTT\n\ncaptions\n');
    pushDemos(root, baseEnv(), makeRunner({ bare: remote.bare, realPush: true }), 'example', [CLIP]);
    const bareAfterFirst = headOf(remote.bare);
    const demosAfterFirst = headOf(demos);
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const result = pushDemos(root, baseEnv(), runner, 'example', [CLIP]);
    expect(result).toEqual({ action: 'nothing-to-push', files: [], name: 'example' });
    expect(headOf(remote.bare)).toBe(bareAfterFirst);
    expect(headOf(demos)).toBe(demosAfterFirst);
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
  });

  it('saves the driver of a successful take, stamped with the script it was recorded from', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    waitingCaptions(root, 'WEBVTT\n\ncaptions\n');
    writeFile(root, 'temp/demos/example/driver.mjs', DRIVER);
    writeFile(root, 'temp/demos/example/take.json', '{"start":1,"end":2}\n');
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const result = pushDemos(root, baseEnv(), runner, 'example', [CLIP]);
    expect(result.subject).toBe('chore(example): add narration, captions and driver');
    const hash = createHash('sha256').update(readFileSync(path.join(demos, 'example', 'script.md'))).digest('hex');
    expect(git(remote.bare, ['show', 'HEAD:example/driver.mjs'])).toBe(`${DRIVER}// Recorded from script.md sha256:${hash}\n`);
    expect(readFileSync(path.join(root, 'temp/demos/example/driver.mjs'), 'utf8')).toBe(DRIVER);
    writeFile(root, 'temp/demos/example/driver.mjs', readFileSync(path.join(demos, 'example', 'driver.mjs'), 'utf8'));
    expect(pushDemos(root, baseEnv(), runner, 'example', [CLIP]).action).toBe('nothing-to-push');
  });

  it.each([
    ['no take', {}],
    ['a failed take', { 'temp/demos/example/take.json': '{"start":1,"end":2,"error":"driver threw"}\n' }],
    ['an unreadable take', { 'temp/demos/example/take.json': '{' }],
  ])('keeps the saved driver when there is %s', (_, takeFiles) => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md', 'example/driver.mjs']);
    const demos = cloneInto(root, remote.bare);
    const saved = readFileSync(path.join(demos, 'example', 'driver.mjs'), 'utf8');
    waitingCaptions(root, 'WEBVTT\n\ncaptions\n');
    writeFile(root, 'temp/demos/example/driver.mjs', DRIVER);
    for (const [file, content] of Object.entries(takeFiles)) writeFile(root, file, content);
    const result = pushDemos(root, baseEnv(), makeRunner({ bare: remote.bare, realPush: true }), 'example', []);
    expect(result.files).toEqual(['example/captions.vtt']);
    expect(readFileSync(path.join(demos, 'example', 'driver.mjs'), 'utf8')).toBe(saved);
  });

  it('restores the saved driver when the push fails', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md', 'example/driver.mjs']);
    const demos = cloneInto(root, remote.bare);
    const saved = readFileSync(path.join(demos, 'example', 'driver.mjs'), 'utf8');
    writeFile(root, 'temp/demos/example/driver.mjs', DRIVER);
    writeFile(root, 'temp/demos/example/take.json', '{"start":1,"end":2}\n');
    git(demos, ['remote', 'set-url', 'origin', '/nonexistent/demo-video-bare.git']);
    const error = thrownBy(() => pushDemos(root, baseEnv(), makeRunner({ bare: remote.bare, realPush: true }), 'example', []));
    expect(error.message).toContain("Can't push example to the demo repository.");
    expect(readFileSync(path.join(demos, 'example', 'driver.mjs'), 'utf8')).toBe(saved);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
  });

  it('restores the clone and fails when the push fails, leaving the waiting files in temp/', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    const startingSha = headOf(demos);
    const bareBefore = headOf(remote.bare);
    git(demos, ['remote', 'set-url', 'origin', '/nonexistent/demo-video-bare.git']);
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe("Can't push example to the demo repository. The waiting files remain in temp/demos/example/.");
    expect(headOf(demos)).toBe(startingSha);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(headOf(remote.bare)).toBe(bareBefore);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
  });

  it('restores an overwritten committed clip and fails when the push fails, leaving the waiting files in temp/', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md', `example/narration/${CLIP}`]);
    const demos = cloneInto(root, remote.bare);
    const committedPath = path.join(demos, 'example', 'narration', CLIP);
    const committedContent = readFileSync(committedPath, 'utf8');
    waitingClip(root, CLIP, 'replacement clip audio\n');
    const startingSha = headOf(demos);
    const bareBefore = headOf(remote.bare);
    git(demos, ['remote', 'set-url', 'origin', '/nonexistent/demo-video-bare.git']);
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe("Can't push example to the demo repository. The waiting files remain in temp/demos/example/.");
    expect(headOf(demos)).toBe(startingSha);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    expect(readFileSync(committedPath, 'utf8')).toBe(committedContent);
    expect(headOf(remote.bare)).toBe(bareBefore);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('replacement clip audio\n');
  });

  it('restores the clone and fails when staging fails, leaving the waiting files in temp/', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    const startingSha = headOf(demos);
    const bareBefore = headOf(remote.bare);
    const runner = makeRunner({ bare: remote.bare, realPush: true, addFails: true });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe("Can't stage the waiting files for example in demos/.");
    expect(headOf(demos)).toBe(startingSha);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(headOf(remote.bare)).toBe(bareBefore);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
  });

  it('restores the clone and fails when checking the staged files fails, leaving the waiting files in temp/', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    const startingSha = headOf(demos);
    const bareBefore = headOf(remote.bare);
    const runner = makeRunner({ bare: remote.bare, realPush: true, diffFails: true });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe("Can't check the staged files for example in demos/.");
    expect(headOf(demos)).toBe(startingSha);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(headOf(remote.bare)).toBe(bareBefore);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
  });

  it('restores the clone and fails when committing fails, leaving the waiting files in temp/', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    const startingSha = headOf(demos);
    const bareBefore = headOf(remote.bare);
    const runner = makeRunner({ bare: remote.bare, realPush: true, commitFails: true });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe("Can't commit the waiting files for example in demos/.");
    expect(headOf(demos)).toBe(startingSha);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(headOf(remote.bare)).toBe(bareBefore);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
  });

  it('refuses before copying when a needed clip is in neither temp/ nor the committed narration directory', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    const startingSha = headOf(demos);
    const bareBefore = headOf(remote.bare);
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP, MISSING_CLIP]));
    expect(error.message).toBe(`narration clip ${MISSING_CLIP} is in neither temp/demos/example/narration/ nor demos/example/narration/`);
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(existsSync(path.join(demos, 'example', 'narration', MISSING_CLIP))).toBe(false);
    expect(headOf(demos)).toBe(startingSha);
    expect(headOf(remote.bare)).toBe(bareBefore);
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
  });

  it('refuses a dirty clone with the dirty file, the clone, and temp/ all untouched', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    writeFile(demos, 'example/dirty.txt', 'dirty\n');
    waitingClip(root, CLIP, 'clip audio\n');
    const startingSha = headOf(demos);
    const bareBefore = headOf(remote.bare);
    const runner = makeRunner({ bare: remote.bare, realPush: true });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe('demos/example/dirty.txt has uncommitted changes. Commit, stash or remove it before pushing.');
    expect(readFileSync(path.join(demos, 'example', 'dirty.txt'), 'utf8')).toBe('dirty\n');
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(headOf(demos)).toBe(startingSha);
    expect(headOf(remote.bare)).toBe(bareBefore);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
  });

  it('refuses before copying for a plain demos/ directory inside the containing repository', () => {
    const root = makeWorkspace();
    writeFile(root, '.gitignore', '/demos/\n/temp/\n');
    git(root, ['add', '--all']);
    git(root, ['commit', '--quiet', '--no-verify', '--message', 'chore: ignore demos and temp']);
    const demos = path.join(root, 'demos');
    mkdirSync(demos, { recursive: true });
    writeFileSync(path.join(demos, 'keep.txt'), 'keep me\n');
    waitingClip(root, CLIP, 'clip audio\n');
    const containingHead = headOf(root);
    const runner = makeRunner({ bare: makeBareRemote().bare });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPOSITORY}. Leaving it untouched.`);
    expect(readFileSync(path.join(demos, 'keep.txt'), 'utf8')).toBe('keep me\n');
    expect(existsSync(path.join(demos, '.git'))).toBe(false);
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(headOf(root)).toBe(containingHead);
    expect(git(root, ['status', '--porcelain'])).toBe('');
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
  });

  it('refuses before copying for a wrong-origin demos/ clone', () => {
    const root = makeWorkspace();
    const expectedRemote = makeBareRemote();
    const otherRemote = makeBareRemote();
    const demos = cloneInto(root, otherRemote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    const before = headOf(demos);
    const expectedBefore = headOf(expectedRemote.bare);
    const otherBefore = headOf(otherRemote.bare);
    const runner = makeRunner({ bare: expectedRemote.bare, demosOrigin: 'https://github.com/someone/other.git' });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPOSITORY}. Leaving it untouched.`);
    expect(headOf(demos)).toBe(before);
    expect(headOf(expectedRemote.bare)).toBe(expectedBefore);
    expect(headOf(otherRemote.bare)).toBe(otherBefore);
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
  });

  it('pushes from a clone whose origin is stored through an insteadOf alias', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare);
    waitingClip(root, CLIP, 'clip audio\n');
    const runner = makeRunner({ bare: remote.bare, demosOrigin: 'gh:testowner/testdemos.git', demosExpandedOrigin: CANONICAL_URL });
    const result = pushDemos(root, baseEnv(), runner, 'example', [CLIP]);
    expect(result).toEqual({
      action: 'pushed',
      files: [`example/narration/${CLIP}`],
      name: 'example',
      subject: 'chore(example): add narration',
    });
    expect(latestFiles(demos)).toEqual([`example/narration/${CLIP}`]);
    expect(readFileSync(path.join(demos, 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(git(demos, ['status', '--porcelain'])).toBe('');
    const pushCalls = runner.calls.filter((call) => call.args.includes('push'));
    expect(pushCalls).toHaveLength(1);
    expect(pushCalls[0].args).toContain('origin');
  });

  it('refuses before copying for a full non-shallow demos/ clone', () => {
    const root = makeWorkspace();
    const remote = makeBareRemote(['README.md', 'example/script.md']);
    const demos = cloneInto(root, remote.bare, false);
    expect(isShallow(demos)).toBe(false);
    waitingClip(root, CLIP, 'clip audio\n');
    const before = headOf(demos);
    const bareBefore = headOf(remote.bare);
    const runner = makeRunner({ bare: remote.bare });
    const error = thrownBy(() => pushDemos(root, baseEnv(), runner, 'example', [CLIP]));
    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPOSITORY}. Leaving it untouched.`);
    expect(headOf(demos)).toBe(before);
    expect(headOf(remote.bare)).toBe(bareBefore);
    expect(existsSync(path.join(demos, 'example', 'narration', CLIP))).toBe(false);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', CLIP), 'utf8')).toBe('clip audio\n');
    expect(runner.calls.filter((call) => call.args.includes('push'))).toEqual([]);
  });
});
