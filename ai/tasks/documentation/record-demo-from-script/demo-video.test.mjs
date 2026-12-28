import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stampDriver } from './demo-video/driver.mjs';
import { clipHash, SHARED_MODEL, SHARED_VOICE_ID } from './demo-video/narration.mjs';
import { commitFiles, git, gitEnv } from '../../../../scripts/git-fixture.mjs';

const entry = path.join(import.meta.dirname, 'demo-video.mjs');
const hasFfprobe = spawnSync('ffprobe', ['-version']).status === 0;
const PULL_REPOSITORY = 'testowner/testdemos';
const PULL_CANONICAL_URL = `https://github.com/${PULL_REPOSITORY}.git`;
const PULL_SCP_ORIGIN = `git@github.com:${PULL_REPOSITORY}.git`;

let root;

function runDemoVideo(...args) {
  return spawnSync(process.execPath, [entry, ...args], { cwd: root, encoding: 'utf8', timeout: 5000 });
}

function runDemoVideoWithEnv(env, ...args) {
  return spawnSync(process.execPath, [entry, ...args], { cwd: root, encoding: 'utf8', env, timeout: 5000 });
}

function nodeOnlyBin() {
  const bin = path.join(root, 'node-only-bin');
  mkdirSync(bin, { recursive: true });
  symlinkSync(process.execPath, path.join(bin, 'node'));
  return bin;
}

function writeFixture(relative, content, mode) {
  const full = path.join(root, relative);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content, { mode });
}

function snapshotTree(directory, relative, snapshot) {
  const entries = readdirSync(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    const rel = relative === '' ? entry.name : `${relative}/${entry.name}`;
    if (entry.isDirectory()) {
      snapshotTree(full, rel, snapshot);
    } else if (entry.isFile()) {
      snapshot[rel] = [readFileSync(full, 'utf8'), statSync(full).mode & 0o777];
    }
  }
}

function treeSnapshot() {
  const snapshot = {};
  snapshotTree(root, '', snapshot);
  return snapshot;
}

function writeCleanDemo() {
  writeFixture('demos/example/data/notes.md', 'seed notes\n');
  writeFixture('demos/example/script.md', [
    '# Example',
    '',
    '## Setup',
    '',
    'Seed the project with [notes.md](data/notes.md).',
    '',
    'Voice: George',
    '',
    '## Demo',
    '',
    'Open the thing.',
    '',
    '[hold 1s]',
    '',
    '> First part. [hold 1s] Second part.',
    '',
    'Click `notes.md`.',
    '',
  ].join('\n'));
}

function makePullBareRemote(files = ['alpha/script.md', 'beta/script.md']) {
  const fixture = path.join(root, 'pull-fixture');
  const src = path.join(fixture, 'src');
  const bare = path.join(fixture, 'bare.git');
  mkdirSync(src, { recursive: true });
  git(src, ['init', '--quiet', '--initial-branch=master']);
  commitFiles(src, files, 'chore: initial commit');
  git(fixture, ['init', '--bare', '--quiet', '--initial-branch=master', bare]);
  git(src, ['push', '--quiet', bare, 'master']);
  return { bare, src };
}

function advancePullRemote(remote, files) {
  commitFiles(remote.src, files, 'feat: advance remote');
  git(remote.src, ['push', '--quiet', remote.bare, 'master']);
}

function clonePullDemos(remote) {
  const demos = path.join(root, 'demos');
  git(root, ['clone', '--depth', '1', '--quiet', `file://${remote.bare}`, demos]);
  git(demos, ['remote', 'set-url', 'origin', PULL_SCP_ORIGIN]);
  return demos;
}

function runSuccessfulPull(remote) {
  writeFixture('pull-bin/ffmpeg', '#!/bin/sh\nexit 0\n', 0o755);
  writeFixture('pull-bin/ffprobe', '#!/bin/sh\nexit 0\n', 0o755);
  writeFixture('pull-fixture/playwright/package.json', `${JSON.stringify({ name: 'playwright', version: '1.66.1' })}\n`);
  writeFixture('pull-fixture/playwright/index.js', '// fake playwright client entry\n');
  writeFixture('pull-fixture/gitconfig', `[url "file://${remote.bare}"]\n\tinsteadOf = ${PULL_CANONICAL_URL}\n`);
  return spawnSync(process.execPath, [entry, 'pull'], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...gitEnv,
      PATH: `${path.join(root, 'pull-bin')}:${process.env.PATH}`,
      JANISSARY_BROWSER_WS_ENDPOINT: 'ws://127.0.0.1:9/fake-attached-browser',
      JANISSARY_DEMOS_REPOSITORY: PULL_REPOSITORY,
      JANISSARY_PLAYWRIGHT: path.join(root, 'pull-fixture', 'playwright', 'index.js'),
      GIT_CONFIG_GLOBAL: path.join(root, 'pull-fixture', 'gitconfig'),
      GIT_CONFIG_NOSYSTEM: '1',
    },
    timeout: 30_000,
  });
}

function makePushBareRemote() {
  const fixture = path.join(root, 'push-fixture');
  const src = path.join(fixture, 'src');
  const bare = path.join(fixture, 'bare.git');
  mkdirSync(src, { recursive: true });
  git(src, ['init', '--quiet', '--initial-branch=master']);
  writeFixture('push-fixture/src/example/script.md', '# Example\n\n> Spoken words.\n');
  git(src, ['add', '--all']);
  git(src, ['commit', '--quiet', '--no-verify', '--message', 'chore: initial commit']);
  git(fixture, ['init', '--bare', '--quiet', '--initial-branch=master', bare]);
  git(src, ['push', '--quiet', bare, 'master']);
  return { bare, src };
}

function clonePushDemos(remote) {
  const demos = path.join(root, 'demos');
  git(root, ['clone', '--depth', '1', '--quiet', `file://${remote.bare}`, demos]);
  git(demos, ['remote', 'set-url', 'origin', PULL_SCP_ORIGIN]);
  return demos;
}

