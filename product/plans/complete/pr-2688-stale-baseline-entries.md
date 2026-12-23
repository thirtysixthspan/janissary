# Say that a deleted or renamed test file leaves its baseline entries behind

**Complexity: 1/10** — 0 added production lines, 0 production files, 6 requirements (p=2.95)

## Goal

Resolve the recorded review finding on pull request 2688: "Baseline entries for a deleted or renamed test file stay in the baseline without lint reporting them, which the testing spec does not say." After the correction, a contributor who deletes or renames a recorded test file knows to prune the baseline, and one who prunes for another reason knows why entries for unrelated files disappear.

## Requirements

1. The spec says the entries for a deleted or renamed test file stay until `npx eslint . --prune-suppressions` runs ("They go away only when someone runs `npx eslint . --prune-suppressions`").
2. The spec says lint doesn't report those entries ("`npm run lint` does not exit 2 for them").
3. The spec says a file later created at the old path inherits the counts ("A test file later created at an old path inherits the recorded counts").
4. The spec tells the reader to prune when deleting or renaming a recorded test file (caller direction: "Tell the reader to prune when deleting or renaming a recorded test file").
5. The spec says a prune for another reason also removes such entries ("A contributor who prunes for an unrelated fix also gets removals in the diff that the spec does not explain").
6. The sentences on renamed files, on the baseline only shrinking, and on the known limit are all still true beside the new text (caller direction: "must all read correctly beside it").

## Design decisions

- Correct the spec only. The behavior belongs to ESLint, and the caller's direction rules out a new check, script, or test.
- Replace "A renamed file loses its entries" with the fact that counts belong to a path, because the entries are left at the old path rather than lost.
- Put the new facts in their own paragraph after the one on pruning, so the command is already introduced.
- Introduce the shared `no-restricted-syntax` count as another gap, because it is no longer the only one the section names.

## Preserved behavior

None found

## Assumptions

1. Lint compares counts only for the files it linted: `node_modules/eslint/lib/services/suppressions-service.js:151` `for (const result of filtered)`, version 10.7.0.
2. A file's violations are hidden while they are at or under the count recorded for its path, whatever file the count was recorded for: `node_modules/eslint/lib/services/suppressions-service.js:173` `violationsCount <= suppressionsCount`.
3. A prune drops every entry whose file doesn't exist: `node_modules/eslint/lib/services/suppressions-service.js:120` `if (!fs.existsSync(absolutePath))`.

## Existing functionality

1. The section to correct, which already gives the prune command: `product/specs/testing.md:60` "The baseline only shrinks."

## Implementation steps

1. In the "Test lint baseline" section of `product/specs/testing.md`, correct the renamed-file sentence, say that the baseline shrinks only through a prune, add the paragraph on deleted and renamed files, and reword the opening of the shared-count paragraph. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Restore `product/backlog/pull-request.md` to its empty skeleton and promote this plan. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only plan with no code changes, so it adds no tests. Requirements 1 to 6 are verified by reading the section and by the scratch run under Verification.

## Out of scope

- A check that fails on stale entries.
- Any change to `eslint-suppressions.json`, which names no missing file today.
- The accepted sharing of one `no-restricted-syntax` count.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch project with its own ESLint config and baseline, record a file with two violations and check each statement in the new paragraph:

1. Rename the file and lint. The violations are reported under the new name, and the baseline still holds the old entry.
2. Delete the renamed file and lint. Lint exits 0 and prints nothing about the old entry.
3. Create a file with two violations at the old path and lint. Lint exits 0.
4. Delete that file and run `npx eslint . --prune-suppressions`. The old entry is gone.

The change is incomplete if the section still says a renamed file loses its entries, or if it implies that lint reports every entry that needs a prune.
