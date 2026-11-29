# Share harness screen predicates and capture decisions
**Complexity: 6/10** — About 95 added lines across five existing production files and eight scenarios (p=5.87).

## Goal

Keep permission approval and busy status in agreement when Claude changes its input prompt or permission menu. Reuse the gate decision from each capture across the consumers that inspect it.

## Requirements

1. Give “claude's prompt and permission-gate screen predicates one owner.”
2. “Fold each harness's repeat-key predicate into its `GateEntry` in `GATE_TABLE`.”
3. Classify “one capture” only once for permission gates in both local and remote wiring.
4. Keep the busy handler and the recorded need for user input on the same gate and stuck decision.

## Design decisions

- Keep Claude's live caret and gate structure in one pure module beside the corresponding Codex and OpenCode detectors. The busy fallback and recap detection use the same caret function (Assumption 1).
- The approver reports whether its frame contained a gate after it applies the approval or stand-down decision. A consumer without an approver can still detect a gate, as can busy tracking when it receives a settled capture (Assumption 2).
- The busy tracker accepts named observation flags from its caller. A precomputed `false` is authoritative because it is the result of classifying that capture.

## Preserved behavior

1. A highlighted permission menu option never counts as an input prompt. The test “does not read the gate's highlighted \`❯ 1. Yes\` option as a prompt box” in `src/harness/busy-status.test.ts` pins this.
2. Claude's live input caret clears a stale menu. The higher menu must never prompt approval after that caret appears. The test `does not match a gate-shaped block that has scrolled above claude’s live input caret` pins this.
3. Cosmetic redraws retain the gate's repeat count. They must never restore the approval budget. The test `stands down on the same gate even when cosmetic chrome redraws around it` pins this.
4. The handler observes the approver's stand-down on the same frame. A gate still being auto-approved must never be marked as needing input. The test `records the gate once the approver stands down on it` pins this alongside the clearing case.
5. The resumer runs before busy tracking so a parked frame never gains an unread badge. The test `feeds an ordinary capture to the approver, then the resumer, then the busy handler` pins ordering.
6. Only busy tracking receives a settled capture. The test `feeds a settled re-read to the busy handler only` pins that the approver and resumer must never receive it.

## Assumptions

1. `src/harness/busy-classify.ts:27` and `src/harness/auto-approve.ts:31` share the same `isInputCaretLine` rule.
2. `src/harness/capture/wire.ts:38` and `src/remote/serve-processes-detect.ts:63` branch on `capture.settled` before invoking the approver.

## Existing functionality

1. `src/harness/auto-approve.ts:60` uses `GATE_TABLE` to select the detector and keystroke.
2. `src/harness/auto-approve.ts:185` injects approval through `onCapture` and records repeated-gate state.
3. `src/harness/busy-status.ts:51` uses `observe` to prioritize a parked or gated frame over ordinary busy classification.
4. `src/harness/busy-status.ts:120` computes the gate for the launcher's needs-input status.

## Implementation steps

1. Move the Claude gate detector and its caret rule to `src/harness/claude-permission-gate.ts`. In `src/harness/auto-approve.ts`, move the repeat-key line predicate into each gate entry. Make `HarnessAutoApprover.onCapture` report the gate decision while retaining its existing keystrokes and notifications. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/busy-status.ts`, pass the handler's gate and stuck decisions into `BusyTracker.observe` by name. Forward the approver's gate result from `src/harness/capture/wire.ts` and `src/remote/serve-processes-detect.ts`. Preserve the tracker fallback when no result was computed and keep existing tests' fixtures and expected behavior. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the capture-wiring regression cases and clarify the permission-prompt status rule in `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing busy dot, unread badge, and gate notification describe the same rendered permission prompt.

## Tests

1. In `src/harness/capture/wire.test.ts`, verify that both results from the approver reach busy tracking for the same fresh capture (requirements 3–4).
2. Keep `src/harness/busy-status.test.ts`, `src/harness/auto-approve.test.ts`, and `src/harness/auto-approve-repeat.test.ts` green through the extraction (requirements 1–2 and all preserved screen behavior).

## Out of scope

New approval patterns, a merged harness registry, and remote protocol changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a disposable workspace, open Claude with `harness claude --workspace --no-auto-approve`. Ask it to run `pwd` in a session configured to ask before shell commands. At its permission menu, the busy dot should stop and the menu should remain for you to answer. After answering and returning to the prompt, the gate should clear. A dot that continues spinning while the gate is open or a menu that submits by itself indicates a regression. The fixture tests also cover the approved and repeated-gate paths without changing files or running a harness.
