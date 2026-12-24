import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import type * as Fs from 'node:fs';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { listTasks, listTasksFromRoot, taskDisplayName } from './tasks.js';

// Runs after each real `readdirSync`, so a test can change a folder between two reads of it.
const afterRead = vi.hoisted(() => ({ run: undefined as ((dir: string) => void) | undefined }));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof Fs>();
  return {
    ...actual,
    readdirSync: (dir: string, options: { withFileTypes: true }): Fs.Dirent[] => {
      const listing = actual.readdirSync(dir, options);
      afterRead.run?.(dir);
      return listing;
    },
  };
});

let root: string;
let janissary: string;

function writeTask(base: string, name: string, content = 'x'): void {
  mkdirSync(path.join(base, 'ai', 'tasks', path.dirname(name)), { recursive: true });
  writeFileSync(path.join(base, 'ai', 'tasks', name), content);
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'tasks-'));
  janissary = mkdtempSync(path.join(tmpdir(), 'tasks-janissary-'));
  mkdirSync(path.join(root, 'ai', 'tasks'), { recursive: true });
  mkdirSync(path.join(janissary, 'ai', 'tasks'), { recursive: true });
});

afterEach(() => {
  afterRead.run = undefined;
  rmSync(root, { recursive: true, force: true });
  rmSync(janissary, { recursive: true, force: true });
});

