# Focus only when a reopened media file changed only its metadata

**Complexity: 2/10** — ~5 added lines in 1 file, 3 requirements, 6 scenarios (p=3.96)

## Goal

Reopening an image or video tab after the file's metadata alone changed — a permission or ownership change, a rename away and back, or an access-time update when the server read the file on a relatime mount — must only focus the tab, as it did before the file stamp gained the change time. Today that reopen reloads the image and, for video, restarts the player from the beginning paused, losing the viewer's place even though the media never changed.

## Requirements

1. A metadata-only change between opens — the file's permissions change, or only its access time moves — with the same size, modification time, device and inode, refreshes nothing: no payload is rebuilt, no new reference is registered, and a further reopen still refreshes nothing. Source: "A metadata-only change to an unchanged file now counts as a change, so reopening reloads the media and resets a video instead of only focusing its tab."
2. A same-size replacement that preserves the modification time but replaces the file at its path (a different file identity, as an atomic rename or a restored copy produces) still refreshes the existing tab once with a freshly registered reference, and a further unchanged reopen does not refresh again. Source: the image-tab and video-tab specs, "A replacement with different bytes counts as changed even when it has the same size and its modification time was preserved."
3. The image-tab and video-tab specs each state that a metadata-only change counts as unchanged, beside the existing replacement and different-size statements.

## Design decisions

- Remove the unrounded change time from `FileStamp` and from the unchanged comparison in `openOrRefreshFileTab`, keeping size, the rounded modification time, device and inode. A permission, ownership, rename-away-and-back, or access-time change moves only the change time, so it compares unchanged and the reopen only focuses.
- Keep device and inode in the comparison: a replacement file at the path is a different identity, so requirement 2 still refreshes without the change time, and a rename away and back keeps the same identity, so it focuses only.
- Accept one deliberate loss: a same-size in-place rewrite whose modification time is restored afterwards now compares unchanged, because no stat field distinguishes it from a metadata-only change — both leave the same size, modification time and identity and move only the change time — and telling them apart would mean reading the file's contents on reopen, which no earlier plan accepted for a stamp. Routine metadata handling is the common case the backlog entry names; a rewrite that restores its modification time is the disguised one. The existing in-place rewrite case is repointed to assert the focus-only outcome so the boundary is pinned rather than silent.
- Keep the change in the shared helper so the image and video plugins gain it without per-plugin code, and keep `recordFileStamp` recording the narrower stamp so an edit or a save still counts as the version the tab shows.

## Preserved behavior

1. A same-size replacement preserving the modification time still refreshes once with a new reference and then not again; a comparison reduced to size and modification time alone would silently keep the previous media. The representative test is `refreshes when a same-size replacement preserves the modification time` in `src/plugins/files.test.ts`.
2. A different-size rewrite preserving the modification time still refreshes once with the new size. The representative test is `refreshes when a different-size rewrite restores the modification time` in `src/plugins/files.test.ts`.
3. A plain rewrite changing size and modification time together, and a modification-time-only change, each still refresh once. The representative tests are `refreshes once with a new reference when the file changes, then not again` and `refreshes when only the modification time changes` in `src/plugins/files.test.ts`.
4. An unchanged reopen builds nothing and registers nothing again. The representative test is `does nothing beyond focusing when the file is unchanged` in `src/plugins/files.test.ts`.
5. Opening for edit, and saving an edit, still record the current stamp so the next viewer reopen makes no update. The representative tests are `makes no viewer update on a reopen after edit recorded the changed file` and `makes no update on a reopen after save-edit wrote the file` in `src/plugins/image/activate.test.ts`.

## Assumptions

1. `src/plugins/files.ts:57` settles the current stamp shape as `export type FileStamp = { size: number; modifiedMs: number; changedMs: number; device: number; inode: number }`, so removing `changedMs` from that type and from `fileStamp` is the change site.
2. `src/plugins/files.ts:95` settles the unchanged decision requiring `recorded.changedMs === current.changedMs`, so every metadata-only move of the change time takes the refresh path today.
3. `src/plugins/files.ts:70` settles that `recordFileStamp` goes through `fileStamp`, so narrowing `fileStamp` narrows every recorder (the helper's creation path, the image editor open, and the image save) at once.
4. `src/plugins/files.test.ts:210` settles the rename-replacement case asserting a refresh through `renameSync(replacement, file)`, so device and inode alone must keep it refreshing once the change time is dropped.

## Existing functionality

1. Comparing device and inode to tell a replacement from the same file is already the rule in `src/tab/rename-editor.ts:27`: `return !current || current.dev !== target.dev || current.ino !== target.ino;`.
2. The test fake in `src/plugins/files.test.ts:99` models the host by running the `openOrFocusTab` factory only the first time a key is seen and records each `updateTab` call with a freshly minted reference, so a focus-only reopen is observable as no update and no payload rebuild.
3. Pinning times with `utimesSync` is already the pattern in `refreshes when only the modification time changes` in `src/plugins/files.test.ts`, and moving only the access time with `utimesSync(file, movedAccessTime, recordedModificationTime)` reuses it against the access-time cause the entry names.

## Implementation steps

In `src/plugins/files.ts`, remove `changedMs` from `FileStamp` and from the object `fileStamp` returns, drop its term from the unchanged comparison in `openOrRefreshFileTab`, and rewrite the stamp's header comment to say the device and inode are what tell a replacement apart and that the change time is deliberately not recorded because permission, ownership, rename and access-time moves change it without changing the bytes; run `$janissary/scripts/run.mjs check-diff` after this step. No plugin activation changes: both plugins already route reopening through `openOrRefreshFileTab` and record through `recordFileStamp`, so they inherit the narrower stamp unchanged.

## UI design

1. Image tab reopen: after a metadata-only change the existing tab is only focused — its view, zoom, pan and any edit in progress stay exactly as they were; after a replacement the tab reloads the new image in place as it does today.
2. Video tab reopen: after a metadata-only change playback is undisturbed at the place and state the viewer left it; after a replacement the tab loads the new file under a new reference.

## Tests

In `src/plugins/files.test.ts`, beside the existing `openOrRefreshFileTab` cases: change only the file's permissions with `chmodSync` between opens and assert no update, no payload rebuild, and no second refresh on a further reopen; move only the access time with `utimesSync` (modification time held at the recorded value) between opens and assert the same; repoint the same-size in-place rewrite case to assert focus-only for a modification time restored after the rewrite. The metadata-only cases must fail against the current comparison, which refreshes on the change-time move, and that failure is the regression they pin. The preserved-behavior cases above must keep passing unchanged.

## Out of scope

- Detecting a same-size in-place rewrite that restores its modification time, for the reason in the design decisions; a replacement file at the path is still detected through its identity.
- Reading or hashing file contents to decide a reopen, and any change to what a tab payload carries or to either plugin's public behaviour beyond reopening after a metadata-only change.
- Any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`, and the other entries in `product/backlog/pull-request.md` if any remain.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet` during development) and confirm the new metadata-only cases fail before the stamp change and pass after it, with the preserved reopening cases in `src/plugins/files.test.ts`, `src/plugins/image/activate.test.ts`, and `src/plugins/video/activate.test.ts` still green. Manually, open a video and play it partway, change only its permissions, reopen it, and confirm the tab is only focused with playback undisturbed; repeat the access-time move on an image and confirm its view is unchanged.
