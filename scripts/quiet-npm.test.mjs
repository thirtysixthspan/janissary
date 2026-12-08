import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeDescriptor, statusLine } from './quiet-npm.mjs';
import { scriptPath } from './script-path.mjs';

const quietNpm = scriptPath('quiet-npm.mjs');

const ALIASES = [
  ['typecheck:quiet', 'typecheck'],
  ['typecheck:diff:quiet', 'typecheck:diff'],
  ['test:quiet', 'test'],
  ['test:diff:quiet', 'test:diff'],
  ['test:diff:server:quiet', 'test:diff:server'],
  ['test:diff:web:quiet', 'test:diff:web'],
  ['build:quiet', 'build'],
];

const ORIGINALS = {
  build: 'tsc && npm run build:web',
  test: 'vitest run --project server --project client',
  'test:diff:server': 'vitest run --project server --changed',
  'test:diff:web': 'vitest run --project client --changed',
  'test:diff': 'vitest run --changed --project server --project client',
  typecheck: 'tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.type-tests.json && tsc --noEmit -p web/tsconfig.json',
  'typecheck:diff': 'tsc --noEmit --incremental --tsBuildInfoFile node_modules/.cache/tsc/server.tsbuildinfo -p tsconfig.json && tsc --noEmit --incremental --tsBuildInfoFile node_modules/.cache/tsc/type-tests.tsbuildinfo -p tsconfig.type-tests.json && tsc --noEmit --incremental --tsBuildInfoFile node_modules/.cache/tsc/web.tsbuildinfo -p web/tsconfig.json',
};

let project;
let bin;
let argsFile;

beforeEach(() => {
  project = mkdtempSync(path.join(os.tmpdir(), 'quiet-npm-'));
  bin = path.join(project, 'bin');
  mkdirSync(bin, { recursive: true });
  argsFile = path.join(project, 'npm-args.txt');
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
});

function stubNpm({ code = 0, stdout = '', stderr = '', signal } = {}) {
  const lines = [String.raw`printf '%s\n' "$@" > ${JSON.stringify(argsFile)}`];
  if (stdout !== '') lines.push(String.raw`printf '%s\n' ${JSON.stringify(stdout)}`);
  if (stderr !== '') lines.push(String.raw`printf '%s\n' ${JSON.stringify(stderr)} >&2`);
  lines.push(signal === undefined ? `exit ${code}` : `kill -${signal} $$`);
  const stub = path.join(bin, 'npm');
  writeFileSync(stub, `#!/bin/sh\n${lines.join('\n')}\n`);
  chmodSync(stub, 0o755);
}