function runSuccessfulPush(remote) {
  writeFixture('push-bin/ffprobe', '#!/bin/sh\nexit 0\n', 0o755);
  writeFixture('push-fixture/gitconfig', `[url "file://${remote.bare}"]\n\tinsteadOf = ${PULL_SCP_ORIGIN}\n`);
  return spawnSync(process.execPath, [entry, 'push', 'example'], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...gitEnv,
      GIT_CONFIG_GLOBAL: path.join(root, 'push-fixture', 'gitconfig'),
      GIT_CONFIG_NOSYSTEM: '1',
      JANISSARY_DEMOS_REPOSITORY: PULL_REPOSITORY,
      PATH: `${path.join(root, 'push-bin')}:${process.env.PATH}`,
    },
    timeout: 30_000,
  });
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'demo-video-entry-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('demo-video check through the entry script', () => {
  it('prints exactly the ok line for a clean script', () => {
    writeCleanDemo();
    const result = runDemoVideo('check', 'example');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('example: ok\n');
    expect(result.stderr).toBe('');
  });

  it('accepts a link whose destination escapes parentheses to an existing file', () => {
    writeFixture('demos/example/data/a(1).md', 'seed notes\n');
    writeFixture(
      'demos/example/script.md',
      ['# Example', '', '## Setup', '', String.raw`Seed [notes](data/a\(1\).md).`, '', '> Spoken words.', ''].join('\n'),
    );
    const result = runDemoVideo('check', 'example');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('example: ok\n');
    expect(result.stderr).toBe('');
  });

  it('prints exactly the ok line for a script beginning with a byte-order mark', () => {
    writeFixture('demos/example/script.md', '\u{FEFF}> Spoken words.\n');
    const result = runDemoVideo('check', 'example');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('example: ok\n');
    expect(result.stderr).toBe('');
  });

  it('rejects an empty script', () => {
    writeFixture('demos/example/script.md', '');
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('script.md:1: no spoken passage\n');
    expect(result.stderr).toBe('');
  });

  it('rejects a script with only holds', () => {
    writeFixture('demos/example/script.md', '[hold 1s]\n\n[hold 2s]\n');
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('script.md:1: no spoken passage\n');
    expect(result.stderr).toBe('');
  });

  it('rejects a script with only direction', () => {
    writeFixture('demos/example/script.md', '# Example\n\nOpen the thing.\n');
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('script.md:1: no spoken passage\n');
    expect(result.stderr).toBe('');
  });

  it('rejects a script whose passages flatten to nothing', () => {
    writeFixture('demos/example/script.md', '> \n> **\n> [hold 1s]\n');
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('script.md:1: no spoken passage\n');
    expect(result.stderr).toBe('');
  });

  it('reports a passageless script alongside link and executable problems', () => {
    writeFixture('demos/example/script.md', '# Example\n\nSeed [notes](data/missing.md).\n');
    writeFixture('demos/example/run.sh', 'echo run\n', 0o755);
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe([
      'script.md:1: no spoken passage',
      'script.md:3: data/missing.md: missing or outside demo directory',
      'run.sh: executable script in demo directory',
      '',
    ].join('\n'));
    expect(result.stderr).toBe('');
  });

  it('prints parser link and executable problems in pinned order', () => {
    writeFixture('demos/example/script.md', [
      '# Example',
      '',
      '## Setup',
      'Seed [notes](data/missing.md).',
      '',
      '> Spoken words.',
      'Direction under the passage.',
      '',
    ].join('\n'));
    writeFixture('demos/example/run.sh', 'echo run\n', 0o755);
    const before = treeSnapshot();
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe([
      'script.md:7: unmarked line directly under a passage',
      'script.md:4: data/missing.md: missing or outside demo directory',
      'run.sh: executable script in demo directory',
      '',
    ].join('\n'));
    expect(treeSnapshot()).toEqual(before);
  });

  it('prints a parser problem before the passageless line and before link and executable problems', () => {
    writeFixture('demos/example/script.md', '[hold 0s] Seed [notes](data/missing.md).\n');
    writeFixture('demos/example/run.sh', 'echo run\n', 0o755);
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe([
      'script.md:1: hold must be above zero',
      'script.md:1: no spoken passage',
      'script.md:1: data/missing.md: missing or outside demo directory',
      'run.sh: executable script in demo directory',
      '',
    ].join('\n'));
    expect(result.stderr).toBe('');
  });

  it('treats a path-shaped name as an unknown demo', () => {
    writeFixture('secret/script.md', '# Secret\n');
    const result = runDemoVideo('check', '../secret');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('../secret: unknown demo\n');
  });

  it('treats an uppercase name as an unknown demo', () => {
    const result = runDemoVideo('check', 'Example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('Example: unknown demo\n');
  });

  it('accepts a demo name with a digit', () => {
    writeFixture('demos/demo2/script.md', '> Spoken words.\n');
    const result = runDemoVideo('check', 'demo2');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('demo2: ok\n');
    expect(result.stderr).toBe('');
  });

  it('accepts a demo name with a hyphen', () => {
    writeFixture('demos/getting-started/script.md', '> Spoken words.\n');
    const result = runDemoVideo('check', 'getting-started');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('getting-started: ok\n');
    expect(result.stderr).toBe('');
  });

  it('accepts a one-character demo name', () => {
    writeFixture('demos/a/script.md', '> Spoken words.\n');
    const result = runDemoVideo('check', 'a');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('a: ok\n');
    expect(result.stderr).toBe('');
  });

  it('treats an underscored name as an unknown demo', () => {
    const result = runDemoVideo('check', 'demo_one');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('demo_one: unknown demo\n');
    expect(result.stderr).toBe('');
  });

  it('treats a dotted name as an unknown demo', () => {
    const result = runDemoVideo('check', 'demo.one');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('demo.one: unknown demo\n');
    expect(result.stderr).toBe('');
  });

  it('treats an empty name as an unknown demo', () => {
    const result = runDemoVideo('check', '');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe(': unknown demo\n');
    expect(result.stderr).toBe('');
  });

  it('reports a missing name with the usage line on stderr', () => {
    const result = runDemoVideo('check');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('usage: demo-video check <name>\n');
  });

  it('reports an extra argument with the usage line on stderr', () => {
    writeCleanDemo();
    const result = runDemoVideo('check', 'example', 'extra');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('usage: demo-video check <name>\n');
  });

  it('reports the missing script when no demos clone exists', () => {
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('demos/example/script.md: no such file\n');
  });

  it('reports the missing script when the demo directory is empty', () => {
    mkdirSync(path.join(root, 'demos', 'example'), { recursive: true });
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('demos/example/script.md: no such file\n');
  });

  it('reports a directory script as not a regular file', () => {
    mkdirSync(path.join(root, 'demos', 'example', 'script.md'), { recursive: true });
    const result = runDemoVideo('check', 'example');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('demos/example/script.md: not a regular file\n');
    expect(result.stderr).toBe('');
  });

  it('reports a FIFO script as not a regular file without blocking', () => {
    mkdirSync(path.join(root, 'demos', 'example'), { recursive: true });
    execFileSync('mkfifo', [path.join(root, 'demos', 'example', 'script.md')]);
    const result = runDemoVideo('check', 'example');
    expect(result.error).toBeUndefined();
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('demos/example/script.md: not a regular file\n');
    expect(result.stderr).toBe('');
  });

  it.skipIf(process.platform === 'win32' || (typeof process.getuid === 'function' && process.getuid() === 0))(
    'reports an unreadable script as cannot be read',
    () => {
      writeFixture('demos/example/script.md', '# Example\n\n> Spoken words.\n', 0o000);
      const result = runDemoVideo('check', 'example');
      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe('demos/example/script.md: cannot be read\n');
      expect(result.stderr).toBe('');
    },
  );

  it('reads a symbolic link to a regular script', () => {
    writeFixture('demos/example/real-script.md', '# Example\n\n> Spoken words.\n');
    symlinkSync(
      path.join(root, 'demos', 'example', 'real-script.md'),
      path.join(root, 'demos', 'example', 'script.md'),
    );
    const result = runDemoVideo('check', 'example');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('example: ok\n');
    expect(result.stderr).toBe('');
  });

  it('lists check, pull, narration, push, driver, record, assemble and release when no subcommand is given', () => {
    const result = runDemoVideo();
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('usage: demo-video <check|pull|narration|push|driver|record|assemble|release>\n');
  });

  it('lists check, pull, narration, push, driver, record, assemble and release for an unknown subcommand', () => {
    const result = runDemoVideo('frobnicate');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('unknown subcommand: frobnicate (available: check, pull, narration, push, driver, record, assemble, release)\n');
  });

  it('reports the pull usage line for an extra argument', () => {
    const result = runDemoVideo('pull', 'extra');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('usage: demo-video pull\n');
  });

  it('prints the no-demo-repository refusal for pull when origin cannot give a default', () => {
    const result = spawnSync(process.execPath, [entry, 'pull'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, JANISSARY_DEMOS_REPOSITORY: '', JANISSARY_PLAYWRIGHT: '' },
      timeout: 5000,
    });
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('No demo repository is set, and this project\'s origin isn\'t on GitHub. Add "demos": { "repository": "owner/name" } to .janissary/config.json and restart Janissary.\n');
    expect(result.stderr).toBe('');
  });

  it('prints the cloned line and the Demos list for a successful pull', () => {
    const remote = makePullBareRemote();
    const result = runSuccessfulPull(remote);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('Cloned testowner/testdemos into demos/\nDemos: alpha, beta\n');
  }, 30_000);

  it('prints the updated line and the Demos list for a successful pull', () => {
    const remote = makePullBareRemote(['alpha/script.md']);
    clonePullDemos(remote);
    advancePullRemote(remote, ['beta/script.md']);
    const result = runSuccessfulPull(remote);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('Updated demos/ to the latest commit\nDemos: alpha, beta\n');
  }, 30_000);

  it('prints the current line and the Demos list for a successful pull', () => {
    const remote = makePullBareRemote();
    clonePullDemos(remote);
    const result = runSuccessfulPull(remote);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('demos/ is already current\nDemos: alpha, beta\n');
  }, 30_000);

  it('prints Demos: none when a successful pull finds no demos', () => {
    const remote = makePullBareRemote(['README.md']);
    const result = runSuccessfulPull(remote);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('Cloned testowner/testdemos into demos/\nDemos: none\n');
  }, 30_000);

  it('creates nothing on a clean run in the fixture', () => {
    writeCleanDemo();
    const before = treeSnapshot();
    const result = runDemoVideo('check', 'example');
    expect(result.status).toBe(0);
    expect(treeSnapshot()).toEqual(before);
  });
});

