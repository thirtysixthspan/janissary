# Test partial-write cleanup in exclusive first-save creation

**Complexity: 1/10** — test-only: 0 production lines or files, 2 behaviors pinned, 1 new scenario (p=2.61)

## Goal

Pin the destructive cleanup branch of `createFileExclusively` with a regression test. An authorized editor first save that opens a missing target exclusively and then fails while writing the body must leave no truncated file behind and must surface the original write error. The helper already implements that behavior; no production code changes.

## Requirements

1. When `openSync` with the `wx` flag succeeds and the body `writeFileSync` then throws a non-`EEXIST` error, `createFileExclusively` removes the target file so it no longer exists on disk. — "assert that the target file does not exist afterwards".
2. That same failure propagates the original error object to the caller rather than a replacement. — "assert that the original error propagates".
3. The two existing `createFileExclusively` cases stay byte-for-byte unchanged and keep passing, as do the `atomicWriteFile` cases. — "Leave the two existing tests untouched".

## Design decisions

- Extend the existing `createFileExclusively` suite in `src/atomic-write.test.ts` rather than create a new test file; the helper's current coverage lives there.
- Wrap `writeFileSync` as `vi.fn(actual.writeFileSync)` in the file's existing `node:fs` module mock, so a one-shot `mockImplementationOnce` can force the body write to fail while every other call still uses the real implementation. This mirrors the existing `renameSync` mock.
- Force a non-`EEXIST` failure with code `EIO`, so the helper takes its cleanup-and-rethrow branch instead of its collision branch.
- Assert error identity with `toBe` on the captured thrown value, assert the target is absent with `existsSync`, and assert the parent directory is empty with `readdirSync`.
- Leave `src/atomic-write.ts` untouched. The ordinary `atomicWriteFile` tests exercise a different temporary-file-and-rename flow and are not a substitute for this branch.

## Preserved behavior

1. An exclusive create of a missing file still returns `true` and writes the content; `creates a missing file once` pins the success path.
2. An `EEXIST` collision still returns `false` and leaves a rival file's bytes untouched; `returns false on an existing file and leaves its bytes untouched` pins that a competing save is never overwritten.
3. The ordinary atomic replace still cleans its temporary file after a failed rename; `preserves an existing file and removes the temporary file when the final rename fails` pins the separate flow named in the work item.

## Assumptions

1. `src/atomic-write.ts:43`: `createFileExclusively` "opens with the wx flag" via `openSync(file, 'wx')` and writes through `writeFileSync(descriptor, content)`.
2. `src/atomic-write.ts:50-56`: on a non-`EEXIST` error the catch closes the descriptor, calls `rmSync(file, { force: true })`, and rethrows the original error.
3. `src/atomic-write.test.ts:8-11`: the `node:fs` mock already spreads `actual` and overrides a single function with `vi.fn`, so adding `writeFileSync` the same way keeps all other filesystem calls real.

## Existing functionality

1. `src/atomic-write.test.ts:94-109`: the `createFileExclusively` suite, with fresh `root()` temp directories and `afterEach` removal, is the home for the new case.
2. `src/atomic-write.test.ts:82-90`: `vi.mocked(renameSync).mockImplementationOnce(() => { throw ... })` is the established pattern for a one-shot forced I/O failure.
3. `src/atomic-write.ts:53`: `rmSync(file, { force: true })` already performs the cleanup; the test pins it rather than adding it.
4. `product/specs/editor-tab.md:155-160`: the New files section describes the exclusive first save and its collision outcome, and is where the failed-write outcome belongs.

## Implementation steps

1. Add `writeFileSync: vi.fn(actual.writeFileSync)` beside the `renameSync` override in the `vi.mock('node:fs', ...)` factory in `src/atomic-write.test.ts`. The imported `writeFileSync` then points at the controllable mock while its default implementation stays the real one, so existing cases are unaffected. Build command: `$janissary/scripts/run.mjs check-diff` (run locally as `npm --silent run check:diff -- --quiet`). Expected: all existing tests still pass.
2. Add one `it` to the `createFileExclusively` suite named for the partial-write cleanup: take a fresh `root()` directory and target, queue `vi.mocked(writeFileSync).mockImplementationOnce` that throws `Object.assign(new Error('forced body write failure'), { code: 'EIO' })`, call `createFileExclusively(target, 'draft')` inside a try/catch that captures the thrown value, then assert that value is the original failure, `existsSync(target)` is false, and `readdirSync(directory)` is empty. Build command: `$janissary/scripts/run.mjs check-diff`. Expected: the only file created in the temp directory is removed and the original error reaches the caller.
3. Add one concise sentence to `product/specs/editor-tab.md`, in the New files paragraph that describes the exclusive first save, stating that when that first-save write fails for any other reason the partial file is removed and the error is reported to the editor. Build command: `$janissary/scripts/run.mjs check-diff`. Expected: the spec reads as user-visible behavior with no implementation detail.

## Tests

- `src/atomic-write.test.ts` → `createFileExclusively / removes a partially written file and rethrows the write error`: exclusive open succeeds, one forced non-`EEXIST` body-write failure, original error identity, target absent, parent directory empty (Requirements 1-2).
- Preserved cases run unchanged: `creates a missing file once`, `returns false on an existing file and leaves its bytes untouched`, and `preserves an existing file and removes the temporary file when the final rename fails` (Preserved behavior 1-3).

## Out of scope

- No production code changes and no new modules, types, or commands.
- No edits to the ordinary `atomicWriteFile` cases or to other test files.
- No help-page changes; no PR description change; no user or developer documentation tree edits.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (locally `npm --silent run check:diff -- --quiet`) after each step; expect one green status line with lint, typecheck, and server tests passing.
- Manual check: run `npx vitest run src/atomic-write.test.ts` and confirm the new case passes. Then temporarily remove the `rmSync(file, { force: true })` line in `src/atomic-write.ts`, rerun that single test file, confirm the new case fails on the `existsSync(target)` assertion, and restore the line; this proves the test pins the cleanup branch rather than passing vacuously.
