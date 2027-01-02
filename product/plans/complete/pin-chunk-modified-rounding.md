# Pin rounding of the chunk modified timestamp to whole milliseconds

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 2 scenarios (p=2.96)

## Goal

Pin the rounding the `read-file-chunk` operation already applies to its `modified` result, so a fractional modification time is reported as the nearest whole millisecond — the same value `fileStamp` records for the same file. The recorded entry is titled “No chunk test pins rounding of the modified timestamp to whole milliseconds”; until this fix, a version returning the raw or floored `mtimeMs` passes every case in `src/remote/filesystem/read-file-chunk-operation.test.ts`, because every fixture stamps files at a whole second.

## Requirements

1. A file whose modification time is 0.6 ms past the whole-second stamp reports `modified` as the next whole millisecond (`MODIFIED_MS + 1`), with its content and size unchanged. The recorded entry names this case directly: “a utime 0.6 ms past the stamp expecting the next whole millisecond”.
2. A file whose modification time is 0.4 ms past the whole-second stamp reports `modified` as the stamp's whole millisecond (`MODIFIED_MS`), covering the other side of the half-millisecond rounding boundary, so a ceiling or raw-fractional result also fails.
3. `product/specs/remote-server.md` states that the version 58 `modified` time is rounded to the nearest whole millisecond, in both places it describes that operation, matching the behavior the new test pins.

## Design decisions

- Make no production change: `readFileChunk` already returns `Math.round(stats.mtimeMs)`, and this fix only adds the missing test coverage and the spec wording that matches it.
- Add one test, `rounds a fractional modification time to the nearest whole millisecond`, to the existing `src/remote/filesystem/read-file-chunk-operation.test.ts`. It creates two short files through the workspace fixture, re-stamps each with `utimesSync` at `STAMP + 0.0006` and `STAMP + 0.0004` seconds respectively, then asserts each full result object exactly — content, size, and the hand-derived whole-millisecond `modified` (`MODIFIED_MS + 1` and `MODIFIED_MS`).
- Derive the expected values by hand from the rounding requirement, not by calling `Math.round` in the test, so the test cannot echo the implementation it checks.
- Leave the shared workspace fixture and its whole-second `STAMP` untouched; the fractional stamps are set locally in the new test with the `utimesSync` the file already imports.
- Clarify the spec only: change “whole-millisecond `modified` time” to a rounding-to-nearest statement in `product/specs/remote-server.md`, with no behavior change described beyond what the code already does.

## Preserved behavior

1. A short file at a whole-second stamp still answers whole at offset 0 with `modified` equal to `MODIFIED_MS`; the existing test `answers a short file whole at offset 0` must keep passing, guarding the ordinary metadata path against a shifted or raw fractional answer.
2. The first, middle and last chunks of a longer file still each report the file's size and `MODIFIED_MS`; the existing test `answers the first, middle and last chunks of a binary file larger than two chunks` must keep passing, guarding chunk content and metadata together.

## Assumptions

1. The chunk operation rounds, at `src/remote/filesystem/read-file-chunk-operation.ts:33`, `modified: Math.round(stats.mtimeMs)`.
2. The local stamp it must agree with rounds the same way, at `src/plugins/files.ts:64`, `modifiedMs: Math.round(stat.mtimeMs)`.
3. The fixture stamp is a whole second, at `src/remote/filesystem/descriptor-test-workspace.ts:7`, `export const STAMP = Date.parse('2026-11-19T13:50:00Z') / 1000`.
4. The test file's expected whole-second value derives from that stamp, at `src/remote/filesystem/read-file-chunk-operation.test.ts:10`, `const MODIFIED_MS = STAMP * 1000`.
5. The spec already promises a whole-millisecond `modified` time without naming the rounding direction, at `product/specs/remote-server.md:695`, ``modified` is the modification time in whole milliseconds`.

## Existing functionality

1. The workspace fixture stamps every file it makes at the whole-second `STAMP`, at `src/remote/filesystem/descriptor-test-workspace.ts:27`, `utimesSync(target, STAMP, STAMP)`, so the new test re-stamps its own files after creation instead of changing the fixture for every other operation test.
2. The test file's `run` helper at `src/remote/filesystem/read-file-chunk-operation.test.ts:17`, `async function run(relPath: string, offset: number)`, decodes and runs the operation against the workspace context, and is reused unchanged.
3. `utimesSync` is already imported by the test file at `src/remote/filesystem/read-file-chunk-operation.test.ts:2`, so setting the fractional stamps needs no new import.

## Implementation steps

1. Add the fractional-rounding test described in the design decisions to `src/remote/filesystem/read-file-chunk-operation.test.ts`, leaving the production operation and the shared fixture untouched. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. Update the two version 58 `modified` descriptions in `product/specs/remote-server.md` to state rounding to the nearest whole millisecond (requirement 3). Build and check with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/filesystem/read-file-chunk-operation.test.ts`: the new test `rounds a fractional modification time to the nearest whole millisecond` covers requirement 1 with the 0.6 ms case expecting `MODIFIED_MS + 1` and requirement 2 with the 0.4 ms case expecting `MODIFIED_MS`, each as an exact full-result assertion. The existing `answers a short file whole at offset 0` and `answers the first, middle and last chunks of a binary file larger than two chunks` tests pin preserved behavior 1 and 2 and must pass unchanged.

## Out of scope

- Changing the rounding in `readFileChunk` or in `fileStamp`; both already round to the nearest whole millisecond.
- Adding fractional-stamp cases to any other operation or to the shared workspace fixture.
- Help or user/developer documentation changes; no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then prove the new test catches a wrong implementation: temporarily replace `Math.round(stats.mtimeMs)` with `Math.floor(stats.mtimeMs)` in `src/remote/filesystem/read-file-chunk-operation.ts` and run the changed-file checks again; the new test must fail on the 0.6 ms case (it expects `MODIFIED_MS + 1` and gets `MODIFIED_MS`). Restore `Math.round` exactly, confirm the production file is byte-identical to its pre-mutant state with `git diff`, and rerun the checks to green. A mutant that still passes, or a restored file that differs, is a failure.
