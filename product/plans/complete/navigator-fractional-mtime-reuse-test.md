# Pin navigator media reuse for fractional modification times

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements (p=2.96)

## Goal

Reusing an unchanged remote media copy from the file navigator depends on comparing the raw fractional modification time of a navigator row against the whole-millisecond time a cached copy was published at. The production comparison rounds both sides, and the navigator publishes transferred copies at the rounded time, so a naturally written remote file whose modification time falls in the second half of a millisecond still matches on reopen. The existing navigator reuse tests all use whole-millisecond times, so replacing that rounding with truncation would pass them while silently losing reuse for roughly half of remote files. This fix adds fractional-time cases to the navigator reuse tests in `src/file/navigator/manager/files.test.ts` and changes no production behaviour.

## Requirements

1. A navigator media open whose row modification time is a fraction past the half-millisecond (for example 0.6 ms past a whole millisecond) reuses the copy the navigator itself published at the rounded time on a second open, with no second whole-file read and no rewrite of the cached copy. Source: the backlog entry "The navigator reuse tests never feed a fractional modification time to the shared cache-match predicate, so replacing its rounding with truncation passes them all".
2. A navigator media open whose row modification time is a fraction below the half-millisecond (for example 0.4 ms past a whole millisecond) reuses a cached copy published at the rounded-down whole-millisecond time, with no whole-file read. Source: the same backlog entry, read with *Covers boundaries* from the test standards, which requires both sides of the half-millisecond boundary.
3. Replacing the shared cache-match predicate's rounding with truncation fails the round-up case and no other new case, verified with a temporary mutant that is then restored unchanged. Source: the backlog entry's named wrong implementation.

## Design decisions

- Feed the fractional time through the real navigator route rather than calling the predicate directly: the round-up case opens a remote media file twice through `openNavigatorFile`, so it pins both the navigator's publish rounding and the predicate's rounding together, which are the two halves of the reported harm.
- Seed the round-down case the way the MCP route publishes a copy, at the rounded whole-millisecond time, and drive the navigator open with a fractional row time below the half: this pins cross-route matching at that side of the boundary without duplicating the navigator-published setup.
- Keep the existing whole-millisecond cases unchanged: they pin integer reuse, changed transfer and the non-media and edit-text exclusions, and the new cases add only the fractional boundary the entry names.
- Change no production code: `cachedRemoteCopyMatches` already rounds both sides, the navigator already publishes at `Math.round(accepted.modified)`, and the chunk route already reports a rounded time, so the gap is test coverage only.

## Preserved behavior

1. Opening an unchanged remote media file twice through the navigator at a whole-millisecond time still transfers once and reuses the copy. Pinned by `reuses an unchanged cached remote media copy instead of transferring and rewriting it` in `src/file/navigator/manager/files.test.ts`.
2. A remote media file whose modification time has changed is still transferred again and republished at the new time. Pinned by `transfers a changed remote media file again and republishes it at the new modification time` in `src/file/navigator/manager/files.test.ts`.
3. A cached copy published at the remote modification time by the MCP route is still reused by a navigator media open at a whole-millisecond time. Pinned by `reuses a cached remote media copy published at the remote modification time` in `src/file/navigator/manager/files.test.ts`.
4. The MCP route still recopies when the cached copy matches the modification time but not the size. Pinned by `recopies when the cached copy matches the modification time but not the size` in `src/mcp/file/remote-media.test.ts`.

## Assumptions

1. The shared predicate rounds both sides at `src/file/navigator/remote/file-cache.ts:54`, `Math.round(stat.mtimeMs) === Math.round(modifiedMs)`, and its comment at `src/file/navigator/remote/file-cache.ts:47` states the chunk route reports an already-rounded time while a row stat carries the raw one.
2. A navigator row stat carries the raw time from `readRowStat` at `src/file/navigator/stats.ts:20`, `modified: stat.mtimeMs`, and `openNavigatorFile` feeds that row to the predicate at `src/file/navigator/manager/files.ts:49`, `cachedRemoteCopyMatches(reusableFile, row.size, row.modified)`.
3. The navigator publishes a transferred media copy at the rounded time at `src/file/navigator/manager/files.ts:102`, `new Date(Math.round(accepted.modified))`.
4. The chunk route reports an already-rounded time at `src/remote/filesystem/read-file-chunk-operation.ts:58`, `modified: Math.round(stats.mtimeMs)`, and its test at `src/remote/filesystem/read-file-chunk-operation.test.ts:100` already pins 0.6 ms rounding up and 0.4 ms rounding down for that producer.
5. The spec already promises the behaviour at `product/specs/file-navigator-tab.md:171`, under `### Remote trees`: opening a remote media file whose size and modification time still match its cached copy reuses that copy without another transfer. Fractional rounding is the internal matching detail behind that promise, so no spec wording changes.

