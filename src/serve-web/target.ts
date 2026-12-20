import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { ListingEntry } from './pages.js';

// What a request's words name below the served directory, checked one component at a time with
// `lstat` before anything is opened: a symbolic link at any component, or anything that is neither
// a regular file nor a directory, counts as absent, so a link's target is never read.

export type Target = { kind: 'file' | 'directory'; path: string };

async function entryKind(entryPath: string): Promise<Target['kind'] | undefined> {
  try {
    const stats = await lstat(entryPath);
    if (stats.isFile()) return 'file';
    return stats.isDirectory() ? 'directory' : undefined;
  } catch {
    return undefined;
  }
}

// The containment rule of `src/path-containment.ts`, kept here rather than imported: a module outside
// `src/serve-web/` compiles outside `dist/serve-web/`, which is all the sandbox lets a workspaced
// shell's server read.
function insideRoot(root: string, candidate: string): boolean {
  const prefix = root.endsWith(path.sep) ? root : root + path.sep;
  return candidate === root || candidate.startsWith(prefix);
}

export async function resolveTarget(root: string, words: string[]): Promise<Target | undefined> {
  let current = root;
  let kind: Target['kind'] | undefined = 'directory';
  for (const word of words) {
    if (kind !== 'directory') return undefined;
    current = path.join(current, word);
    if (!insideRoot(root, current)) return undefined;
    kind = await entryKind(current);
  }
  return kind === undefined ? undefined : { kind, path: current };
}

// A directory's `index.html`, else its `index.htm`, when it is a regular file and not a link.
export async function indexFile(directory: string): Promise<string | undefined> {
  for (const name of ['index.html', 'index.htm']) {
    const candidate = path.join(directory, name);
    if (await entryKind(candidate) === 'file') return candidate;
  }
  return undefined;
}

// The entries a listing shows, sorted case-insensitively as python sorts them, without symbolic
// links or dot-names. Throws when the directory cannot be read.
export async function listingEntries(directory: string): Promise<ListingEntry[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => !entry.isSymbolicLink() && !entry.name.startsWith('.'))
    .map((entry) => ({ name: entry.name, directory: entry.isDirectory() }))
    .toSorted((left, right) => compareLower(left.name, right.name));
}

function compareLower(left: string, right: string): number {
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
