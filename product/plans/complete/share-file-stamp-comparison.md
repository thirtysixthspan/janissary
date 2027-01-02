# Share the file-stamp comparison between the files and audio plugins
**Complexity: 3/10** — ~10 added production lines, 2 files, 5 requirements, 8 test scenarios, 1 new function (p=4.66)

## Goal

Define whether a file stamp is unchanged in exactly one place, so the audio plugin and the shared file-tab helper can never disagree about what counts as a changed file. The audio plugin currently enumerates the stamp fields in its own `sameStamp`, duplicating the inline enumeration in `openOrRefreshFileTab`; the next change to the stamp shape would have to be made in both places by hand, and a field dropped from one copy passes the compiler and the tests.

## Requirements

1. One exported comparison in `src/plugins/files.ts` decides, for a recorded stamp and a current stamp, whether the file is unchanged, requiring size, modification time, device, and inode all to match.
2. The shared comparison answers unchanged only when both stamps are present and every field matches; a missing recorded stamp or a missing current stamp answers changed at the comparison level.
3. `openOrRefreshFileTab` uses the shared comparison without changing its own policy: a current stamp that is missing still returns without refreshing, and a created tab still records its stamp exactly as today.
4. The audio plugin's `queue` uses the shared comparison and deletes its local copy, without changing its own policy: an unchanged queued track keeps its reference and playlist position, a changed one is replaced at the same index under a new reference, and a track whose current or recorded stamp is missing counts as changed and is re-registered.
5. No observable behavior changes for any caller: the audio, image, and video specs already promise the changed/unchanged outcomes above, and a metadata-only change that moves only the change time (which the stamp does not record) still counts as unchanged.

## Design decisions

- Put the comparison in `src/plugins/files.ts` beside `FileStamp` and `fileStamp`, the module that constructs the stamp and that the plugin import boundary already admits to concrete plugins, rather than in a new module a plugin could not reach.
- Name the export after the existing stamp vocabulary (`fileStamp`, `recordFileStamp`) so callers read it as the stamp module's own predicate.
- Keep each caller's missing-stamp policy at the caller instead of folding it into the comparison: the helper's early return for an unreadable file and the audio queue's re-registration of a stamp-less track are different promises, and the shared comparison only settles field equality (with absence answering changed, as the audio copy already does).
- Give the new export a short comment in the module's existing style naming it as the one place that defines an unchanged stamp.
- Delete the audio plugin's local enumeration in the same change, leaving no second definition.

## Preserved behavior

1. Reopening an unchanged file through `openOrRefreshFileTab` only focuses its tab and builds and registers nothing; the regression that must never occur is a refresh (new payload, new reference) for an unchanged file. Representative test: `does nothing beyond focusing when the file is unchanged` in `src/plugins/files.test.ts`.
2. A file that changes after its tab opened refreshes exactly once under a new reference, then not again on a further reopen. Representative test: `refreshes once with a new reference when the file changes, then not again` in `src/plugins/files.test.ts`.
3. A file that can no longer be read never refreshes its tab, while a tab opened while its file could not be read refreshes once the file can be read. Representative tests: `never refreshes for a file that can no longer be read` and `refreshes a tab opened while its file could not be read once the file can be read` in `src/plugins/files.test.ts`.
4. A queued audio track whose file changed is replaced at the same playlist index under a new reference and becomes current, and a further unchanged reopen registers nothing more. Representative test: `registers a changed queued file afresh at its same index instead of queueing it twice` in `src/plugins/audio/activate.test.ts`.
5. A queued audio track opened unchanged keeps its queued reference and index and only becomes current. Representative test: `keeps the queued reference and index when a queued file is opened unchanged` in `src/plugins/audio/activate.test.ts`.
6. A queued audio track that held no stamp counts as changed on the next open once it can be read, then keeps its new reference. Representative test: `registers a queued file that held no stamp afresh once it can be read` in `src/plugins/audio/activate.test.ts`.

## Assumptions

