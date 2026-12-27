# Shorten the overlong-instruction passages in two agent tasks

**Complexity: 2/10** — 3 added lines, 2 edited files, 5 requirements (p=4.02)

## Goal

`npm run lint:agents` reports four `overlong-instruction` warnings: the 295-word and 407-word Step 6 list items in `ai/tasks/feature/build-a-complex-feature.md`, and the 121- and 133-word sentences under “Fix automatically” in `ai/tasks/fix-agent-linter-warnings.md`. Clear all four by splitting those units at sentence boundaries into units under their ceilings, without changing what any passage tells a reader to do, so each step is short enough to act on in one reading.

## Requirements

1. `npm run lint:agents` no longer reports an `overlong-instruction` finding for either edited file — backlog item: “rerun `npm run lint:agents`”.
2. Every resulting list item in the edited Step 6 passage is at most 200 words and every resulting sentence in either edited passage is at most 100 words — backlog item: “split … into steps of at most 200 words” and “divide … into sentences of at most 100 words”.
3. The alternatives and their conditions in `ai/tasks/fix-agent-linter-warnings.md` survive word for word: each split keeps its “or, for …” alternative and its conditions attached to the clause that carried them — backlog item: “Preserve the alternatives and their conditions”.
4. Every numbered reference to a Step 6 item in `ai/tasks/feature/build-a-complex-feature.md` points at the item that now carries the referenced instruction after the splits and renumbering — backlog item: “Update the numbered references throughout the review loop”.
5. Nothing else changes: no words are dropped, added, or reordered apart from the punctuation, capitalization, and item numbers the splits require, and the overlong-instruction rule, its configuration, and every other current lint warning stay as they are.

## Design decisions

- Split the 295-word focused-review item at the sentence boundary before “When the service answers”, giving a request item and a scope-confirmation item.
- Split the 407-word backlog-triage item at the sentence boundaries before “Remove each entry” and before “When the final subplan”, giving a decline-comparison item, a removal-and-risk-bar item, and a record-the-head item. With the focused-review item split in two, that makes Step 6 items 1–9 where they were 1–6.
- Update only the references the renumbering moves: the orchestration decline pointer becomes Step 6 items 3 and 4, “skip to item 6” becomes item 9, resolution reviews “in items 4 and 5” become items 7 and 8, “repeat items 2 through 4” becomes items 3 through 7, “until item 4 finds” and “the way item 4 does” become item 7, the blocked-value handling points at item 2 where that handling now sits, and “items 1 and 4” in the unreviewed-dimension paragraph becomes items 2 and 7. The pointer to Step 6 item 1 from Step 5 does not move, because the focused-review request stays in item 1, and the pointer to item 1 for the review-task rules in the resolution-review item does not move either.
- Divide each flagged sentence in `ai/tasks/fix-agent-linter-warnings.md` into one sentence per alternative at its “— **or**, for …” boundaries, keeping the leading statement in the first sentence, capitalizing each alternative’s first word, and dropping its comma and, where a sentence-initial bold marker would hide that capital, its bold markers as the break requires.
- Do not split by deleting or moving a clause, and do not reword for brevity: the splits land only where the original already has a sentence or alternative boundary, so the reconstructed passages read identically.

## Preserved behavior

1. An orchestrator following Step 6 still requests the focused review, declines later-subplan and out-of-scope backlog entries before any repair, removes below-risk entries, records the PR head before repairs, works the remaining entries, and runs a resolution review only over production-code repairs. Negative assertion: no sentence of the two items changes its words, order, or conditions. Checked by reading the rewritten Step 6 against the original and by the agent linter, because files under `ai/` have no automated tests.
2. A reader of “Fix automatically” still sees the same three alternatives for each of the two bullets, with the same conditions on when each applies. Negative assertion: every alternative’s wording survives intact inside its own sentence. Checked by reading the rewritten bullets against the original.

## Assumptions

1. The linter flags exactly these passages at the configured ceilings: `agent-lint.config.json:22` `"overlong-instruction"` with `sentence_max_words` 100 and `list_item_max_words` 200.
2. The 295-word item is the focused-review request: `ai/tasks/feature/build-a-complex-feature.md:134` “Request a focused review”.
3. The 407-word item is the backlog triage: `ai/tasks/feature/build-a-complex-feature.md:135` “Resynchronize your checkout”.
4. The flagged sentences are the two alternatives bullets: `ai/tasks/fix-agent-linter-warnings.md:32` “That edit only deletes filler” and `ai/tasks/fix-agent-linter-warnings.md:33` “You can state, from reading the whole passage”.
5. Automated tests must not cover files under `ai/`: `ai/guidelines/testing-practices.md:7` “files in the repository's `ai/` tree”.

## Existing functionality

1. The overlong-instruction recipe the fix file itself prescribes: `ai/tasks/fix-agent-linter-warnings.md:169` “split the unit at a clause boundary”.
2. The verification command that reports the warnings: `package.json:29` `"lint:agents"`.
3. The review loop whose Step 6 items are being split: `ai/tasks/feature/build-a-complex-feature.md:130` “## Step 6 — Review and resolve each subplan”.

## Implementation steps

1. In `ai/tasks/feature/build-a-complex-feature.md`, split Step 6 item 1 before “When the service answers” and item 2 before “Remove each entry” and before “When the final subplan”, renumber the following Step 6 items to 9, and update the numbered references named in Design decisions (the orchestration pointer at Step 6 items 3 and 4, the references inside items 2, 3, 4, 5, 7, and 8, and the unreviewed-dimension paragraph), leaving every other word unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/fix-agent-linter-warnings.md`, divide the two sentences under “Fix automatically” at their “— **or**, for …” boundaries into one sentence per alternative, changing only the punctuation and capitalization the sentence breaks require and keeping the bullet marker and indentation. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of files under `ai/`, so the edited instructions are verified by running the agent linter and by reading (see Verification). No new test scenarios apply: the linter run is the check that each resulting unit sits under its ceiling.

## Out of scope

- The remaining `duplicate-block-across-files` warning in `ai/tasks/research/find-*.md` and any other current lint warning: only the four `overlong-instruction` findings in the two named files are in scope.
- Any change to the overlong-instruction rule, `agent-lint.config.json`, or a functional spec: linter behavior and user-visible behavior do not change, only the flagged instruction units are split, so no spec or help documentation update is needed.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Expect exit 0, no error-severity line, and no `overlong-instruction` line naming either edited file; the duplicate-block warning in the research tasks may still print. The lint run needs `agent-lint`’s own audited dependencies installed (`npm --prefix agent-lint install --ignore-scripts` after the package audit) because the root install does not provide them. The edit is incomplete if any overlong line for either file remains.
2. Read the rewritten Step 6 in `ai/tasks/feature/build-a-complex-feature.md` and the “Fix automatically” bullets in `ai/tasks/fix-agent-linter-warnings.md` against the originals (for example with `git diff`). Confirm every sentence survives with the same words, conditions, and order; every Step 6 item number 1–9 exists once; and each numbered reference points at the item carrying the instruction it names. The edit is incomplete if a reference still names an item that no longer carries its instruction, or if any alternative in the fix file lost its condition.
