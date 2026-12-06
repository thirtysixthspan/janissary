# Write remote session records with owner-only file permissions

**Complexity: 2/10** — ~2 production lines in 1 file, 4 requirements and 4 test scenarios, reusing the existing private-write helper (p=3.84).

## Goal

A remote harness session record now carries that harness's scoped MCP bearer, so the `.janissary/remote-sessions.<account-hash>.json` file holds a live credential that authenticates against the loopback MCP endpoint. Today `saveRemoteSessions` writes that file through `atomicWriteFile`, which inherits the previous file's mode, leaving a newly created record readable by anyone who can read the project directory. The record must be owner-only on every write — first creation and rewrite alike — so the credential on disk is visible only to the account that launched the harness.

## Requirements

1. Saving a session record when no record file exists creates it with mode `0600`.
2. Saving over a record file that already has a looser mode, such as `0644`, still results in mode `0600`.
3. A record whose process carries `mcpScope` still round-trips through save and load with that scope unchanged; no credential issuance, registration, or revocation behavior changes.
4. The write stays atomic: no temporary sibling survives a successful save.

## Design decisions

- Reuse the existing `atomicWritePrivateFile` helper in `src/atomic-write.ts` rather than adding a second private-write path. It opens a fresh temporary file with `wx` at `OWNER_ONLY_FILE_MODE` and calls `fchmodSync` before writing, so a rewrite cannot inherit the previous file's mode, and it replaces through the same `replaceAtomically` path that keeps saves atomic.
- Change only the write helper used by `saveRemoteSessions`. Leave `atomicWriteFile` and its other callers untouched.
- Keep `isProcess`, `processOf`, and the attach path untouched. The only observable change is who can read the record file on disk.
- No command, flag, or key binding changes, so no help page needs an update.

## Preserved behavior

1. A record carrying a scoped MCP credential still round-trips through save and load. The existing test `persists a harness process's scoped MCP credential` in `src/sessions/store.test.ts` must keep passing.
2. A save replaces the file atomically and leaves no temporary file behind. The existing test `leaves no temporary file behind` in `src/sessions/store.test.ts` must keep passing.
3. Per-account record files stay separate and a load still merges every account's file. The existing test `keeps a second account's records instead of overwriting them` in `src/sessions/store.test.ts` must keep passing.
4. The pre-keying `remote-sessions.json` file is still read. The existing test `reads the pre-keying legacy file beside the account-keyed ones` in `src/sessions/store.test.ts` must keep passing.

## Assumptions

- `src/atomic-write.ts:29` — `atomicWritePrivateFile(file, content)` opens its temporary with `openSync(temporary, 'wx', OWNER_ONLY_FILE_MODE)`, calls `fchmodSync(descriptor, OWNER_ONLY_FILE_MODE)`, and writes through the descriptor before `replaceAtomically` renames it.
- `src/atomic-write.ts:4` — `OWNER_ONLY_FILE_MODE = 0o600`.
- `src/atomic-write.ts:24` — `atomicWriteFile` picks `existingMode(file) ?? createMode`, which is why a rewrite of a `0644` record keeps `0644` today.
- `src/sessions/store.ts:44` — `RemoteSessionProcess.mcpScope?: string` is the credential field carried in the persisted record.
- `src/sessions/store.ts:212` — `saveRemoteSessions` currently calls `atomicWriteFile(recordFile, JSON.stringify(records, undefined, 2))`.

## Existing functionality

- `atomicWritePrivateFile` in `src/atomic-write.ts:29` already forces mode `0600` on a freshly created temporary by `fchmodSync` and reuses `replaceAtomically`; call it directly from `saveRemoteSessions`.
- `OWNER_ONLY_FILE_MODE` in `src/atomic-write.ts:4` is the shared constant for the private mode, already used for the MCP state file and workspace authentication files.
- `recordFileNames` in `src/sessions/store.test.ts:13` locates the account-keyed record file by name in a fixture project; reuse it to inspect the written file's mode.
- `product/specs/mcp-server.md` § `Remote relay` already states that the scoped value is recorded with the harness session and re-registered on attach; extend that paragraph with the on-disk permission guarantee.

## Implementation steps

1. In `src/sessions/store.ts`, replace the `atomicWriteFile` import with `atomicWritePrivateFile` and change `saveRemoteSessions` to call `atomicWritePrivateFile(recordFile, JSON.stringify(records, undefined, 2))`. No other logic in the function changes: it still creates the `.janissary` directory first and still returns early when the store has not been pointed at a project. Verify with `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).
2. In `product/specs/mcp-server.md` § `Remote relay`, extend the sentence about the value being recorded with the harness session to say the session record file is owner-only on every save, including a rewrite of a file that previously had looser permissions, so another local user cannot read the bearer. Verify the prose by reading the section; build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/sessions/store.test.ts`, import `chmodSync` and `statSync` from `node:fs` and add one test to the `remote session store round trip` describe:

- A record whose process carries `mcpScope` is saved into a fixture project; assert the written file's mode is `0o600` on that first save, assert `loadRemoteSessions()` returns the record with its scope intact, then `chmodSync` the file to `0o644`, save again, and assert the mode is back to `0o600`. This covers requirements 1, 2, and 3. The pre-existing tests named in `Preserved behavior` cover requirement 4 and the unchanged round trip and per-account discovery.

## Out of scope

- Minting, registering, revoking, or transporting the scoped bearer, including `JANISSARY_MCP_TOKEN` and `SpawnTabOptions.mcpScope`.
- Changes to `isProcess`, `processOf`, the attach path, `atomicWriteFile`, or its other callers.
- Repairing the mode of record files that already exist before the next save; the guarantee applies when Janissary writes the file.
- User and developer documentation trees, and help pages.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (as `npm --silent run check:diff -- --quiet`) after each change and require lint, typecheck, and the related server tests to pass. For a manual check, point the store at a scratch project, save one record carrying `mcpScope`, and confirm `stat` reports mode `600` on `.janissary/remote-sessions.<hash>.json`; `chmod 644` that file, trigger another save, and confirm the mode returns to `600` while a load still shows the harness's MCP flag and a successful attach still restores its file tools. The visible failure would be a readable session file or a credential that stops round-tripping.
