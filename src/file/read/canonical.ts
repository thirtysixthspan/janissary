import { realpathSync } from 'node:fs';
import path from 'node:path';
import { errorCode } from '../../error-text.js';

// realpathSync.native preserves the on-disk case that a case-insensitive volume records, which is the
// one spelling readers, writers and patch views must agree on; the JS fallback folds it instead.
export const canonicalPath = realpathSync.native;

function isMissingPathError(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'ENOENT' || code === 'ENOTDIR';
}

// The recursive missing-leaf walk every canonicalization shares: try the location itself, and on
// an error the caller's policy accepts, join the remaining segment onto its parent's answer. The
// filesystem root answers itself, so the any-error policy always answers a spelling.
function walkMissingLeaf(
  location: string, recurseOnError: (error: unknown) => boolean,
): string | undefined {
  try {
    return canonicalPath(location);
  } catch (error) {
    if (!recurseOnError(error)) return undefined;
    const parent = path.dirname(location);
    if (parent === location) return location;
    const resolvedParent = walkMissingLeaf(parent, recurseOnError);
    return resolvedParent === undefined ? undefined : path.join(resolvedParent, path.basename(location));
  }
}

// The canonical spelling of a path that exists, or of its nearest existing ancestor joined with
// the remaining segments when it does not — for callers that must still answer for a missing or
// unresolvable target, recursing on any failure.
export function canonicalPathOrSelf(file: string): string {
  return walkMissingLeaf(file, () => true) ?? file;
}

// The same walk under the missing-only policy: a non-missing failure at any level, such as a
// self-referencing link, answers undefined instead of a spelling.
export function tryCanonicalPathMissingLeaf(location: string): string | undefined {
  return walkMissingLeaf(location, isMissingPathError);
}

// NFKC folding collapses compatibility aliases before lowercasing, so a Unicode spelling and its
// ASCII equivalent produce the same case-insensitive key.
export function foldCase(value: string): string {
  return value.normalize('NFKC').toLowerCase();
}
