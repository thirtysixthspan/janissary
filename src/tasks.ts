import { existsSync, readdirSync, statSync, type Dirent } from 'node:fs';
import path from 'node:path';
import { janissaryRoot } from './janissary-root.js';
import type { TaskRow } from './tab/types.js';
import { hasErrorCode } from './error-text.js';

const MODULE_ENTRY = 'task.md';
const TASKS_FOLDER = '/ai/tasks/';

// A task module is a directory that directly holds a regular file named exactly `task.md`. The name
// is matched against the directory's own listing because a case-insensitive filesystem would also
// accept `Task.md` for the path.
function isTaskModule(listing: Dirent[]): boolean {
  return listing.some((dirent) => dirent.isFile() && dirent.name === MODULE_ENTRY);
}

function readListing(dir: string): Dirent[] {
  return readdirSync(dir, { withFileTypes: true });
}

// Depth-first walk of one directory, whose entries the caller has read into `listing`: returns them
// (files and subdirectories, recursed into) as a flat, pre-order `TaskRow[]` — a directory row
// immediately followed by its children, so the array is already in display order. A task module is the
// exception: it is one file row with the directory's name and the path of its `task.md`, marked with
// `module`, and nothing else inside it is returned. Within each directory the tasks come first,
// modules among them, and the other subdirectories last, each group sorted alphabetically. `dir` itself is never treated as a
// module, so a `task.md` in the root is an ordinary task. Every row is stamped with `source` so the
// client can group and route it. Each subdirectory is read once, and the listing that classifies it
// also builds its rows, so the two can't disagree. A subdirectory that can't be read throws.
function walk(listing: Dirent[], dir: string, relativeDir: string, depth: number, source: TaskRow['source']): TaskRow[] {
  const entries = listing
    .filter((dirent) => dirent.isDirectory() || (dirent.isFile() && dirent.name.endsWith('.md')))
    .map((dirent) => {
      const children = dirent.isDirectory() ? readListing(path.join(dir, dirent.name)) : [];
      const isModule = isTaskModule(children);
      return { name: dirent.name, isModule, isFolder: dirent.isDirectory() && !isModule, children };
    })
    .toSorted((a, b) => (
      a.isFolder === b.isFolder
        ? a.name.localeCompare(b.name)
        : Number(a.isFolder) - Number(b.isFolder)
    ));

  const rows: TaskRow[] = [];
  for (const { name, isModule, isFolder, children } of entries) {
    const relPath = relativeDir ? `${relativeDir}/${name}` : name;
    if (isFolder) {
      rows.push(
        { path: relPath, name, depth, dir: true, source },
        ...walk(children, path.join(dir, name), relPath, depth + 1, source),
      );
    } else if (isModule) {
      rows.push({ path: `${relPath}/${MODULE_ENTRY}`, name, depth, dir: false, source, module: true });
    } else {
      rows.push({ path: relPath, name, depth, dir: false, source });
    }
  }
  return rows;
}

// The `ai/tasks` rows under one root, or `[]` when the directory is absent.
function listOne(root: string, source: TaskRow['source'], strict: boolean): TaskRow[] {
  const tasksDir = path.join(root, 'ai', 'tasks');
  if (strict) {
    try {
      statSync(tasksDir);
    } catch (error) {
      if (hasErrorCode(error, 'ENOENT')) return [];
      throw error;
    }
    return walk(readListing(tasksDir), tasksDir, '', 0, source);
  }
  if (!existsSync(tasksDir)) return [];
  try {
    return walk(readListing(tasksDir), tasksDir, '', 0, source);
  } catch {
    return [];
  }
}

export function listTasksFromRoot(root: string, source: TaskRow['source'], strict = false): TaskRow[] {
  return listOne(root, source, strict);
}

export function taskDisplayName(taskPath: string): string {
  // Judges the path alone, because a run's title is captured before its workspace exists. So it can
  // differ from the listing: a directory whose `task.md` is a symlink is listed as a folder, but a
  // run of that `task.md` is named after the directory.
  const name = path.posix.basename(taskPath);
  const rooted = `/${path.posix.normalize(taskPath)}`;
  const tasksAt = rooted.lastIndexOf(TASKS_FOLDER);
  if (name !== MODULE_ENTRY || tasksAt === -1) return name;
  const folder = path.posix.dirname(rooted.slice(tasksAt + TASKS_FOLDER.length));
  return folder === '.' ? name : path.posix.basename(folder);
}

const SHARED_NAMES = new Set(['shared.md', 'shared']);

function isShared(row: TaskRow): boolean {
  return row.path.split('/').some((segment) => SHARED_NAMES.has(segment));
}

// Executable task prompts: markdown files under `ai/tasks/` (`feature/build-a-feature.md`,
// `fix-a-small-issue.md`, …), recursed into any subdirectory that isn't a task module. A module is
// listed as one task and its other files are left out. The `.md` extension is kept in `path`.
// Guidance shared by several tasks (`shared.md` files and `shared/` directories) is left out, since
// it isn't a task to run. Tasks are drawn from two roots — the project working directory
// and the Janissary install — tagged with their `source`. When the same relative `path` exists in
// both, the project copy wins and the built-in copy is dropped; project rows are listed before
// Janissary rows.
export function listTasks(projectDir: string = process.cwd(), janissaryDir: string = janissaryRoot(), strict = false): TaskRow[] {
  const project = listOne(projectDir, 'project', strict).filter((row) => !isShared(row));
  const projectFiles = new Set(project.filter((row) => !row.dir).map((row) => row.path));
  const builtInRows = listOne(janissaryDir, 'janissary', strict).filter((row) => !isShared(row));
  const janissaryFiles = builtInRows.filter((row) => !row.dir && !projectFiles.has(row.path));
  const janissaryPaths = new Set<string>();
  for (const file of janissaryFiles) {
    janissaryPaths.add(file.path);
    let ancestor = path.posix.dirname(file.path);
    while (ancestor !== '.') {
      janissaryPaths.add(ancestor);
      ancestor = path.posix.dirname(ancestor);
    }
  }
  const janissary = builtInRows.filter((row) => janissaryPaths.has(row.path));
  return [...project, ...janissary];
}
