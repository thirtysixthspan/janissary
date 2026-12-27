# Give reordering a nested tab its own tab-manager method

**Complexity: 2/10** — ~3 added lines, 2 production files, 5 requirements (p=4.23)

## Goal

Replace the overloaded `reorderTabTo` method on `TabManager`, which accepts either two numbers or three identity strings and dispatches on argument types in one line of more than 500 characters, with two separately named methods matching the operations and adapter layers around it. The change is a mechanical internal refactor: the wire `reorderTabTo` request keeps both of its forms, and no user-visible behavior changes.

## Requirements

1. `TabManager.reorderTabTo(from: number, to: number)` delegates to `tabOperations.reorderTabTo` and is the only numeric-form signature; the string overload and its argument-type dispatch are removed.
2. `TabManager.reorderTabToSibling(parentIdentity, sourceIdentity, destinationIdentity)` delegates to `tabOperations.reorderTabToSibling`, so a wrong mix of arguments fails the type check instead of silently doing nothing.
3. The controller adapter's existing `reorderTabToSibling` forwards its three identities to the manager's new `reorderTabToSibling` method rather than to the numeric sibling name.
4. The `reorderTabTo` request in `src/protocol/core-rpc.ts` keeps its numeric and sibling forms unchanged, so the client does not change.
5. `src/tab/manager.ts` stays within the 200-line code limit after the split; if the extra method line takes it over, a cohesive group of its forwarding methods is extracted into a new module rather than compacting code.

## Design decisions

- Mirror the names that already exist below and above the manager: `tabOperations` already defines both `reorderTabTo` and `reorderTabToSibling`, and `TabControllerAdapter` already exposes both names, so only the manager merges them today.
- Keep each new manager method a one-line forwarder in the surrounding style (`reorderTab`, `moveTab`, `setDock` beside it), rather than moving the overload body elsewhere.
- Leave the protocol, client-params validation, and message dispatch untouched: they already route the two wire forms to the two adapter names, and the sibling form's malformed-request refusal happens at that boundary.

## Preserved behavior

1. A numeric reorder still moves the named tab to the absolute position and follows it, pinned by `reorders a non-active tab to an absolute position and follows it` in `src/controller.test.ts`; a regression would break main-strip drag reordering.
2. A sibling reorder still moves a child forward into the destination sibling's prior position, pinned by `moves a child forward into the destination sibling’s prior position` in `src/tab/operations.test.ts` and by the string-form case in `src/tab/arrange.test.ts` (updated to the new manager name); a regression would break nested-tab sibling reordering.
3. The wire sibling form still routes to `reorderTabToSibling` and acknowledges with `"ok"`, pinned by `routes the sibling form of reorderTabTo and acknowledges` in `src/message/handler.test.ts`; a regression would break the client drag path for nested tabs.

## Assumptions

1. Both operations already exist with the intended signatures: `src/tab/operations.ts:89` defines `reorderTabTo(port: TabOperationsPort, from: number, to: number)` and `src/tab/operations.ts:93` defines `reorderTabToSibling`.
2. The adapter already separates the names: `src/controller/tab-adapter.ts:13` declares `reorderTabTo(from: number, to: number)` and line 14 declares `reorderTabToSibling(parentIdentity: string, sourceIdentity: string, destinationIdentity: string)`.
3. `src/tab/manager.ts` is at about 198 code lines (excluding blanks and comments), so replacing one overload line with two forwarder lines stays under the 200-line limit with no extraction.

## Existing functionality

1. `tabOperations.reorderTabTo` and `tabOperations.reorderTabToSibling` in `src/tab/operations.ts` implement both behaviors and are reused as-is; `src/tab/operations.test.ts` covers both.
2. The adapter forwarding shape in `src/controller/tab-adapter.ts:36` (`reorderTabTo: (from, to) => managers.tab.reorderTabTo(from, to)`) is the pattern the sibling forwarder follows.
3. The wire dispatch in `src/message/tabs.ts:44` already calls `controller.reorderTabToSibling` for the sibling form, so no routing change is needed there.

## Implementation steps

1. In `src/tab/manager.ts`, replace the overloaded `reorderTabTo` line with two one-line forwarders: `reorderTabTo(from, to)` calling `tabOperations.reorderTabTo(this, from, to)` and `reorderTabToSibling(parentIdentity, sourceIdentity, destinationIdentity)` calling `tabOperations.reorderTabToSibling(this, parentIdentity, sourceIdentity, destinationIdentity)`. Run `$janissary/scripts/run.mjs check-diff` — it must report the expected type errors at the remaining string-form call sites and nothing else; if it instead reports the file over the 200-line limit, extract a cohesive forwarding-method group into a new module and import it back before continuing.
2. In `src/controller/tab-adapter.ts`, point `reorderTabToSibling` at `managers.tab.reorderTabToSibling`. Run `$janissary/scripts/run.mjs check-diff`.
3. Update the string-form case in `src/tab/arrange.test.ts` to call `manager.reorderTabToSibling(...)` (renaming its describe block and test title to name the sibling method), and update the stub and assertion in `src/controller/tab-adapter.test.ts` to record `reorderTabToSibling` on the manager stand-in and expect that call. Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean.

## Tests

- `src/tab/arrange.test.ts`: the existing sibling-move case calls the new manager method name and still asserts the child lands in the destination's prior position with unrelated tabs unmoved (requirement 2, preserved behavior 2).
- `src/controller/tab-adapter.test.ts`: `reorderTabToSibling forwards the three identities to the tab manager` now asserts the manager's `reorderTabToSibling` stub received the three identities exactly once and the numeric stub was not called with strings (requirement 3).
- Existing suites that must pass unedited: `src/tab/operations.test.ts` (both behaviors), `src/controller.test.ts` numeric reorders, and `src/message/handler.test.ts` wire routing for both forms (requirement 4, preserved behaviors 1–3). No new test files are needed; the updated cases fail against the old code because the new method name does not exist there.

## Out of scope

- Any change to the wire protocol, client code, client-params validation, or message dispatch.
- Reworking other overloaded or one-line-packed methods in `src/tab/manager.ts`.
- Extracting a forwarding-method module unless the line-limit check in step 1 actually fails.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related tests pass. Manual check: none needed beyond the suites — this is an internal refactor with no user-visible surface; the preserved-behavior tests above are the concrete evidence that both reorder forms still move the same tabs.
