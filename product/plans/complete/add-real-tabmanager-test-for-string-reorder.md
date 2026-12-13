# Add a real TabManager test for the string form of reorderTabTo

**Complexity: 1/10** — 0 added production lines, 0 production files, 3 requirements, 1 scenario (p=2.81)

## Goal

Cover the sibling form of `reorderTabTo` through a real tab manager so a dispatch mistake cannot hide behind test doubles at every layer. The string-argument branch in `TabManager.reorderTabTo` routes three identity strings to `reorderTabToSibling`, but no existing test exercises that branch on a real manager: the handler and adapter tests mock the layers around it, the operations tests call the operation on a fake port, the arrange tests reach it via `arrangeTab`, and the real-manager numeric calls cover only the two-number form. A later edit that swaps or drops an argument in that one-line dispatch would silently break sibling reordering while every existing test stayed green.

## Requirements

1. “add a real TabManager test for the string form of reorderTabTo” — a test in `src/tab/arrange.test.ts` builds a real `TabManager` over nested parent and child fixtures using the file's existing `setup` and `nested` helpers, and calls `manager.reorderTabTo` directly with the parent, source, and destination identities as three strings, with no mock or fake port between the call and the manager.
2. “Cover the sibling form of reorderTabTo through a real tab manager so a dispatch mistake cannot hide behind test doubles at every layer” — the three identities are computed with `tabIdentityOf` from `src/tab/runtime.ts`, the load-bearing argument order of the string dispatch (parent, source, destination) is what the test passes, and a swapped or dropped argument in the manager's string branch changes the resulting order or leaves it unchanged, either of which fails the test.
3. “asserts the resulting sibling order matches the forward-move expectation of the operations-level tests in src/tab/operations.test.ts” — the fixture mirrors the operations-level forward move: a parent with three children and an unrelated root, moving the first child to the third child's position, and the test asserts the full resulting label order, including that the parent and the unrelated root stay in place.

## Design decisions

- Place the test in `src/tab/arrange.test.ts` beside the existing real-manager nested-child move test, reusing its `setup` and `nested` helpers unchanged, because that file already builds a real `TabManager` over nested parent and child fixtures.
- Import `tabIdentityOf` from `./runtime.js`, not from `./view.js`: verifying the proposal against the code at the current head found the identity move has landed, so `tabIdentityOf` is defined in `src/tab/runtime.ts` and `src/tab/view.ts` only imports it.
- Mirror the operations-level forward-move fixture and expectation — parent, first, second, third, unrelated moving the first child into the third child's prior position to give parent, second, third, first, unrelated — so the real-manager result is directly comparable with the fake-port expectation it backs up.
- Change no production code: the dispatch under test already exists, and the numeric form's existing real-manager coverage must keep passing untouched.

## Preserved behavior

1. The numeric two-number form of `TabManager.reorderTabTo` keeps moving tabs between numeric positions on a real manager. Pinned by the real-manager numeric calls in `src/controller.test.ts` and `src/tab/hidden-lifecycle.integration.test.ts`, which must keep passing untouched.
2. A forward sibling move through `reorderTabToSibling` lands the source child in the destination sibling's prior position, retaining the active tab and leaving unrelated tabs in place. Pinned by `src/tab/operations.test.ts` → “moves a child forward into the destination sibling’s prior position”, which must keep passing; the new real-manager test asserts the same landing order through the manager's string dispatch.
3. Moving a named child among its direct siblings through `arrangeTab` on a real manager still works without moving its parent or unrelated roots. Pinned by `src/tab/arrange.test.ts` → “moves a named child among its direct siblings without moving its parent or unrelated roots”, which must keep passing.

## Assumptions

1. `src/tab/manager.ts:187` defines the `reorderTabTo` overloads, including `reorderTabTo(parentIdentity: string, sourceIdentity: string, destinationIdentity: string): void`, dispatching three strings to `tabOperations.reorderTabToSibling(this, first, second, third)` — the one-line dispatch under test.
2. `src/tab/runtime.ts:25` defines `export function tabIdentityOf(tab: Tab): string`, and `src/tab/view.ts:2` imports it from `./runtime.js` — the identity move has landed, so the test imports from runtime.
3. `src/tab/operations.ts:93` defines `export function reorderTabToSibling(`, resolving each identity with `tabIdentityOf` at `src/tab/operations.ts:96`.
4. `src/tab/operations.test.ts:648` is “moves a child forward into the destination sibling’s prior position” and `src/tab/operations.test.ts:652` expects `['parent', 'second', 'third', 'first', 'unrelated']` — the expectation the new test mirrors.
5. `src/tab/arrange.test.ts:21` defines the `nested` helper and `src/tab/arrange.test.ts:30` defines `setup`, which builds a real `TabManager`, assigns tabs, renumbers them, and sets the active tab — the fixture machinery the new test reuses.

## Existing functionality

1. `src/tab/arrange.test.ts:30` — `setup` already builds a real `TabManager` over caller-supplied tabs and tracks it for disposal in `afterEach`; the new test reuses it with `nested` fixtures exactly as the sibling-move test at `src/tab/arrange.test.ts:86` does.
2. `src/tab/operations.test.ts:648` — the operations-level forward-move test already pins the expected landing order on a fake port; the new test reuses that expectation through the real manager rather than deriving a new one.

## Implementation steps

Add one test to `src/tab/arrange.test.ts`: import `tabIdentityOf` from `./runtime.js` alongside the existing `tabRuntime` import, build a real manager with a parent, three children, and an unrelated root using the existing `nested` helper, call `manager.reorderTabTo` with `tabIdentityOf(parent)`, `tabIdentityOf(source)`, and `tabIdentityOf(destination)` as three strings moving the first child into the third child's position, and assert the full label order matches the operations-level forward-move expectation. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- One new test in `src/tab/arrange.test.ts` covering Requirement 1: the string form of `TabManager.reorderTabTo` on a real manager moves the first child into the third child's prior position among its siblings, leaving the parent and the unrelated root in place. This is the test that fails if the manager's string dispatch swaps or drops an argument, which no existing test would catch.
- Existing numeric-form real-manager coverage in `src/controller.test.ts` and `src/tab/hidden-lifecycle.integration.test.ts`, and the operations-level and arrange-level sibling tests named under Preserved behavior, keep passing untouched.

## Out of scope

- Any production code change, including the manager's dispatch itself: the proposal is test-only, and if the new test exposes a dispatch mistake, fixing it is a separate change named in a follow-up plan rather than a silent expansion of this one.
- Any spec or help change: this fix changes no behavior, so no spec text changes; nested-tab spec coverage belongs to the ready subplans for the nesting feature, not to this test.
- Refusal cases for the string form (unknown, cross-parent, self, or closing identities): those are already pinned at the operations level and are not what this entry asks for.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after adding the test, per Step 4 of the work task. Then confirm, by temporarily swapping the source and destination arguments in the new test's manager call and re-running the arrange tests, that the new test fails, and restore the correct order and re-run to green — the visible failure this guards against is a passing test whose swapped dispatch would move the wrong child.
