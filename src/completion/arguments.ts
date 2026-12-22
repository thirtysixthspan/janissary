import type { CompletionCursor, CompletionResult } from './types.js';
import { completeWord } from './helpers.js';
import { completeFilePath } from './fs.js';
import { unchanged } from './candidates.js';

// Offers `flags` only for a token starting with `-` at argument index 3 or later, leaving out any
// flag already used in the words after the subcommand (`preceding.slice(2)`).
export function completeUnusedFlag(cursor: CompletionCursor, flags: string[]): CompletionResult {
  if (cursor.token.startsWith('-') && cursor.argumentIndex >= 3) {
    const used = new Set(cursor.preceding.slice(2).filter((word) => flags.includes(word)));
    return completeWord(cursor, flags.filter((flag) => !used.has(flag)));
  }
  return unchanged(cursor);
}

// Completes a path argument against `root`, the directory it resolves against; an undefined root
// (a remote tab) offers nothing.
export function completePathArgument(cursor: CompletionCursor, root: string | undefined): CompletionResult {
  return root === undefined ? unchanged(cursor) : completeFilePath(cursor, root);
}
