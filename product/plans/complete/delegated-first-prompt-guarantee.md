# Align the delegated-child spec's first-prompt guarantee with the code

**Complexity: 1/10** — spec-only correction with no production code, 3 requirements (p=2.56)

## Goal

The Delegated child launch spec says the app waits for an OpenCode child's private session "before any first prompt", but the code starts session selection at the started edge with `void this.selectSession(label)` and never gates prompt delivery on it. Correct the spec so it states the ordering the code actually establishes and the gate first-prompt delivery must honor, without adding a delivery path that does not exist yet.

## Requirements

1. The spec states that the started edge begins the OpenCode session search before any launch prompt is scheduled.
2. The spec states that selecting the session never blocks the rest of the app.
3. The spec states that a first prompt is delivered only after the selection succeeds, and is dropped when the selection is refused or the run settles first.
4. No application code changes: delegated first-prompt delivery is not implemented on this branch, so there is no delivery path to gate and no behavior test to write.

## Design decisions

- **Spec-only correction.** `LocalLaunchOptions` carries no prompt and `delegatedLaunch` never sets `HarnessLaunch.prompt`, so a delegated launch schedules no first prompt today. Adding a selection promise to run-owned state now would be unread plumbing with no consumer; the delivery subplan (`harness-delegation-15-delivery.md`) owns wiring the queue and can await the selection outcome when it lands.
- **Keep the enforceable guarantees.** The replacement sentence keeps the started-edge ordering (the started report is emitted during `spawnTab`, before `open` schedules a prompt), the non-blocking selection, the bounded wait, the newest-top-level-session bound, and the failure settlement.

## Preserved behavior

1. An ordinary `harness … with <prompt>` launch still schedules exactly one one-shot prompt entry; the spec edit changes no code. `src/harness/manager.test.ts` pins this with `sets one one-shot schedule entry carrying the prompt on the new tab`.

## Assumptions

1. `src/harness/delegation/local-launch.ts:141` starts selection with `void this.selectSession(label);` at the started edge, so selection is detached rather than awaited.
2. `src/harness/manager.ts:194` schedules a launch prompt with `if (prompt) this.managers.schedule.set(label, [oneShotRunEntry('run-1', prompt)]);`, after `spawnTab` has reported the started edge.
3. `src/harness/delegation/local-launch.ts:35` builds the delegated launch without a prompt, so no delegated first prompt exists on this branch.

## Existing functionality

1. `src/harness/delegation/opencode-session.ts:31` defines `selectOpenCodeSession`, the single model/variant decision whose outcome a delivery gate would await.
2. `src/harness/delegation/run-settlement.ts` owns terminal settlement, so a delivery gate can treat a settled record as a dropped prompt.

## Implementation steps

1. In `product/specs/harness.md` § Delegated child launch, replace the sentence "For an OpenCode child, the app waits for the child's own private session to appear before any first prompt." with a sentence that states the started edge begins the session search before any launch prompt is scheduled, and that a first prompt is delivered only after the selection succeeds, waiting while it is pending and being dropped when the selection is refused or the run settles first.
2. Leave the remainder of the paragraph unchanged: the bounded wait, cancellation, newest top-level session bound, non-blocking selection, measured effort read-back, failure settlement, and private-server ownership.
3. Run `$janissary/scripts/run.mjs check-diff` and confirm the markdown change introduces no lint, typecheck, or test failure.

## Tests

Documentation-only plan with no code changes. No automated tests are added; the changed spec is verified by reading `product/specs/harness.md` § Delegated child launch against `src/harness/delegation/local-launch.ts` and `src/harness/manager.ts`, and `$janissary/scripts/run.mjs check-diff` confirms the tree stays green.

## Out of scope

- Building delegated first-prompt delivery, the per-terminal queue, or the selection-await gate in code (subplan `harness-delegation-15-delivery.md`).
- Changing `LocalLaunch` behavior or `RunRecord` shape.
- Editing user or developer documentation outside `product/specs/`.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read `product/specs/harness.md` § Delegated child launch and confirm it no longer claims the app waits before any first prompt, states the started-edge ordering and non-blocking selection, and states the delivery gate with its refusal and settlement drops. Cross-check each claim against `src/harness/delegation/local-launch.ts` (`started`, `selectSession`) and `src/harness/manager.ts` (prompt scheduling).
