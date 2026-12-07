# test(remote): pin the child-created decoder's harness and run-id refusals

**Complexity: 1/10** — ~3 added lines in one test file plus a spec sentence, 0 production files, 2 requirements (p=3.06)

## Goal

`decodeChildCreated` refuses a record whose `harness` or `runId` is missing or empty, but no test pins either check: the child projection codec's refusal table covers a missing id, an empty title, and a missing caller only. Deleting `!nonEmptyString(harness)` or `!nonEmptyString(runId)` leaves the suite green, so a later edit could quietly let a malformed child-created frame reach the near-side projection. Two negative rows close that gap without changing production behavior.

## Requirements

1. The child projection codec refusal table includes a child-created record with an empty `harness`, asserted against the shared `Malformed remote frame` error text exactly as the neighboring rows are.
2. The table includes a child-created record with an empty `runId`, asserted the same way.
3. Every existing codec case keeps passing.

## Design decisions

- Add rows to the existing `it.each` refusal table in the `child projection codec` describe block rather than writing separate `it` cases, matching how every neighboring refusal is expressed.
- Use an empty string rather than an omitted field. Omission is already covered for other fields, and an empty string is what `nonEmptyString` alone rejects; a non-string value would also be refused by the same predicate but reads as a different defect.
- Keep the assertion on the shared `expect.stringContaining('Malformed remote frame')` text, as the neighboring child rows do, so the rows pin the refusal and not the exact message punctuation.
- Update the version 53 paragraph of `product/specs/remote-server.md` to state that a child frame's string fields must be nonempty, so the spec matches what the rows pin.

## Preserved behavior

1. A fully populated child-created record still decodes and round-trips. Guarded by the round-trip tests for every server frame (`round-trips every server frame`) and the fully populated frame fixture for `child-created` in `optional frame fields`.
2. Every existing refusal in the child projection codec table still refuses: missing process id, empty title, missing caller, child-state without a run id, unknown edge, terminal status on child-state, unknown child-closed status, and child-closed without a process id. Guarded by the same table.
3. `child-state` and `child-closed` decoding is unchanged. Guarded by `round-trips every lifecycle edge and terminal status`.

## Assumptions

1. `decodeChildCreated` requires a nonempty string for `id`, `runId`, `title`, `harness`, and `caller` (`src/remote/frame/decode-child.ts:44`), so an empty `harness` or `runId` reaches `malformed('child-created')`.
2. `nonEmptyString` rejects only a non-string or an empty string (`src/remote/frame/decode-shared.ts:12`), so an empty string is the narrowest input that exercises each check.
3. `malformed` produces `Malformed remote frame "<type>".` (`src/remote/frame/decode-shared.ts:8`), which the shared assertion matches.

## Existing functionality

1. The child projection codec refusal table at `src/remote/protocol.test.ts:456` already lists child-created rows for a missing process id, an empty title, and a missing caller; the new rows extend it.
2. `it.each` with a label and a record is the file's established shape for refusal cases, so no new harness or helper is needed.

## Implementation steps

1. In `src/remote/protocol.test.ts`, inside the `child projection codec` describe block's refusal table, add a row labeled `child-created with an empty harness` whose record carries `id` `r1`, `runId` `run-1`, `title` `t`, `harness` `''`, and `caller` `build`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add a second row labeled `child-created with an empty run id` whose record carries `id` `r1`, `runId` `''`, `title` `t`, `harness` `opencode`, and `caller` `build`. Run `$janissary/scripts/run.mjs check-diff`.
3. Update the version 53 paragraph of `product/specs/remote-server.md` with one sentence: the string fields of a child frame are nonempty, so a frame with a missing or empty one is malformed. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/protocol.test.ts`, child projection codec: the empty-harness row fails if `!nonEmptyString(harness)` is removed from `decodeChildCreated`.
- `src/remote/protocol.test.ts`, child projection codec: the empty-run-id row fails if `!nonEmptyString(runId)` is removed from `decodeChildCreated`.
- `src/remote/protocol.test.ts`: the rest of the file keeps passing unchanged.

## Out of scope

- Any production code change; the decoder already refuses both inputs.
- Coverage of the other child frames' fields beyond the rows that already exist.
- User or developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm the rows actually pin the checks: temporarily delete `!nonEmptyString(harness)` from `decodeChildCreated`, run the child projection codec tests, and observe the empty-harness row fail; restore it and repeat for `!nonEmptyString(runId)`, observing the empty-run-id row fail. Restore the decoder and rerun `check-diff` to green.
