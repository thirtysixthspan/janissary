# Correct the keep-alive description to name gate and usage-limit waiting activation

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 5 requirements, 4 preserved scenarios (p=3.44); a description and spec correction only

## Goal

Make the pull request description for the harness keep-alive feature tell the truth about how the `waiting` state ends, so a reader does not expect the waiting tooltip until a turn ends while a first prompt that stops at a permission gate or a usage limit already turns the icon green. The gate and usage-limit activation is settled behavior, stated in the complete feature plan and pinned by tests; the remedy is to correct the description paragraphs that claim the counted real turn ending is the only activation, qualify the matching spec sentences that imply the same, and apply the description correction after the fix commit is pushed to the same branch.

## Requirements

1. The behavior example that launches with a limit no longer says the countdown starts only when the first real turn ends: it also names the gate or usage-limit capture after a counted submission while not busy as a path that starts the countdown from `waiting`, with the ping held while that screen remains and dropped to `paused` if it is still unsent more than a minute after it came due.
2. Verification step 1 no longer says `waiting` activates only on a counted real turn ending: it names both the counted real turn ending and the gate or usage-limit capture after a counted submission while not busy, following the existing Do/Expect shape of that step.
3. The keep-alive spec sections state the same two paths out of `waiting`, so the specs no longer imply that the first real turn ending is the only way the countdown starts or that the plain waiting look lasts until that turn ends.
4. Only the description paragraphs the resolved entry names are corrected, every other paragraph and the title stay exactly as written, and no change-set statistics or commit SHAs are added to the corrected paragraphs.
5. Removal of the gate or usage-limit activation is not part of this fix: the countdown still starts from `waiting` on those facts under the same counted-submission and not-busy conditions, and still does not start from a parked fact alone, from a gate first seen while busy, with no counted submission, or while `paused`.

## Design decisions

- Correct the description and the two spec sentences instead of changing `createKeepAlive`, because the complete feature plan already decided that reaching a permission prompt or a usage limit also starts the countdown (`product/plans/complete/harness-keep-alive.md:59` "Reaching a permission prompt or a usage limit also starts the countdown"), and the module comments and tests pin that path as intentional.
- State the activation as `onCapture` computes it: current state `waiting`, a gate or usage-limit fact, a counted submission behind it, and not committed busy; a parked fact sets the ready latch but does not activate, and a gate first seen while busy waits for the following real turn end instead.
- Name the held outcome alongside the activation, because the countdown starting at a gate or usage limit does not type over that screen: the ping is held there and drops to `paused` if still unsent more than a minute after its due time, so the icon does not stay green over an expired cache.
- Apply the description edit after the plan, spec, and backlog commit is pushed, because the description is live on GitHub while the branch files are not until pushed, per `ai/tasks/feature/work-pull-request-issue.md` Step 8.

## Preserved behavior

1. A gate or usage-limit fact after a counted submission while not busy still starts the countdown from `waiting`, holds the due ping at that screen, and sends on the tick after the facts clear inside the window. Pinned by `src/harness/keep-alive.test.ts` "starts the countdown from waiting on a gate or usage-limit fact after a counted submission while not busy".
2. A gate first seen while busy still does not start the countdown, and the following real turn end starts it instead. Pinned by `src/harness/keep-alive.test.ts` "does not start on a gate first seen while busy; the following real turn end starts it instead".
3. A parked fact alone still does not start the countdown and no longer needs a counted submission to be skipped. Pinned by `src/harness/keep-alive.test.ts` "does not start on a parked fact alone, and a parked fact sets the ready latch for a bare Enter", and a gate with no counted submission still does not start it, pinned by "does not start on a gate with no counted submission".
4. Gate and usage-limit facts while `paused` still restart nothing. Pinned by `src/harness/keep-alive.test.ts` "restarts nothing from gate or usage-limit facts while paused".

## Assumptions

