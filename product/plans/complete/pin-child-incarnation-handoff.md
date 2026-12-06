# Pin the child-incarnation handoff and the ownership refusal branches

**Complexity: 3/10** — ~8 added production lines, 3 production files, 7 requirements (p=4.73).

## Goal

The ownership change made the child tab's incarnation the only identity that can report progress or complete a delegated run, and made the caller incarnation the only identity that can act as caller. Its tests attach those identities by hand (`attachRunChild(..., { incarnation: 'child-one' })`), so the production handoff that records the child's real incarnation at the started edge and retires it on close, and every refusal that follows from settlement, retirement, or label reuse, is unpinned. A regression that recorded another tab's incarnation, dropped the retirement, or widened a refusal would pass the whole suite. This change shares the one lazy incarnation mint between MCP ingress and the delegated launch, then pins the handoff and the refusal matrix with tests.

## Requirements

1. `src/tab/runtime.ts` exports one `tabIncarnation(tab)` helper that performs the lazy `incarnation ??= randomUUID()` assignment and returns the incarnation.
2. `incarnationOf` in `src/mcp/manager.ts` and `childIncarnation` in `src/harness/delegation/local-launch.ts` both use that helper, so ingress and launch cannot mint different values for one tab.
3. After the delegated child starts, the run record's `childIncarnation` equals the child tab's runtime incarnation.
4. Closing the child tab removes `childIncarnation` from the run record and leaves the record readable with its terminal status.
5. A caller incarnation gets `run_not_found` from `progress`.
6. The recorded child incarnation gets `invalid_state` from `progress` and from `complete` once the run is terminal.
7. A tab that reuses the child's label with a fresh incarnation gets `run_not_found` from `complete` and cannot settle the run.

## Design decisions

- Put the helper in `src/tab/runtime.ts` beside `tabRuntime`, because that module already owns lazy tab runtime creation and the incarnation lives on `TabRuntime`.
- Leave the other lazy minting sites (`src/plugins/activity.ts`, `src/agent/manager.ts`, `src/command-queue/receipts.ts`) untouched: the work item names only ingress and launch, and widening the refactor would expand scope beyond the ownership change under test.
- Pin the handoff in the delegated-launch suite of `src/harness/manager.test.ts`, which drives a real `RunService` and `LocalLaunch` over the fake managers, rather than adding a unit test for the private `childIncarnation` method.
- Reach the terminal refusal through a successful child completion, not a cancellation: cancelling stops the child through the tab-close path, which retires `childIncarnation` and would turn the later refusal into `run_not_found` instead of `invalid_state`.
- Cover label reuse with the same `child` label and a different incarnation, so the test fails if ownership ever falls back to the label.

## Preserved behavior

1. The child incarnation can report progress and complete its own run while it is the recorded child: `src/mcp/handler.test.ts` "lets the child report progress and complete its own run" must keep passing. The regression it guards is losing the happy ownership path while adding refusals.
2. The child cannot act as caller and the caller cannot complete: `src/mcp/handler.test.ts` "refuses the child as caller and the caller as child" must keep passing. The regression it guards is collapsing the two owners into one.
3. A child-tab close settles the run cancelled and drops the child label and process id: `src/harness/manager.test.ts` "settles cancelled with Child tab closed. when the child tab closes after startup" must keep passing. The regression it guards is a retirement change that keeps the child identity readable after close.

## Assumptions

1. `src/tab/runtime.ts:3` `export function tabRuntime(tab: Tab): TabRuntime` already creates the runtime lazily, so the helper only adds the incarnation assignment.
2. `src/mcp/manager.ts:86-91` `incarnationOf` is the only place MCP ingress mints an incarnation.
3. `src/harness/delegation/local-launch.ts:148-151` `childIncarnation` is the only place the delegated launch mints an incarnation.
4. `src/harness/delegation/run-registry.ts:57-64` `closeChildTab` deletes `childLabel`, `childProcessId`, and `childIncarnation`, and never removes the record.
5. `src/harness/delegation/run-settlement.ts:68-73` `setRunProgress` returns false once `record.terminalStatus` is set, and `settleRun` at `:36-38` returns false for an already terminal record.
6. `src/harness/delegation/run-service.ts:66-69` `ownsRun` compares incarnations and never labels, and `:182-191` `mutate` maps an unowned record to `run_not_found` and a failed apply to `invalid_state`.

## Existing functionality

1. `src/tab/runtime.ts:3-6` `tabRuntime` is the shared lazy runtime accessor; the new helper extends it.
2. `src/harness/delegation/run-service.ts:53-61` `OWNER_BY_ACTION` already assigns `progress` and `complete` to the child, so the new tests exercise the existing ownership table rather than new behavior.
3. `src/harness/manager.test.ts:1213-1252` `delegatedLaunch` already wires a real `RunService` and `LocalLaunch` over the fake managers with a pending workspace, so the handoff test reuses it.

## Implementation steps

1. Add `tabIncarnation` to `src/tab/runtime.ts`, importing `randomUUID` from `node:crypto`.
2. Replace the inline lazy assignment in `incarnationOf` (`src/mcp/manager.ts`) and `childIncarnation` (`src/harness/delegation/local-launch.ts`) with `tabIncarnation`, and drop the `randomUUID` imports that become unused. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the handoff test to the `HarnessManager delegated launch` suite in `src/harness/manager.test.ts`, importing `tabRuntime`: start the child, assert the record's `childIncarnation` equals `tabRuntime(childTab).incarnation`, close the child tab, and assert the field is gone while the run is cancelled. Run `$janissary/scripts/run.mjs check-diff`.
4. Add the refusal tests to the `harness tool` suite in `src/mcp/handler.test.ts`: caller `progress` gets `run_not_found`; the recorded child gets `invalid_state` from `progress` and `complete` after a successful completion; a reused child label with a fresh incarnation gets `run_not_found` from `complete` and leaves the run provisioning. Run `$janissary/scripts/run.mjs check-diff`.
5. Update the `Delegated run ownership` section of `product/specs/harness.md` with the handoff, retirement, and refusal behavior the tests now pin.

## Tests

- `src/harness/manager.test.ts`, in `HarnessManager delegated launch`:
  - records the child tab's incarnation on the run at start and retires it when the child tab closes (Requirements 3 and 4), using the real `LocalLaunch` handoff.
- `src/mcp/handler.test.ts`, in `harness tool`:
  - refuses the caller's `progress` with `run_not_found` (Requirement 5).
  - refuses the recorded child's `progress` and `complete` with `invalid_state` once the run is terminal (Requirement 6).
  - refuses `complete` from a fresh incarnation reusing the child's label with `run_not_found` and leaves the run provisioning (Requirement 7).

## Out of scope

- Changing the ownership rules, the refusal codes, or the run record shape.
- Sharing the lazy mint with the other sites that still do it inline (`src/plugins/activity.ts`, `src/agent/manager.ts`, `src/command-queue/receipts.ts`).
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`, which `update-documentation.md` owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (or `npm --silent run check:diff -- --quiet`) after each step and confirm it reports no lint, typecheck, or test failure. Then read the three new tests and confirm each would fail against the old behavior: the handoff test against a record that never stored the tab's minted incarnation or kept it after close, and the refusal tests against an ownership check that fell back to the label or returned `run_not_found` where `invalid_state` belongs. Confirm `src/mcp/handler.test.ts` "lets the child report progress and complete its own run" and "refuses the child as caller and the caller as child" still pass unchanged.
