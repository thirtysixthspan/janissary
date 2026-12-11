# Pin the relayed roles failure-path conversions with tests

**Complexity: 1/10** — 0 production lines and 0 production files, 3 requirements, 3 scenarios (p=3.07)

## Goal

Close the technical-debt gap in the relayed roles error branches left by PR 2493 by adding tests that pin two failure conversions that currently have no coverage: a thrown local roles listing read becoming a settled error result at the relay instead of propagating, and a rejecting far-side relay leaving the relayed source's last-known listing intact. A later refactor that drops the local catch or clears the kept listing on rejection would then fail a test instead of silently faulting the reply path or losing the far-side template list's last-known fallback.

## Requirements

1. A relayed `roles` call whose local listing read throws is answered with exactly one error `mcp-result` carrying the thrown message, registers no question, and does not propagate the throw out of the relay, because the backlog proposal requires a test that "sends a roles call, expects exactly one error mcp-result carrying the thrown message with no question registered". The mocked listing read is observable in the test, so the test also asserts it was called with the fixture managers.
2. Re-sending the same call id after that thrown-read failure replays the settled error result without a second listing read, because the proposal requires that the test "re-sends the same call id and expects the settled error replayed without a second listing read".
3. A relayed roles source whose relay rejects after one successful read rejects that read with the relay's error and still returns the successful listing text from `lastKnown`, because the proposal requires a rejecting-relay case that mirrors the existing error-result assertion: "after one successful read, make the relay reject, expect the read to reject with that error, and expect the last-known listing to still be the successful text".

## Design decisions

- Extend the hoisted roles-listing mock in `src/remote/mcp-relay.test.ts` rather than replacing it, keeping its existing text mode and per-test reset, and add a throw mode plus call recording so the new test can make `readRolesListing` throw and assert the managers it received.
- Add the thrown-read test beside the existing relayed roles success and settled-replay tests in `src/remote/mcp-relay.test.ts`, reusing the `fixture()` managers, relay, send spy, and question-register spy those tests already use.
- Add the rejecting-relay test beside the existing relayed source test in `src/mcp/roles-resource.test.ts`, queueing one rejection with `mockRejectedValueOnce` on a resolving relay fake so the second read rejects instead of returning an error result.
- Keep production code unchanged unless a new test exposes a defect; if one does, fix that defect in the same pass and re-run the checks, because the proposal allows a production change only for a defect a new test exposes.

## Preserved behavior

1. A relayed roles call still answers with the local roles list text and registers no question; dropping the roles branch or routing it through question registration must never occur, pinned by `answers a relayed roles call with the local roles list text and registers no question` in `src/remote/mcp-relay.test.ts`.
2. A re-sent settled roles call still replays its first answer, pinned by `replays a settled roles answer for a re-sent call` in `src/remote/mcp-relay.test.ts`.
3. An error-result relay still rejects the read while keeping the last successful listing, pinned by `keeps the last successful relayed listing and keeps it through a failure` in `src/mcp/roles-resource.test.ts`.
4. A far-side roles read still rejects with the relayed error text while keeping its last-known listing, and a read held through link loss still fails after the grace window, pinned by `rejects a far-side roles read with the relayed error text` and `holds a roles read through a link loss and fails it after the grace window` in `src/remote/serve-mcp.test.ts`.

## Assumptions

