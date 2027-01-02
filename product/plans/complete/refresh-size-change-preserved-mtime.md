# Isolate the size-change refresh test from modification time

**Complexity: 1/10** — 0 production lines in 0 files, 3 requirements, 1 scenario (p=2.81)

## Goal

Reopening a media tab after its file changed size while its modification time was preserved must refresh once with a freshly registered reference. Production already compares size in `openOrRefreshFileTab`, but the existing size-change test in `src/plugins/files.test.ts` rewrites the file without pinning the modification time back, so its outcome depends on the clock and a stamp comparison reduced to modification time alone can pass it undetected. This fix adds the missing counterpart that changes size while holding modification time fixed, and states that case in the image and video tab specs beside the same-size case they already state.

## Requirements

1. A file rewritten in place at a different size, with its modification time restored to the recorded value afterwards, refreshes the existing tab once with a freshly registered reference showing the new size, and a further unchanged reopen does not refresh again.
2. After that refresh the recorded stamp carries the new size and the same rounded modification time that was pinned before the tab opened, which proves the modification time was held fixed while only size changed.
3. The image-tab and video-tab specs each state that a different-size file counts as changed even when its modification time was preserved, beside the existing same-size preserved-modification-time statement.

## Design decisions

- Add a counterpart test instead of changing the existing plain rewrite test: the plain rewrite case (`refreshes once with a new reference when the file changes, then not again`) keeps covering a rewrite that changes size and time together, and the new case isolates size from modification time as neighbours isolate the other dimensions.
- Pin the modification time with `utimesSync` to a fixed date before the tab is created and restore the same date after the in-place rewrite, mirroring the same-size rewrite neighbour, so the recorded and current rounded modification times are equal by construction rather than by clock luck.
- Assert the exact updated payload and builder call count, the recorded stamp size and pinned modification time, and that a further reopen refreshes nothing, following the assertion strength of the neighbouring cases.
- Make no production change: `openOrRefreshFileTab` already returns early only when the recorded and current stamps match including size, so the defect is in test isolation, not in the comparison.
- Clarify both specs with one sentence each and change no help page, because no command, flag, or key binding changes.

## Preserved behavior

1. An unchanged reopen builds nothing and registers nothing again; a comparison that always reports changed would restart playback and reload images on every reopen. The representative test is `does nothing beyond focusing when the file is unchanged` in `src/plugins/files.test.ts`.
2. A plain rewrite changing size and modification time together still refreshes once and then not again. The representative test is `refreshes once with a new reference when the file changes, then not again` in `src/plugins/files.test.ts`.
3. A modification-time-only change still refreshes once. The representative test is `refreshes when only the modification time changes` in `src/plugins/files.test.ts`.
4. Same-size replacements and rewrites that preserve the modification time still refresh once. The representative tests are `refreshes when a same-size replacement preserves the modification time` and `refreshes when a same-size in-place rewrite restores the modification time` in `src/plugins/files.test.ts`.

## Assumptions

1. `src/plugins/files.ts:57` settles the current stamp shape as `export type FileStamp = { size: number; modifiedMs: number; changedMs: number; device: number; inode: number };`, so size is already one of the compared fields and no production change is needed.
2. `src/plugins/files.ts:95` settles the unchanged decision beginning `if (recorded?.size === current.size && recorded.modifiedMs === current.modifiedMs`, so a size difference with an equal modification time already takes the refresh path.
3. `src/plugins/files.test.ts:146` settles the plain size-change case titled `refreshes once with a new reference when the file changes, then not again`, and its rewrite at line 153 never pins the modification time back.
4. `src/plugins/files.test.ts:220` settles the pinning pattern `utimesSync(file, stampTime, stampTime);` used to restore a modification time after an in-place rewrite.

## Existing functionality

1. Pinning a modification time with `utimesSync` before creation and after a rewrite is already the pattern in `refreshes when a same-size in-place rewrite restores the modification time` in `src/plugins/files.test.ts`, and the new case reuses it at a different size.
2. The test fake in `src/plugins/files.test.ts` runs the `openOrFocusTab` factory only the first time a key is seen and records each `updateTab` call with a freshly minted reference, so a changed reopen is observable as one update with a new reference.
3. The same-size preserved-modification-time statement already in `product/specs/image-tab.md` and `product/specs/video-tab.md` is the wording pattern the different-size statement follows.

## Implementation steps

In `src/plugins/files.test.ts`, beside the existing plain size-change case in the `openOrRefreshFileTab` describe block, add a case that creates a 10-byte file, pins its modification time to a fixed date with `utimesSync`, opens its tab, rewrites the file in place at 20 bytes, restores the same modification time, and reopens it; run `$janissary/scripts/run.mjs check-diff` after this step. Then add the different-size preserved-modification-time sentence to `product/specs/image-tab.md` and `product/specs/video-tab.md` beside their same-size sentences; run `$janissary/scripts/run.mjs check-diff` after this step. No production file changes.

## Tests

In `src/plugins/files.test.ts`: the new different-size rewrite with its modification time restored asserts one refresh with the exact 20-byte payload and a new reference, a recorded stamp of size 20 at the pinned modification time, and no second refresh on a further reopen (Requirements 1 and 2). The case must fail against a stamp comparison reduced to modification time alone, which is the wrong implementation it rejects, because that comparison sees an unchanged modification time and never refreshes. The preserved-behavior cases above must keep passing unchanged.

## Out of scope

- Isolating the size term from the stamp's change time, device, and inode: no filesystem operation changes a file's size while holding its change time fixed, and the recorded entry asks only for isolation from modification time.
- Any change to the stamp shape, the refresh comparison, plugin activation, or what a tab payload carries.
- The other entries in `product/backlog/pull-request.md`, and any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet` during development) and confirm the new case passes with the production comparison untouched and the preserved cases in `src/plugins/files.test.ts` stay green. Manually confirm the regression the new case pins by temporarily reducing the unchanged decision in `src/plugins/files.ts` to modification time alone, rerunning the `openOrRefreshFileTab` cases, and observing the new case fail, then restoring the comparison and rerunning until green. Read the added sentences in `product/specs/image-tab.md` and `product/specs/video-tab.md` to confirm each states the different-size preserved-modification-time case the behaviour tests pin.