describe('demo-video check, narration and push shared demo loading through the entry script', () => {
  it('prints the same unknown demo line for check, narration and push', () => {
    writeFixture('secret/script.md', '# Secret\n\n> Spoken words.\n');
    const check = runDemoVideo('check', '../secret');
    const narration = runDemoVideo('narration', '../secret');
    const push = runDemoVideo('push', '../secret');
    expect(check.status).toBe(1);
    expect(check.stderr).toBe('');
    expect(check.stdout).toBe('../secret: unknown demo\n');
    expect(narration.status).toBe(1);
    expect(narration.stderr).toBe('');
    expect(narration.stdout).toBe('../secret: unknown demo\n');
    expect(push.status).toBe(1);
    expect(push.stderr).toBe('');
    expect(push.stdout).toBe('../secret: unknown demo\n');
  });

  it('prints the same missing script line for check, narration and push', () => {
    const check = runDemoVideo('check', 'example');
    const narration = runDemoVideo('narration', 'example');
    const push = runDemoVideo('push', 'example');
    expect(check.status).toBe(1);
    expect(check.stderr).toBe('');
    expect(check.stdout).toBe('demos/example/script.md: no such file\n');
    expect(narration.status).toBe(1);
    expect(narration.stderr).toBe('');
    expect(narration.stdout).toBe('demos/example/script.md: no such file\n');
    expect(push.status).toBe(1);
    expect(push.stderr).toBe('');
    expect(push.stdout).toBe('demos/example/script.md: no such file\n');
  });

  it('prints the same parser problem line for check, narration and push', () => {
    writeFixture(
      'demos/example/script.md',
      ['> Spoken words.', 'Direction under the passage.', ''].join('\n'),
    );
    const check = runDemoVideo('check', 'example');
    const narration = runDemoVideo('narration', 'example');
    const push = runDemoVideo('push', 'example');
    expect(check.status).toBe(1);
    expect(check.stderr).toBe('');
    expect(check.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
    expect(narration.status).toBe(1);
    expect(narration.stderr).toBe('');
    expect(narration.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
    expect(push.status).toBe(1);
    expect(push.stderr).toBe('');
    expect(push.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
  });

  it('prints the same passageless line for check, narration and push', () => {
    writeFixture('demos/example/script.md', '# Example\n\nOpen the thing.\n');
    const check = runDemoVideo('check', 'example');
    const narration = runDemoVideo('narration', 'example');
    const push = runDemoVideo('push', 'example');
    expect(check.status).toBe(1);
    expect(check.stderr).toBe('');
    expect(check.stdout).toBe('script.md:1: no spoken passage\n');
    expect(narration.status).toBe(1);
    expect(narration.stderr).toBe('');
    expect(narration.stdout).toBe('script.md:1: no spoken passage\n');
    expect(push.status).toBe(1);
    expect(push.stderr).toBe('');
    expect(push.stdout).toBe('script.md:1: no spoken passage\n');
  });
});

describe('demo-video push through the entry script', () => {
  it('reports the push usage line for a missing or extra argument', () => {
    const missing = runDemoVideo('push');
    expect(missing.status).not.toBe(0);
    expect(missing.stdout).toBe('');
    expect(missing.stderr).toBe('usage: demo-video push <name>\n');
    const extra = runDemoVideo('push', 'example', 'extra');
    expect(extra.status).not.toBe(0);
    expect(extra.stdout).toBe('');
    expect(extra.stderr).toBe('usage: demo-video push <name>\n');
  });

  it('prints the pushed file for an in-use clip beside an unused one, then nothing to push on a rerun', () => {
    const remote = makePushBareRemote();
    clonePushDemos(remote);
    const hash = clipHash(SHARED_VOICE_ID, SHARED_MODEL, 'Spoken words.');
    writeFixture(`temp/demos/example/narration/${hash}.mp3`, 'clip audio\n');
    writeFixture('temp/demos/example/narration/ffffffffffffffff.mp3', 'unused audio\n');
    const bareBefore = git(remote.bare, ['rev-parse', 'HEAD']).trim();
    const result = runSuccessfulPush(remote);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe(`example/narration/${hash}.mp3\n`);
    expect(git(remote.bare, ['rev-parse', 'HEAD']).trim()).not.toBe(bareBefore);
    expect(git(remote.bare, ['log', '-1', '--format=%s']).trim()).toBe('chore(example): add narration');
    expect(git(remote.bare, ['show', '--name-only', '--format=', 'HEAD']).trim()).toBe(`example/narration/${hash}.mp3`);
    expect(git(remote.bare, ['show', `HEAD:example/narration/${hash}.mp3`])).toBe('clip audio\n');
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'narration', 'ffffffffffffffff.mp3'), 'utf8')).toBe('unused audio\n');
    const bareAfter = git(remote.bare, ['rev-parse', 'HEAD']).trim();
    const rerun = runSuccessfulPush(remote);
    expect(rerun.status).toBe(0);
    expect(rerun.stderr).toBe('');
    expect(rerun.stdout).toBe('nothing to push\n');
    expect(git(remote.bare, ['rev-parse', 'HEAD']).trim()).toBe(bareAfter);
  }, 30_000);
});

