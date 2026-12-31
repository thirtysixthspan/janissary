import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { quietStatusLine } from './check-diff.mjs';
import { commitFiles, createRepo, git, gitEnv, writeFile } from './git-fixture.mjs';
import { scriptPath } from './script-path.mjs';

const checkDiff = scriptPath('check-diff.mjs');

function run(cwd, args, env = gitEnv) {
  return spawnSync(process.execPath, [checkDiff, ...args], { cwd, env, encoding: 'utf8', timeout: 30_000 });
}

function start(cwd, args, env = gitEnv) {
  const child = spawn(process.execPath, [checkDiff, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const done = new Promise((resolve) => {
    child.on('close', (code) => resolve({ status: code, stdout, stderr }));
  });
  return { child, done };
}

async function waitFor(predicate, child) {
  const outcome = await vi.waitFor(() => {
    if (predicate()) return 'met';
    if (child.exitCode !== null) return 'exited';
    throw new Error('condition not met');
  }, { timeout: 5000, interval: 20 });
  if (outcome === 'exited') throw new Error('check-diff exited before the condition was met');
}

function shim(file, body) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
}

function shimEnv(repo) {
  return { ...gitEnv, PATH: `${path.join(repo, 'bin')}${path.delimiter}${gitEnv.PATH}` };
}

function controlledRepo(eslintBody, changed = ['bad.mjs', 'src/a.ts']) {
  const repo = createRepo('check-diff-quiet-');
  writeFile(repo, '.gitignore', 'node_modules/\nbin/\ntemp/\n');
  for (const file of changed) writeFile(repo, file, 'const =\n');
  shim(path.join(repo, 'node_modules', '.bin', 'eslint'), eslintBody);
  shim(path.join(repo, 'bin', 'npm'), String.raw`printf '%s\n' "$*" >> npm-started;exit 0`);
  return repo;
}

function statusLines(result) {
  return result.stdout.trim().split('\n');
}

function logFrom(line) {
  return line.split(' · log: ', 2)[1];
}

const DIAGNOSTIC = 'Parsing error: Unexpected token =';
const FAILING = String.raw`printf 'lint stdout marker\n';printf '${DIAGNOSTIC}\n' >&2;exit 1`;
const BLOCKING = String.raw`printf 'x\n' > lint-started;while [ ! -f release ]; do sleep 0.02; done;printf '${DIAGNOSTIC}\n' >&2;exit 1`;
const BLOCKING_PASS = String.raw`printf 'pass stdout marker\n';printf 'x\n' > lint-started;while [ ! -f release ]; do sleep 0.02; done;exit 0`;

function createFailingLintRepo() {
  const repo = createRepo('check-diff-detail-');
  writeFile(repo, '.gitignore', 'node_modules/\n');
  writeFile(repo, 'bad.mjs', 'const =\n');
  const eslint = path.join(repo, 'node_modules', '.bin', 'eslint');
  mkdirSync(path.dirname(eslint), { recursive: true });
  writeFileSync(eslint, '#!/bin/sh\necho "bad.mjs"\necho "  1:7  error  Parsing error: Unexpected token =  no-unexpected-multiline"\nexit 1\n', { mode: 0o755 });
  return repo;
}

describe('check-diff base ref', () => {
  let repo;

  beforeEach(() => {
    repo = createRepo('check-diff-');
    git(repo, ['checkout', '--quiet', '-b', 'feature']);
    commitFiles(repo, ['notes.md'], 'docs: add notes');
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
  });

  it('prints no changes on a clean tree without a base, even with committed branch changes', () => {
    const result = run(repo, []);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('check:diff: no changes');
  });

  it("finds the branch's committed changes against the base", () => {
    const result = run(repo, ['--base', 'master']);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('check:diff: no checks apply to the changed files');
  });

  it('names the base when nothing changed against it', () => {
    const result = run(repo, ['--base=HEAD']);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('check:diff: no changes against HEAD');
  });

  it('passes committed and untracked instructions to one agent lint check', () => {
    writeFile(repo, 'agent-lint.config.json', JSON.stringify({ files: ['ai/**/*.md', 'AGENTS.md'] }));
    commitFiles(repo, ['ai/guide.md', 'ai/obsolete.md'], 'docs: add instructions');
    git(repo, ['rm', '--quiet', 'ai/obsolete.md']);
    writeFile(repo, 'AGENTS.md');
    writeFile(repo, '.gitignore', 'bin/\n');
    shim(path.join(repo, 'bin', 'npm'), String.raw`printf '%s\n' "$@" >&2;exit 1`);

    const result = run(repo, ['--base', 'master'], shimEnv(repo));
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('check:diff: running agent-lint\n');
    expect(result.stdout).toContain('run\nlint:agents\n--\n--file\nai/guide.md\n--file\nAGENTS.md\n');
    expect(result.stdout).toContain('agent-lint ✗ exit 1');
  });

  it('fails on a base git cannot resolve', () => {
    const result = run(repo, ['--base', 'no-such-ref']);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('check:diff: cannot diff against no-such-ref');
  });

  it('fails when --base has no ref', () => {
    const result = run(repo, ['--base']);
    expect(result.status).toBe(1);
    expect(result.stdout.trim()).toBe('check:diff: --base needs a git ref');
  });
});

describe('check-diff detailed reporting', () => {
  let repo;

  beforeEach(() => {
    repo = createFailingLintRepo();
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
  });

  it('prints the failure block and summary for a failing check without a retained log path', () => {
    const result = run(repo, []);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('check:diff: running lint');
    expect(result.stdout).toContain('--- lint ✗ exit 1: $janissary/scripts/run.mjs lint-files ---');
    expect(result.stdout).toContain('Parsing error: Unexpected token =');
    expect(result.stdout).toMatch(/lint ✗ \(\d+ms\) exit 1: \$janissary\/scripts\/run\.mjs lint-files/);
    expect(result.stdout).toMatch(/total: \d+ms/);
    expect(result.stdout).not.toContain('quiet-checks');
    expect(result.stdout).not.toContain('log:');
  });
});

describe('check-diff quiet reporting', () => {
  let repo;

  afterEach(() => {
    if (repo !== undefined) rmSync(repo, { recursive: true, force: true });
    repo = undefined;
  });

  it('reports one status line per check, with the retained log only on the failing line', () => {
    repo = controlledRepo(FAILING);
    const result = run(repo, ['--quiet'], shimEnv(repo));
    expect(result.status).toBe(1);
    const lines = statusLines(result);
    expect(lines).toHaveLength(6);
    expect(lines[0]).toBe('check:diff: running lint, tsc, test:server');
    expect(lines[1]).toBe('');
    expect(lines[2]).toMatch(/^lint ✗ \(\d+ms\) exit 1 · log: /);
    expect(lines[3]).toMatch(/^tsc ✓ \(\d+ms\)$/);
    expect(lines[4]).toMatch(/^test:server ✓ \(\d+ms\)$/);
    expect(lines[5]).toMatch(/^total: \d+ms$/);
    expect(result.stdout).not.toContain(DIAGNOSTIC);
    expect(result.stdout).not.toContain('lint stdout marker');
    const log = logFrom(lines[2]);
    expect(log).toContain(path.join('temp', 'quiet-checks', 'check-'));
    expect(existsSync(log)).toBe(true);
    const text = readFileSync(log, 'utf8');
    expect(text).toContain('lint stdout marker');
    expect(text).toContain(DIAGNOSTIC);
  });

  it('forwards the minimal reporter to the direct quiet test check through the npm separator', () => {
    repo = controlledRepo('exit 0');
    const result = run(repo, ['--quiet'], shimEnv(repo));
    expect(result.status).toBe(0);
    const started = readFileSync(path.join(repo, 'npm-started'), 'utf8').trim().split('\n');
    expect(started).toContain('run typecheck:diff');
    expect(started.filter((line) => line.includes('--reporter=minimal')))
      .toEqual(['run test:diff:server -- --reporter=minimal']);
  });

  it('starts the second check while the first is still running', async () => {
    repo = controlledRepo(BLOCKING);
    const started = start(repo, ['--quiet'], shimEnv(repo));
    try {
      await waitFor(() => existsSync(path.join(repo, 'lint-started'))
        && existsSync(path.join(repo, 'npm-started')), started.child);
      expect(existsSync(path.join(repo, 'release'))).toBe(false);
      writeFileSync(path.join(repo, 'release'), 'go');
      const result = await started.done;
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('lint ✗');
    } finally {
      writeFileSync(path.join(repo, 'release'), 'go');
      await started.done;
    }
  });

  it('skips checks scheduled after a failed check with --seq', () => {
    repo = controlledRepo(String.raw`printf '${DIAGNOSTIC}\n' >&2;exit 1`);
    const result = run(repo, ['--quiet', '--seq'], shimEnv(repo));
    expect(result.status).toBe(1);
    expect(existsSync(path.join(repo, 'npm-started'))).toBe(false);
    const lines = statusLines(result);
    expect(lines).toHaveLength(6);
    expect(lines[0]).toBe('check:diff: running lint, tsc, test:server');
    expect(lines[2]).toMatch(/^lint ✗ \(\d+ms\) exit 1 · log: /);
    expect(lines[3]).toBe('tsc - skipped');
    expect(lines[4]).toBe('test:server - skipped');
    expect(lines[5]).toMatch(/^total: \d+ms$/);
    expect(result.stdout).not.toContain(DIAGNOSTIC);
  });

  it('keeps clean-tree, no-check and bad-base lines exact with no log reserved', () => {
    repo = createRepo('check-diff-quiet-exit-');
    git(repo, ['checkout', '--quiet', '-b', 'feature']);
    commitFiles(repo, ['notes.md'], 'docs: add notes');
    const cases = [
      [[], 'check:diff: no changes', 0],
      [['--base', 'master'], 'check:diff: no checks apply to the changed files', 0],
      [['--base=HEAD'], 'check:diff: no changes against HEAD', 0],
      [['--base', 'no-such-ref'], expect.stringContaining('check:diff: cannot diff against no-such-ref'), 1],
      [['--base'], 'check:diff: --base needs a git ref', 1],
    ];
    for (const [args, expected, status] of cases) {
      const result = run(repo, ['--quiet', ...args]);
      expect(result.status).toBe(status);
      expect(result.stdout.trim()).toEqual(expected);
      expect(existsSync(path.join(repo, 'temp', 'quiet-checks'))).toBe(false);
    }
  });

  it('names a log-open failure without starting checks or printing a log path', () => {
    repo = controlledRepo(FAILING);
    mkdirSync(path.join(repo, 'temp'), { recursive: true });
    writeFileSync(path.join(repo, 'temp', 'quiet-checks'), 'blocked');
    const result = run(repo, ['--quiet'], shimEnv(repo));
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('lint ✗ (');
    expect(result.stdout).toMatch(/could not open log \(/);
    expect(result.stdout).not.toContain(' · log: ');
    expect(existsSync(path.join(repo, 'npm-started'))).toBe(false);
  });

  it('names a signal interruption with the partial log kept for searching', () => {
    repo = createRepo('check-diff-quiet-signal-');
    writeFile(repo, '.gitignore', 'bin/\n');
    writeFile(repo, 'src/a.md', 'notes\n');
    shim(path.join(repo, 'bin', 'npm'), String.raw`printf 'before interrupt\n';kill -INT $$`);
    const result = run(repo, ['--quiet'], shimEnv(repo));
    expect(result.status).toBe(1);
    const lines = statusLines(result);
    expect(lines[0]).toBe('check:diff: running tsc, test:server');
    const interrupted = lines.filter((line) => line.startsWith('tsc ✗') || line.startsWith('test:server ✗'));
    expect(interrupted).toHaveLength(2);
    for (const line of interrupted) {
      expect(line).toMatch(/ ✗ \(\d+ms\) exit SIGINT · log: /);
      expect(readFileSync(logFrom(line), 'utf8')).toContain('before interrupt');
    }
  });

  it('exits 130 with a full quiet report when the runner is interrupted', async () => {
    repo = controlledRepo(BLOCKING);
    const started = start(repo, ['--quiet', '--seq'], shimEnv(repo));
    try {
      await waitFor(() => existsSync(path.join(repo, 'lint-started')), started.child);
      started.child.kill('SIGINT');
      writeFileSync(path.join(repo, 'release'), 'go');
      const result = await started.done;
      expect(result.status).toBe(130);
      const lines = statusLines(result);
      expect(lines).toHaveLength(6);
      expect(lines[0]).toBe('check:diff: running lint, tsc, test:server');
      expect(lines[1]).toBe('');
      expect(lines[2]).toMatch(/^lint ✗ \(\d+ms\) exit 1 · log: /);
      expect(lines[3]).toBe('tsc - skipped');
      expect(lines[4]).toBe('test:server - skipped');
      expect(lines[5]).toMatch(/^total: \d+ms$/);
      expect(readFileSync(logFrom(lines[2]), 'utf8')).toContain(DIAGNOSTIC);
    } finally {
      writeFileSync(path.join(repo, 'release'), 'go');
      await started.done;
    }
  });

  it('exits 130 with a full quiet report when the runner is interrupted while a check passes', async () => {
    repo = controlledRepo(BLOCKING_PASS);
    const started = start(repo, ['--quiet', '--seq'], shimEnv(repo));
    try {
      await waitFor(() => existsSync(path.join(repo, 'lint-started')), started.child);
      started.child.kill('SIGINT');
      writeFileSync(path.join(repo, 'release'), 'go');
      const result = await started.done;
      expect(result.status).toBe(130);
      const lines = statusLines(result);
      expect(lines).toHaveLength(6);
      expect(lines[0]).toBe('check:diff: running lint, tsc, test:server');
      expect(lines[1]).toBe('');
      expect(lines[2]).toMatch(/^lint ✓ \(\d+ms\)$/);
      expect(lines[3]).toBe('tsc - skipped');
      expect(lines[4]).toBe('test:server - skipped');
      expect(lines[5]).toMatch(/^total: \d+ms$/);
      expect(existsSync(path.join(repo, 'npm-started'))).toBe(false);
      const logRoot = path.join(repo, 'temp', 'quiet-checks');
      const logDir = readdirSync(logRoot).find((entry) => entry.startsWith('check-'));
      expect(readFileSync(path.join(logRoot, logDir, 'output.log'), 'utf8')).toContain('pass stdout marker');
    } finally {
      writeFileSync(path.join(repo, 'release'), 'go');
      await started.done;
    }
  });
});

describe('check-diff quiet status lines', () => {
  it('uses the runner cause and log path wording without inventing error text', () => {
    expect(quietStatusLine({ name: 'lint', status: 'fail', cause: 'could not write log (disk full)', time: 12, log: '/tmp/partial.log' }))
      .toBe('lint ✗ (12ms) could not write log (disk full) · log: /tmp/partial.log');
    expect(quietStatusLine({ name: 'lint', status: 'fail', cause: 'could not open log (EACCES)', time: 7 }))
      .toBe('lint ✗ (7ms) could not open log (EACCES)');
    expect(quietStatusLine({ name: 'lint', status: 'fail', cause: 'exit SIGINT', time: 9, log: '/tmp/partial.log' }))
      .toBe('lint ✗ (9ms) exit SIGINT · log: /tmp/partial.log');
    expect(quietStatusLine({ name: 'tsc', status: 'pass', cause: null, time: 9 }))
      .toBe('tsc ✓ (9ms)');
    expect(quietStatusLine({ name: 'tsc', status: 'skipped', cause: null, time: 0 }))
      .toBe('tsc - skipped');
  });
});
