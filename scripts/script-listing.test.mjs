import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runnerCandidates as checkedCandidates } from '../agent-lint/src/rules/missing-script-reference/runner-names.ts';
import { runnableScriptNames, runnerCandidates } from './script-listing.mjs';

const file = (name) => ({ name, isFile: () => true });
const directory = (name) => ({ name, isFile: () => false });

describe('runnableScriptNames', () => {
  it('leaves out directories', () => {
    expect(runnableScriptNames([directory('e2e'), file('check-diff.mjs')])).toEqual(['check-diff']);
  });

  it('leaves out files that are not .mjs or .sh', () => {
    expect(runnableScriptNames([file('README.md'), file('data.json'), file('pr-merge.sh')])).toEqual(['pr-merge']);
  });

  it('lists a name once when a directory shares it with a script', () => {
    expect(runnableScriptNames([directory('release'), file('release.mjs')])).toEqual(['release']);
  });

  it('lists a name once when both a .mjs and a .sh script carry it', () => {
    expect(runnableScriptNames([file('publish.mjs'), file('publish.sh')])).toEqual(['publish']);
  });

  it('leaves out test files', () => {
    expect(runnableScriptNames([file('lint-files.test.mjs'), file('lint-files.mjs')])).toEqual(['lint-files']);
  });

  it('leaves out the runner itself', () => {
    expect(runnableScriptNames([file('run.mjs'), file('publish.mjs')])).toEqual(['publish']);
  });

  it('returns names without extensions, sorted', () => {
    const entries = [file('pr-merge.sh'), file('check-diff.mjs'), file('lint-files.mjs')];
    expect(runnableScriptNames(entries)).toEqual(['check-diff', 'lint-files', 'pr-merge']);
  });
});

describe('runnerCandidates', () => {
  it('keeps a literal trailing period in each runner candidate', () => {
    expect(runnerCandidates('publish.')).toEqual(['publish..mjs', 'publish..sh', 'publish.']);
  });

  it('lists candidates in the same order as the missing-script-reference lint rule', () => {
    const order = ['publish.mjs', 'publish.sh', 'publish'];
    expect(runnerCandidates('publish')).toEqual(order);
    expect(checkedCandidates('publish')).toEqual(order);
  });
});

describe('scripts/run.mjs with competing scripts', () => {
  let scriptsDir;

  beforeEach(() => {
    scriptsDir = mkdtempSync(path.join(os.tmpdir(), 'script-runner-'));
    for (const fileName of ['run.mjs', 'script-listing.mjs']) {
      copyFileSync(path.join(import.meta.dirname, fileName), path.join(scriptsDir, fileName));
    }
    writeFileSync(path.join(scriptsDir, 'publish.sh'), 'echo publish.sh\n');
  });

  afterEach(() => {
    rmSync(scriptsDir, { recursive: true, force: true });
  });

  function runPublish() {
    return execFileSync(process.execPath, [path.join(scriptsDir, 'run.mjs'), 'publish'], { encoding: 'utf8' });
  }

  it('runs only publish.mjs when publish.sh also exists', () => {
    writeFileSync(path.join(scriptsDir, 'publish.mjs'), 'console.log("publish.mjs")\n');
    expect(runPublish()).toBe('publish.mjs\n');
  });

  it('runs only publish.sh when the extensionless publish also exists', () => {
    writeFileSync(path.join(scriptsDir, 'publish'), 'console.log("publish")\n');
    expect(runPublish()).toBe('publish.sh\n');
  });
});

describe('scripts/run.mjs with a name that matches nothing', () => {
  it('names the missing script on stderr, prints nothing on stdout, and exits 1', () => {
    const scriptsDir = mkdtempSync(path.join(os.tmpdir(), 'script-runner-'));
    try {
      for (const fileName of ['run.mjs', 'script-listing.mjs']) {
        copyFileSync(path.join(import.meta.dirname, fileName), path.join(scriptsDir, fileName));
      }
      const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [path.join(scriptsDir, 'run.mjs'), 'publish'],
        { encoding: 'utf8' },
      );
      expect({ status, stdout, stderr }).toEqual({
        status: 1,
        stdout: '',
        stderr: 'run: script not found: publish\n',
      });
    } finally {
      rmSync(scriptsDir, { recursive: true, force: true });
    }
  });
});

describe('scripts/run.mjs with no argument', () => {
  it('lists only runnable scripts, each once', () => {
    const output = execFileSync(process.execPath, [path.join(import.meta.dirname, 'run.mjs')], { encoding: 'utf8' });
    const [heading, ...lines] = output.trimEnd().split('\n');
    const names = lines.map((line) => line.trim());
    expect(heading).toBe('Available scripts:');
    expect(names).toContain('check-diff');
    expect(names.filter((name) => name === 'release')).toHaveLength(1);
    expect(names).not.toContain('e2e');
    expect(names.some((name) => name.endsWith('.test'))).toBe(false);
  });
});
