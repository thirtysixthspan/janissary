# Remove dead controller stubs from the dispatcher handler tests

**Complexity: 2/10** — 0 production lines added, 0 production files edited, 3 requirements, 26 scenarios (p=3.77)

## Goal

Remove the controller stubs that `makeController` in `src/message/handler.test.ts` still defines after the through-`handle` cases were deleted, so the fixture only stubs the methods the remaining cases in that file exercise and no longer suggests coverage the file does not provide.

## Requirements

1. `makeController` in `src/message/handler.test.ts` defines only the controller methods exercised by the remaining cases in that file: `remoteSession`, `runSuggestion`, `rateSuggestion`, `closeScheduleLaunch`, `resetMonitorContext`, `monitorContextSnapshot`, `fileNavigatorToggle`, `fileNavigatorCollapseAll`, `fileNavigatorPull`, `fileNavigatorCommit`, `fileNavigatorNothingToCommit`, `fileNavigatorReroot`, `moveFileNavigatorItem`, `deleteFileNavigatorItem`, `moveFileNavigatorItems`, `deleteFileNavigatorItems`, `pasteFileNavigatorItems`, `reportFileNavigatorSelection`, `undoFileNavigatorItem`, `redoFileNavigatorItem`, `fileNavigatorSearch`, and `revealFileNavigatorItem`.
2. Every removed stub, including the whole `managers` subtree, is referenced by no remaining case in `src/message/handler.test.ts`, directly or through a handler entry it calls.
3. No runtime behavior changes: no production file is edited and every remaining case in `src/message/handler.test.ts` is unchanged.

## Design decisions

- Trim `makeController` to the exercised methods rather than deleting the fixture, because every remaining case builds its controller through it and asserts that specific method was called.
- Keep each kept stub's existing definition, including the return values the cases override with `mockReturnValue`, `mockResolvedValue`, or `mockRejectedValue`, because changing them would be a second, unneeded change to cases that already pass.

## Preserved behavior

1. The cases "routes remoteSession detach to the controller" and "routes remoteSession attach to the controller" in `src/message/handler.test.ts` must keep passing, pinning that `sessionHandlers.remoteSession` forwards the action and label and returns the controller's boolean. The regression that must never occur is a trimmed fixture that drops or changes the `remoteSession` stub those cases mock and assert.
2. The cases "routes runSuggestion to the controller", "routes rateSuggestion to the controller", "routes closeScheduleLaunch to the controller with no arguments", "routes resetMonitorContext to the controller", and "routes monitorContextSnapshot to the controller" must keep passing, pinning the session-adjacent monitor and schedule routing. The regression that must never occur is losing those stubs while trimming the dead ones around them.
3. The file-navigator cases in `src/message/handler.test.ts`, including "routes moveFileNavigatorItems and returns its result" and "routes undoFileNavigatorItem and returns its result", must keep passing, pinning the file-navigator subset this file still covers directly. The regression that must never occur is removing a stub that one of those cases sets up or asserts, such as the `moveFileNavigatorItems` return value they replace.
4. The case "replies with an empty paths list for fileNavigatorSearch — never leaving the request pending — when the listing rejects" must keep passing, pinning that a rejected search resolves to empty paths rather than a pending request. The regression that must never occur is breaking the `fileNavigatorSearch` stub setup that case replaces with a rejection.

## Assumptions

1. `src/message/handler.test.ts:11` defines `const makeController = () =>` with the `managers` subtree at line 15 and stubs such as `view: vi.fn(() => [])` at line 13, none of which the cases below reference.
2. `src/message/handler.test.ts:97` defines the exercised `remoteSession` case as `it.each(['detach', 'attach'] as const)('routes remoteSession %s to the controller', (action) => {`, and the later cases reference only the methods listed in Requirement 1 through `controller.<method>`.
3. `src/message/sessions.ts:6` defines `remoteSession: (controller, params) =>` delegating only to `controller.remoteSession(params.action, params.label)`, and `src/message/monitor.ts:6` and `src/message/schedule.ts:6` likewise delegate each exercised entry only to its same-named controller method, so the exercised handlers need no other stub.
4. `src/message/file-navigator.ts:6` defines the helper `async function fileNavigatorSearch(` that only awaits `controller.fileNavigatorSearch(label)`, and each exercised file-navigator entry delegates only to its same-named controller method, so no case reaches a differently named stub indirectly.

## Existing functionality

1. `src/message/file-navigator.ts:16` exports `fileNavigatorHandlers`, whose exercised entries the remaining cases call directly; this change keeps those cases and their same-named stubs.
2. `src/message/file-navigator.test.ts:66` already holds the direct case "routes openFileNavigatorFor to the controller", and the domain test files hold the coverage for the other removed stubs' methods, so deleting the unused stubs from this file loses no distinct coverage.
3. `src/message/handler.test.ts:94` holds `describe('domain handler maps', () => {`, the remaining case group whose controllers come from `makeController`; trimming the fixture leaves that group intact.

## Implementation steps

1. Trim `makeController` in `src/message/handler.test.ts` to the 22 methods in Requirement 1, deleting the `managers` subtree and every other stub line, and leaving every case and every kept stub definition unchanged. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: this is a test-only fixture cleanup, and the existing cases named in Preserved behavior are the scenarios that must keep passing — the `remoteSession` attach/detach routing, the four monitor routes, `closeScheduleLaunch`, the file-navigator subset each asserting its controller call and result, and the `fileNavigatorSearch` success and rejection-empty-paths cases — all under `$janissary/scripts/run.mjs check-diff`.

## Out of scope

- The other entries in `product/backlog/pull-request.md`: this change works only the named dispatcher-fixture entry.
- Any production code change: the handler maps and controller routing are already correct and are not edited.
- Any spec change: no user-visible behavior changes, and the specs describe behavior rather than test placement, so no spec file is updated.
- Any help or documentation change: no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related tests pass. Then search `src/message/handler.test.ts` for the removed stub names and confirm none remains outside the case bodies, and confirm every `controller.<method>` the cases reference is still defined in `makeController`; before the fix dozens of defined stubs have no referencing case. A failure would show as a failing test in the diff check if a still-used stub was removed, or as a leftover removed name in the search if a dead stub was kept.