describe('demo-video driver through the entry script', () => {
  const driver = 'export default async () => {};\n';

  it('prints the usage line without a name and says when there is no saved driver', () => {
    const missing = runDemoVideo('driver');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toBe('usage: demo-video driver <name>\n');
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const none = runDemoVideo('driver', 'example');
    expect(none.status).toBe(0);
    expect(none.stdout).toBe('no saved driver\n');
    expect(existsSync(path.join(root, 'temp'))).toBe(false);
  });

  it('copies the saved driver and says whether the script changed since', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    writeFixture('demos/example/driver.mjs', stampDriver(driver, '> Spoken words.\n'));
    const unchanged = runDemoVideo('driver', 'example');
    expect(unchanged.status).toBe(0);
    expect(unchanged.stdout).toBe('Copied demos/example/driver.mjs to temp/demos/example/driver.mjs\nscript.md is unchanged since that driver was recorded\n');
    expect(readFileSync(path.join(root, 'temp/demos/example/driver.mjs'), 'utf8').startsWith(driver)).toBe(true);
    rmSync(path.join(root, 'temp'), { recursive: true });
    writeFixture('demos/example/script.md', '> Other words.\n');
    expect(runDemoVideo('driver', 'example').stdout).toBe('Copied demos/example/driver.mjs to temp/demos/example/driver.mjs\nscript.md has changed since that driver was recorded\n');
  });

  it('leaves a driver already in temp untouched', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    writeFixture('demos/example/driver.mjs', driver);
    writeFixture('temp/demos/example/driver.mjs', 'mine\n');
    const result = runDemoVideo('driver', 'example');
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('temp/demos/example/driver.mjs already exists. Leaving it untouched.\n');
    expect(readFileSync(path.join(root, 'temp/demos/example/driver.mjs'), 'utf8')).toBe('mine\n');
  });
});

describe('demo-video narration and push failure catches through the entry script', () => {
  it('prints the ffprobe message and exits 1 for narration when ffprobe cannot run', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const result = runDemoVideoWithEnv({ ...process.env, PATH: nodeOnlyBin() }, 'narration', 'example');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('ffprobe could not be run: ffprobe could not be run: spawnSync ffprobe ENOENT\n');
  });

  it('prints the ffprobe message and exits 1 for push when narration planning cannot run ffprobe', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const result = runDemoVideoWithEnv({ ...process.env, PATH: nodeOnlyBin() }, 'push', 'example');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('ffprobe could not be run: ffprobe could not be run: spawnSync ffprobe ENOENT\n');
  });

  it('prints the no-repository message and exits 1 for push when no demo repository can be resolved', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    writeFixture('push-bin/ffprobe', '#!/bin/sh\nexit 0\n', 0o755);
    const before = treeSnapshot();
    const result = runDemoVideoWithEnv(
      {
        ...process.env,
        PATH: `${path.join(root, 'push-bin')}:${process.env.PATH}`,
        JANISSARY_DEMOS_REPOSITORY: '',
      },
      'push',
      'example',
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('No demo repository is set, and this project\'s origin isn\'t on GitHub. Add "demos": { "repository": "owner/name" } to .janissary/config.json and restart Janissary.\n');
    expect(treeSnapshot()).toEqual(before);
  });
});

