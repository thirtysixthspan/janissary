# Isolate single stamp fields in the audio queued-track tests

**Complexity: 1/10** — 0 production lines in 0 files, 5 requirements, 3 scenarios (p=3.35)

## Goal

No audio test currently changes one stamp field while holding the others fixed, so a queued-track check that drops a single field — size, modification time, or inode — passes every audio case: the changed-file case moves size and modification time together, the unchanged case moves nothing, and the stamp-less case covers only a missing stamp. Production already decides unchanged through the shared stamp comparison, so the defect is in test isolation at the queue level, not in the comparison. This fix adds audio neighbours that each change exactly one realizable stamp field, and states the preserved-modification-time cases in the audio spec as the image and video specs already do.

## Requirements

1. A queued track rewritten in place at a different size, with its modification time restored to the recorded value and the same inode, counts as changed: its queued entry is replaced at the same index under a new reference, it becomes current, and a further unchanged reopen keeps that new reference.
2. A queued track whose only stamp change is its modification time, with size, contents, inode, and device fixed, counts as changed in the same way: replaced at the same index under a new reference, current, and kept on a further unchanged reopen.
3. A queued track replaced by a same-size file with different bytes renamed over its path, with its modification time preserved and therefore a new inode on the same device, counts as changed in the same way.
4. The device term remains pinned for the shared comparison the audio queue routes through: a stamp differing only in device answers changed, as the direct predicate cases in `src/plugins/files.test.ts` already pin.
5. The audio-tab spec states that a same-size replacement with different bytes counts as changed even when its modification time was preserved, and that a different-size file counts as changed even when its modification time was preserved, beside the existing changed/unchanged sentences.

## Design decisions

- Add three neighbour cases in the audio opener tests instead of changing the existing changed-file case, which keeps covering a rewrite that moves size and modification time together; each new case isolates one field the existing cases cannot separate.
- Pin modification times with `utimesSync` to a fixed date before queueing and restore that date after an in-place rewrite or on a rename replacement, mirroring the neighbouring cases in `src/plugins/files.test.ts`, so the recorded and current rounded modification times are equal by construction rather than by clock luck.
- Change size by an in-place rewrite and identity by a rename from a sibling replacement created while the original exists, mirroring the size-only and same-size replacement neighbours in `src/plugins/files.test.ts`, so the inode and device are held fixed in the size case and only the inode moves in the rename case.
- Make no production change: the audio queue already routes its unchanged decision through the shared comparison, so a field dropped from that comparison — or a future audio-local comparison that drops one — is what the new neighbours reject, with the device term already rejected by the direct predicate cases (Requirement 4).
- Add no audio filesystem case for device: no portable filesystem operation changes only the device of a queued path, and the shared predicate is the one place that term is defined, so its direct case is the isolation point for that field.
- State the two preserved-modification-time cases in the audio spec with the wording pattern the image and video specs already use, and change no help page, because no command, flag, or key binding changes.

## Preserved behavior

1. A queued track opened unchanged keeps its queued reference and index and only becomes current; the regression that must never occur is re-registering an unchanged track and restarting its playback. Representative test: `keeps the queued reference and index when a queued file is opened unchanged` in `src/plugins/audio/activate.test.ts`.
2. A queued track whose size and modification time both change is replaced at the same index under a new reference and a further unchanged reopen registers nothing more. Representative test: `registers a changed queued file afresh at its same index instead of queueing it twice` in `src/plugins/audio/activate.test.ts`.
3. A queued track that held no stamp counts as changed on the next open once it can be read, then keeps its new reference. Representative test: `registers a queued file that held no stamp afresh once it can be read` in `src/plugins/audio/activate.test.ts`.
4. The shared comparison answers changed when any single field differs, including device, and when either stamp is missing. Representative tests: the `sameFileStamp` cases in `src/plugins/files.test.ts`, including `answers changed when only the device differs`.
5. The shared helper still refreshes for a different-size rewrite with its modification time restored, a modification-time-only change, and a same-size replacement preserving its modification time. Representative tests: `refreshes when a different-size rewrite restores the modification time`, `refreshes when only the modification time changes`, and `refreshes when a same-size replacement preserves the modification time` in `src/plugins/files.test.ts`.

## Assumptions

