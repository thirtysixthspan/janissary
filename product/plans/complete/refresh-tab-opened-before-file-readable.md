# Refresh a tab opened before its file became readable
**Complexity: 1/10** — no production lines or files, 3 requirements, 1 scenario (p=2.81)

## Goal

Pin the already-implemented refresh behavior for a file-backed tab that was opened while its file could not be read: once the file can be read, the next open of that tab refreshes it instead of leaving the unknown-size payload in place until the tab is closed and reopened. The gap is in test coverage — a version that recorded the new stamp and returned without updating when no stamp was recorded would pass every existing case in scope.

## Requirements

1. A tab opened while its file cannot be read records no stamp, and reopening it while the file still cannot be read does not refresh it.
2. When a later open finds that same file readable, the existing tab is refreshed once with a freshly built payload under a new reference, showing the file's now-known size, and a stamp is recorded for it.
3. After that refresh, a further open with the file unchanged does not refresh the tab again.

## Design decisions

- Add the missing case to the existing `openOrRefreshFileTab` suite in `src/plugins/files.test.ts`, beside the readable-to-unreadable direction, rather than adding a parallel suite; the fake host there already models creation, focusing, updating, and reference minting.
- Change no production code: `openOrRefreshFileTab` already treats a missing stamp as a difference to refresh, so this fix is a regression test plus a spec clarification.
- State the unreadable-at-open case explicitly in the image-tab and video-tab specs, where the changed-file refresh rule already lives, so the pinned behavior is part of the functional spec and not only a test.

## Preserved behavior

1. A tab created for a file that cannot be read records no stamp and is not refreshed while the file stays unreadable — guarded by "records no stamp for a file that cannot be read when its tab is created", which must keep passing.
2. A tab whose file becomes unreadable after being readable is not refreshed — guarded by "never refreshes for a file that can no longer be read", which must keep passing.
3. A changed readable file refreshes once and not again on an unchanged reopen — guarded by "refreshes once with a new reference when the file changes, then not again", which must keep passing.

## Assumptions

1. `src/plugins/files.ts:77` — "an existing tab whose stamp differs — or that has none recorded — is updated once" is the settled behavior the new test pins.
2. `src/plugins/files.test.ts:112` — `openOrFocusTab` in the fake runs its factory "only the first time a key is seen", so a second call exercises the existing-tab refresh path rather than creating a new tab.
3. `src/plugins/files.ts:93` — `if (created || !current) return;` keeps an unreadable file from refreshing, which is why the first, still-missing call in the new test must not update.

## Existing functionality

1. `src/plugins/files.ts:80` — `openOrRefreshFileTab` is the helper to pin; it already records a stamp only on creation or refresh and updates an existing tab whose recorded stamp differs or is absent.
2. `src/plugins/files.test.ts:99` — `fakeOpenCapabilities` provides the host fake with minting references (`/open/ref-N`) so a refresh is observable as a new reference.
3. `src/plugins/files.test.ts:67` — `temporaryFile` and the `mkdtempSync` directory pattern at `src/plugins/files.test.ts:193` give a real path that does not exist yet and can be created mid-test with `writeFileSync`.

## Implementation steps

1. In `src/plugins/files.test.ts`, add a case to the `openOrRefreshFileTab` suite, after "records no stamp for a file that cannot be read when its tab is created": open a tab for a path inside a fresh temporary directory before creating the file, assert the created payload shows `unknown` size and no stamp is recorded, create the file at a known size, reopen, and assert exactly one update with the known size under a new reference, the stamp now recorded, and no further update on an unchanged reopen. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) and fix any failure before continuing.
2. Confirm the new case rejects the wrong implementation it targets: temporarily make `openOrRefreshFileTab` record the current stamp and return when no stamp is recorded, rerun `$janissary/scripts/run.mjs check-diff` and observe the new case fail, then restore the production code exactly and rerun until green.
3. In `product/specs/image-tab.md` and `product/specs/video-tab.md`, add one sentence to the opening changed-file paragraph in each: a tab opened while its file could not be read has loaded no version, so a later open that can read the file refreshes it. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) again.

## Tests

- `src/plugins/files.test.ts`, new case in the `openOrRefreshFileTab` suite: covers Requirements 1–3 — created unreadable with `unknown` size and no stamp, refreshed once with a new reference and the known size when the file appears, and not refreshed again when unchanged. The case fails under the record-and-return mutant described in Implementation step 2, which satisfies *Rejects a wrong implementation* and *Covers error and empty cases*.

## Out of scope

- Any production change to `openOrRefreshFileTab` or the stamp comparison.
- The separate backlog entry about isolating size from modification time in the size-change refresh test.
- User or developer documentation and help pages: no command, flag, or key binding changes.

## Verification

- Run `npm --silent run check:diff -- --quiet` after the test and after the spec edits; all selected tests, lint, and typechecks pass.
- Manually confirm the mutant check: with the record-and-return change in `src/plugins/files.ts` the new case fails, and after restoring the file it passes — the visible failure is the missing single update with a new reference.
- Read the added sentences in `product/specs/image-tab.md` and `product/specs/video-tab.md` against the new test to confirm the spec names the same unreadable-then-readable refresh.
