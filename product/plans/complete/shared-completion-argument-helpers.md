# Move the shared flag and path argument completers into their own completion module

**Complexity: 3/10** — ~20 added lines across 3 edited files, 5 requirements, 5 test scenarios (p=4.79)

## Goal

The `tts` completer imports `completeUnusedFlag` from the `web` completer and `completePathArgument` from the `file` completer, both exported only so `tts` could reuse them. Two command-specific modules now double as generic helpers for an unrelated command, so a change made for `web` or `file read` alone would silently change what `tts` offers, and nothing in either module warns its next editor. This fix moves both helpers into a small shared completion module that every caller imports directly, with a comment stating each helper's rule, and changes no completion behavior.

## Requirements

1. `completeUnusedFlag(cursor, flags)` lives in a shared completion module, not in `src/completion/web.ts`, and keeps its signature and rule: it offers flags only when the token starts with `-` at argument index 3 or later, and treats any flag in the words after the subcommand as used. From the backlog entry: "Move `completeUnusedFlag` from `src/completion/web.ts` ... Keep both signatures and behavior exactly as they are."
2. `completePathArgument(cursor, root)` lives in the same shared module, not in `src/completion/file-read.ts`, and keeps its signature and rule: paths complete against `root`, and an undefined root offers nothing. From the backlog entry: "and `completePathArgument` from `src/completion/file-read.ts`."
3. Each helper carries a short comment stating its rule. From the backlog entry: "give each a short comment stating its rule."
4. `src/completion/web.ts`, `src/completion/file-read.ts`, and `src/completion/tts.ts` import both helpers directly from the shared module, and neither old module exports or re-exports them. From the backlog entry: "update the imports ... to the new home with direct `.js` imports and no re-export from the old modules."
5. The shared module has its own tests pinning both rules at their new home, so a later change to the shared rule is caught where it is made. From the entry's proposal risk: "the shared helper's fixed argument-index rule still has to suit every caller, which its own tests would show."

## Design decisions

- Put both helpers in a new module `src/completion/arguments.ts` rather than `src/completion/helpers.ts`. The helpers need `unchanged` from `src/completion/candidates.ts` and `completeFilePath` from `src/completion/fs.ts`, and both of those modules import `src/completion/helpers.ts` (Assumptions 1 and 2), so placing the helpers in `helpers.ts` would create an import cycle. The backlog entry names this fallback.
- Move the functions verbatim; only their location, their comments, and their importers change.
- Import from `./arguments.js` with no forwarding export from `web.ts` or `file-read.ts`, per the imports guideline.
- Add `src/completion/arguments.test.ts` in the style of `src/completion/helpers.test.ts`, using `readCompletionCursor` to build cursors.
- No spec, help, or documentation changes: completion behavior is unchanged, and `product/specs/tab-completion.md` describes behavior, not modules. `product/specs/web-fetch.md` names `completeWebCommand` in `src/completion/web.ts`, which stays true.
- No ready plan names either helper or its old location (checked with `git grep` over `product/plans/ready/`), so no plan text needs updating; subplan 15's test in `src/completion/tts.test.ts` calls only `completeTtsCommand`.

## Preserved behavior

1. `web` completion still offers its subcommands and flags exactly as now. Regression to prevent: the move changing which `web search` or `web fetch` flags are offered or when. Test: `src/completion/web.test.ts` "completes the subcommands".
2. `file read` paths still complete against the read root, not the shell directory. Regression to prevent: the moved `completePathArgument` resolving against a different directory. Test: `src/completion/index.test.ts` "completes file read paths from the read root, not the shell directory".
3. `tts` flags, paths, and values complete exactly as now. Regression to prevent: the new import path changing the flags or paths `tts` offers. Test: `src/completion/tts.test.ts` "offers every flag after the text or the path".

## Assumptions

1. `src/completion/candidates.ts:2` imports `import { longestCommonPrefix, replaceToken, splitToken } from './helpers.js';` and defines `export function unchanged(cursor: CompletionCursor): CompletionResult` at line 7.
2. `src/completion/fs.ts:4` imports `import { isDir, longestCommonPrefix, splitToken, replaceToken } from './helpers.js';` and defines `completeFilePath`.
3. `src/completion/web.ts:14` defines `export function completeUnusedFlag(cursor: CompletionCursor, flags: string[]): CompletionResult {`, with `cursor.token.startsWith('-') && cursor.argumentIndex >= 3` and `cursor.preceding.slice(2)`.
4. `src/completion/file-read.ts:25` defines `export function completePathArgument(cursor: CompletionCursor, root: string | undefined): CompletionResult {` returning `root === undefined ? unchanged(cursor) : completeFilePath(cursor, root)`.
5. The only importer outside its defining module is `src/completion/tts.ts:5-6`, `import { completePathArgument } from './file-read.js';` and `import { completeUnusedFlag } from './web.js';`.

## Existing functionality

1. `completeWord` in `src/completion/helpers.ts:51` matches, sorts, and suffixes the flag candidates; the moved `completeUnusedFlag` keeps using it.
2. `completeFilePath` in `src/completion/fs.ts` and `unchanged` in `src/completion/candidates.ts:7` do the path completion and the empty result; the moved `completePathArgument` keeps using them.
3. `readCompletionCursor` in `src/completion/cursor.ts` builds cursors for tests, as `src/completion/helpers.test.ts:8` does with `const at = (line: string, offset = line.length) => readCompletionCursor(line, offset);`.

## Implementation steps

1. Create `src/completion/arguments.ts` holding `completeUnusedFlag` and `completePathArgument`, moved verbatim with a one-line rule comment each. Remove them from `src/completion/web.ts` and `src/completion/file-read.ts`, and import them from `./arguments.js` there and in `src/completion/tts.ts`, dropping imports that become unused. Then `git grep` both names to confirm no importer remains on the old paths. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add `src/completion/arguments.test.ts` with the cases under Tests. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/completion/arguments.test.ts`:

- `completeUnusedFlag` returns the line unchanged with no matches for a `-` token at argument index 2, such as `web search -` (Requirement 1).
- `completeUnusedFlag` returns the line unchanged with no matches for a token that does not start with `-` at argument index 3, such as `web search q x` (Requirement 1).
- `completeUnusedFlag` offers only the flags not already used after the subcommand, so `web search q --a --b -` with flags `--a`, `--b`, `--c` completes to `--c ` (Requirement 1).
- `completePathArgument` returns the line unchanged with no matches for an undefined root (Requirement 2).
- `completePathArgument` completes a file name from the given root, so `tts file no` with a root holding `notes.txt` completes to `tts file notes.txt ` (Requirement 2).

The preserved tests in `src/completion/web.test.ts`, `src/completion/file-read.test.ts`, `src/completion/tts.test.ts`, and `src/completion/index.test.ts` must pass unchanged.

## Out of scope

- Any change to what `web`, `file`, or `tts` completion offers.
- Generalizing the argument-index rule of `completeUnusedFlag` for other commands.
- Spec, help, and user or developer documentation changes; behavior is unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `git grep -n "completeUnusedFlag\|completePathArgument" -- src` and confirm every import names `./arguments.js` and the only definitions are in `src/completion/arguments.ts`. In a running app, typing `tts text Hi -` and pressing Tab should list the seven tts flags, and `web search q -` should list the four search flags; a missing or extra flag means the move changed behavior.