## Existing functionality

1. `cachedRemoteCopyMatches` in `src/file/navigator/remote/file-cache.ts` is reused as the predicate under test: the new cases reach it through `openNavigatorFile`, never by mocking it, so the real comparison runs.
2. The unchanged-reuse case in `src/file/navigator/manager/files.test.ts` at line 158 is the pattern for the round-up case: a first open that transfers and publishes, then a second open asserted to read nothing and open the same cached path.
3. The published-at-the-remote-time case in `src/file/navigator/manager/files.test.ts` at line 212 is the pattern for the round-down case: a copy materialised and stamped with `utimesSync`, then a navigator open asserted to read nothing.
4. The fractional rounding case in `src/remote/filesystem/read-file-chunk-operation.test.ts` at line 100 is the precedent for using 0.6 ms and 0.4 ms offsets past a whole-millisecond stamp.

## Implementation steps

1. **Round-up navigator reuse.** In `src/file/navigator/manager/files.test.ts`, add a case beside the unchanged-reuse case: the stat row for a remote media file reports a modification time 0.6 ms past a whole millisecond, the first navigator open transfers and publishes the copy at the rounded time (asserted through the cached copy's truncated modification time), and the second open performs no whole-file read, invokes the opener once with the same cached path, and leaves the cached contents untouched. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. **Round-down seeded reuse and mutant check.** In the same test file, add a case beside the published-at-the-remote-time case: a cached copy stamped at the whole millisecond is opened through the navigator with a row modification time 0.4 ms past that millisecond, asserting no whole-file read, the same cached path opened once, and the cached contents unchanged. Then temporarily replace both roundings in `cachedRemoteCopyMatches` with truncation, confirm the round-up case fails and the round-down case still passes, and restore the production file unchanged. Build and check with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/file/navigator/manager/files.test.ts`: a remote media file whose navigator row carries a fractional modification time 0.6 ms past the whole millisecond transfers on the first open, publishes its copy at the rounded time, and reuses that copy with no second read on the second open (requirement 1). Under a truncation mutant in the shared predicate the second open reads again, so the case fails.
- `src/file/navigator/manager/files.test.ts`: a cached copy published at a whole millisecond is reused with no read when the navigator row carries a modification time 0.4 ms past that millisecond (requirement 2). Under a rounding-up (ceiling) mutant the row time would round to the next millisecond and the case would read, so the case fails.
- Existing suites that must stay green: the whole-millisecond reuse, changed-transfer, non-media and edit-text cases in `src/file/navigator/manager/files.test.ts`, and `src/mcp/file/remote-media.test.ts` for the shared predicate through the MCP copy.

## Out of scope

- Any production change to the rounding in `cachedRemoteCopyMatches`, the navigator publish step, or the chunk route: all three are verified correct against the code above, and only their test coverage is missing.
- Fractional cases for the MCP copy route in `src/mcp/file/remote-media.test.ts`: that route's modification time arrives already rounded from the chunk operation, a producer whose fractional rounding is already pinned, so the shared predicate's fractional input arrives only from a navigator row.
- Spec or help wording: `product/specs/file-navigator-tab.md` already states the reuse promise, and no command, flag or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then run the truncation mutant check from step 2: with both roundings in `cachedRemoteCopyMatches` temporarily replaced by truncation, the new round-up case in `src/file/navigator/manager/files.test.ts` fails at its no-second-read assertion while the round-down case passes, and after restoring the production file unchanged the full changed-path check is green again. A round-up case that still passes under the mutant is a failure of this fix.
