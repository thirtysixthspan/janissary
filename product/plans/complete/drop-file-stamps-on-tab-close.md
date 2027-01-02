# Drop a media tab's file stamp when the tab closes

**Complexity: 2/10** — ~6 added lines in 2 files, 4 requirements, 4 scenarios (p=4.23)

## Goal

Both media plugins keep one file stamp per file in a map owned by their long-lived activation, and nothing ever removes an entry, so a server that stays up retains a stamp for every image and video ever opened. Each activation must drop its closed tab's stamp as the tab closes, through the `tabClosed` hook the plugin contract already provides, so the map holds only files whose tabs are still open.

## Requirements

1. Closing an image tab drops that file's stamp from the image plugin, so the activation retains no entry for a file whose tab has closed.
2. Closing a video tab drops that file's stamp from the video plugin, so the activation retains no entry for a file whose tab has closed.
3. Dropping a closed tab's stamp affects only that tab's file: another open tab's stamp is retained and its unchanged reopen still only focuses it, and reporting a close for a file with no retained stamp changes nothing.
4. After a closed tab is reopened while its file cannot be read and the unchanged file then becomes readable again, the reopened tab refreshes once with the file's real size and a new reference, and a further unchanged reopen does not refresh again.

## Design decisions

- Supply `tabClosed` in each activation and delete the stamp by the instance key it receives, rather than clearing the map or sweeping it later: the hook is called for the one tab that closed, with that tab's instance key, so the deletion is exact and immediate.
- Delete directly from each activation's own stamp map, as the neighboring plugins delegate their own per-tab state to a `forget` on close, instead of adding a shared helper in `src/plugins/files.ts`: the two maps are private to their activations, the deletion is one line at each owner, and no new shared API is needed.
- Leave `openOrRefreshFileTab`, `recordFileStamp`, and the stamp shape unchanged: creation already records the current stamp and an existing tab with no recorded stamp already refreshes once, so dropping the entry on close is sufficient and preserves every reopening rule the existing tests pin.

## Preserved behavior

1. An unchanged reopen only focuses the tab and registers nothing again; making every reopen refresh would reload images and restart playback. The representative tests are `makes no update when the file is unchanged on reopen` in `src/plugins/image/activate.test.ts` and `src/plugins/video/activate.test.ts`, and `does nothing beyond focusing when the file is unchanged` in `src/plugins/files.test.ts`.
2. A changed reopen refreshes the existing tab once with a new reference and then not again, as `updates the existing tab with a new reference when the file changed` in both activation tests and `refreshes once with a new reference when the file changes, then not again` in `src/plugins/files.test.ts` pin.
3. Opening an image for edit and saving an edit still record the current stamp so the next viewer reopen makes no update, as `makes no viewer update on a reopen after edit recorded the changed file` and `makes no update on a reopen after save-edit wrote the file` in `src/plugins/image/activate.test.ts` pin.
4. A file that cannot be read records no stamp and a file that becomes unreadable after its tab opened still never refreshes, as `records no stamp for a file that cannot be read when its tab is created` and `never refreshes for a file that can no longer be read` in `src/plugins/files.test.ts` pin.

## Assumptions

1. `src/plugins/api/index.ts:434` settles the hook as `tabClosed?(instanceKey: string): void | Promise<void>;`, called with the closing tab's instance key so state kept for a tab can be dropped as it closes.
2. `src/plugins/image/activate.ts:41` settles that the image tab's instance key is the file path: `openOrRefreshFileTab(file, capabilities, stamps, …)` opens through `openOrFocusTab(file, …)` in `src/plugins/files.ts:85`, and the stamp map at `src/plugins/image/activate.ts:30` is keyed by that same path.
3. `src/plugins/video/activate.ts:54` settles the same for video: the inline opener passes the file to `openOrRefreshFileTab`, so its instance key is the file path and its stamp map at `src/plugins/video/activate.ts:29` is keyed by that path.
4. `src/plugins/files.ts:67` settles that `recordFileStamp(stamps, file)` writes `stamps.set(file, stamp)` under the file path, and `src/plugins/files.ts:91` settles that an existing tab whose recorded stamp is absent does not match the current stamp, so a dropped stamp refreshes an existing tab once.
5. `src/plugins/tab-closed.ts:35` settles that the host delivers the tab's own `instanceKey` to the hook and does nothing when no activation or hook exists, so the plugins need no other close signal.

