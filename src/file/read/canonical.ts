import { realpathSync } from 'node:fs';

// realpathSync.native preserves the on-disk case that a case-insensitive volume records, which is the
// one spelling readers, writers and patch views must agree on; the JS fallback folds it instead.
export const canonicalPath = realpathSync.native;

// The canonical spelling of a path that exists, or the path as given when it does not — for
// callers that must still answer for a missing or unresolvable target in its own spelling.
export function canonicalPathOrSelf(file: string): string {
  try {
    return canonicalPath(file);
  } catch {
    return file;
  }
}

// NFKC folding collapses compatibility aliases before lowercasing, so a Unicode spelling and its
// ASCII equivalent produce the same case-insensitive key.
export function foldCase(value: string): string {
  return value.normalize('NFKC').toLowerCase();
}
