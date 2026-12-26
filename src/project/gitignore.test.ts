import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { installGitignore } from './gitignore.js';

let projectDir: string;
let gitignorePath: string;

beforeEach(() => {
  const scratchDirectory = path.join(process.cwd(), 'temp');
  mkdirSync(scratchDirectory, { recursive: true });
  projectDir = mkdtempSync(path.join(scratchDirectory, 'project-gitignore-test-'));
  gitignorePath = path.join(projectDir, '.gitignore');
  execFileSync('git', ['init', '--quiet'], { cwd: projectDir });
});

afterEach(() => {
  rmSync(projectDir, { recursive: true, force: true });
});

// Git judges the rules, with the developer's own global ignore file switched off.
function ignoredPaths(paths: string[]): string[] {
  const result = spawnSync('git', ['-c', 'core.excludesFile=/dev/null', 'check-ignore', '--', ...paths], {
    cwd: projectDir, encoding: 'utf8',
  });
  return result.stdout.split('\n').filter(Boolean);
}

describe('installGitignore', () => {
  it('creates a .gitignore that ignores .janissary/ state but not launcher.json', () => {
    installGitignore(projectDir);

    const state = ['.janissary/github-token', '.janissary/logs/server/a.log', '.janissary/workspace/claude/README.md'];
    expect(ignoredPaths([...state, '.janissary/launcher.json', 'README.md'])).toEqual(state);
  });

  it('adds its rules after existing content that has no final newline', () => {
    const original = '# mine\nnode_modules/\n*.log';
    writeFileSync(gitignorePath, original);

    installGitignore(projectDir);

    expect(readFileSync(gitignorePath, 'utf8').startsWith(`${original}\n`)).toBe(true);
    expect(ignoredPaths(['debug.log', '.janissary/github-token'])).toEqual(['debug.log', '.janissary/github-token']);
  });

  it('extends a file that ignores only one path inside .janissary/', () => {
    writeFileSync(gitignorePath, '.janissary/github-token\n');

    installGitignore(projectDir);

    expect(ignoredPaths(['.janissary/claude-token'])).toEqual(['.janissary/claude-token']);
  });

  it.each([
    '.janissary\n',
    'dist/\n/.janissary/\n',
    '.janissary/*\n',
    '.janissary/\r\ndist/\r\n',
  ])('leaves a file that already ignores the whole directory unchanged: %j', (original) => {
    writeFileSync(gitignorePath, original);

    installGitignore(projectDir);

    expect(readFileSync(gitignorePath, 'utf8')).toBe(original);
  });
});
