import { readdirSync } from 'node:fs';
import path from 'node:path';
import { reapFilesOlderThanDays } from '../state/retention.js';

// `.janissary/memory/`, one SQLite file per memory store. Store files are kept across launches;
// `reapMemoryStores` removes those last modified more than the retention window before launch.
// Nothing here creates the directory: the store creates it when it first opens a store.
let memoryDirectory = '';

const STORE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STORE_EXTENSION = '.sqlite';
const STORE_FILE_EXTENSIONS = [`${STORE_EXTENSION}-wal`, `${STORE_EXTENSION}-shm`, STORE_EXTENSION] as const;

export function isMemoryStoreId(value: string): boolean {
  return STORE_ID_PATTERN.test(value);
}

export function initMemoryDirectory(projectDir: string): void {
  memoryDirectory = path.join(projectDir, '.janissary', 'memory');
}

// The absolute path of a store's main database file. Throws for a malformed id or an unset directory,
// so no caller builds a store path from unchecked input.
export function memoryStorePath(id: string): string {
  if (!memoryDirectory) throw new Error('The memory directory has not been set.');
  if (!isMemoryStoreId(id)) throw new Error(`Not a memory store id: ${id}`);
  return path.join(memoryDirectory, `${id}${STORE_EXTENSION}`);
}

function isStoreFileName(name: string): boolean {
  return name.endsWith(STORE_EXTENSION) && isMemoryStoreId(name.slice(0, -STORE_EXTENSION.length));
}

// The absolute paths of every store's main file in the memory directory. Lists nothing when the
// directory is unset or does not exist yet.
export function listMemoryStoreFiles(): string[] {
  if (!memoryDirectory) return [];
  let entries;
  try {
    entries = readdirSync(memoryDirectory, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isFile() && isStoreFileName(entry.name))
    .map((entry) => path.join(memoryDirectory, entry.name));
}

// Removes store files last modified more than `days` days before `launchedAt`. The WAL and shared-memory
// files go first, so a crash partway through never leaves a WAL with no database under it.
export async function reapMemoryStores(launchedAt: number, days: number): Promise<void> {
  for (const extension of STORE_FILE_EXTENSIONS) {
    await reapFilesOlderThanDays(memoryDirectory, extension, launchedAt, days);
  }
}