describe('demo-video record through the entry script', () => {
  const usage = 'usage: demo-video record <name> (--log <server log> | --url <address>)\n';

  function writeFakeRecordTake(driverSource) {
    writeFixture('record-bin/ffprobe', '#!/bin/sh\necho 30\n', 0o755);
    writeFixture(
      'record-fixture/playwright/client.cjs',
      [
        'let onFrame = null;',
        'const page = {',
        '  on() {},',
        '  async goto() {},',
        '  async waitForSelector() {},',
        '  async waitForLoadState() {},',
        '  async evaluate() {},',
        '  async waitForFunction() {},',
        '  async close() {},',
        '  emitFrame(data, timestamp) {',
        "    if (onFrame === null) throw new Error('screencast has not started');",
        '    return onFrame({ data, timestamp, viewportWidth: 2560, viewportHeight: 1600 });',
        '  },',
        '  screencast: {',
        '    async showActions() { return {}; },',
        '    async start(options) { onFrame = options.onFrame; return {}; },',
        '    async stop() { return {}; },',
        '  },',
        '};',
        'const context = { async newPage() { return page; }, async close() {} };',
        'const browser = { async newContext() { return context; } };',
        'module.exports = { chromium: { async connect() { return browser; } } };',
        '',
      ].join('\n'),
    );
    writeFixture('temp/demos/example/driver.mjs', driverSource);
    return {
      ...process.env,
      PATH: `${path.join(root, 'record-bin')}:${process.env.PATH}`,
      JANISSARY_BROWSER_WS_ENDPOINT: 'ws://127.0.0.1:9/fake-attached-browser',
      JANISSARY_PLAYWRIGHT: path.join(root, 'record-fixture', 'playwright', 'client.cjs'),
    };
  }

  function runRecordWithFakeTake(env, ...args) {
    return spawnSync(process.execPath, [entry, 'record', ...args], {
      cwd: root,
      encoding: 'utf8',
      env,
      timeout: 30_000,
    });
  }

  it('reports the record usage line for a missing name, a missing flag value, an extra argument and an unknown option', () => {
    const missingName = runDemoVideo('record', '--url', 'http://127.0.0.1:59400/');
    expect(missingName.status).toBe(1);
    expect(missingName.stdout).toBe('');
    expect(missingName.stderr).toBe(usage);
    const missingValue = runDemoVideo('record', 'example', '--log');
    expect(missingValue.status).toBe(1);
    expect(missingValue.stdout).toBe('');
    expect(missingValue.stderr).toBe(usage);
    const extra = runDemoVideo('record', 'example', 'extra', '--url', 'http://127.0.0.1:59400/');
    expect(extra.status).toBe(1);
    expect(extra.stdout).toBe('');
    expect(extra.stderr).toBe(usage);
    const unknown = runDemoVideo('record', 'example', '--bogus', 'value');
    expect(unknown.status).toBe(1);
    expect(unknown.stdout).toBe('');
    expect(unknown.stderr).toBe(usage);
  });

  it('refuses neither address form and both address forms with one problem line and no take', () => {
    writeCleanDemo();
    const neither = runDemoVideo('record', 'example');
    expect(neither.status).toBe(1);
    expect(neither.stderr).toBe('');
    expect(neither.stdout).toBe('record needs exactly one of --log <server log> or --url <address>\n');
    const both = runDemoVideo('record', 'example', '--log', 'server.log', '--url', 'http://127.0.0.1:59400/');
    expect(both.status).toBe(1);
    expect(both.stderr).toBe('');
    expect(both.stdout).toBe('record needs exactly one of --log <server log> or --url <address>\n');
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'take.json'))).toBe(false);
  });

  it('applies the shared demo loading refusals before any session', () => {
    writeFixture('secret/script.md', '# Secret\n\n> Spoken words.\n');
    const unknown = runDemoVideo('record', '../secret', '--url', 'http://127.0.0.1:59400/');
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toBe('');
    expect(unknown.stdout).toBe('../secret: unknown demo\n');
    const missing = runDemoVideo('record', 'example', '--url', 'http://127.0.0.1:59400/');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toBe('');
    expect(missing.stdout).toBe('demos/example/script.md: no such file\n');
    writeFixture(
      'demos/example/script.md',
      ['> Spoken words.', 'Direction under the passage.', ''].join('\n'),
    );
    const problem = runDemoVideo('record', 'example', '--url', 'http://127.0.0.1:59400/');
    expect(problem.status).toBe(1);
    expect(problem.stderr).toBe('');
    expect(problem.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'take.json'))).toBe(false);
  });

  it.skipIf(!hasFfprobe)('refuses a distinct clip with no measurable file, naming it and writing no take', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const result = runDemoVideo('record', 'example', '--url', 'http://127.0.0.1:59400/');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('narration clip 53eeefce9ed023cb.mp3 has no measured duration\n');
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'take.json'))).toBe(false);
  });

  it('prints the ffprobe message and exits 1 when ffprobe cannot run', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const result = runDemoVideoWithEnv({ ...process.env, PATH: nodeOnlyBin() }, 'record', 'example', '--url', 'http://127.0.0.1:59400/');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('ffprobe could not be run: ffprobe could not be run: spawnSync ffprobe ENOENT\n');
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'take.json'))).toBe(false);
  });

  it('prints a collapsed one-line message when the record failure message is multi-line', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    writeFixture('record-bin/ffprobe', '#!/bin/sh\necho 1\n', 0o755);
    writeFixture(
      'record-fixture/playwright/client.cjs',
      String.raw`module.exports = { chromium: { connect: async () => { throw new Error('  entry\n  blew   up\t badly  '); } } };` + '\n',
    );
    const result = spawnSync(process.execPath, [entry, 'record', 'example', '--url', 'http://127.0.0.1:59400/'], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${path.join(root, 'record-bin')}:${process.env.PATH}`,
        JANISSARY_BROWSER_WS_ENDPOINT: 'ws://127.0.0.1:9/fake-attached-browser',
        JANISSARY_PLAYWRIGHT: path.join(root, 'record-fixture', 'playwright', 'client.cjs'),
      },
      timeout: 30_000,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('entry blew up badly\n');
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'take.json'))).toBe(false);
  }, 30_000);

  it('prints the recorded take lines for a successful --log record', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    writeFixture('server.log', '__JANUS_URL__ http://127.0.0.1:59400/?token=secret-token\n');
    writeFixture('scripts/e2e/inspect.mjs', "export const projectHelper = () => 'from the project';\n");
    const env = writeFakeRecordTake([
      'export default async ({ page, say, projectHelper }) => {',
      '  projectHelper();',
      '  await say(1);',
      "  await page.emitFrame('jpeg-1', 1_700_000_000_000);",
      "  await page.emitFrame('jpeg-2', 1_700_000_001_000);",
      '};',
      '',
    ].join('\n'));
    const result = runRecordWithFakeTake(env, 'example', '--log', 'server.log');
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe([
      'Recorded take with --log',
      'Frames written: 2',
      'Take length: 30000 ms',
      '',
    ].join('\n'));
    const take = JSON.parse(readFileSync(path.join(root, 'temp', 'demos', 'example', 'take.json'), 'utf8'));
    expect(take.frames).toEqual([
      { file: 'frame-0001.jpg', timestamp: 1_700_000_000_000 },
      { file: 'frame-0002.jpg', timestamp: 1_700_000_001_000 },
    ]);
    expect(take.end - take.start).toBe(30_000);
    expect(take).not.toHaveProperty('error');
  }, 30_000);

  it('prints one line naming the missing inspect helpers for a --log record outside a Janissary checkout', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    writeFixture('server.log', '__JANUS_URL__ http://127.0.0.1:59400/?token=secret-token\n');
    const env = writeFakeRecordTake('export default async () => {};\n');
    const result = runRecordWithFakeTake(env, 'example', '--log', 'server.log');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('scripts/e2e/inspect.mjs: no such file; --log records a Janissary checkout, use --url for any other app\n');
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'take.json'))).toBe(false);
  }, 30_000);

  it('prints the recorded take lines for a successful --url record', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const env = writeFakeRecordTake([
      'export default async ({ page, say }) => {',
      '  await say(1);',
      "  await page.emitFrame('jpeg-1', 1_700_000_000_000);",
      "  await page.emitFrame('jpeg-2', 1_700_000_001_000);",
      '};',
      '',
    ].join('\n'));
    const result = runRecordWithFakeTake(env, 'example', '--url', 'http://127.0.0.1:59400/');
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe([
      'Recorded take with --url',
      'Frames written: 2',
      'Take length: 30000 ms',
      '',
    ].join('\n'));
    const take = JSON.parse(readFileSync(path.join(root, 'temp', 'demos', 'example', 'take.json'), 'utf8'));
    expect(take.frames).toEqual([
      { file: 'frame-0001.jpg', timestamp: 1_700_000_000_000 },
      { file: 'frame-0002.jpg', timestamp: 1_700_000_001_000 },
    ]);
    expect(take.end - take.start).toBe(30_000);
    expect(take).not.toHaveProperty('error');
  }, 30_000);

  it('prints the take path suffix when the driver fails after the screencast', () => {
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const env = writeFakeRecordTake([
      'export default async ({ page, say }) => {',
      '  await say(1);',
      "  await page.emitFrame('jpeg-1', 1_700_000_000_000);",
      "  throw new Error('driver blew up');",
      '};',
      '',
    ].join('\n'));
    const result = runRecordWithFakeTake(env, 'example', '--url', 'http://127.0.0.1:59400/');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('driver blew up (take: temp/demos/example/take.json)\n');
    const take = JSON.parse(readFileSync(path.join(root, 'temp', 'demos', 'example', 'take.json'), 'utf8'));
    expect(take.error).toBe('driver blew up');
    expect(take.frames).toEqual([{ file: 'frame-0001.jpg', timestamp: 1_700_000_000_000 }]);
  }, 30_000);

  it('applies the shared demo loading refusals to a name starting with a hyphen', () => {
    const missing = runDemoVideo('record', '-abc', '--url', 'http://127.0.0.1:59400/');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toBe('');
    expect(missing.stdout).toBe('demos/-abc/script.md: no such file\n');
    writeFixture(
      'demos/-abc/script.md',
      ['> Spoken words.', 'Direction under the passage.', ''].join('\n'),
    );
    const problem = runDemoVideo('record', '-abc', '--url', 'http://127.0.0.1:59400/');
    expect(problem.status).toBe(1);
    expect(problem.stderr).toBe('');
    expect(problem.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
    const invalid = runDemoVideo('record', '-abc_def', '--url', 'http://127.0.0.1:59400/');
    expect(invalid.status).toBe(1);
    expect(invalid.stderr).toBe('');
    expect(invalid.stdout).toBe('-abc_def: unknown demo\n');
  });

  it('plans narration clips for a clean demo whose name starts with a hyphen', () => {
    writeFixture('demos/-abc/script.md', '> Spoken words.\n');
    const result = runDemoVideoWithEnv({ ...process.env, PATH: nodeOnlyBin() }, 'record', '-abc', '--url', 'http://127.0.0.1:59400/');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('ffprobe could not be run: ffprobe could not be run: spawnSync ffprobe ENOENT\n');
    expect(existsSync(path.join(root, 'temp', 'demos', '-abc', 'take.json'))).toBe(false);
  });

  it('keeps the address-form and extra-argument boundaries for a name starting with a hyphen', () => {
    const neither = runDemoVideo('record', '-abc');
    expect(neither.status).toBe(1);
    expect(neither.stderr).toBe('');
    expect(neither.stdout).toBe('record needs exactly one of --log <server log> or --url <address>\n');
    const extra = runDemoVideo('record', '-abc', 'extra', '--url', 'http://127.0.0.1:59400/');
    expect(extra.status).toBe(1);
    expect(extra.stdout).toBe('');
    expect(extra.stderr).toBe(usage);
    expect(existsSync(path.join(root, 'temp', 'demos', '-abc', 'take.json'))).toBe(false);
  });

  it('takes the token after -- as the record demo name', () => {
    const missing = runDemoVideo('record', '--', '-abc', '--url', 'http://127.0.0.1:59400/');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toBe('');
    expect(missing.stdout).toBe('demos/-abc/script.md: no such file\n');
    writeFixture(
      'demos/--url/script.md',
      ['> Spoken words.', 'Direction under the passage.', ''].join('\n'),
    );
    const optionLike = runDemoVideo('record', '--', '--url', '--log', 'server.log');
    expect(optionLike.status).toBe(1);
    expect(optionLike.stderr).toBe('');
    expect(optionLike.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
  });
});

describe('demo-video assemble through the entry script', () => {
  const ASSEMBLE_EPOCH = 1_700_000_000_000;

  function writeAssembleTake({ error } = {}) {
    const hash = clipHash(SHARED_VOICE_ID, SHARED_MODEL, 'First clip.');
    writeFixture('demos/example/script.md', '> First clip.\n');
    writeFixture(`demos/example/narration/${hash}.mp3`, 'clip audio\n');
    writeFixture('temp/demos/example/frame-0001.jpg', 'jpeg-1\n');
    writeFixture('temp/demos/example/frame-0002.jpg', 'jpeg-2\n');
    const take = {
      start: ASSEMBLE_EPOCH,
      end: ASSEMBLE_EPOCH + 1000,
      clips: [100],
      frames: [
        { file: 'frame-0001.jpg', timestamp: ASSEMBLE_EPOCH - 100 },
        { file: 'frame-0002.jpg', timestamp: ASSEMBLE_EPOCH + 500 },
      ],
    };
    if (error !== undefined) take.error = error;
    writeFixture('temp/demos/example/take.json', `${JSON.stringify(take, null, 2)}\n`);
    return hash;
  }

  function writeAssembleBin(ffmpegScript) {
    writeFixture('assemble-bin/ffprobe', [
      '#!/bin/sh',
      'for arg in "$@"; do',
      '  case "$arg" in',
      "    stream=*) echo '{\"streams\":[{\"codec_type\":\"video\",\"codec_name\":\"h264\",\"width\":2560,\"height\":1600,\"duration\":\"1.000\"},{\"codec_type\":\"audio\",\"codec_name\":\"aac\",\"duration\":\"1.000\"},{\"codec_type\":\"subtitle\",\"codec_name\":\"mov_text\",\"duration\":\"1.000\"}],\"format\":{\"duration\":\"1.000\"}}'; exit 0 ;;",
      '  esac',
      'done',
      'echo 0.8',
      '',
    ].join('\n'), 0o755);
    writeFixture('assemble-bin/ffmpeg', ffmpegScript, 0o755);
    return { ...process.env, PATH: `${path.join(root, 'assemble-bin')}:${process.env.PATH}` };
  }

  function runAssembleWithEnv(env, ...args) {
    return spawnSync(process.execPath, [entry, 'assemble', ...args], {
      cwd: root,
      encoding: 'utf8',
      env,
      timeout: 30_000,
    });
  }

  it('reports the assemble usage line for a missing name and an extra argument', () => {
    const missing = runDemoVideo('assemble');
    expect(missing.status).toBe(1);
    expect(missing.stdout).toBe('');
    expect(missing.stderr).toBe('usage: demo-video assemble <name>\n');
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const extra = runDemoVideo('assemble', 'example', 'extra');
    expect(extra.status).toBe(1);
    expect(extra.stdout).toBe('');
    expect(extra.stderr).toBe('usage: demo-video assemble <name>\n');
  });

  it('applies the shared demo loading refusals before reading the take', () => {
    writeFixture('secret/script.md', '# Secret\n\n> Spoken words.\n');
    const unknown = runDemoVideo('assemble', '../secret');
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toBe('');
    expect(unknown.stdout).toBe('../secret: unknown demo\n');
    const missing = runDemoVideo('assemble', 'example');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toBe('');
    expect(missing.stdout).toBe('demos/example/script.md: no such file\n');
    writeFixture(
      'demos/example/script.md',
      ['> Spoken words.', 'Direction under the passage.', ''].join('\n'),
    );
    const problem = runDemoVideo('assemble', 'example');
    expect(problem.status).toBe(1);
    expect(problem.stderr).toBe('');
    expect(problem.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
    writeFixture('demos/example/script.md', '# Example\n\nOpen the thing.\n');
    const passageless = runDemoVideo('assemble', 'example');
    expect(passageless.status).toBe(1);
    expect(passageless.stderr).toBe('');
    expect(passageless.stdout).toBe('script.md:1: no spoken passage\n');
  });

  it('prints the assembled and duration lines for a successful assembly', () => {
    const hash = writeAssembleTake();
    const env = writeAssembleBin('#!/bin/sh\nfor last; do :; done\nprintf \'fake mp4\\n\' > "$last"\n');

    const result = runAssembleWithEnv(env, 'example');

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('Assembled temp/demos/example/example.mp4\nDuration: 1000 ms\n');
    expect(existsSync(path.join(root, 'temp/demos/example/frame-0001.jpg'))).toBe(false);
    expect(existsSync(path.join(root, 'temp/demos/example/frame-0002.jpg'))).toBe(false);
    expect(readFileSync(path.join(root, 'temp/demos/example/example.mp4'), 'utf8')).toBe('fake mp4\n');
    expect(existsSync(path.join(root, 'temp/demos/example/captions.vtt'))).toBe(true);
    expect(existsSync(path.join(root, 'temp/demos/example/take.json'))).toBe(true);
    expect(existsSync(path.join(root, `demos/example/narration/${hash}.mp3`))).toBe(true);
  }, 30_000);

  it('prints one problem line and keeps frames when the encode fails', () => {
    writeAssembleTake();
    const env = writeAssembleBin('#!/bin/sh\necho \'encode exploded\' >&2\nexit 3\n');

    const result = runAssembleWithEnv(env, 'example');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('ffmpeg encode failed: encode exploded\n');
    expect(existsSync(path.join(root, 'temp/demos/example/frame-0001.jpg'))).toBe(true);
    expect(existsSync(path.join(root, 'temp/demos/example/frame-0002.jpg'))).toBe(true);
  }, 30_000);

  it('prints one problem line and keeps frames when the take carrying an error is assembled through the entry script', () => {
    writeAssembleTake({ error: 'driver blew up' });
    const env = writeAssembleBin('#!/bin/sh\nfor last; do :; done\nprintf \'fake mp4\\n\' > "$last"\n');

    const result = runAssembleWithEnv(env, 'example');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('temp/demos/example/take.json: recording failed: driver blew up\n');
    expect(existsSync(path.join(root, 'temp/demos/example/frame-0001.jpg'))).toBe(true);
    expect(existsSync(path.join(root, 'temp/demos/example/frame-0002.jpg'))).toBe(true);
    expect(existsSync(path.join(root, 'temp/demos/example/example.mp4'))).toBe(false);
    expect(existsSync(path.join(root, 'temp/demos/example/captions.vtt'))).toBe(false);
  }, 30_000);

  it('prints the missing ffprobe line when ffprobe cannot run', () => {
    writeAssembleTake();

    const result = runDemoVideoWithEnv({ ...process.env, PATH: nodeOnlyBin() }, 'assemble', 'example');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('ffprobe is missing from PATH\n');
    expect(existsSync(path.join(root, 'temp/demos/example/frame-0001.jpg'))).toBe(true);
    expect(existsSync(path.join(root, 'temp/demos/example/frame-0002.jpg'))).toBe(true);
  });
});

describe('demo-video release through the entry script', () => {
  const RELEASE_REPOSITORY = 'owner/demos-test';
  const RELEASE_URL = `https://github.com/${RELEASE_REPOSITORY}/releases/tag/example`;
  const FAKE_GH = [
    '#!/usr/bin/env node',
    "import { createHash } from 'node:crypto';",
    "import { readFileSync, writeFileSync } from 'node:fs';",
    "import path from 'node:path';",
    'const statePath = process.env.FAKE_GH_STATE;',
    "const state = JSON.parse(readFileSync(statePath, 'utf8'));",
    "function save() { writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\\n`); }",
    "function fail(message) { process.stderr.write(`${message}\\n`); process.exit(1); }",
    'const args = process.argv.slice(2);',
    "if (args[0] === 'release' && args[1] === 'view') {",
    '  if (!state.exists) fail(\'release not found\');',
    '  console.log(JSON.stringify({ url: state.url, assets: state.assets.map((asset) => ({ id: asset.id, name: asset.name, digest: asset.digest })) }));',
    "} else if (args[0] === 'release' && args[1] === 'create') {",
    "  if (state.exists) fail('release already exists');",
    '  state.exists = true;',
    "  state.notes = '';",
    '  save();',
    '  console.log(state.url);',
    "} else if (args[0] === 'release' && args[1] === 'upload') {",
    '  const assetName = path.basename(args[3]);',
    "  const realName = assetName.endsWith('.tmp') ? assetName.slice(0, -4) : assetName;",
    '  if (process.env.FAKE_GH_FAIL_UPLOAD === realName) fail(`upload exploded for ${realName}`);',
    "  const content = readFileSync(args[3], 'utf8');",
    "  const digest = `sha256:${createHash('sha256').update(content).digest('hex')}`;",
    '  state.assets.push({ id: state.nextId, name: assetName, content, digest });',
    '  state.nextId += 1;',
    '  save();',
    "} else if (args[0] === 'release' && args[1] === 'delete-asset') {",
    '  const index = state.assets.findIndex((asset) => asset.name === args[3]);',
    "  if (index < 0) fail(`${args[3]} not found`);",
    '  state.assets.splice(index, 1);',
    '  save();',
    "} else if (args[0] === 'release' && args[1] === 'edit') {",
    "  state.notes = args[args.indexOf('--notes') + 1];",
    '  save();',
    "} else if (args[0] === 'api') {",
    "  const assetId = Number(args[3].split('/').at(-1));",
    '  const asset = state.assets.find((candidate) => candidate.id === assetId);',
    "  if (asset === undefined) fail('asset not found');",
    "  asset.name = args[5].slice('name='.length);",
    '  save();',
    "  console.log('{}');",
    '} else {',
    "  fail(`unexpected gh ${args.join(' ')}`);",
    '}',
    '',
  ].join('\n');

  function writeReleaseFixture({ failUpload = false } = {}) {
    const source = path.join(root, 'release-fixture', 'src');
    mkdirSync(source, { recursive: true });
    git(source, ['init', '--quiet', '--initial-branch=master']);
    commitFiles(source, ['README.md'], 'chore: initial commit');
    const demos = path.join(root, 'demos');
    git(root, ['clone', '--depth', '1', '--quiet', `file://${source}`, demos]);
    git(demos, ['remote', 'set-url', 'origin', `https://github.com/${RELEASE_REPOSITORY}.git`]);
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const demosSha = git(demos, ['rev-parse', 'HEAD']).trim();
    writeFixture('temp/demos/example/example.mp4', 'new video bytes\n');
    writeFixture('temp/demos/example/captions.vtt', 'WEBVTT\n\nnew captions\n');
    const state = {
      exists: true,
      notes: 'old-notes',
      nextId: 3,
      url: RELEASE_URL,
      assets: [
        { id: 1, name: 'example.mp4', content: 'old mp4\n', digest: 'sha256:old-mp4' },
        { id: 2, name: 'example.vtt', content: 'old vtt\n', digest: 'sha256:old-vtt' },
      ],
    };
    writeFixture('release-fixture/state.json', `${JSON.stringify(state, null, 2)}\n`);
    writeFixture('release-bin/gh.mjs', FAKE_GH, 0o755);
    symlinkSync(path.join(root, 'release-bin', 'gh.mjs'), path.join(root, 'release-bin', 'gh'));
    return {
      demosSha,
      env: {
        ...process.env,
        PATH: `${path.join(root, 'release-bin')}:${process.env.PATH}`,
        JANISSARY_DEMOS_REPOSITORY: RELEASE_REPOSITORY,
        FAKE_GH_STATE: path.join(root, 'release-fixture', 'state.json'),
        ...(failUpload && { FAKE_GH_FAIL_UPLOAD: 'example.mp4' }),
      },
    };
  }

  function readReleaseState() {
    return JSON.parse(readFileSync(path.join(root, 'release-fixture', 'state.json'), 'utf8'));
  }

  function runReleaseWithEnv(env, ...args) {
    return spawnSync(process.execPath, [entry, 'release', ...args], {
      cwd: root,
      encoding: 'utf8',
      env,
      timeout: 30_000,
    });
  }

  it('reports the release usage line for a missing name and an extra argument', () => {
    const missing = runDemoVideo('release');
    expect(missing.status).toBe(1);
    expect(missing.stdout).toBe('');
    expect(missing.stderr).toBe('usage: demo-video release <name>\n');
    writeFixture('demos/example/script.md', '> Spoken words.\n');
    const extra = runDemoVideo('release', 'example', 'extra');
    expect(extra.status).toBe(1);
    expect(extra.stdout).toBe('');
    expect(extra.stderr).toBe('usage: demo-video release <name>\n');
  });

  it('applies the shared demo loading refusals before releasing', () => {
    writeFixture('secret/script.md', '# Secret\n\n> Spoken words.\n');
    const unknown = runDemoVideo('release', '../secret');
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toBe('');
    expect(unknown.stdout).toBe('../secret: unknown demo\n');
    const missing = runDemoVideo('release', 'example');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toBe('');
    expect(missing.stdout).toBe('demos/example/script.md: no such file\n');
    writeFixture(
      'demos/example/script.md',
      ['> Spoken words.', 'Direction under the passage.', ''].join('\n'),
    );
    const problem = runDemoVideo('release', 'example');
    expect(problem.status).toBe(1);
    expect(problem.stderr).toBe('');
    expect(problem.stdout).toBe('script.md:2: unmarked line directly under a passage\n');
    writeFixture('demos/example/script.md', '# Example\n\nOpen the thing.\n');
    const passageless = runDemoVideo('release', 'example');
    expect(passageless.status).toBe(1);
    expect(passageless.stderr).toBe('');
    expect(passageless.stdout).toBe('script.md:1: no spoken passage\n');
  });

  it('prints exactly the release URL and sets the notes to the demos HEAD on success', () => {
    const { demosSha, env } = writeReleaseFixture();

    const result = runReleaseWithEnv(env, 'example');

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe(`${RELEASE_URL}\n`);
    const state = readReleaseState();
    expect(state.notes).toBe(demosSha);
    const contents = Object.fromEntries(state.assets.map((asset) => [asset.name, asset.content]));
    expect(contents).toEqual({ 'example.mp4': 'new video bytes\n', 'example.vtt': 'WEBVTT\n\nnew captions\n' });
  }, 30_000);

  it('prints one problem line and leaves the notes unchanged when the upload fails', () => {
    const { env } = writeReleaseFixture({ failUpload: true });

    const result = runReleaseWithEnv(env, 'example');

    expect(result.status).toBe(1);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('failed to upload example.mp4.tmp: upload exploded for example.mp4\n');
    const state = readReleaseState();
    expect(state.notes).toBe('old-notes');
    const contents = Object.fromEntries(state.assets.map((asset) => [asset.name, asset.content]));
    expect(contents).toEqual({ 'example.mp4': 'old mp4\n', 'example.vtt': 'old vtt\n' });
  }, 30_000);
});