1. `waiting` activates on a counted real turn ending in `endTurn`: `src/harness/keep-alive.ts:200` `if (currentState === 'waiting') {`.
2. The same file also activates from `waiting` in `onCapture`: `src/harness/keep-alive.ts:259` `if (currentState === 'waiting' && (facts.gate || facts.usageLimit)`.
3. That activation requires a counted submission and not busy: `src/harness/keep-alive.ts:260` `&& countedSubmission && !committedBusy) {`.
4. A parked fact alone does not activate there: `src/harness/keep-alive.ts:254` "and not busy also starts the countdown: the harness has stopped at that screen".
5. The spec keeps the state looks without naming both waiting exits today: `product/specs/harness.md:920` "A tab launched with keep-alive shows the `waiting` state from launch, then `active` while counting down".

## Existing functionality

1. `endTurn` in `src/harness/keep-alive.ts` already activates `waiting` on a real turn with a counted submission behind it; the description correction names that path and the `onCapture` path beside it instead of presenting the first as the only one.
2. `onCapture` in `src/harness/keep-alive.ts` already replaces the capture facts wholesale and starts the countdown from `waiting` on a gate or usage-limit fact under the counted and not-busy conditions; the description and spec corrections reuse those conditions verbatim in prose.
3. The existing tests in `src/harness/keep-alive.test.ts` already pin the gate and usage-limit activation, its busy and no-submission exclusions, the parked exclusion, and the paused exclusion; they are preserved behavior, not new coverage for a description-only change.
4. The existing verification step 1 in the pull request description already exercises waiting without typing a prompt; the correction extends that step's Expect text instead of adding a renumbered step.

## Implementation steps

1. Write this plan, rate it, and move it from `product/plans/draft/` to `product/plans/ready/`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Update the Keep-alive section of `product/specs/harness.md` to state that the countdown can also start from `waiting` when a permission prompt or usage limit appears after a counted submission while the harness is not working, with the ping held at that screen and dropped to `paused` past its one-minute window, and update the keep-alive flag sentences in `product/specs/tabs.md` so the plain look is while `waiting` without claiming the first real turn ending is its only exit. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Compose the corrected pull request body in `./temp/pr-body.md` from the current body: qualify the behavior-example sentence that says the countdown starts only when the first real turn ends, and the verification step 1 sentence that says `waiting` activates only on a counted real turn ending, so both name the gate or usage-limit activation after a counted submission while not busy and its held-or-dropped outcome. Do not apply the body until step 5. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Move this plan from `product/plans/ready/` to `product/plans/complete/` and remove the resolved entry whole from `product/backlog/pull-request.md`, leaving the other entry byte-for-byte unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Commit with the Conventional Commits helper and push to `feat/harness-keep-alive`, then apply the body with `gh pr edit` using the recorded pull request URL and `./temp/pr-body.md`, leaving the title untouched. Build command: `$janissary/scripts/run.mjs check-diff` before committing.

## Tests

Documentation-only change: no production code or tests change, so no new automated tests are added. The preserved-behavior tests named above must keep passing, verified by `$janissary/scripts/run.mjs check-diff` on the changed plan, spec, and backlog files.

## Out of scope

- Any change to `src/harness/keep-alive.ts`, its tests, help pages, or the user and developer documentation trees.
- The other entry in `product/backlog/pull-request.md`, including its separate description gaps.
- The pull request title and every description paragraph other than the behavior-example launch sentence and verification step 1.
- Merging, closing, or replacing the pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after the plan, spec, and backlog changes. Then read the pushed pull request body back with `gh pr view` and confirm the corrected behavior example and step 1 name the counted real turn ending and the gate or usage-limit activation after a counted submission while not busy, with the ping held at that screen and dropped to `paused` past its window; confirm every other paragraph and the title are unchanged from the pre-edit body, the first backlog entry is gone with the other entry unchanged, and the pull request remains open at the pushed head.