function run(...args) {
  return spawnSync(process.execPath, [quietNpm, ...args], {
    cwd: project,
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` },
    encoding: 'utf8',
    timeout: 30_000,
  });
}

function recordedArgs() {
  return readFileSync(argsFile, 'utf8').trim().split('\n').filter((arg) => arg !== '');
}

function retainedLogs() {
  const root = path.join(project, 'temp', 'quiet-checks');
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .map((directory) => path.join(root, directory, 'output.log'))
    .filter((log) => existsSync(log));
}

function onlyStatusLine(result) {
  expect(result.stderr).toBe('');
  const lines = result.stdout.trim().split('\n');
  expect(lines).toHaveLength(1);
  return lines[0];
}

describe('quiet npm aliases', () => {
  it.each(ALIASES)('routes %s to the original %s npm script', (alias, script) => {
    const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
    expect(scripts[alias]).toBe(`node scripts/quiet-npm.mjs ${script}`);
    stubNpm();
    const result = run(script);
    expect(result.status).toBe(0);
    expect(recordedArgs().slice(0, 3)).toEqual(['run', script, '--']);
  });

  it('forwards selection arguments through the npm -- separator', () => {
    stubNpm();
    const result = run('typecheck:diff', '--base', 'origin/master', '--fix');
    expect(result.status).toBe(0);
    expect(recordedArgs()).toEqual(['run', 'typecheck:diff', '--', '--base', 'origin/master', '--fix']);
  });

  it.each(['test', 'test:diff', 'test:diff:server', 'test:diff:web'])('adds the minimal reporter to %s', (script) => {
    stubNpm();
    run(script);
    expect(recordedArgs()).toEqual(['run', script, '--', '--reporter=minimal']);
  });

  it.each(['typecheck', 'typecheck:diff', 'build'])('adds no reporter to %s', (script) => {
    stubNpm();
    run(script);
    expect(recordedArgs()).toEqual(['run', script, '--']);
  });

  it('suppresses the appended reporter when the caller supplies one', () => {
    stubNpm();
    run('test:diff', '--reporter=verbose');
    expect(recordedArgs()).toEqual(['run', 'test:diff', '--', '--reporter=verbose']);
    stubNpm();
    run('test', '--reporter', 'dot');
    expect(recordedArgs()).toEqual(['run', 'test', '--', '--reporter', 'dot']);
  });

  it('prints one status line and keeps the npm banner and tool output in the log', () => {
    stubNpm({ stdout: '> janissary@0.22.0 build\ntsc output', stderr: 'vite output' });
    const result = run('build');
    expect(result.status).toBe(0);
    expect(onlyStatusLine(result)).toMatch(/^build:quiet ✓ \(\d+ms\)$/);
    const text = readFileSync(retainedLogs()[0], 'utf8');
    expect(text).toContain('> janissary@0.22.0 build');
    expect(text).toContain('tsc output');
    expect(text).toContain('vite output');
  });

  it('exits nonzero and reports the retained log on a single status line when the child fails', () => {
    stubNpm({ code: 3, stdout: 'failing tool output', stderr: 'error detail' });
    const result = run('test');
    expect(result.status).not.toBe(0);
    const [log] = retainedLogs();
    const line = onlyStatusLine(result);
    expect(line).toMatch(/^test:quiet ✗ \(\d+ms\) exit 3 · log: /);
    expect(line.endsWith(` · log: ${log}`)).toBe(true);
    const text = readFileSync(log, 'utf8');
    expect(text).toContain('failing tool output');
    expect(text).toContain('error detail');
  });

  it('reports a log-open failure without spawning npm or printing a log path', () => {
    mkdirSync(path.join(project, 'temp'), { recursive: true });
    writeFileSync(path.join(project, 'temp', 'quiet-checks'), 'blocked');
    stubNpm();
    const result = run('build');
    expect(result.status).not.toBe(0);
    expect(onlyStatusLine(result)).toMatch(/^build:quiet ✗ \(\d+ms\) could not open log \(/);
    expect(existsSync(argsFile)).toBe(false);
  });

  it('reports a signal interruption with the retained partial log', () => {
    stubNpm({ stdout: 'before interrupt', signal: 'TERM' });
    const result = run('build');
    expect(result.status).not.toBe(0);
    const [log] = retainedLogs();
    const line = onlyStatusLine(result);
    expect(line).toMatch(/^build:quiet ✗ \(\d+ms\) exit SIGTERM · log: /);
    expect(line.endsWith(` · log: ${log}`)).toBe(true);
    expect(readFileSync(log, 'utf8')).toContain('before interrupt');
  });

  it('prints one usage error and starts no check when no script is named', () => {
    stubNpm();
    const result = run();
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(/^usage: /);
    expect(existsSync(argsFile)).toBe(false);
    expect(retainedLogs()).toEqual([]);
  });

  it('shows the rerun command in the descriptor display', () => {
    expect(makeDescriptor('typecheck:diff', ['--base', 'origin/master']).display)
      .toBe('npm --silent run typecheck:diff:quiet --base origin/master');
  });
});

describe('quiet status lines', () => {
  it('uses the runner cause and log path wording without inventing error text', () => {
    expect(statusLine({ name: 'build:quiet', status: 'fail', cause: 'could not write log (disk full)', time: 12, log: '/tmp/partial.log' }))
      .toBe('build:quiet ✗ (12ms) could not write log (disk full) · log: /tmp/partial.log');
    expect(statusLine({ name: 'build:quiet', status: 'fail', cause: 'could not open log (EACCES)', time: 7 }))
      .toBe('build:quiet ✗ (7ms) could not open log (EACCES)');
    expect(statusLine({ name: 'build:quiet', status: 'pass', cause: null, time: 9 }))
      .toBe('build:quiet ✓ (9ms)');
  });
});

describe('package.json entries', () => {
  it('keeps the seven original command strings unchanged', () => {
    const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
    for (const [name, command] of Object.entries(ORIGINALS)) expect(scripts[name]).toBe(command);
  });
});
