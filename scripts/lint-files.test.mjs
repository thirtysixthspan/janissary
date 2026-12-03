import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commitFiles, createRepo, git, gitEnv } from './git-fixture.mjs';
import { scriptPath } from './script-path.mjs';

const lintFiles = scriptPath('lint-files.mjs');

// Run from a scratch project rather than this checkout, so the only ESLint the script can find is
// one the test planted in the scratch project's own `node_modules`.
function run(cwd, args = ['a.ts']) {
  return spawnSync(process.execPath, [lintFiles, ...args], { cwd, encoding: 'utf8', timeout: 30_000 });
}

function plantEslint(cwd, body = '#!/bin/sh\necho "project eslint $*"\n') {
  const bin = path.join(cwd, 'node_modules', '.bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(path.join(bin, 'eslint'), body);
  chmodSync(path.join(bin, 'eslint'), 0o755);
}

describe('lint-files', () => {
  let project;
  beforeEach(() => { project = mkdtempSync(path.join(os.tmpdir(), 'lint-files-')); });
  afterEach(() => { rmSync(project, { recursive: true, force: true }); });

  it("lints with the working directory's own ESLint, not the one beside the script", () => {
    const bin = path.join(project, 'node_modules', '.bin');
    mkdirSync(bin, { recursive: true });
    writeFileSync(path.join(bin, 'eslint'), '#!/bin/sh\necho "project eslint $*"\n');
    chmodSync(path.join(bin, 'eslint'), 0o755);

    const result = run(project);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('project eslint');
    expect(result.stdout).toContain('a.ts');
  });

  it("lints the branch's committed files with --base and never forwards it to ESLint", () => {
    rmSync(project, { recursive: true, force: true });
    project = createRepo('lint-files-');
    writeFileSync(path.join(project, '.gitignore'), 'node_modules/\n');
    git(project, ['add', '.gitignore']);
    git(project, ['commit', '--quiet', '--no-verify', '--message', 'chore: ignore node_modules']);
    git(project, ['checkout', '--quiet', '-b', 'feature']);
    commitFiles(project, ['tool.mjs'], 'feat: add a tool');
    const bin = path.join(project, 'node_modules', '.bin');
    mkdirSync(bin, { recursive: true });
    writeFileSync(path.join(bin, 'eslint'), '#!/bin/sh\necho "project eslint $*"\n');
    chmodSync(path.join(bin, 'eslint'), 0o755);

    const result = spawnSync(process.execPath, [lintFiles, '--base', 'master'], { cwd: project, env: gitEnv, encoding: 'utf8', timeout: 30_000 });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('tool.mjs');
    expect(result.stdout).not.toContain('--base');
    expect(result.stdout).not.toContain('master');
  });

  it('fails with a pointer to npm install when the project has no ESLint', () => {
    const result = run(project);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(path.join(project, 'node_modules', '.bin', 'eslint'));
    expect(result.stderr).toContain('npm install');
  });

  it('forwards explicit paths and --fix to the project ESLint', () => {
    plantEslint(project);

    const result = run(project, ['--fix', 'a.ts', 'b.ts']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('project eslint');
    expect(result.stdout).toContain('--fix');
    expect(result.stdout).toContain('a.ts');
    expect(result.stdout).toContain('b.ts');
    expect(result.stderr).toContain('lint-files: linting 2 file(s)');
  });

  it('forwards ESLint stdout and stderr unchanged with no wrapper output in quiet mode', () => {
    plantEslint(project, '#!/bin/sh\necho "eslint stdout $*"\necho "eslint stderr" >&2\n');

    const result = run(project, ['--quiet', 'a.ts']);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('eslint stdout --cache --concurrency=auto a.ts\n');
    expect(result.stderr).toBe('eslint stderr\n');
    expect(result.stdout).not.toContain('--quiet');
    expect(result.stdout).not.toContain('lint-files:');
    expect(result.stderr).not.toContain('lint-files:');
  });

  it('translates --eslint-quiet to ESLint --quiet while keeping captured output', () => {
    plantEslint(project);

    const result = run(project, ['--quiet', '--eslint-quiet', 'a.ts']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('--quiet');
    expect(result.stdout).not.toContain('--eslint-quiet');
    expect(result.stdout).not.toContain('lint-files:');
  });

  it('keeps warning details from a detailed call that exits successfully', () => {
    plantEslint(project, '#!/bin/sh\necho "a.ts:1:1 warning no-unused-vars" >&2\nexit 0\n');

    const result = run(project, ['a.ts']);

    expect(result.status).toBe(0);
    expect(result.stderr).toContain('lint-files: linting 1 file(s)');
    expect(result.stderr).toContain('a.ts:1:1 warning no-unused-vars');
  });

  it('exits successfully without spawning ESLint when a quiet run has no lintable files', () => {
    const marker = path.join(project, 'eslint-ran');
    plantEslint(project, `#!/bin/sh\necho ran > ${JSON.stringify(marker)}\n`);

    const result = run(project, ['--quiet', 'notes.md']);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('lint-files: no lintable files to check.\n');
    expect(existsSync(marker)).toBe(false);
    expect(existsSync(path.join(project, 'temp', 'quiet-checks'))).toBe(false);
  });

  it('exits nonzero and forwards failure output unchanged in quiet mode', () => {
    plantEslint(project, '#!/bin/sh\necho "a.ts:1:1 error no-undef"\necho "failure detail" >&2\nexit 3\n');

    const result = run(project, ['--quiet', 'a.ts']);

    expect(result.status).toBe(3);
    expect(result.stdout).toBe('a.ts:1:1 error no-undef\n');
    expect(result.stderr).toBe('failure detail\n');
  });

  it('exits 1 without wrapper output when a quiet run cannot start ESLint', () => {
    plantEslint(project, '#!/bin/sh\necho "eslint stdout"\n');
    chmodSync(path.join(project, 'node_modules', '.bin', 'eslint'), 0o644);

    const result = run(project, ['--quiet', 'a.ts']);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('');
  });

  it('reports the retained log through the lint:quiet alias when ESLint fails', () => {
    const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
    expect(scripts['lint:quiet']).toBe('node scripts/quiet-npm.mjs lint:files --quiet');
    expect(scripts['lint:diff:quiet']).toBe('node scripts/quiet-npm.mjs lint:diff --quiet');
    const scriptsDir = path.join(project, 'scripts');
    mkdirSync(scriptsDir, { recursive: true });
    for (const name of ['quiet-npm.mjs', 'check-process.mjs', 'lint-files.mjs', 'base-ref.mjs', 'changed-files.mjs']) {
      copyFileSync(path.join(path.dirname(lintFiles), name), path.join(scriptsDir, name));
    }
    writeFileSync(path.join(project, 'package.json'), JSON.stringify({
      name: 'lint-fixture',
      private: true,
      scripts: {
        'lint:files': scripts['lint:files'],
        'lint:diff': scripts['lint:diff'],
        'lint:quiet': scripts['lint:quiet'],
        'lint:diff:quiet': scripts['lint:diff:quiet'],
      },
    }));
    plantEslint(project, '#!/bin/sh\necho "a.ts:1:1 error no-undef"\nexit 3\n');

    const result = spawnSync('npm', ['--silent', 'run', 'lint:quiet', '--', 'a.ts'], {
      cwd: project,
      encoding: 'utf8',
      timeout: 60_000,
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toBe('');
    const lines = result.stdout.trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^lint:files:quiet ✗ \(\d+ms\) exit 3 · log: /);
    const log = lines[0].split(' · log: ', 2)[1];
    expect(log).toContain(path.join(project, 'temp', 'quiet-checks'));
    expect(readFileSync(log, 'utf8')).toContain('a.ts:1:1 error no-undef');
  });
});
