# Give each file-navigator handler test its own controller recorder

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 7 scenarios (p=3.32)

## Goal

Replace the single shared recorder mock in `src/message/file-navigator.test.ts` with a separate mock per controller method, so each file-navigator handler case proves the handler it names called the controller method it names. Swapping two handler bodies that share an argument shape — create-file with create-directory above all — must then fail the case that asserts the specific method.

## Requirements

1. `makeRecording` in `src/message/file-navigator.test.ts` gives each of `fileNavigatorSetDetail`, `fileNavigatorOpen`, `fileNavigatorCreateFile`, `fileNavigatorCreateDirectory`, `fileNavigatorSelectionAction`, `runFileNavigatorSelectionAction`, and `pasteFileNavigatorItems` its own distinct `vi.fn()` mock, and no shared `record` mock remains.
2. Every case that used the shared recorder asserts the call on its specific controller method mock — "routes fileNavigatorSetDetail and acknowledges", "routes runFileNavigatorSelectionAction and acknowledges", "replies with the opener resolution fileNavigatorOpen produced", "replies with the path fileNavigatorCreateFile produced", "replies with the path fileNavigatorCreateDirectory produced", "replies with the selection action, or with null when none applies" in both its offered and its none branch, and "carries the source host through only when the paste crossed machines" in both its local and its remote branch — keeping each case's existing argument and result assertions, with preset results set on that specific method's mock.
3. No production file is edited: `src/message/file-navigator.ts` handler routing is already correct and stays unchanged.

## Design decisions

- Give each method its own mock inside `makeRecording` and assert on `controller.<method>`, matching the distinct-mock pattern the neighboring `makeController` cases in the same file already use, rather than returning a parallel recorders object keyed by method name.
- Keep `makeRecording` as the helper for these cases and change only its internals and its callers' assertions, because the top-of-file stub `makeController` exists to give four particular methods return values and the two helpers serve different cases.

## Preserved behavior

1. The case "routes fileNavigatorSetDetail and acknowledges" in `src/message/file-navigator.test.ts` must keep passing, pinning that `fileNavigatorSetDetail` routes label and details to the controller and acknowledges with undefined. The regression that must never occur is losing that routing coverage while separating the recorders.
2. The case "routes runFileNavigatorSelectionAction and acknowledges" must keep passing, pinning that `runFileNavigatorSelectionAction` routes label, paths, and action to the controller and acknowledges with undefined.
3. The case "replies with the opener resolution fileNavigatorOpen produced" must keep passing, pinning that `fileNavigatorOpen` routes label, relPath, and command and replies with the resolution that method produced.
4. The cases "replies with the path fileNavigatorCreateFile produced" and "replies with the path fileNavigatorCreateDirectory produced" must keep passing, pinning that each create handler routes label and destination to its own controller method and replies with the path that method produced. The regression that must never occur is the create-file and create-directory bodies being swapped without a case failing.
5. The case "replies with the selection action, or with null when none applies" must keep passing in both branches, pinning that `fileNavigatorSelectionAction` routes label and paths, replies with the offered action, and replies null when none applies.
6. The case "carries the source host through only when the paste crossed machines" must keep passing in both branches, pinning that the local paste reaches `pasteFileNavigatorItems` with five arguments and the remote paste reaches the same method with the source host as the sixth.

## Assumptions

1. `src/message/file-navigator.test.ts:95` defines `function makeRecording()` whose `src/message/file-navigator.test.ts:96` line `const record = vi.fn();` is the one mock assigned to every method.
2. `src/message/file-navigator.ts:71` defines `fileNavigatorCreateFile: (controller, params) =>` and `src/message/file-navigator.ts:73` defines `fileNavigatorCreateDirectory: (controller, params) =>`, both delegating with `(params.label, params.destination)`, so only a per-method mock can tell them apart.
3. `src/message/file-navigator.test.ts:12` defines `makeController` with a distinct `vi.fn()` per method and cases such as `src/message/file-navigator.test.ts:33` asserting `expect(controller.reportFileNavigatorSelection).toHaveBeenCalledWith(4, navigators)`, the pattern this fix extends to the recording cases.

## Existing functionality

1. `src/message/file-navigator.test.ts:12` holds `makeController`, whose per-method `vi.fn()` mocks and per-method assertions are the pattern reused here.
2. `src/message/file-navigator.ts:16` holds `fileNavigatorHandlers`, whose entries at `src/message/file-navigator.ts:27`, `src/message/file-navigator.ts:67`, `src/message/file-navigator.ts:71`, `src/message/file-navigator.ts:75`, and `src/message/file-navigator.ts:78` are the one-line delegations the cases exercise unchanged.

## Implementation steps

1. In `src/message/file-navigator.test.ts`, replace the shared `record` inside `makeRecording` with a distinct `vi.fn()` for each of the seven controller methods and return only the controller, updating the comment above it to say each method carries its own recorder. Then update every case that used `record`: preset results on the specific method's mock using the file's existing cast pattern, and assert with `expect(controller.<method>).toHaveBeenCalledExactlyOnceWith(...)` on that specific method, preserving the selection-action none branch's null assertion (now also asserting its specific call) and the paste case's local five-argument length check on the specific `pasteFileNavigatorItems` mock. Build with `$janissary/scripts/run.mjs check-diff` after the step (`npm --silent run check:diff -- --quiet`).

## Tests

No new test cases: this is a test-only repair, and the seven existing cases named in Requirements are the scenarios that must keep passing, each now asserting its specific controller method instead of the shared recorder. The *Tests what its title claims* standard drives the change: a case titled for one method must fail if a different method is called. The selection-action case covers its offered and none sub-scenarios and the paste case covers its local and remote sub-scenarios, all under `$janissary/scripts/run.mjs check-diff`.

## Out of scope

- Any production code change: the handler map and controller routing are already correct and are not edited.
- Any spec change: no user-visible behavior changes, and the specs describe behavior rather than test doubles, so no spec file is updated.
- Any help or documentation change: no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) and confirm lint, typecheck, and the related tests pass. Then confirm the fault detection by hand: temporarily swapping the bodies of the `fileNavigatorCreateFile` and `fileNavigatorCreateDirectory` entries in `src/message/file-navigator.ts` makes their cases fail, and reverting the swap makes them pass again. A failure would show as the create cases still passing under the swap, or as a failing test in the diff check on the unswapped code.
