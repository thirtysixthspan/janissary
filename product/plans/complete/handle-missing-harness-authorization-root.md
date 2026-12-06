# Handle a missing harness authorization root in file target resolution

**Complexity: 3/10** — ~9 added lines, 1 production file, 5 requirements and 7 scenarios (p=4.40).

## Goal

A local MCP `open` or `edit` call must answer with the short MCP error result when the calling harness's authorization root has been removed, instead of throwing out of the file executor and producing an opaque SDK failure. Resolution of valid targets, including a missing target inside a live root, must keep its current behavior.

## Requirements

1. When the harness authorization root passed to `resolveFileTarget` no longer exists, the call returns `{ ok: false, reason: 'Outside the workspace' }` instead of throwing, per "Return an MCP error result with a short reason when the action is refused or fails" and "a missing root yields a short refusal result rather than throwing."
2. The missing-root refusal is produced before any body read, so the target file is never read when the root is gone.
3. The refusal reaches the caller as a tool error result through `createFileExecutor`, which calls `resolveFileTarget` outside a try/catch.
4. A missing target inside a live root still resolves to `{ ok: true, newFile: true }` through the nearest-existing-parent fallback, unchanged.
5. The functional spec states that a harness whose local authorization root is gone gets a short refusal instead of a tool failure.

## Design decisions

- Guard root canonicalization once at the entry of `resolveFileTarget`, before the requested-target check that also canonicalizes the root, so both throw sites are covered by one guard.
- Reuse the existing `OUTSIDE` constant as the refusal reason: it is one of the existing workspace file reasons the spec promises for an invalid target, and no new caller or error vocabulary is introduced.
- Catch a missing-root failure from `canonicalPath(root)` only when it is an absent-path error, leaving other filesystem errors to surface as before.
- Keep `createRequestedTargetCheck`, `canonicalTarget`, `checkRealTarget` and the target classification path untouched; the fix changes only how the root is canonicalized.
- Add one sentence to the "File target resolution" spec section because it currently describes resolution against the harness root but is silent on that root being removed; this makes Requirement 1 user-visible in the contract rather than an implementation detail.

## Preserved behavior

1. A missing target under a live root stays an authorized new-file result, not a refusal. Regression pinned by `returns a missing target as an authorized new file without creating it` in `src/mcp/file-target.test.ts`.
2. An in-root symlink still resolves and reads the canonical target. Regression pinned by `resolves an in-root symlink to its canonical target and reads that path` in `src/mcp/file-target.test.ts`.
3. An empty `workspaceDir` still anchors containment at the project root. Regression pinned by `anchors containment at the project root instead of the process working directory` in `src/mcp/file-target.test.ts`.
4. The 16 MiB editor ceiling still refuses an oversized file before reading its body. Regression pinned by `refuses one byte over 16 MiB before reading the body` in `src/mcp/file-target.test.ts`.
5. An escaping path still gets `Outside the workspace` for a live root. Regression pinned by `returns the resolver reason for a refused target without opening a tab` in `src/mcp/executor.test.ts`.

## Assumptions

- `src/mcp/file-target.ts:81` — `const realRoot = canonicalPath(root);` throws `ENOENT` when the harness workspace directory has been removed; `canonicalPath` is `realpathSync.native` at `src/file-read/canonical.ts:5`.
- `src/file-read/policy.ts:97` — `createRequestedTargetCheck` calls `const realRoot = canonicalPath(root);`, so `src/mcp/file-target.ts:79` throws before the later root canonicalization is reached.
- `src/mcp/file-executor.ts:89` — `const target = resolveFileTarget(root, requested);` runs outside a try/catch, so a throw becomes an opaque SDK failure rather than a tool result.
- `src/mcp/file-target.ts:16` — `const OUTSIDE = 'Outside the workspace';` is the existing short reason for an unresolvable workspace target.
- `product/specs/mcp-server.md:41` — "a refused call returns the short reason from the target or editor size check" is the promise the missing-root refusal must satisfy.

## Existing functionality

- `missingPath` in `src/mcp/file-target.ts:60` already classifies `ENOENT` and `ENOTDIR`; reuse it to recognize a removed root.
- `canonicalTarget` in `src/mcp/file-target.ts:65` already implements the nearest-existing-parent fallback; keep it unchanged.
- `OUTSIDE` in `src/mcp/file-target.ts:16` supplies the refusal text without a new constant.
- `checkRealTarget` in `src/file-read/policy.ts:73` continues to perform the canonical containment check on a live root.

## Implementation steps

1. In `src/mcp/file-target.ts`, canonicalize `root` once at the top of `resolveFileTarget` inside a `try`/`catch`. On an absent-path error return `{ ok: false, reason: OUTSIDE }`; otherwise rethrow. Reuse the canonical root where the function previously called `canonicalPath(root)` again, and leave `createRequestedTargetCheck(root)` and `canonicalTarget` as they are. Checkpoint: `npm --silent run check:diff -- --quiet`.
2. In `product/specs/mcp-server.md`, add one sentence to "File target resolution" stating that a harness whose local authorization root no longer exists gets the short outside-workspace refusal and no file read. Checkpoint: `npm --silent run check:diff -- --quiet`.

## Tests

- `src/mcp/file-target.test.ts`: add a case that creates a temporary root, points `resolveFileTarget` at that root after removing the directory, asserts the result is `{ ok: false, reason: 'Outside the workspace' }`, and asserts the mocked `readFileSync` recorder is empty. Cover Requirements 1–3. The case fails against the current code by throwing from `canonicalPath(root)` before any result is returned; with the fix it returns the refusal.
- Existing cases in the same file continue to cover Requirements 4 and the preserved symlink, empty-workspace and 16 MiB behaviors. `src/mcp/executor.test.ts` continues to pin the tool-error result for a refused target (Requirement 3).

## Out of scope

- No change to `createFileExecutor` or its callers; the resolver returns a result instead of throwing.
- No change to the nearest-existing-parent fallback for a missing target inside a live root.
- No change to remote file-tool resolution, which uses lexical rules against a remote root.
- No help page change: no command, flag or key binding changes.
- No PR description or title change.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each change; the whole diff check must be green.
- Manual check: in a scratch project, start a harness with an MCP file tool, remove its workspace directory from disk, call `open` with a path inside it, and confirm the tool answers `Outside the workspace` as an error result with no tab opened, rather than an opaque SDK failure. Restore the directory and confirm a normal open still succeeds.
