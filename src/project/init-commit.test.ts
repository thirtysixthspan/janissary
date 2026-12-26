import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { runInit } from './init-command.js';

const QUESTION = 'Commit these files to git? [y/N]';
const INIT_FILES = [
  '.claude/settings.json', '.codex/config.toml', '.codex/rules/default.rules', '.gitignore',
  '.janissary/launcher.json', 'ai/guidelines/.gitkeep', 'ai/personas/.gitkeep', 'ai/tasks/.gitkeep',
  'product/backlog/bugs.md', 'product/backlog/chores.md', 'product/backlog/documentation.md',
  'product/backlog/features.md', 'product/backlog/issues.md', 'product/backlog/technical-debt.md',
  'product/plans/complete/.gitkeep', 'product/plans/deferred/.gitkeep', 'product/plans/draft/.gitkeep',
  'product/plans/ready/.gitkeep', 'product/specs/.gitkeep',
];

let repo: string;

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: 'pipe' });
}

function lines(text: string): string[] {
  return text.split('\n').filter(Boolean);
}

function committedFiles(): string[] {
  return lines(git('show', '--name-only', '--format=', 'HEAD'));
}

function commitUserFile(): void {
  writeFileSync(path.join(repo, 'README.md'), 'mine\n');
  git('add', 'README.md');
  git('commit', '--quiet', '-m', 'first');
}

async function init(input: string, { projectDir = repo, isTTY = true } = {}): Promise<string> {
  const output = new PassThrough({ encoding: 'utf8' });
  let printed = '';
  output.on('data', (chunk: string) => { printed += chunk; });
  const stream = new PassThrough();
  stream.end(input);
  await runInit(projectDir, { input: Object.assign(stream, { isTTY }), output });
  return printed;
}

// Without the config file the overwrite question is skipped, so the input answers the commit question.
function initAgain(input: string): Promise<string> {
  rmSync(path.join(repo, '.janissary/config.json'));
  return init(input);
}

function offeredFiles(printed: string): string[] {
  const listing = printed.split('Not committed yet:\n', 2)[1].split(QUESTION, 1)[0];
  return lines(listing).map((line) => line.trim());
}

beforeEach(() => {
  const temporary = path.join(process.cwd(), 'temp');
  mkdirSync(temporary, { recursive: true });
  repo = mkdtempSync(path.join(temporary, 'init-commit-test-'));
  git('init', '--quiet');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.excludesFile', '/dev/null');
  git('config', 'core.hooksPath', '.git/hooks');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe('janus init commit offer', () => {
  it('commits every init file in one commit when the answer is yes', async () => {
    const printed = await init('y\n');

    expect(new Set(offeredFiles(printed))).toEqual(new Set(INIT_FILES));
    expect(printed).toContain('Committed the init files.\n');
    expect(committedFiles()).toEqual(INIT_FILES);
    expect(git('rev-list', '--count', 'HEAD').trim()).toBe('1');
    expect(git('status', '--porcelain')).toBe('');
  });

  it.each(['n\n', ''])('commits and stages nothing when the input is %j', async (answer) => {
    commitUserFile();

    const printed = await init(answer);

    expect(printed).toContain(QUESTION);
    expect(printed).toContain('Left the init files uncommitted.\n');
    expect(committedFiles()).toEqual(['README.md']);
    expect(git('diff', '--cached', '--name-only')).toBe('');
  });

  it('leaves a file the user staged earlier staged and out of the commit', async () => {
    writeFileSync(path.join(repo, 'work.txt'), 'in progress\n');
    git('add', 'work.txt');

    await init('y\n');

    expect(committedFiles()).toEqual(INIT_FILES);
    expect(git('status', '--porcelain')).toBe('A  work.txt\n');
  });

  it('leaves out a tracked init file the user had edited before init ran', async () => {
    const issues = path.join(repo, 'product/backlog/issues.md');
    mkdirSync(path.dirname(issues), { recursive: true });
    writeFileSync(issues, '# issues\n');
    git('add', '.');
    git('commit', '--quiet', '-m', 'first');
    writeFileSync(issues, '# issues\n\n* unfinished thought\n');

    const printed = await init('y\n');

    expect(offeredFiles(printed)).not.toContain('product/backlog/issues.md');
    expect(committedFiles()).toEqual(INIT_FILES.filter((file) => file !== 'product/backlog/issues.md'));
    expect(git('status', '--porcelain')).toBe(' M product/backlog/issues.md\n');
  });

  it('does not ask once the init files are committed', async () => {
    await init('y\n');

    expect(await initAgain('y\n')).not.toContain('Commit these files');
  });

  it('offers the files again after an earlier no', async () => {
    await init('n\n');

    expect(await initAgain('y\n')).toContain('Committed the init files.\n');
    expect(committedFiles()).toEqual(INIT_FILES);
  });

  it('neither asks nor commits when the input is not a terminal', async () => {
    commitUserFile();

    const printed = await init('y\n', { isTTY: false });

    expect(printed).not.toContain('Not committed yet');
    expect(committedFiles()).toEqual(['README.md']);
  });

  it('finishes without a second question when the input ended at the first', async () => {
    mkdirSync(path.join(repo, '.janissary'));
    writeFileSync(path.join(repo, '.janissary/config.json'), '{}\n');

    const printed = await init('');

    expect(printed).toContain('Kept the existing .janissary/config.json.\n');
    expect(printed).not.toContain('Commit these files');
  });

  it('reports a rejected commit and leaves nothing staged', async () => {
    const hook = path.join(repo, '.git/hooks/pre-commit');
    mkdirSync(path.dirname(hook), { recursive: true });
    writeFileSync(hook, '#!/bin/sh\necho "policy says no" >&2\nexit 1\n');
    chmodSync(hook, 0o755);

    const printed = await init('y\n');

    expect(printed).toMatch(/Could not commit the init files: [^]*policy says no\n$/u);
    expect(git('ls-files')).toBe('');
  });

  it('commits a project that sits below the repository root', async () => {
    const projectDir = path.join(repo, 'packages/app');
    mkdirSync(projectDir, { recursive: true });

    await init('y\n', { projectDir });

    expect(committedFiles()).toEqual(INIT_FILES.map((file) => `packages/app/${file}`));
  });
});
