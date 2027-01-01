# Use the shared deferred() helper everywhere a promise's settlers are captured by hand

**Complexity: 2/10** — ~12 added production lines in the one production file (the remaining churn is test files, excluded from the count), 1 production file, 5 requirements, 0 new test scenarios (p=3.69)

### Goal

`src/deferred.ts` exists precisely because the web project's ES2023 library excludes `Promise.withResolvers` while server and web share the module; its comment says the promise is built by hand once, there. Yet 29 sites outside it still hand-roll `new Promise` with settler capture, each with its own `eslint-disable` for `unicorn/prefer-promise-with-resolvers` and slightly different plumbing, and new tests copy the nearest file rather than the helper, so the count grows with the test suite. Replace every copy with `deferred<T>()` so the definite-assignment trick lives in exactly one reviewed place.

### Requirements

1. In `src/harness/delegation/caller-question.ts`, `waitForCallerAnswer`'s settle-outer-variable becomes a `deferred<CallerQuestionOutcome>()` whose `resolve` the clarification callbacks call; the explanatory comment and disable line above the hand-rolled promise go with it. This swap is semantically identical: the `Promise` executor runs synchronously, so the settlers are assigned before any callback can fire, exactly as inside `deferred()`.
2. Every web test site that defines a local `deferred` helper (generic or not) deletes it and imports the shared helper from `@shared/deferred`, as `web/src/editor/save-coordinator.ts` already does: `web/src/editor/draft-sync.test.ts`, `web/src/editor/save-coordinator.test.ts`, `web/src/editor/useEditorFile.test.ts`, `web/src/plugins/sql/SqlConsole.test.tsx`, `web/src/plugins/sql/SqlTab.test.tsx`, `web/src/plugins/sql/DataGrid.test.tsx`, `web/src/plugins/commands/CommandsTab.test.tsx`, `web/src/plugins/asciicast/useAsciicastSource.test.ts`, `web/src/plugins/roles/RolesTab.test.tsx`, `web/src/plugins/roles/useRoleCreation.test.tsx`, `web/src/plugins/pdf/PdfTab.test.tsx`, `web/src/plugins/pdf/usePdfFind.test.ts`, `web/src/plugins/markdown/useMarkdownContent.test.ts`, `web/src/context-menu/DefaultContextMenu.test.tsx` (its `deferredContribution` wrapper becomes a direct `deferred<RequestResult<DefaultMenuEntry[]>>()`), and `web/src/unsaved-work/CloseSaveGuard.quit-walk.test.tsx`. Call sites of the non-generic locals gain the explicit type argument the shared helper needs (`deferred<boolean>()` in draft-sync, `deferred<void>()` in save-coordinator and quit-walk); generic locals' call sites already pass `<T>` and are unchanged.
3. Every web inline settler capture becomes a `deferred<T>()` with its disable line deleted: `web/src/App.test.tsx` (the in-flight image save), `web/src/unsaved-work/CloseSaveGuard.test.tsx` (`pendingSave`'s hand-built `{ promise, resolve, reject }`), `web/src/file-navigator/FileNavigatorTab.test.tsx` (the rename reply), `web/src/overlay-plugins/host.test.ts` (the activation gate), `web/src/plugins/PluginTabLayer.test.tsx` (both module-load gates), `web/src/plugins/pdf/PdfTab.test.tsx` (the late-rejection pending render), `web/src/plugins/pdf/usePdfDocument.test.ts` (the pending load), `web/src/plugins/pdf/pdf-document.test.ts` (the pending load task), and `web/src/editor/useEditorFile.test.ts` (`setupPending`'s inline capture beside its deleted local helper).
4. Every server test site does the same with a relative import of `src/deferred.ts`: the local helpers in `src/models/manager.test.ts` and `src/plugins/models/activate.test.ts` are deleted for the shared helper, and the two inline captures in `src/file/navigator/manager/files.test.ts` become `deferred<Uint8Array>()` / `deferred<Created>()`, with the first site's wait-for-the-settler-to-be-captured reworked to wait for the filesystem mock to have been called before resolving.
5. After the change, the only `unicorn/prefer-promise-with-resolvers` disable in the tree is the one inside `src/deferred.ts` itself, which is unchanged. No site needs a settler before construction (every capture happens in the synchronous executor or not at all in the deferred form), so no copy is kept with a justification; a failed conversion would show immediately as a typecheck or test failure at that site. The touched test files are the verification, plus the harness delegation suites for `caller-question.ts`.

### Design decisions

- Import `deferred` from `@shared/deferred` in web tests and by relative `.js` path in server tests, matching `web/src/editor/save-coordinator.ts` (the existing web consumer) and NodeNext conventions in `src/`; the shared module's `Deferred<T>` shape (`promise`, `resolve`, `reject`) is a superset of the local helpers' `{ promise, resolve }` returns, so call sites keep their `.promise`/`.resolve` reads unchanged.
- Preserve each site's variable names and return shapes where the surrounding test reads them (e.g. `CloseSaveGuard`'s harness still returns its pending save as `deferred`, `useEditorFile`'s `setupPending` still returns `pending`), renaming only the capture plumbing (a captured `reply`/`release`/`reject` variable becomes the corresponding `deferred` object's method).
- In `files.test.ts`, replace `await vi.waitFor(() => expect(answer).toBeTypeOf('function'))` with a wait on the filesystem mock having been called, since with `deferred()` the settler exists before the call and the wait's real purpose was to let `openNavigatorFile` capture its destination before the test mutates the navigator state.