describe('listTasks', () => {
  it('lists top-level .md files sorted, keeping the extension, tagged as project', () => {
    writeTask(root, 'fix-a-small-issue.md');
    writeTask(root, 'example.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'example.md', name: 'example.md', depth: 0, dir: false, source: 'project' },
      { path: 'fix-a-small-issue.md', name: 'fix-a-small-issue.md', depth: 0, dir: false, source: 'project' },
    ]);
  });

  it('ignores non-.md files', () => {
    writeTask(root, 'example.md');
    writeTask(root, 'notes.txt');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'example.md', name: 'example.md', depth: 0, dir: false, source: 'project' },
    ]);
  });

  it('recurses into a non-special subdirectory, listing it as a dir row followed by its children', () => {
    writeTask(root, 'top.md');
    writeTask(root, 'feature/build-a-feature.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'top.md', name: 'top.md', depth: 0, dir: false, source: 'project' },
      { path: 'feature', name: 'feature', depth: 0, dir: true, source: 'project' },
      { path: 'feature/build-a-feature.md', name: 'build-a-feature.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('lists every task file before the subdirectories, each group alphabetical', () => {
    writeTask(root, 'zebra.md');
    writeTask(root, 'alpha.md');
    writeTask(root, 'workspace/merge.md');
    writeTask(root, 'hygiene/tidy.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'alpha.md', name: 'alpha.md', depth: 0, dir: false, source: 'project' },
      { path: 'zebra.md', name: 'zebra.md', depth: 0, dir: false, source: 'project' },
      { path: 'hygiene', name: 'hygiene', depth: 0, dir: true, source: 'project' },
      { path: 'hygiene/tidy.md', name: 'tidy.md', depth: 1, dir: false, source: 'project' },
      { path: 'workspace', name: 'workspace', depth: 0, dir: true, source: 'project' },
      { path: 'workspace/merge.md', name: 'merge.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('lists files before subdirectories inside a nested directory too', () => {
    writeTask(root, 'extra/inner/deep.md');
    writeTask(root, 'extra/sibling.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'extra', name: 'extra', depth: 0, dir: true, source: 'project' },
      { path: 'extra/sibling.md', name: 'sibling.md', depth: 1, dir: false, source: 'project' },
      { path: 'extra/inner', name: 'inner', depth: 1, dir: true, source: 'project' },
      { path: 'extra/inner/deep.md', name: 'deep.md', depth: 2, dir: false, source: 'project' },
    ]);
  });

  it('recurses more than one level deep, tracking depth and path', () => {
    writeTask(root, 'extra/inner/deep.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'extra', name: 'extra', depth: 0, dir: true, source: 'project' },
      { path: 'extra/inner', name: 'inner', depth: 1, dir: true, source: 'project' },
      { path: 'extra/inner/deep.md', name: 'deep.md', depth: 2, dir: false, source: 'project' },
    ]);
  });

  it('returns an empty list when neither ai directory exists', () => {
    const missingRoot = path.join(root, 'missing');
    expect(listTasks(missingRoot, path.join(janissary, 'missing'))).toEqual([]);
    expect(listTasksFromRoot(missingRoot, 'project', true)).toEqual([]);
  });

  it('keeps tolerant picker discovery while strict discovery surfaces inaccessible task roots', () => {
    rmSync(path.join(root, 'ai'), { recursive: true, force: true });
    writeFileSync(path.join(root, 'ai'), 'not a directory');
    expect(listTasks(root, janissary)).toEqual([]);
    expect(() => listTasksFromRoot(root, 'project', true)).toThrow();
  });

  it('returns an empty list when the ai directory has no markdown files', () => {
    writeTask(root, 'notes.txt');
    expect(listTasks(root, janissary)).toEqual([]);
  });

  it('tags Janissary-only tasks as janissary and lists them after project tasks', () => {
    writeTask(root, 'project-only.md');
    writeTask(janissary, 'built-in.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'project-only.md', name: 'project-only.md', depth: 0, dir: false, source: 'project' },
      { path: 'built-in.md', name: 'built-in.md', depth: 0, dir: false, source: 'janissary' },
    ]);
  });

  it('drops a Janissary task whose path is shadowed by the project copy', () => {
    writeTask(root, 'example.md');
    writeTask(janissary, 'example.md');
    writeTask(janissary, 'fix-a-bug.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'example.md', name: 'example.md', depth: 0, dir: false, source: 'project' },
      { path: 'fix-a-bug.md', name: 'fix-a-bug.md', depth: 0, dir: false, source: 'janissary' },
    ]);
  });

  it('keeps both source trees when a project task shadows one file in a shared directory', () => {
    writeTask(root, 'research/local.md');
    writeTask(janissary, 'research/local.md');
    writeTask(janissary, 'research/audit.md');
    writeTask(janissary, 'research/nested/deep.md');

    expect(listTasks(root, janissary)).toEqual([
      { path: 'research', name: 'research', depth: 0, dir: true, source: 'project' },
      { path: 'research/local.md', name: 'local.md', depth: 1, dir: false, source: 'project' },
      { path: 'research', name: 'research', depth: 0, dir: true, source: 'janissary' },
      { path: 'research/audit.md', name: 'audit.md', depth: 1, dir: false, source: 'janissary' },
      { path: 'research/nested', name: 'nested', depth: 1, dir: true, source: 'janissary' },
      { path: 'research/nested/deep.md', name: 'deep.md', depth: 2, dir: false, source: 'janissary' },
    ]);
  });

  it('omits built-in directories when every task beneath them is shadowed', () => {
    writeTask(root, 'research/local.md');
    writeTask(janissary, 'research/local.md');

    expect(listTasks(root, janissary)).toEqual([
      { path: 'research', name: 'research', depth: 0, dir: true, source: 'project' },
      { path: 'research/local.md', name: 'local.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('omits shared.md at every depth and keeps the tasks beside it', () => {
    writeTask(root, 'shared.md');
    writeTask(root, 'top.md');
    writeTask(root, 'analysis/shared.md');
    writeTask(root, 'analysis/security.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'top.md', name: 'top.md', depth: 0, dir: false, source: 'project' },
      { path: 'analysis', name: 'analysis', depth: 0, dir: true, source: 'project' },
      { path: 'analysis/security.md', name: 'security.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('omits a shared directory and everything beneath it at every depth', () => {
    writeTask(root, 'shared/rules.md');
    writeTask(root, 'shared/nested/deep.md');
    writeTask(root, 'analysis/shared/rules.md');
    writeTask(root, 'analysis/security.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'analysis', name: 'analysis', depth: 0, dir: true, source: 'project' },
      { path: 'analysis/security.md', name: 'security.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it.each(['shared/task.md', 'shared/review/task.md'])('omits a module named shared or inside a shared directory: %s', (sharedModule) => {
    writeTask(root, sharedModule);
    writeTask(root, 'build/task.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'build/task.md', name: 'build', depth: 0, dir: false, source: 'project', module: true },
    ]);
  });

  it('omits shared Janissary files and a Janissary folder that holds nothing else', () => {
    writeTask(janissary, 'built-in.md');
    writeTask(janissary, 'shared.md');
    writeTask(janissary, 'only-file/shared.md');
    writeTask(janissary, 'only-folder/shared/rules.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'built-in.md', name: 'built-in.md', depth: 0, dir: false, source: 'janissary' },
    ]);
  });

  it('still lists a file or directory whose name only contains the word shared', () => {
    writeTask(root, 'shared-notes.md');
    writeTask(root, 'shared-tools/build.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'shared-notes.md', name: 'shared-notes.md', depth: 0, dir: false, source: 'project' },
      { path: 'shared-tools', name: 'shared-tools', depth: 0, dir: true, source: 'project' },
      { path: 'shared-tools/build.md', name: 'build.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('keeps shared files in the unfiltered listing the agent command searches', () => {
    writeTask(root, 'analysis/shared.md');
    writeTask(root, 'shared/rules.md');
    expect(listTasksFromRoot(root, 'project', true).filter((row) => !row.dir).map((row) => row.path)).toEqual([
      'analysis/shared.md',
      'shared/rules.md',
    ]);
  });

  it('lists a directory holding task.md as one task named after the directory', () => {
    writeTask(root, 'feature/review/task.md');
    writeTask(root, 'feature/review/security.md');
    writeTask(root, 'feature/review/collect.sh');
    writeTask(root, 'feature/review/parts/task.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'feature', name: 'feature', depth: 0, dir: true, source: 'project' },
      { path: 'feature/review/task.md', name: 'review', depth: 1, dir: false, source: 'project', module: true },
    ]);
  });

  it('marks only the module row as a module', () => {
    writeTask(root, 'notes.md/task.md');
    writeTask(root, 'plain.md');
    writeTask(root, 'hygiene/tidy.md');
    expect(listTasks(root, janissary)).toStrictEqual([
      { path: 'notes.md/task.md', name: 'notes.md', depth: 0, dir: false, source: 'project', module: true },
      { path: 'plain.md', name: 'plain.md', depth: 0, dir: false, source: 'project' },
      { path: 'hygiene', name: 'hygiene', depth: 0, dir: true, source: 'project' },
      { path: 'hygiene/tidy.md', name: 'tidy.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('sorts a module by its directory name among the task files, above the folders', () => {
    writeTask(root, 'alpha.md');
    writeTask(root, 'zebra.md');
    writeTask(root, 'scan.md');
    writeTask(root, 'review/task.md');
    writeTask(root, 'aardvark/tidy.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'alpha.md', name: 'alpha.md', depth: 0, dir: false, source: 'project' },
      { path: 'review/task.md', name: 'review', depth: 0, dir: false, source: 'project', module: true },
      { path: 'scan.md', name: 'scan.md', depth: 0, dir: false, source: 'project' },
      { path: 'zebra.md', name: 'zebra.md', depth: 0, dir: false, source: 'project' },
      { path: 'aardvark', name: 'aardvark', depth: 0, dir: true, source: 'project' },
      { path: 'aardvark/tidy.md', name: 'tidy.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('keeps a task.md in the root as an ordinary task beside the others', () => {
    writeTask(root, 'task.md');
    writeTask(root, 'alpha.md');
    writeTask(root, 'hygiene/tidy.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'alpha.md', name: 'alpha.md', depth: 0, dir: false, source: 'project' },
      { path: 'task.md', name: 'task.md', depth: 0, dir: false, source: 'project' },
      { path: 'hygiene', name: 'hygiene', depth: 0, dir: true, source: 'project' },
      { path: 'hygiene/tidy.md', name: 'tidy.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('keeps a directory as a folder when it holds only Task.md', () => {
    writeTask(root, 'cased/Task.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'cased', name: 'cased', depth: 0, dir: true, source: 'project' },
      { path: 'cased/Task.md', name: 'Task.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('keeps a directory as a folder when its task.md is a symlink', () => {
    writeTask(root, 'linked/real.md');
    const linked = path.join(root, 'ai', 'tasks', 'linked');
    symlinkSync(path.join(linked, 'real.md'), path.join(linked, 'task.md'));
    expect(listTasks(root, janissary)).toEqual([
      { path: 'linked', name: 'linked', depth: 0, dir: true, source: 'project' },
      { path: 'linked/real.md', name: 'real.md', depth: 1, dir: false, source: 'project' },
    ]);
  });

  it('lists a folder as it was first read when a task.md appears in it during the walk', () => {
    writeTask(root, 'feature/build.md');
    const feature = path.join(root, 'ai', 'tasks', 'feature');
    afterRead.run = (dir) => {
      if (dir === feature) writeTask(root, 'feature/task.md');
    };
    expect(listTasks(root, janissary)).toEqual([
      { path: 'feature', name: 'feature', depth: 0, dir: true, source: 'project' },
      { path: 'feature/build.md', name: 'build.md', depth: 1, dir: false, source: 'project' },
    ]);
    expect(existsSync(path.join(feature, 'task.md'))).toBe(true);
  });

  it.skipIf(typeof process.getuid === 'function' && process.getuid() === 0)('reports an unreadable folder in strict discovery and drops only its source from the picker', () => {
    writeTask(root, 'top.md');
    writeTask(root, 'locked/hidden.md');
    writeTask(janissary, 'built-in.md');
    const locked = path.join(root, 'ai', 'tasks', 'locked');
    chmodSync(locked, 0o000);
    try {
      expect(() => listTasksFromRoot(root, 'project', true)).toThrow(expect.objectContaining({ code: 'EACCES' }));
      expect(listTasks(root, janissary)).toEqual([
        { path: 'built-in.md', name: 'built-in.md', depth: 0, dir: false, source: 'janissary' },
      ]);
    } finally {
      chmodSync(locked, 0o755);
    }
  });

  it('hides a whole built-in module behind the project module at the same path', () => {
    writeTask(root, 'feature/review/task.md');
    writeTask(janissary, 'feature/review/task.md');
    writeTask(janissary, 'feature/review/security.md');
    writeTask(janissary, 'feature/review/parts/deep.md');
    writeTask(janissary, 'feature/audit.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'feature', name: 'feature', depth: 0, dir: true, source: 'project' },
      { path: 'feature/review/task.md', name: 'review', depth: 1, dir: false, source: 'project', module: true },
      { path: 'feature', name: 'feature', depth: 0, dir: true, source: 'janissary' },
      { path: 'feature/audit.md', name: 'audit.md', depth: 1, dir: false, source: 'janissary' },
    ]);
  });

  it('lists a project task file and a built-in module of the same name in their own sections', () => {
    writeTask(root, 'review.md');
    writeTask(janissary, 'review/task.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'review.md', name: 'review.md', depth: 0, dir: false, source: 'project' },
      { path: 'review/task.md', name: 'review', depth: 0, dir: false, source: 'janissary', module: true },
    ]);
  });

  it('lists only the Janissary section when the project has no tasks', () => {
    writeTask(janissary, 'built-in.md');
    expect(listTasks(root, janissary)).toEqual([
      { path: 'built-in.md', name: 'built-in.md', depth: 0, dir: false, source: 'janissary' },
    ]);
  });
});

describe('taskDisplayName', () => {
  it.each([
    ['/project/ai/tasks/feature/demo/task.md'],
    ['ai/tasks/demo/task.md'],
    ['./ai/tasks/demo/task.md'],
    ['$janissary/ai/tasks/demo/task.md'],
  ])('names the module at %s after its directory', (taskPath) => {
    expect(taskDisplayName(taskPath)).toBe('demo');
  });

  it.each([
    ['/a/ai/tasks/b/ai/tasks/task.md', 'task.md'],
    ['ai/tasks/task.md', 'task.md'],
    ['ai/tasks/./task.md', 'task.md'],
    ['/project/task.md', 'task.md'],
    ['ai/tasks/feature/build.md', 'build.md'],
    ['demo', 'demo'],
    ['ai/tasks/feature/mytask.md', 'mytask.md'],
    ['/work/openai/tasks/demo/task.md', 'task.md'],
  ])('keeps the last segment of %s', (taskPath, name) => {
    expect(taskDisplayName(taskPath)).toBe(name);
  });
});
