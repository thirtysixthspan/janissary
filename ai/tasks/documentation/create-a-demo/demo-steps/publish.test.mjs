import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commitFiles, createRepo, git, gitEnv, writeFile } from '../../../../../scripts/git-fixture.mjs';
import { demoRepository, publishFiles } from './publish.mjs';

const ENV = { ...gitEnv, JANISSARY_DEMOS_REPOSITORY: 'owner/demos' };
const REMOTE_URL = 'https://github.com/owner/demos.git';

let root;
let remote;
let directory;

// Runs real git, with the GitHub address swapped for the local bare repository.
function run(command, args, options) {
  const result = spawnSync(command, args.map((arg) => (arg === REMOTE_URL ? `file://${remote}` : arg)), { ...options, encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', error: result.error };
}

const publish = (files) => publishFiles({ root, name: 'example', files, env: ENV, run });
const remoteFiles = () => git(remote, ['ls-tree', '-r', '--name-only', 'master']).trim().split('\n');
const subject = () => git(remote, ['log', '-1', '--format=%s', 'master']).trim();

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'demo-steps-'));
  const source = createRepo('demo-steps-remote-');
  commitFiles(source, ['example/narration/clip.mp3'], 'chore: add a clip');
  remote = path.join(root, 'remote.git');
  git(root, ['clone', '--quiet', '--bare', source, remote]);
  rmSync(source, { recursive: true, force: true });
  directory = path.join(root, 'temp', 'create-a-demo', 'example');
  mkdirSync(directory, { recursive: true });
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('publishFiles', () => {
  it('pushes the named files beside the ones already there', () => {
    writeFile(directory, 'script.md', '> Hello.\n');
    writeFile(directory, 'data/notes/one.md', 'one\n');
    writeFile(directory, 'youtube.md', '# Not approved yet\n');

    const result = publish(['script.md', 'data/notes/one.md']);

    expect(remoteFiles()).toEqual(['README.md', 'example/data/notes/one.md', 'example/narration/clip.mp3', 'example/script.md']);
    expect(git(remote, ['show', 'master:example/script.md'])).toBe('> Hello.\n');
    expect(subject()).toBe('feat(example): add the demo script');
    expect(result.commit).toBe(git(remote, ['rev-parse', 'master']).trim());
  });

  it('names the changed files when the demo already has a script', () => {
    writeFile(directory, 'script.md', '> One.\n');
    publish(['script.md']);
    writeFile(directory, 'script.md', '> Two.\n');
    writeFile(directory, 'example.jpg', 'still');

    publish(['script.md', 'example.jpg']);

    expect(subject()).toBe('chore(example): update example.jpg, script.md');
  });

  it('makes no commit when the files are already published', () => {
    writeFile(directory, 'script.md', '> One.\n');
    const { commit } = publish(['script.md']);

    expect(publish(['script.md'])).toEqual({ repository: 'owner/demos', files: [], commit });
  });

  it.each(['plan.md', 'data/../plan.md', '../script.md', 'data/'])('refuses to publish %s', (file) => {
    writeFile(directory, 'plan.md', 'private\n');

    expect(() => publish([file])).toThrow('can be published');
    expect(remoteFiles()).toEqual(['README.md', 'example/narration/clip.mp3']);
  });

  it('refuses a file reached through a link', () => {
    writeFile(root, 'outside/secret.md', 'secret\n');
    symlinkSync(path.join(root, 'outside'), path.join(directory, 'data'));

    expect(() => publish(['data/secret.md'])).toThrow('data/secret.md: not a regular file');
  });

  it('names a missing file', () => {
    expect(() => publish(['script.md'])).toThrow('script.md: no such file');
  });

  it('removes its clone and reports the repository when the push is refused', () => {
    writeFile(directory, 'script.md', '> One.\n');
    writeFile(remote, 'hooks/pre-receive', '#!/bin/sh\nexit 1\n');
    spawnSync('chmod', ['+x', path.join(remote, 'hooks/pre-receive')]);

    expect(() => publish(['script.md'])).toThrow('Can\'t push to owner/demos');
    expect(readdirSync(directory)).toEqual(['script.md']);
    expect(existsSync(path.join(root, 'demos'))).toBe(false);
  });
});

describe('demoRepository', () => {
  const originIs = (url) => () => ({ status: 0, stdout: `${url}\n`, stderr: '' });

  it.each(['https://github.com/owner/app.git', 'git@github.com:owner/app.git', 'ssh://git@github.com/owner/app'])('adds -demos to the project at %s', (url) => {
    expect(demoRepository(root, {}, originIs(url))).toBe('owner/app-demos');
  });

  it('prefers the configured repository', () => {
    expect(demoRepository(root, { JANISSARY_DEMOS_REPOSITORY: 'other/videos' }, originIs('https://github.com/owner/app.git'))).toBe('other/videos');
  });

  it('says how to name one when the project is not on GitHub', () => {
    expect(() => demoRepository(root, {}, originIs('https://example.com/owner/app.git'))).toThrow('No demo repository is set');
  });
});
