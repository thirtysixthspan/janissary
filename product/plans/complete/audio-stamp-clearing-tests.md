# Pin the audio plugin's stamp clearing on tab recreation and unreadable reopen
**Complexity: 1/10** — 0 production lines and files, 3 requirements, 2 scenarios (p=2.96)

## Goal

The audio plugin already promises that a track queued while its file could not be read counts as changed on the next open, including after the audio tab closes or the file vanishes and returns unchanged. Two stamp clears make that promise hold — clearing every stamp when the created-tab factory resets the queue, and deleting a queued track's stamp when it is reopened while unreadable — but no audio test observes either clear, so deleting either one leaves every audio test green. This fix adds the two missing cases so each clear, and the harm of losing it, is pinned by a test that fails without it.

## Requirements

1. A track queued readable, whose tab then closes and is recreated while the file cannot be read, and whose unchanged file then becomes readable again, registers afresh on that next open instead of keeping the reference minted while unreadable. Source: the recorded pull-request backlog entry for PR 2898 and `product/specs/audio-tab.md` — "A track queued while its file could not be read counts as changed on the next open" and "Closing the tab and opening the same file again starts a fresh queue from the beginning."
2. A track queued readable in an open tab, reopened while its file cannot be read, and then reopened again once the unchanged file is readable again, registers afresh on that last open instead of keeping the reference minted while unreadable. Source: the same entry and the same spec sentence.
3. After the afresh registration in each case, a further immediate reopen of the unchanged file keeps that new reference and registers nothing more, so the stamp is recorded again once the file can be read. Source: the entry's changed-track promise and the existing unchanged-reopen behaviour in `product/specs/audio-tab.md`.

## Design decisions

- Test-only change: the two clears already exist in `src/plugins/audio/activate.ts` and no production behaviour changes, so no production file is edited unless a new case reveals the clear does not work, in which case the plan is updated before any production edit.
- Extend the audio test fake so it can model the singleton tab closing: the host runs the created-tab factory again on the next open after a close, and the audio plugin has no `tabClosed` hook of its own — the created-tab reset is its close-time clearing point, unlike image and video.
- Make a file unreadable and restore it unchanged by renaming its directory aside and back, as the image and video stamp-drop cases do. The file itself is untouched, so its size, modification time, device and inode are exactly the stamp recorded when it was first queued; deleting and recreating it would change its identity and could mask a retained stamp.
- Assert only observable results — the sequence of registered files and each payload's track reference, size, index and current entry — never the plugin's private stamp map, so a safe refactor of the map keeps the cases passing while deleting either clear fails exactly one of them.

## Preserved behavior

1. Reopening a changed queued track registers it afresh at its same index and makes it current; the regression to avoid is queueing it twice or keeping the old reference. Pinned by `registers a changed queued file afresh at its same index instead of queueing it twice` in `src/plugins/audio/activate.test.ts`.
2. Reopening an unchanged queued track keeps its reference and index and registers nothing; the regression to avoid is reloading a track that is already playing. Pinned by `keeps the queued reference and index when a queued file is opened unchanged` in the same file.
3. A track queued with no stamp at all registers afresh once its file can be read, then keeps its new reference; the regression to avoid is treating the first readable open as unchanged. Pinned by `registers a queued file that held no stamp afresh once it can be read` in the same file.
4. Size-only, modification-time-only and same-size-rename replacements of a queued track each register afresh; the regression to avoid is a stamp comparison that drops a field. Pinned by the three replacement cases in the same file.

## Assumptions

1. The created-tab factory clears every stamp before recording the new track's, at `src/plugins/audio/activate.ts:51` — "`stamps.clear();`".
2. The update factory deletes the track's stamp when the current stamp is missing, at `src/plugins/audio/activate.ts:63` — "`else stamps.delete(file);`".
3. A missing stamp on either side never counts as the same file, at `src/plugins/files.ts:80` — "`recorded !== undefined && current !== undefined`".
4. The audio test fake runs the created factory only while no tab is open, at `src/plugins/audio/activate.test.ts:38` — "`if (tabOpen) return;`", and it has no way yet to model the tab closing.

## Existing functionality

1. The image and video stamp-drop cases in `src/plugins/image/activate.test.ts` and `src/plugins/video/activate.test.ts` — "drops the stamp of a closed tab and keeps the stamp of an open tab" — pin the equivalent drop by recreating the tab while the file is unreadable and restoring it unchanged via a directory rename; the audio cases mirror that shape through the audio plugin's own reset points.
2. `fileStamp` and `sameFileStamp` in `src/plugins/files.ts` already define the stamp a renamed-aside-and-back file keeps, since neither records the change time a rename moves.
3. `renameSync` is already imported and used in `src/plugins/audio/activate.test.ts` for the same-size replacement case; no new helper or import is needed.

## Implementation steps

1. Extend `fakeCapabilities` in `src/plugins/audio/activate.test.ts` so a case can model the host closing the singleton audio tab, after which the next open runs the created-tab factory again. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the recreated-tab case (Requirement 1, then Requirement 3): queue a readable track, close the tab, recreate it while the file is unreadable, restore the unchanged file, and assert the next open registers afresh under a new reference and the one after keeps it. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the reopened-while-unreadable case (Requirement 2, then Requirement 3): queue a readable track in an open tab, reopen it while unreadable, restore the unchanged file, and assert the next open registers afresh under a new reference and the one after keeps it. Run `$janissary/scripts/run.mjs check-diff`.
4. Mutant-verify each case in turn: temporarily delete the created factory's stamp clear and confirm only the recreated-tab case fails, restore it; temporarily delete the update factory's stamp delete and confirm only the reopened-while-unreadable case fails, restore it, leaving the production file unchanged. Run `$janissary/scripts/run.mjs check-diff`.
5. Confirm `product/specs/audio-tab.md` already states the counts-as-changed promise for a track queued while unreadable; no spec or help change is needed for a test-only fix.

## Tests

- `src/plugins/audio/activate.test.ts` — recreated-tab case for Requirement 1: deleting `stamps.clear()` in the created-tab factory fails exactly this case, because the retained stamp matches the restored unchanged file and the reference minted while unreadable is kept.
- `src/plugins/audio/activate.test.ts` — reopened-while-unreadable case for Requirement 2: deleting `stamps.delete(file)` in the update factory fails exactly this case for the same reason.
- Both cases end with Requirement 3's unchanged reopen, which fails if the afresh registration does not record a fresh stamp.
- Preserved-behavior suites named above keep passing unchanged.

## Out of scope

- Any production change to the two clears or to the stamp comparison; they already implement the spec promise, and only a failing new case would reopen that question, under an updated plan.
- Giving the audio plugin a `tabClosed` stamp drop or moving the image and video drops into the shared helper; that is the fifth finding of the other recorded backlog entry, not this one.
- The other entries recorded in the pull request backlog, and any help or documentation change: no command, flag, key binding or user-visible behaviour changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after every step above; all affected suites must pass and `npm --silent run check:diff -- --quiet` is clean. Manual check: with each clear temporarily deleted in turn, the matching new case fails by keeping the reference minted while unreadable instead of registering the restored unchanged file afresh, and passes again once the clear is restored with the production file unchanged.
