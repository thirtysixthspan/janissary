import path from 'node:path';
import { readdirSync } from 'node:fs';
import type { CompletionCursor, CompletionResult } from './types.js';
import { isDir, longestCommonPrefix, splitToken, replaceToken } from './helpers.js';

export type DirectoryListing = { names: string[]; isDirectory: (name: string) => boolean };
export type DirectoryReader = (dir: string) => DirectoryListing | undefined;

export const readLocalDirectory: DirectoryReader = (dir) => {
  try {
    return { names: readdirSync(dir), isDirectory: (name) => isDir(path.join(dir, name)) };
  } catch {
    return;
  }
};

type CompleteFilePathOptions = { directoriesOnly?: boolean; readDirectory?: DirectoryReader };

export function completeFilePath(
  cursor: CompletionCursor,
  cwd: string,
  { directoriesOnly = false, readDirectory = readLocalDirectory }: CompleteFilePathOptions = {},
): CompletionResult {
  const { token, before, after } = cursor;
  const unchanged: CompletionResult = { newInput: before + after, newCursor: before.length, matches: [] };
  const { dir, base, prefix } = splitToken(token, cwd);
  const listing = readDirectory(dir);
  if (!listing) return unchanged;

  const matches = listing.names
    .filter((entry) => entry.startsWith(base) && (base.startsWith('.') || !entry.startsWith('.')))
    .filter((entry) => !directoriesOnly || listing.isDirectory(entry))
    .toSorted((a, b) => a.localeCompare(b));
  if (matches.length === 0) return unchanged;

  let completedName = longestCommonPrefix(matches);
  let suffix = '';
  if (matches.length === 1) {
    completedName = matches[0];
    suffix = listing.isDirectory(matches[0]) ? '/' : ' ';
  }

  return replaceToken(cursor, prefix + completedName + suffix, matches);
}
