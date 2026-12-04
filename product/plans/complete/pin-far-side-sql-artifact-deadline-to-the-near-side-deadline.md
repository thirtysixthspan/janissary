# Pin the far-side SQL artifact deadline to the near-side deadline

**Complexity: 1/10** — test-only equality pin: 0 added production lines across 0 production files, 1 requirement and 1 scenario (p=2.32).

## Goal

The far-side artifact sender and the near-side capture tracker each hold their own fifteen-second constant, and nothing keeps them in step. A future edit to either one would give the two ends of the exchange different inactivity windows while every existing test stayed green. The goal is a single test that fails when either value moves, so the promised shared fifteen-second schedule is enforced without touching either runtime deadline or the near-side capture behavior.

## Requirements

1. “Add a small case in `src/remote/serve-sql-artifacts.test.ts` that imports `CAPTURE_REPLY_TIMEOUT_MS` from `src/remote/channel/capture.ts` and asserts it equals `SQL_ARTIFACT_TIMEOUT_MS`, so changing either value fails a test.”

## Design decisions

- Assert the relationship in the existing colocated far-side test file rather than hoisting a shared constant: `src/remote/channel/capture.ts:1-2` imports only `../protocol-frames.js` and `./pending-requests.js`, so the alternative would add a new production import to the near-side module for no runtime gain.
- Keep both exported constants at their current value of `15_000` and leave `CaptureRequestTracker` and the far-side timer logic untouched; the test pins the equality, not a new mechanism.
- Use Vitest's existing `describe`, `it`, and `expect` imports in `src/remote/serve-sql-artifacts.test.ts:4`, with a `.js` extension on the new relative import per the NodeNext convention.
- Add no user-visible surface, no command, flag, or key binding, and no change to user or developer documentation; the spec gains one clause stating that the two ends share one schedule.

## Preserved behavior

1. A capture query still times out after fifteen seconds on its own tracker. Reject any change to `CaptureRequestTracker`, to `CAPTURE_REPLY_TIMEOUT_MS`, or to coupling capture with SQL requests. Keep `src/remote/channel/capture.test.ts`, “settles a request the far side never answers with a timeout after fifteen seconds”, passing.
2. An unacknowledged far-side artifact transfer still expires after fifteen seconds and cannot be restarted. Reject any change to `SQL_ARTIFACT_TIMEOUT_MS`, `rearm`, or the transfer state machine. Keep `src/remote/serve-sql-artifacts.test.ts`, “expires an unacknowledged transfer and leaves nothing to restart”, passing.
3. A cached far-side artifact still stops being offered after fifteen seconds without a request. Reject any change to the timer armed by `emitSqlResult`. Keep `src/remote/serve-sql-artifacts.test.ts`, “stops offering a cached artifact after fifteen seconds without a request”, passing.
4. An accepted acknowledgement still restarts the far-side inactivity window. Reject any change to `ackSqlArtifact`'s rearm path. Keep `src/remote/serve-sql-artifacts.test.ts`, “restarts the inactivity window on every accepted acknowledgement”, passing.

## Assumptions

1. `src/remote/serve-sql-artifacts.ts:13` defines `export const SQL_ARTIFACT_TIMEOUT_MS = 15_000;`.
2. `src/remote/channel/capture.ts:13` defines `export const CAPTURE_REPLY_TIMEOUT_MS = 15_000;`.
3. `src/remote/serve-sql-artifacts.test.ts:4` imports `describe`, `it`, and `expect` from `vitest`, and line 9 already imports from `./sql-frames.js`, so the new case needs only one added import.
4. `src/remote/channel/capture.ts:1-2` imports `../protocol-frames.js` and `./pending-requests.js` only; it does not import `../sql-frames.js`, contrary to the proposal's alternative.
5. `src/remote/channel/capture.test.ts:48` already pins the near-side deadline by its exported name, so the missing relationship is the only unprotected promise.
6. `product/specs/remote-server.md:1024` and `product/specs/sql-database.md:73` already describe the two ends as one fifteen-second schedule, so each needs only a short clarifying clause.

## Existing functionality

1. `src/remote/serve-sql-artifacts.ts:13` exports `SQL_ARTIFACT_TIMEOUT_MS`, the far-side inactivity deadline.
2. `src/remote/channel/capture.ts:13` exports `CAPTURE_REPLY_TIMEOUT_MS`, the near-side capture reply deadline.
3. `src/remote/serve-sql-artifacts.test.ts:30` defines `describe('far-side SQL artifact serving', ...)`, the colocated suite that will hold the new case.
4. `src/remote/channel/capture.test.ts:48` defines the existing timeout test for the near-side constant.

## Implementation steps

1. In `src/remote/serve-sql-artifacts.test.ts`, add an import of `CAPTURE_REPLY_TIMEOUT_MS` from `./channel/capture.js` and one `it` case inside the existing `describe` block asserting that it equals `SQL_ARTIFACT_TIMEOUT_MS`; change no production file and no other test. Run `npm --silent run check:diff -- --quiet`.

## User interface

1. None. The change adds no surface, control, state, or key binding; the fifteen-second behavior people see stays exactly as it is.

## Tests

- Requirement 1: `src/remote/serve-sql-artifacts.test.ts` gains one case with input `CAPTURE_REPLY_TIMEOUT_MS` and expected value `SQL_ARTIFACT_TIMEOUT_MS`; it fails if either exported value changes.
- Preserved behavior is pinned by the four existing tests named in `Preserved behavior`; run them unchanged.
- Run `npm --silent run check:diff -- --quiet` after writing the test; all must pass.

## Out of scope

- Changing either runtime deadline value, the near-side capture behavior, or any timer logic on either side.
- Hoisting a shared constant into `src/remote/sql-frames.ts` or any other production module.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, `ai/`, or any help page.
- Correcting the pull request description; the work item asks for none.

## Verification

- Run `npm --silent run check:diff -- --quiet`; it must be green.
- Read the new case and confirm both constants are still `15_000`: temporarily changing either one locally must make the new assertion fail, then restore it before publication.
- In a running app with a remote harness, a `harness capture` query and a stalled SQL artifact transfer each still give up after fifteen seconds with their existing messages and no partial link.
