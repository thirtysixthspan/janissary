import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scriptPath } from './script-path.mjs';

const gate = scriptPath('pr-check-gate.sh');
const NOISE = 'pasted check output must stay out of quiet stdout';

let project;
let bin;
let argsFile;

beforeEach(() => {
  project = mkdtempSync(path.join(os.tmpdir(), 'pr-check-gate-'));
  bin = path.join(project, 'bin');
  mkdirSync(bin, { recursive: true });
  argsFile = path.join(project, 'npm-args.txt');
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
});

function stubNpm(failing = []) {
  const lines = [
    String.raw`printf '%s\n' "$*" >> ${JSON.stringify(argsFile)}`,
    String.raw`printf '%s\n' ${JSON.stringify(NOISE)}`,
  ];
  for (const script of failing) lines.push(`case "$*" in *${script}*) exit 1 ;; esac`);
  lines.push('exit 0');
  const stub = path.join(bin, 'npm');
  writeFileSync(stub, `#!/bin/sh\n${lines.join('\n')}\n`);
  chmodSync(stub, 0o755);
}

function run(...args) {
  return spawnSync('bash', [gate, ...args], {
    cwd: project,
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}` },
    encoding: 'utf8',
    timeout: 60_000,
  });
}

function recordedArgs() {
  if (!existsSync(argsFile)) return [];
  return readFileSync(argsFile, 'utf8').trim().split('\n').filter((line) => line !== '');
}

function retainedLogs() {
  const root = path.join(project, 'temp', 'quiet-checks');
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .map((directory) => path.join(root, directory, 'output.log'))
    .filter((log) => existsSync(log));
}

function statusLines(result) {
  return result.stdout.trim().split('\n');
}

describe('pr-check-gate.sh', () => {
  it('attempts all three checks in HARD order when the first fails', () => {
    stubNpm(['typecheck']);

    const result = run();

    expect(result.status).toBe(1);
    expect(recordedArgs()).toEqual([
      'run typecheck',
      'run lint',
      'run test',
    ]);
    for (const step of ['typecheck', 'lint', 'test']) {
      expect(result.stdout).toContain(`==> npm run ${step}`);
    }
    expect(result.stderr).toContain('GATE FAILED: npm run typecheck');
  });

  it('fails the gate when an earlier failure is followed by passing checks', () => {
    stubNpm(['typecheck']);

    const result = run('--quiet');

    expect(result.status).toBe(1);
    expect(statusLines(result)).toEqual([
      'pr-check-gate: running typecheck, lint, test',
      expect.stringMatching(/^typecheck:quiet ✗ \(\d+ms\) exit 1 · log: /),
      expect.stringMatching(/^lint:quiet ✓ \(\d+ms\)$/),
      expect.stringMatching(/^test:quiet ✓ \(\d+ms\)$/),
      expect.stringMatching(/^total: \d+ms$/),
    ]);
  });

  it('prints one result per check with a retained log and no pasted output in quiet mode', () => {
    stubNpm(['lint']);

    const result = run('--quiet');

    expect(result.status).toBe(1);
    const lines = statusLines(result);
    expect(lines).toHaveLength(5);
    expect(lines[2]).toMatch(/^lint:quiet ✗ \(\d+ms\) exit 1 · log: /);
    expect(lines[1]).not.toContain(' · log: ');
    expect(lines[3]).not.toContain(' · log: ');
    const logs = retainedLogs();
    const failureLog = logs.find((log) => lines[2].endsWith(` · log: ${log}`));
    expect(failureLog).toBeDefined();
    expect(readFileSync(failureLog, 'utf8')).toContain(NOISE);
    expect(result.stdout).not.toContain(NOISE);
    expect(result.stdout).not.toContain('==> npm run');
  });

  it('keeps the detailed output and nonzero exit without --quiet', () => {
    stubNpm(['test']);

    const result = run();

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('==> npm run test');
    expect(result.stdout).toContain(NOISE);
    expect(result.stderr).toContain('GATE FAILED: npm run test');
    expect(result.stderr).toContain('Check gate: FAILED (hard errors above)');
    expect(result.stdout).not.toContain('pr-check-gate: running');
    expect(retainedLogs()).toEqual([]);
  });

  it('reports a passing gate in both modes when every check succeeds', () => {
    stubNpm();

    const detailed = run();

    expect(detailed.status).toBe(0);
    expect(detailed.stdout).toContain('Check gate: passed');

    const quiet = run('--quiet');

    expect(quiet.status).toBe(0);
    expect(statusLines(quiet)).toEqual([
      'pr-check-gate: running typecheck, lint, test',
      expect.stringMatching(/^typecheck:quiet ✓ \(\d+ms\)$/),
      expect.stringMatching(/^lint:quiet ✓ \(\d+ms\)$/),
      expect.stringMatching(/^test:quiet ✓ \(\d+ms\)$/),
      expect.stringMatching(/^total: \d+ms$/),
    ]);
  });
});
