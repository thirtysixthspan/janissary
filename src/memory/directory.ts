import { readdirSync } from 'node:fs';
import { rm, stat } from 'node:fs/promises';
import path from 'node:path';

// `.janissary/memory/`, one SQLite file per memory store. Store files are kept across launches;
// `reapMemoryStores` removes a store only when all of its files were last modified more than the
// retention window before launch, and it removes those files one at a time, in a fixed order,
// stopping at the first failed removal.
// Nothing here creates the directory: the store creates it when it first opens a store.
let memoryDirectory = '';

const DAY_MS = 86_400_000;
const STORE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STORE_EXTENSION = '.sqlite';
const STORE_FILE_EXTENSIONS = [`${STORE_EXTENSION}-wal`, `${STORE_EXTENSION}-shm`, STORE_EXTENSION] as const;

type StoreFileExtension = (typeof STORE_FILE_EXTENSIONS)[number];
type StoreFiles = Map<StoreFileExtension, string>;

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

// The files of every store in the memory directory, keyed by store id. Names that are not a store file
// with a well-formed id are left out. Lists nothing when the directory is unset or does not exist yet.
function groupStoreFiles(): Map<string, StoreFiles> {
  const stores = new Map<string, StoreFiles>();
  if (!memoryDirectory) return stores;
  let entries;
  try {
    entries = readdirSync(memoryDirectory, { withFileTypes: true });
  } catch {
    return stores;
  }
  const byName = entries.toSorted((a, b) => a.name.localeCompare(b.name));
  for (const entry of byName) {
    const extension = STORE_FILE_EXTENSIONS.find((candidate) => entry.name.endsWith(candidate));
    if (!entry.isFile() || extension === undefined) continue;
    const id = entry.name.slice(0, -extension.length);
    if (!isMemoryStoreId(id)) continue;
    const files = stores.get(id) ?? new Map<StoreFileExtension, string>();
    files.set(extension, path.join(memoryDirectory, entry.name));
    stores.set(id, files);
  }
  return stores;
}

async function newestModifiedMs(files: StoreFiles): Promise<number> {
  const infos = await Promise.all([...files.values()].map((file) => stat(file)));
  return Math.max(...infos.map((info) => info.mtimeMs));
}

// Removes a store's files one at a time, in a fixed order, but only when the newest of them was last
// modified before `cutoffMs`.
// The WAL and shared-memory files go first, and a failed removal stops the store's sweep, so the database
// is never removed while its WAL remains. A store that cannot be read is left for a later sweep.
async function reapStore(files: StoreFiles, cutoffMs: number): Promise<void> {
  try {
    if ((await newestModifiedMs(files)) >= cutoffMs) return;
    for (const extension of STORE_FILE_EXTENSIONS) {
      const file = files.get(extension);
      if (file !== undefined) await rm(file, { force: true });
    }
  } catch {
    // Leave the rest of the store in place for the next sweep.
  }
}

// Removes each store whose files were all last modified more than `days` days before `launchedAt`.
export async function reapMemoryStores(launchedAt: number, days: number): Promise<void> {
  const cutoffMs = launchedAt - days * DAY_MS;
  for (const files of groupStoreFiles().values()) {
    await reapStore(files, cutoffMs);
  }
}
