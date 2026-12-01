# Describe memory store removal as ordered and stop-on-failure

**Complexity: 2/10** — ~2 added production lines, 1 file, 8 requirements, 3 existing scenarios (p=4.17)

## Goal

The state-directory spec says a memory store's database and write-ahead and shared-memory files are removed "as one unit," but the same paragraph and the reaper remove them one at a time, in a fixed order, and stop at the first failed removal. A maintainer who reads "one unit" as atomic could reorder or parallelize the removals and leave a database removed while its write-ahead file survives. This plan rewrites that one phrase in the spec, and the two comments in the reaper that repeat the wrong claim, so the documented meaning matches the code. No behavior changes.

## Requirements

1. The state-directory spec paragraph on memory store files states that a store's database, write-ahead, and shared-memory files are removed one at a time, in a fixed order.
2. The spec paragraph states that the first failed removal ends that store's sweep.
3. The spec paragraph keeps the eligibility judgment for the store as a whole, so a store is removed only when the most recently modified of its files is older than the window.
4. The spec paragraph no longer contains the phrase "removed as one unit."
5. The module header comment in `src/memory/directory.ts` says the store's files are removed one at a time, in a fixed order, with the first failed removal stopping the sweep, instead of "removes those files together."
6. The doc comment above `reapStore` in `src/memory/directory.ts` says the same thing, instead of "Removes a store's files together."
7. Every other sentence of the spec paragraph stays byte-for-byte unchanged.
8. No code, signature, constant, or test changes. `STORE_FILE_EXTENSIONS`, `reapStore`, and `reapMemoryStores` keep their current behavior and shape.

## Design decisions

- The fix changes wording, not behavior. The reaper already removes the WAL, then the shared-memory file, then the main file, and stops at the first failed removal, as the existing tests show. The spec and comments are what is wrong.
- The phrase "judged as one unit" stays. Eligibility is decided once per store from the newest modification time, so "one unit" is still true for the judgment, and only the removal wording changes. This follows the spec's own first clause and the reaper's `newestModifiedMs` check.
- The spec replacement happens inside the single phrase "are removed as one unit, and only when" so no other sentence moves. The following sentence already names the order and the stop, so the new phrase repeats it on purpose: a reader who reaches "removed one at a time" sees the stop in the same clause.
- The comment edits follow the wording the spec will use, so the spec and the code describe removal in the same terms.

## Preserved behavior

1. The removal order is the WAL, then the shared-memory file, then the main database file. Negative assertion: the main database file is never removed before the WAL or shared-memory file of the same store. Test: `removes the WAL, then the shared-memory, then the main file of a store older than the window` in `src/memory/directory.test.ts`.
2. A failed removal stops that store's sweep. Negative assertion: after a rejected shared-memory removal, the main database file is not removed and is not attempted. Test: `stops a store at a failed shared-memory removal and keeps its database and shared-memory files` in `src/memory/directory.test.ts`.
3. Eligibility is judged for the store as a whole. Negative assertion: a store whose database is older than the window is not removed while its WAL is recent. Test: `keeps all three files of a store whose database is older than the window while its WAL is recent` in `src/memory/directory.test.ts`.

## Assumptions

1. `product/specs/state-directory.md:5` contains the quoted phrase "are removed as one unit, and only when the most recently modified of them is older than the window."
2. `src/memory/directory.ts:7` contains the quoted phrase "and it removes those files together."
3. `src/memory/directory.ts:82` contains the quoted phrase "Removes a store's files together, but only when the newest of them was last modified before `cutoffMs`."
4. The reaper removes files in the order of `STORE_FILE_EXTENSIONS` (`src/memory/directory.ts:14`), with `for (const extension of STORE_FILE_EXTENSIONS)` at line 88, and a `catch` at line 92 that ends the store's sweep when a removal rejects.
5. The existing test names quoted in Preserved behavior exist at `src/memory/directory.test.ts:174` and `:186`, so the order and stop behavior are already pinned.

## Existing functionality

1. The removal order and stop-on-failure loop in `reapStore`, `src/memory/directory.ts`, identified by `for (const extension of STORE_FILE_EXTENSIONS)` and its `try`/`catch`. The spec and comments are edited to describe this loop, which is not changed.
2. The eligibility check `newestModifiedMs` in `src/memory/directory.ts`, identified by `Math.max(...infos.map((info) => info.mtimeMs))`, which is the basis for the store-wide judgment kept in the spec.
3. The existing order and stop tests named in Preserved behavior, which already fail if the removal order or the stop changes.

## Implementation steps

1. Edit `product/specs/state-directory.md`, the paragraph beginning "Memory store files under `.janissary/memory/`." Replace only the phrase "are removed as one unit, and only when" with "are removed one at a time in a fixed order that stops at the first failed removal, and only when." Leave every other sentence unchanged, including "A memory store is judged as one unit" and the sentence after it. Run `$janissary/scripts/run.mjs check-diff`.
2. Edit the module header comment in `src/memory/directory.ts`, the sentence that ends "and it removes those files together.", so it says the files are removed one at a time, in a fixed order, and a failed removal stops that store's sweep. Keep the rest of the header.
3. Edit the doc comment above `reapStore` in `src/memory/directory.ts`, replacing "Removes a store's files together," with "Removes a store's files one at a time, in a fixed order," and leave the rest of that comment as it is, since its sentences already describe the order and the stop. Make no other edit to the file. Run `$janissary/scripts/run.mjs check-diff`.
4. Confirm `git diff` touches only the spec paragraph and the two comment lines.

No file in `src/` gains a line of code. `src/memory/directory.ts` stays at its current line count, which is well under the 200-line limit.

## User interface

None. The change alters only spec wording and code comments and has no user-visible surface.

## Tests

This plan changes no application behavior and adds no code, so it adds no tests. The existing tests named in Preserved behavior must keep passing without edits. `src/memory/directory.test.ts` is not modified. Per the plan template, no tests of documentation are introduced.

## Out of scope

- The second backlog entry, which covers the failed WAL removal, failed main-file removal, cross-store continuation, and retry cases. It is handled by a separate run.
- Any change to `reapStore`, `reapMemoryStores`, `STORE_FILE_EXTENSIONS`, or the reaper's signature.
- Other specs or comments that mention memory store removal, unless they state the "one unit" removal claim. A repository search found no other spec with that claim.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, which are owned by `update-documentation.md`.
- The pull request description and title.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes with the existing `src/memory/directory.test.ts` cases unchanged.

Manual reading check: open `product/specs/state-directory.md` at line 5 and confirm the phrase reads "are removed one at a time in a fixed order that stops at the first failed removal, and only when," and that "A memory store is judged as one unit" is still in the same sentence. Then open `src/memory/directory.ts`, lines 6 to 7 and the comment above `reapStore` near line 82, and confirm each describes removal one at a time in a fixed order with a failed removal stopping the sweep. Then read `reapStore` at lines 85 to 94 and confirm the loop over `STORE_FILE_EXTENSIONS` and the `catch` match that wording. A failure would show as any remaining "as one unit," "together," or any claim that the files are removed at once, or as a changed line in `reapStore`.