1. `src/plugins/files.ts:58` — `export type FileStamp = { size: number; modifiedMs: number; device: number; inode: number };` settles the four fields the unchanged decision compares; no field is added or removed by this change.
2. `src/plugins/files.ts:79` — `export function sameFileStamp(recorded: FileStamp | undefined, current: FileStamp | undefined): boolean {` settles the one shared comparison requiring every recorded field to match, so the audio neighbours exercise the same decision the direct predicate cases pin.
3. `src/plugins/audio/activate.ts:58` — `const unchanged = existing !== -1 && sameFileStamp(stamps.get(file), currentStamp);` settles that the audio queue routes its unchanged-track decision through that shared comparison, so no production change is needed.
4. `product/specs/audio-tab.md:5` — "If the file has changed since it was queued, its queued entry is replaced at the same playlist position under a new reference" settles the outcome each new neighbour asserts; only the preserved-modification-time cases are unstated there.

## Existing functionality

1. `src/plugins/files.test.ts:205` — `refreshes when a different-size rewrite restores the modification time` is the size-only pattern: pin with `utimesSync`, rewrite in place, restore the same time; the audio size neighbour reuses it at the queue level.
2. `src/plugins/files.test.ts:231` — `refreshes when only the modification time changes` is the modification-time-only pattern the audio neighbour mirrors.
3. `src/plugins/files.test.ts:246` — `refreshes when a same-size replacement preserves the modification time` is the rename-replacement pattern: a sibling replacement pinned to the same time, renamed over the original; the audio inode neighbour reuses it.
4. `src/plugins/files.test.ts:95` — the `sameFileStamp` describe block pins each field, device included, directly against the shared predicate the audio queue uses.
5. `product/specs/image-tab.md:24` — "A replacement with different bytes counts as changed even when it has the same size and its modification time was preserved." and the following different-size sentence are the wording pattern the audio spec addition follows.

## Implementation steps

In `src/plugins/audio/activate.test.ts`, beside the existing changed-file case in the audio opener describe block, add three cases: a different-size in-place rewrite with its pinned modification time restored while a second track stays queued, so the replacement lands at the first track's index under a new reference; a modification-time-only move of a queued first track with its size and bytes untouched; and a same-size different-bytes sibling replacement renamed over a queued first track with its modification time preserved. Each case then reopens the same file unchanged and asserts the new reference is kept. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet` during development) after this step. Then add the preserved-modification-time sentences named in Requirement 5 to `product/specs/audio-tab.md` beside its existing changed-file sentence; run `$janissary/scripts/run.mjs check-diff` after this step. No production file changes.

## Tests

In `src/plugins/audio/activate.test.ts`, the three new opener cases, each queueing a second track behind the changed one so same-index replacement is observable:

- Different-size rewrite with the modification time restored (Requirement 1): asserts re-registration of only the changed track at its index under a new reference, the new size, and no further registration on an unchanged reopen. This rejects a comparison that drops the size term, which the existing changed-file case cannot reject because it moves modification time too.
- Modification-time-only change (Requirement 2): asserts the same replacement outcome at the unchanged size. This rejects a comparison that drops the modification-time term.
- Same-size rename replacement preserving the modification time (Requirement 3): asserts the same replacement outcome at the unchanged size. This rejects a comparison reduced to size and modification time alone, which would keep the old reference and never restart playback for the new bytes.

The preserved-behavior cases named above must keep passing unchanged in `src/plugins/audio/activate.test.ts` and `src/plugins/files.test.ts`.

## Out of scope

- Isolating the device term with a real audio file: no portable filesystem operation changes only the device of a queued path, and Requirement 4 keeps that field pinned where the shared comparison is defined.
- Any change to the stamp shape, the shared comparison, plugin activation, or what a playlist payload carries.
- Metadata-only changes that move only the change time or access time: the stamp deliberately does not record them, and the files and media plugin suites already pin that outcome.
- Any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`, which `update-documentation.md` owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet` during development) after each implementation step and confirm the new audio cases pass with production untouched and the preserved cases in `src/plugins/audio/activate.test.ts` and `src/plugins/files.test.ts` stay green. Manually confirm each new case rejects its wrong implementation by temporarily dropping, one at a time, the size, modification-time, and inode terms from the shared comparison in `src/plugins/files.ts`, rerunning the audio opener cases and observing the matching new case fail, then restoring the comparison and rerunning until green. Read the added sentences in `product/specs/audio-tab.md` to confirm each states the preserved-modification-time case the behaviour tests pin.
