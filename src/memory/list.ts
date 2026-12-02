import path from 'node:path';
import { formatLocalDateTime } from '../datetime.js';

type StoreEntry = { id: string; created: string; when: string };

const EMPTY_LIST = 'No memory stores.';
const STORE_EXTENSION = '.sqlite';

function readEntry(file: string, readCreated: (file: string) => string | undefined): StoreEntry | undefined {
  const created = readCreated(file);
  if (created === undefined) return undefined;
  const when = formatLocalDateTime(created);
  if (when === undefined) return undefined;
  return { id: path.basename(file, STORE_EXTENSION), created, when };
}

function compareNewestFirst(left: StoreEntry, right: StoreEntry): number {
  if (left.created !== right.created) return left.created < right.created ? 1 : -1;
  if (left.id === right.id) return 0;
  return left.id < right.id ? 1 : -1;
}

// The whole output of `memory list`: one `<local datetime>  <uuid>` line per store, newest first by the stored
// creation string, with uuid descending as the tie-break. A file whose creation string cannot be read or does
// not parse as a date is left out.
export function memoryStoreListText(
  files: string[],
  readCreated: (file: string) => string | undefined,
): string {
  const lines = files
    .flatMap((file) => readEntry(file, readCreated) ?? [])
    .toSorted(compareNewestFirst)
    .map((entry) => `${entry.when}  ${entry.id}`);
  return lines.length > 0 ? lines.join('\n') : EMPTY_LIST;
}
