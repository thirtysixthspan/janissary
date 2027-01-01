# Remove duplicate file-navigator handler cases from the dispatcher tests

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 3 scenarios (p=3.07)

## Goal

Remove the three direct-handler routing cases duplicated in `src/message/handler.test.ts`, keeping the identical cases in `src/message/file-navigator.test.ts`, so each of the three moved methods is covered once at the handler level and the dispatcher tests keep only cases that exercise `handle` settling.

## Requirements

1. `src/message/handler.test.ts` no longer contains the direct-handler cases "routes openFileNavigatorFor to the controller", "routes revealInFileNavigator to the controller", or "routes fileNavigatorRevealApplied to the controller".
2. `src/message/file-navigator.test.ts` retains those three cases unchanged, each calling the file-navigator handler directly with its existing params and asserting the same controller call and an undefined result.
3. No runtime behavior changes: no production file is edited and the remaining through-`handle` cases in `src/message/handler.test.ts` are unchanged.

## Design decisions

- Delete the three copies from `src/message/handler.test.ts` rather than the copies in `src/message/file-navigator.test.ts`, because the handler test file's distinct job is the `handle` settling path (acknowledgement, synchronous error, pending and rejected deferred replies) while the domain test file owns the handler map's direct routing.
- Leave the remaining cases and controller stubs in `src/message/handler.test.ts` untouched, because other cases still use the shared stub and the smallest change only removes the duplicated cases.

## Preserved behavior

1. The case "routes openFileNavigatorFor to the controller" in `src/message/file-navigator.test.ts` must keep passing, pinning that `openFileNavigatorFor` routes its label to the controller. The regression that must never occur is losing the only direct coverage of that routing when the duplicate is removed.
2. The case "routes revealInFileNavigator to the controller" in `src/message/file-navigator.test.ts` must keep passing, pinning that `revealInFileNavigator` routes its label and request order to the controller. The regression that must never occur is losing the only direct coverage of that routing when the duplicate is removed.
3. The case "routes fileNavigatorRevealApplied to the controller" in `src/message/file-navigator.test.ts` must keep passing, pinning that `fileNavigatorRevealApplied` routes its label and revision to the controller. The regression that must never occur is losing the only direct coverage of that routing when the duplicate is removed.
4. The through-`handle` cases in `src/message/handler.test.ts`, including "does not reply to deleteFileNavigatorItem while its promise is pending and acknowledges once it settles" and "returns deleteFileNavigatorItem promise rejections as RPC errors", must keep passing, pinning the settling path the removed copies no longer exercised. The regression that must never occur is the dispatcher reply settling breaking while only the duplicate cases are deleted.

## Assumptions

1. `src/message/handler.test.ts:360` defines `routes openFileNavigatorFor to the controller` calling `fileNavigatorHandlers.openFileNavigatorFor(controller, { label: 'janus' }, send)`, identical to the retained copy.
2. `src/message/file-navigator.test.ts:66` defines the same `routes openFileNavigatorFor to the controller` case with the same params and assertions, so deleting the handler copy loses no distinct coverage.
3. `src/message/file-navigator.ts:84` defines `openFileNavigatorFor: (controller, params) =>` delegating to `controller.openFileNavigatorFor(params.label)`, and the following two entries define `revealInFileNavigator` and `fileNavigatorRevealApplied` the same way, so the retained cases still exercise the moved methods.

## Existing functionality

1. `src/message/file-navigator.test.ts:66` already holds the three direct-handler cases with the same titles, params, controller assertions, and undefined results; this change keeps that file as the single home for them.
2. `src/message/handler.test.ts:263` holds the through-`handle` pending-promise case for `deleteFileNavigatorItem`, and `src/message/handler.test.ts:278` holds its rejection case; these already cover the settling path in the dispatcher test file.
3. `src/message/file-navigator.ts:84` holds the three handler entries that moved from the deleted tab dispatcher; the retained cases call those entries directly.

## Implementation steps

1. Delete the three duplicated cases ("routes openFileNavigatorFor to the controller", "routes revealInFileNavigator to the controller", and "routes fileNavigatorRevealApplied to the controller") from `src/message/handler.test.ts`, leaving every other case and stub unchanged. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: this is a test-only deduplication, and the retained cases in `src/message/file-navigator.test.ts` named in Preserved behavior are the scenarios that must keep passing. Each retained case covers one moved method (`openFileNavigatorFor` with `{ label: 'janus' }`, `revealInFileNavigator` with `{ label: 'editor', requestOrder: 9 }`, and `fileNavigatorRevealApplied` with `{ label: 'files', revision: 4 }`), asserting the controller call and an undefined result. The remaining through-`handle` cases in `src/message/handler.test.ts` continue to cover acknowledgement, error, pending, and rejection settling under `$janissary/scripts/run.mjs check-diff`.

## Out of scope

- The other entry in `product/backlog/pull-request.md` about shared-recorder handler tests.
- Any production code change: the handler map and controller routing are already correct and are not edited.
- Any spec change: no user-visible behavior changes, and the specs describe behavior rather than test placement, so no spec file is updated.
- Any help or documentation change: no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related tests pass. Then search the three case titles and confirm each appears once, in `src/message/file-navigator.test.ts`, and no longer in `src/message/handler.test.ts`; before the fix each title appears in both files. A failure would show as a missing retained case in the search or as a failing test in the diff check if a wrong copy was removed.