1. `src/plugins/files.ts:58` — `export type FileStamp = { size: number; modifiedMs: number; device: number; inode: number }` settles the four fields the unchanged decision compares; no field is added or removed by this change.
2. `src/plugins/files.ts:94` — `if (created || !current) return;` settles that `openOrRefreshFileTab` never refreshes when the current stamp is missing, so routing its comparison through the shared predicate cannot change that outcome.
3. `src/plugins/audio/activate.ts:64` — `sameStamp(stamps.get(file), currentStamp)` settles that the audio queue already treats a missing stamp on either side as changed, so the shared predicate's absence answer matches its current behavior exactly.
4. `product/specs/audio-tab.md:5` — "A track queued while its file could not be read counts as changed on the next open" settles the audio missing-stamp policy that must be preserved verbatim.

## Existing functionality

1. `src/plugins/files.ts:60` — `export function fileStamp(file: string)` constructs the stamp beside its type; the comparison belongs next to it as the stamp's other shared operation.
2. `src/plugins/files.ts:71` — `export function recordFileStamp(stamps: Map<string, FileStamp>, file: string)` is the existing shared stamp operation the image and video plugins already reuse; the comparison joins it in the same module.
3. `src/plugins/files.ts:96` — the inline field-for-field comparison in `openOrRefreshFileTab` is the enumeration the shared predicate replaces at its existing call site.
4. `src/plugins/audio/activate.ts:29` — the local `sameStamp` enumeration is the second copy deleted by this change; the audio plugin already imports the stamp helpers from `../files.js`, so the shared predicate is reachable with no new import path.

## Implementation steps

In `src/plugins/files.ts`, add the exported stamp comparison beside `fileStamp` and `recordFileStamp`, requiring both stamps to be present and size, modification time, device, and inode all to match, with a brief comment naming it as the one definition of an unchanged stamp; then replace the inline enumeration in `openOrRefreshFileTab` with the new predicate, leaving the created-tab and missing-current guards untouched. Run `$janissary/scripts/run.mjs check-diff` after this step.

In `src/plugins/audio/activate.ts`, delete the local comparison and import the shared predicate from `../files.js`, using it for the queued track's unchanged decision in `queue`. Run `$janissary/scripts/run.mjs check-diff` after this step.

Then add the direct unit tests named under Tests to `src/plugins/files.test.ts`. Run `$janissary/scripts/run.mjs check-diff` after this step.

No spec text changes: `product/specs/audio-tab.md` already promises the changed, unchanged, and stamp-less outcomes this change preserves, and the image and video specs promise the same refresh outcomes for the helper; the change alters where the decision is defined, not what it decides. No help page describes a command, flag, or key binding this change touches.

## Tests

In `src/plugins/files.test.ts`, add a `sameFileStamp` describe block calling the real exported predicate with literal stamps:

- Identical stamps answer unchanged (the normal case).
- One case per field — size, modification time, device, and inode — holding the other three fields fixed and changing only that one, each answering changed; each case rejects a wrong implementation that drops that field's term, which the existing integration tests cannot isolate for device or for fields the changed-file case moves together.
- A missing recorded stamp, a missing current stamp, and both missing each answer changed at the comparison level (the audio queue's policy), while requirement 3 is pinned by the preserved `never refreshes for a file that can no longer be read` test.

The preserved-behavior tests named above must keep passing unchanged in `src/plugins/files.test.ts`, `src/plugins/audio/activate.test.ts`, and the image and video plugin suites that route through `openOrRefreshFileTab`.

## Out of scope

- The remaining pull-request backlog entry asking for per-field isolation cases in the audio plugin's own tests: with one shared predicate, the new direct cases in `src/plugins/files.test.ts` pin every field for both callers, and that entry is left in the backlog untouched rather than worked here.
- Changing which fields a stamp records, or counting the change time: settled by the existing stamp shape and its tests.
- Unifying the two callers' missing-stamp policies: the specs promise different outcomes for an unreadable file, so they stay with their callers.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step and after the tests, expecting lint, typecheck, and the files, audio, image, and video plugin tests to pass. Manually confirm with a search that exactly one field-for-field stamp enumeration remains in `src/plugins/` (in the shared predicate), and that the audio plugin contains no local copy.