### Preserved behavior

1. Draft sync still coalesces edits while awaiting acknowledgement and sends the latest afterward; the regression is a coalesced save resolving early because the replacement deferred settles differently. Representative existing test: `coalesces edits while awaiting acknowledgement and sends the latest afterward` in `web/src/editor/draft-sync.test.ts` must keep passing.
2. Identical adjacent saves still share one completion promise; the regression is the second save issuing a second write after the swap. Representative existing test: `shares completion for identical adjacent pending saves` in `web/src/editor/save-coordinator.test.ts` must keep passing.
3. A cancelled close-save still does not close the tab when the save later completes; the regression is the pending save settling the dialog after cancellation. Representative existing test: `does not close a tab when a cancelled save completes` in `web/src/unsaved-work/CloseSaveGuard.test.tsx` must keep passing.
4. A delegated child's caller question still resolves with the answer (or unreachable error) through the same callbacks; the regression is `waitForCallerAnswer` hanging because its settler was captured after a callback could fire. Representative existing suite: the `clarification answers` tests in `src/harness/delegation/run/run.test.ts` must keep passing.

### Assumptions

1. `src/deferred.ts:9` is `export function deferred<T>(): Deferred<T> {`, quoted as `deferred<T>()`, and its executor assigns the settlers synchronously at `src/deferred.ts:13`, quoted as `new Promise<T>((accept, refuse) => { resolve = accept; reject = refuse; })`, so no callback can fire before the settlers exist at any converted site.
2. `web/src/editor/save-coordinator.ts:1` is `import { deferred } from '@shared/deferred';`, quoted as `from '@shared/deferred'`, the sole current web consumer and the import form web tests follow; server tests import `../deferred.js` by their relative depth.
3. `src/harness/delegation/caller-question.ts:201` is `const outcome = new Promise<CallerQuestionOutcome>((resolve) => { settle = resolve; });`, quoted as `new Promise<CallerQuestionOutcome>`, with `settle` invoked only from the clarification callbacks registered after it at lines 202-211, which is why the production swap cannot race.

### Existing functionality

1. `src/deferred.ts` (`deferred` and the `Deferred<T>` type) is the one definition every site reuses; no new helper is added.
2. `web/src/editor/save-coordinator.ts:25` (`const { promise, resolve, reject } = deferred<void>();`, quoted fragment `deferred<void>()`) is the existing web usage pattern for the import and the explicit type argument.
3. Each test file's own local helper or inline capture is the copy being replaced; the surrounding promises' consumers (mocks returning `pending.promise`, tests awaiting `.promise`) are reused unchanged.

### Implementation steps

Convert the production site first: in `src/harness/delegation/caller-question.ts`, replace the settle variable, comment, disable, and hand-rolled promise with `const outcome = deferred<CallerQuestionOutcome>();` (plus its import) and point both callbacks at `outcome.resolve` (build command: `$janissary/scripts/run.mjs check-diff`). Then convert the web sites: delete each local helper (and any local `Deferred` type alias used only by it), add the `@shared/deferred` import, add explicit type arguments at the non-generic locals' call sites, and rewrite each inline capture to a named `deferred<T>()` with its readers updated (build command: `$janissary/scripts/run.mjs check-diff`). Then convert the server test sites the same way with relative imports, reworking the one wait-for-capture in `files.test.ts` (build command: `$janissary/scripts/run.mjs check-diff`). Delete every disable line outside `src/deferred.ts` as its copy is replaced; leave `src/deferred.ts` untouched.

### Tests

No new tests: the touched test files are themselves the verification, and their existing cases must pass unchanged through `$janissary/scripts/run.mjs check-diff` for the changed paths — every file named in Requirements 2-4, plus the harness delegation suites (`src/harness/delegation/run/run.test.ts`, `delivery.test.ts`) for Requirement 1. A conversion that changed settling timing would fail the very cases that pend a promise and resolve it mid-flight (coalescing, shared saves, granted-after-close, late rejection).

### Out of scope

- `Promise.withResolvers` call sites in server code/tests, which are not hand-rolled copies and whose target library supports them.
- The local `firstLine` string helpers in `src/git/cancellable.ts` and `src/plugins/diff/change-set.ts`, which are unrelated to promise settlers.
- Any change to `src/deferred.ts` itself, including its own disable line.
- Any spec, help, or documentation change: test-only outside `caller-question.ts`, whose swap is semantically identical, so no user-visible behavior moves.

### Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) and confirm it is clean, which lints, typechecks both projects, and runs the tests for every changed path. By reading the diff and a fresh grep for `unicorn/prefer-promise-with-resolvers`, confirm the only remaining disable is inside `src/deferred.ts`, that no local `deferred` helper or local `Deferred` alias remains in a converted file, and that `caller-question.ts` resolves only through `outcome.resolve`; the edit is incomplete if check-diff fails in any touched suite or if the grep still finds a disable outside `src/deferred.ts`.