## Existing functionality

1. Forgetting one tab's per-tab state in `tabClosed` is the established pattern in `src/plugins/conversations/activate.ts:76`: `tabClosed(instanceKey) { tabs.forget(instanceKey); }`.
2. The same pattern in `src/plugins/sql/activate.ts:49` and `src/plugins/diff/activate.ts:209` (`session?.tabClosed(instanceKey)`) confirms every plugin that keeps per-tab state drops its entry on close.
3. The host fake in `src/plugins/image/activate.test.ts:21` and `src/plugins/video/activate.test.ts:24` models `openOrFocusTab` by running the factory only the first time a key is seen, so a test can model a host close by forgetting the key in the fake and calling the activation's `tabClosed`, exactly as `src/plugins/tab-closed.ts:37` invokes it with the instance key.

## Implementation steps

In `src/plugins/image/activate.ts`, add a `tabClosed` handler to the returned activation that deletes the closing instance key from the activation's stamp map; run `$janissary/scripts/run.mjs check-diff` after this step. In `src/plugins/video/activate.ts`, add the same handler deleting from its stamp map; run `$janissary/scripts/run.mjs check-diff` after this step. No change to `src/plugins/files.ts` is needed: both plugins already key their stamps by the file path that is also their instance key. In `product/specs/image-tab.md` and `product/specs/video-tab.md`, state in the reopening paragraph that closing a tab forgets what it last loaded; run `$janissary/scripts/run.mjs check-diff` after this step (specs do not affect it, so reading them back is the check).

## UI design

1. Image tab close and reopen: closing an image tab now also forgets the file version it last showed; reopening the file afterwards behaves as it does today when a fresh tab is created, and the unreadable-then-readable sequence in Requirement 4 ends with the tab showing the real size instead of retaining an unknown size.
2. Video tab close and reopen: closing a video tab likewise forgets its last-loaded version, with the same reopening behavior and no change to layout, controls, or playback while the tab stays open.

## Tests

In `src/plugins/image/activate.test.ts` and `src/plugins/video/activate.test.ts`, extend each fake's returned host model with a way to forget a closed tab's key, then add one close-drop case per plugin beside the existing reopening cases: open the file (its stamp is recorded), open a second file, close the first tab in the fake and call the activation's `tabClosed` with its path (Requirements 1 and 2), reopen the second file unchanged and assert no update for it and call `tabClosed` for an unknown path harmlessly (Requirement 3), move the first file's directory aside so its path cannot be read and reopen it, asserting the new tab reports unknown size, then move the directory back — the file itself is untouched, so its stamp is exactly the one recorded at first open — and reopen it, asserting exactly one update carrying the real size and a new reference (Requirement 4). Reopen once more unchanged and assert no second update. Without the `tabClosed` handlers the retained first stamp matches the restored file and no update happens, so each case fails before the fix and passes after it; a handler that cleared the whole map would fail the second-file assertion. The preserved-behavior cases above must keep passing unchanged.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including the shared file helpers' header comment, the unreadable-then-readable refresh test, and size-change test isolation.
- Any change to the stamp shape, the refresh comparison, or what a tab payload carries.
- A shared stamp-map abstraction in `src/plugins/files.ts` for future file-backed plugins; each activation keeps and drops its own map.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet` during development) and confirm each new close-drop case fails before the activation change and passes after it, with the preserved reopening cases in `src/plugins/files.test.ts`, `src/plugins/image/activate.test.ts`, and `src/plugins/video/activate.test.ts` still green. Manually, open an image and a video, close their tabs, and reopen both unchanged files, confirming fresh tabs load them normally with no extra reload of a tab that stayed open.