1. The local relay converts a thrown listing read into a settled error result: `src/remote/mcp-relay.ts:29` calls `readRolesListing(managers)` inside a `try` whose `catch` at `src/remote/mcp-relay.ts:30` builds an `isError: true` result from `error.message`, then stores it in `settled` and answers it.
2. The settled cache is consulted before the roles branch, so a re-sent call id replays without re-reading: `src/remote/mcp-relay.ts:23` reads `settled.get(frame.call)` and answers and returns before the `frame.tool === ROLES_RELAY` check at `src/remote/mcp-relay.ts:26`.
3. The relayed source only replaces its kept text after a successful relay result, so a rejecting relay cannot clear it: `src/mcp/roles-resource.ts:20` awaits the relay, `src/mcp/roles-resource.ts:21` throws on an error result, and `kept = result.text` at `src/mcp/roles-resource.ts:22` is reached only on success, with `lastKnown: () => kept` at `src/mcp/roles-resource.ts:25`.
4. The existing hoisted mock carries text only and is reset per test: `src/remote/mcp-relay.test.ts:27` declares `rolesListingMock` with a `text` field, `src/remote/mcp-relay.test.ts:30` returns that text from the mocked `readRolesListing`, and `src/remote/mcp-relay.test.ts:85` resets `rolesListingMock.text` in `beforeEach`.

## Existing functionality

1. The `fixture()` helper in `src/remote/mcp-relay.test.ts:33` builds the managers, relay, send spy, and question-register spy the new thrown-read test reuses, and its `relay.handle` call shape is already used for roles calls at `src/remote/mcp-relay.test.ts:162`.
2. The existing relayed roles tests at `src/remote/mcp-relay.test.ts:158` and `src/remote/mcp-relay.test.ts:171` show the assertion style for the success and settled-replay cases the new failure test mirrors.
3. The existing relayed source test at `src/mcp/roles-resource.test.ts:383` shows the mutable-result relay fake, the abort signal, and the `lastKnown` assertions the new rejecting-relay test mirrors.

## Implementation steps

First extend the hoisted roles-listing mock in `src/remote/mcp-relay.test.ts` with a throw mode and call recording while keeping the text mode and its per-test reset in `beforeEach` (also resetting the new fields), then run `$janissary/scripts/run.mjs check-diff` and fix any failure before continuing. Next add the thrown-read test beside the existing relayed roles tests in the same file: set the mock to throw, send a roles call, expect exactly one error `mcp-result` with the thrown message, no question registration, and one recorded call with the fixture managers, then re-send the same call id and expect the settled error replayed with still one recorded call; run `$janissary/scripts/run.mjs check-diff` after it. Then add the rejecting-relay test beside the existing relayed source test in `src/mcp/roles-resource.test.ts`: succeed once, then queue one rejection with `mockRejectedValueOnce`, expect the read to reject with that error and `lastKnown` to still be the successful text; run `$janissary/scripts/run.mjs check-diff` after it. Production code changes only if a new test exposes a defect, in which case fix that defect in the same pass and re-run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/mcp-relay.test.ts`: a new test makes the mocked `readRolesListing` throw, sends a roles call, and asserts exactly one error `mcp-result` carrying the thrown message, no question registration, and a recorded call with the fixture managers (requirement 1), then re-sends the same call id and asserts the settled error is replayed with no second listing read (requirement 2).
- `src/mcp/roles-resource.test.ts`: a new test beside `keeps the last successful relayed listing and keeps it through a failure` makes the relay reject after one successful read and asserts the read rejects with that error while `lastKnown` still returns the successful text (requirement 3).
- Preserved behavior is covered by the existing tests named in the Preserved behavior section, which must keep passing untouched.

## Out of scope

- Production changes, unless a new test exposes a defect in the existing conversions.
- Failures inside the real `readRolesListing` reader's file or catalog handling, which its own existing tests cover; the relay mock still stands in for the real reader.
- Spec, help, and documentation changes: this pass changes no behavior, and the PR's own remaining subplans own the roles specs and help updates.
- Any change to the existing success, settled-replay, error-result, or grace-window roles tests beyond the mock extension and reset they depend on.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) and confirm it is green, then inspect `git diff` to confirm the production diff is empty and only the two named test files changed besides this plan and the backlog entry removal. The visible failure this guards against is a test run in which the thrown-read test propagates the mock's error out of `relay.handle`, registers a question, reads the listing a second time on re-send, or the rejecting-relay test finds `lastKnown` cleared.
