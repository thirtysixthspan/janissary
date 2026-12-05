# Re-check the canonical file target before the MCP resolver reads it

**Complexity: 3/10** — ~22 added lines, 1 production file, 5 requirements and 10 scenarios (p=4.72)

## Goal

The MCP open and edit file resolver checks containment and secret policy on a canonical path but then stats and reads the lexical path it resolved from the request. A symlink swapped between that check and the read can send the read outside the harness root while the check still reported success. The resolver must validate the exact path it is about to read and return that same path, so the guard and the read cannot disagree.

## Requirements

1. A requested file that exists through an in-root symlink is reported at its canonical on-disk path rather than the link spelling.
2. Containment, secret, and protected-path checks are applied to the canonical path that is subsequently stat'd and read, not only to the requested spelling.
3. A target that resolves outside the harness root through a symlink is refused with the existing outside-workspace reason before any stat or read.
4. A missing target is still reported as an authorized new file with an absolute in-root path, and no file is created during resolution.
5. Existing refusal texts and boundaries for absolute escape, secret paths, protected paths, non-text content, and the size ceiling are unchanged.

## Design decisions

- Keep the existing `createRequestedTargetCheck(root)(relative)` pre-check, then compute one canonical target and re-validate it before reading, so the validated path and the read path are the same value.
- Compute the canonical target with `canonicalPath` and the nearest-existing-parent fallback that `createRequestedTargetCheck` already uses for a missing leaf, so a missing target still yields an absolute in-root path.
- Validate the canonical target with `checkRealTarget` against the canonical root and with `checkProtectedPath` on its canonical relative path, reusing the existing refusal reasons.
- Implement the small canonicalization helper locally in `src/mcp/file-target.ts` so the helpers in `src/file-read/policy.ts` keep their current semantics and public surface.
- Pass the single canonical path to `classifyTextFile` and return it in the result, so the stat, the body read, and the reported path cannot diverge.

## Preserved behavior

1. A root-relative file still resolves to the absolute path under the root with `newFile: false`. Regression guard: `src/mcp/file-tools.test.ts` test `resolves a root-relative path against the harness root`.
2. An absolute path already inside the root is still normalized to a relative request and accepted. Regression guard: `src/mcp/file-tools.test.ts` test `accepts an in-root absolute path after converting it to a relative one`.
3. An absolute path outside the root still returns `Outside the workspace`. Regression guard: `src/mcp/file-tools.test.ts` test `refuses an absolute target that escapes the root`.
4. A secret path still returns `Secret file`. Regression guard: `src/mcp/file-tools.test.ts` test `refuses a secret path`.
5. A protected path still returns `Protected file`. Regression guard: `src/mcp/file-tools.test.ts` test `refuses a protected path on the mutation side`.
6. Invalid UTF-8, NUL bytes, directories, and the 16 MiB ceiling still produce their existing refusals. Regression guard: `src/mcp/file-target.test.ts` test `accepts a file at exactly 16 MiB`.
7. A missing target still returns `newFile: true` without being created. Regression guard: `src/mcp/file-target.test.ts` test `returns a missing target as an authorized new file without creating it`.

## Assumptions

1. `src/file-read/canonical.ts:5` — `export const canonicalPath = realpathSync.native;` resolves the on-disk spelling of an existing path.
2. `src/file-read/policy.ts:73` — `export function checkRealTarget(realRoot: string, realTarget: string)` expects both arguments to be canonical and resolves nothing itself.
3. `src/file-read/policy.ts:96` — `createRequestedTargetCheck` uses `resolveExisting(target)` for a missing leaf, which canonicalizes the nearest existing parent and rejoins the remaining segments.
4. `src/file-write/bounded-read.ts:21` — `statSync(realPath)` and `readFileSync(realPath)` operate on exactly the argument `classifyTextFile` supplies.
5. `src/mcp/file-target.ts:29` — `classifyTextFile` returns the `filePath` it was given as the result's `path`.

## Existing functionality

1. `createRequestedTargetCheck` in `src/file-read/policy.ts:96` supplies the containment and secret pre-check as requested.
2. `checkRealTarget` and `createRealTargetCheck` in `src/file-read/policy.ts:73` and `src/file-read/policy.ts:79` validate already-canonical paths without further resolution.
3. `checkProtectedPath` in `src/file-read/policy.ts:111` reports protected path segments with the existing reason.
4. `canonicalPath` in `src/file-read/canonical.ts:5` supplies canonical realpath resolution.
5. `classifyTextFile` in `src/mcp/file-target.ts:25` supplies the text, regular-file, and size policy for the resolved target.
6. The `reads` mock array in `src/mcp/file-target.test.ts:9` observes which path reaches the body read.

## Implementation steps

1. In `src/mcp/file-target.ts`, import `canonicalPath` from `../file-read/canonical.js` and `checkRealTarget` from `../file-read/policy.js`. Add a local helper that returns `canonicalPath(location)` for an existing path and, on `ENOENT` or `ENOTDIR`, canonicalizes the nearest existing parent and rejoins the basename; return `undefined` for other errors. Check with `$janissary/scripts/run.mjs check-diff`.
2. Extend `resolveFileTarget` in `src/mcp/file-target.ts`: after the existing refusal check passes, canonicalize the root and the resolved target, refuse with the outside-workspace reason when canonicalization fails, re-check the canonical target with `checkRealTarget` and `checkProtectedPath` on its canonical relative, then classify that same canonical path when it exists or return it as an authorized new file when it does not. Keep the file under the 200-line ceiling. Check with `$janissary/scripts/run.mjs check-diff`.
3. Add the symlink regression case to `src/mcp/file-target.test.ts`, asserting the result path and the observed read path are the canonical target and not the link. Update `product/specs/mcp-server.md` with the observable containment promise. Check with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/file-target.test.ts`: an in-root symlink to a regular file resolves to the real file path, and the body-read observation records the real path and not the link path (Requirements 1 and 2).
- `src/mcp/file-tools.test.ts` existing cases cover absolute escape, secret and protected refusal, non-text content, directory refusal, and root separation (Requirements 3 and 5).
- `src/mcp/file-target.test.ts` existing cases cover the 16 MiB boundary and the missing-target new-file result (Requirements 4 and 5).

## Out of scope

- No change to the semantics or exports of helpers in `src/file-read/policy.ts`.
- No change to file creation, save, rename, or editor registration flows.
- No change to tool names, schemas, or argument validation.
- No in-app help or user/developer documentation edits.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, which the development loop invokes as `npm --silent run check:diff -- --quiet`, after each step; all lint, typecheck, and related server tests must pass.
- Manually run the focused `src/mcp/file-target.test.ts` suite: the symlink case must report and read the real file path, while pointing that link at a file outside the root must produce `Outside the workspace` with no read. A failure in either direction shows the guard and the read still disagree.
