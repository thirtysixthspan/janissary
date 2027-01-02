# Refresh a same-size media replacement that preserves modification time

**Complexity: 2/10** — ~10 added lines in 1 file, 4 requirements, 4 scenarios (p=4.12)

## Goal

Reopening an image or video tab after the file at its path was replaced with different bytes of the same size and the same modification time must show the new media, as `product/specs/image-tab.md` and `product/specs/video-tab.md` already promise for a changed file. Today the shared file stamp records only size and modification time rounded to whole milliseconds, so such a replacement is indistinguishable from unchanged and the previous image or video stays on screen.

## Requirements

1. A same-size replacement that preserves the modification time but replaces the file (a new file identity at the path, as a restored copy or an atomic rename produces) refreshes the existing tab once with a freshly registered reference, and a further unchanged reopen does not refresh again.
2. A same-size in-place rewrite whose modification time is restored afterwards (as `cp -p` or a restore that overwrites in place produces) refreshes the existing tab once with a freshly registered reference.
3. An unchanged file reopened still only focuses its tab: no payload is rebuilt and no new reference is registered.
4. A file that cannot be read still records no stamp and never refreshes, and a file that becomes unreadable after its tab opened still does not refresh.

## Design decisions

- Extend the stamp rather than read file contents: reading a whole video on every reopen to hash it would be a large new cost on a large file, while a stat is already taken.
- Record, beside size and the existing rounded modification time, the file's device and inode and its unrounded change time (`ctimeMs`). A replacement file differs in identity, and any rewrite or timestamp restoration changes the change time, which no ordinary tool can set back.
- Compare every recorded field before deciding a reopen is unchanged, so no single preserved field can mask a replacement.
- Keep the change in the shared helper so the image and video plugins gain the fix without per-plugin code, and keep `recordFileStamp` recording the same extended stamp so an edit or a save still counts as the version the tab shows.

## Preserved behavior

1. An unchanged reopen builds nothing and registers nothing again; a stamp comparison that always reports changed would restart playback and reload images on every reopen. The representative tests are `does nothing beyond focusing when the file is unchanged` in `src/plugins/files.test.ts` and `makes no update when the file is unchanged on reopen` in both `src/plugins/image/activate.test.ts` and `src/plugins/video/activate.test.ts`.
2. A size-only change and a modification-time-only change each still refresh once, as `refreshes once with a new reference when the file changes, then not again` and `refreshes when only the modification time changes` in `src/plugins/files.test.ts` pin.
3. Opening for edit, and saving an edit, still record the current stamp so the next viewer reopen makes no update, as `makes no viewer update on a reopen after edit recorded the changed file` and `makes no update on a reopen after save-edit wrote the file` in `src/plugins/image/activate.test.ts` pin.
4. An unreadable file records no stamp and a vanished file never refreshes, as `records no stamp for a file that cannot be read when its tab is created` and `never refreshes for a file that can no longer be read` in `src/plugins/files.test.ts` pin.

## Assumptions

1. `src/plugins/files.ts:50` settles the current stamp shape as `export type FileStamp = { size: number; modifiedMs: number }`, so extending that type is the change site.
2. `src/plugins/files.ts:55` settles that the modification time is rounded: `return { size: stat.size, modifiedMs: Math.round(stat.mtimeMs) }`, so a rewrite within one rounded millisecond can compare equal today.
3. `src/plugins/files.ts:86` settles the unchanged decision: `if (recorded?.size === current.size && recorded.modifiedMs === current.modifiedMs) return;`, so every new field must join that comparison.
4. `src/plugins/files.ts:61` settles that `recordFileStamp` goes through `fileStamp`, so extending `fileStamp` extends every recorder (the helper's creation path, the image editor open, and the image save) at once.

## Existing functionality

1. Comparing device and inode to tell a replacement from the same file is already the rule in `src/tab/rename-editor.ts:27`: `return !current || current.dev !== target.dev || current.ino !== target.ino;`.
2. Combining identity with the change time is already the divergence rule in `src/file/navigator/file-identity.ts:18`: `hash.update(JSON.stringify([stat.size, stat.mtimeMs, stat.ctimeMs]))`, used there for content hashing, which this fix deliberately does not adopt because it reads the file.
3. The test fake in `src/plugins/files.test.ts:99` models the host by running the `openOrFocusTab` factory only the first time a key is seen, so a changed reopen is observable as an `updateTab` call with a new reference.

## Implementation steps

In `src/plugins/files.ts`, extend `FileStamp` with the device, the inode, and the unrounded change time from the same `statSync` result `fileStamp` already reads, update its header comment to describe the wider stamp, and extend the unchanged comparison in `openOrRefreshFileTab` to require every field to match; run `$janissary/scripts/run.mjs check-diff` after this step. No plugin activation changes: both plugins already route reopening through `openOrRefreshFileTab` and record through `recordFileStamp`, so they inherit the wider stamp unchanged.

## UI design

1. Image tab reopen: when the file at the tab's path was replaced as described, the existing tab reloads the new image in place with its usual layout and controls; an unchanged reopen keeps the view exactly as it was, including any edit in progress semantics the spec already describes.
2. Video tab reopen: when the file was replaced as described, the existing tab loads the new file under a new reference; an unchanged reopen registers nothing again and playback is undisturbed.

## Tests

In `src/plugins/files.test.ts`, beside the existing `openOrRefreshFileTab` cases: replace the file with same-size different bytes via a rename from a neighbouring file after pinning the replacement's modification time to the recorded one, assert one refresh with a new reference and no second refresh (Requirement 1); rewrite the file in place at the same size and restore its modification time with `utimesSync`, assert one refresh (Requirement 2). Both cases must fail against the current size-and-rounded-mtime comparison, which is the regression they pin. The preserved-behavior cases above must keep passing unchanged.

## Out of scope

- Hashing or reading file contents to detect a replacement on filesystems whose identity and change-time reporting cannot distinguish it; the stamp stays a stat.
- The other entries in `product/backlog/pull-request.md`, including stamp eviction on tab close and the size-change-with-pinned-mtime test isolation.
- Any change to what a tab payload carries or to the plugins' public behaviour beyond reopening a replaced file.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet` during development) and confirm the new same-size preserved-mtime cases fail before the stamp change and pass after it, with the preserved reopening cases in `src/plugins/files.test.ts`, `src/plugins/image/activate.test.ts`, and `src/plugins/video/activate.test.ts` still green. Manually, open an image, replace it at the same path with a same-size copy preserving timestamps (`cp -p`), reopen it, and confirm the tab shows the new image rather than the previous one; repeat with a video file.
