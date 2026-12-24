# Correct the keep-alive ping description to name its hold and drop conditions

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 4 requirements, 4 preserved scenarios (p=3.31); a description correction only

## Goal

Make the pull request description for the harness keep-alive feature describe the ping's hold and drop conditions completely, so a reviewer does not read it as a prompt typed unconditionally at its interval or held only by an unsent draft. The code, tests, and spec already implement and pin those conditions; the remedy is a description correction applied after the fix commit is pushed to the same branch.

## Requirements

1. The summary presenting the ping as typed at its interval (`The description presents the ping as typed at its interval and only describes an unsent draft holding it, omitting the other hold and drop conditions.`) no longer states the send unconditionally: it names the holds for a gate, a parked or usage-limit screen, committed busy, a boundary writer or waiter, a pending question, and an unsent draft.
2. The same description states both one-minute drops and their outcome: an unsent due ping held past its one-minute window is dropped, and a sent ping that no busy stretch follows within a minute is dropped, each reporting `paused` and sending no late catch-up prompt.
3. A verification step in the description exercises those other holds and both drops, rather than only the unsent-draft case, following the existing Do/Expect shape of the step it extends.
4. Only the description paragraphs the resolved entry names are corrected, every other paragraph and the title stay exactly as written, and no change-set statistics or commit SHAs are added to the corrected paragraphs.

## Design decisions

- Correct the `### What` summary and verification step 3 only, because the entry names the interval claim in the summary and the unsent-draft-only hold in verification step 3 (`The description says while keep-alive is on Janissary types a minimal prompt at that interval, and its only hold example is the unsent draft in verification step 3.`).
- State the holds as `blocked()` computes them and the drops as `tick()` applies them, checked afresh each tick, including that a hold inside the one-minute window sends on a later tick once it clears and a hold past the window drops to `paused`.
- Apply the description edit after the plan-and-backlog commit is pushed, because the description is live on GitHub while the branch files are not until pushed, per `ai/tasks/feature/work-pull-request-issue.md` Step 8.

## Preserved behavior

1. A due ping is still held for typed draft text and sent on the tick after its Enter inside the window, and pauses after the window with the draft untouched. Pinned by `src/harness/keep-alive.test.ts` "holds a due prompt for typed draft text and sends on the tick after its Enter".
2. A due ping still sends nothing while committed busy, at a usage limit, or parked alone, then sends when each clears. Pinned by `src/harness/keep-alive.test.ts` "sends nothing while committed busy, at a usage limit, or parked alone, then sends when each clears".
3. A sent ping with no following busy stretch still drops, clears its pending classification, and a later real turn restarts a paused countdown. Pinned by `src/harness/keep-alive.test.ts` "drops a sent prompt with no busy stretch, clears its pending classification, and a late real turn restarts a paused countdown".
4. The boundary-writer hold and the afresh question check still hold a due ping and release it on the next tick. Pinned by `src/harness/keep-alive.test.ts` "is blocked by a writer holding the boundary, and separately by a writer waiting behind a holder" and "asks the question check afresh at each tick with no capture in between".

## Assumptions

1. Every hold is recomputed on each tick from the current facts: `src/harness/keep-alive.ts:128` `function blocked(): boolean {`.
2. The unsent-draft hold is only one disjunct of that check: `src/harness/keep-alive.ts:129` `return draft.hasDraft`.
3. The one-minute window is a named constant with strict comparisons: `src/harness/keep-alive.ts:41` `const DROP_AFTER_MS = 60_000;`.
4. A sent ping awaiting its busy stretch owns the tick until classified or dropped: `src/harness/keep-alive.ts:171` `if (awaitingSentAt !== undefined) {`.
5. The spec already states the complete hold and drop behavior, so no spec change is needed: `product/specs/harness.md:905` "A prompt that comes due is held rather than typed while the user has unsent text in the harness, at a".

## Existing functionality

1. `blocked()` in `src/harness/keep-alive.ts` already computes every hold from draft, gate, parked, usage-limit, committed-busy, boundary-writer, and pending-question state; the description correction reuses that list verbatim in prose.
2. `tick()` in `src/harness/keep-alive.ts` already applies the limit, the sent-ping drop, the unsent-ping drop, then a fresh send, in that order; the description correction names the two drop branches and the `paused` report each makes.
3. The existing verification step 3 in the pull request description already exercises the unsent-draft hold, drop, and paused reactivation; the correction extends that step's Expect text instead of adding a renumbered step.
4. The existing tests in `src/harness/keep-alive.test.ts` already pin each hold and drop named above; they are preserved behavior, not new coverage for a description-only change.

## Implementation steps

1. Write this plan, rate it, and move it from `product/plans/draft/` to `product/plans/ready/`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Compose the corrected pull request body in `./temp/pr-body.md` from the current body: qualify the `### What` interval sentence with the full hold list and both one-minute drops to `paused`, and extend verification step 3 so its Do/Expect covers the other holds, sending after a hold clears inside the window, dropping an unsent due ping after the window, and dropping a sent ping with no busy stretch within a minute. Do not apply the body until step 4. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Move this plan from `product/plans/ready/` to `product/plans/complete/` and remove the resolved entry whole from `product/backlog/pull-request.md`, leaving the other two entries byte-for-byte unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Commit with the Conventional Commits helper and push to `feat/harness-keep-alive`, then apply the body with `gh pr edit` using the recorded pull request URL and `./temp/pr-body.md`, leaving the title untouched. Build command: `$janissary/scripts/run.mjs check-diff` before committing.

## Tests

Documentation-only change: no production code, tests, specs, or help pages change, so no new automated tests are added. The preserved-behavior tests named above must keep passing, verified by `$janissary/scripts/run.mjs check-diff` on the changed plan and backlog files.

## Out of scope

- Any change to `src/harness/keep-alive.ts`, its tests, `product/specs/harness.md`, help pages, or the user and developer documentation trees.
- The other two entries in `product/backlog/pull-request.md`, including their separate description gaps.
- The pull request title and every description paragraph other than the summary interval claim and verification step 3.
- Merging, closing, or replacing the pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after the plan and backlog changes. Then read the pushed pull request body back with `gh pr view` and confirm the corrected summary and step 3 name the gate, parked, usage-limit, committed-busy, boundary-writer or waiter, pending-question, and unsent-draft holds, both one-minute drops reporting `paused`, and no late catch-up send; confirm every other paragraph and the title are unchanged from the pre-edit body, the first backlog entry is gone with the other two unchanged, and the pull request remains open at the pushed head.
