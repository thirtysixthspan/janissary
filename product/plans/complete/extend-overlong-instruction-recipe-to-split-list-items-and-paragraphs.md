# Extend the overlong-instruction fix recipe to split list items and paragraphs

**Complexity: 2/10** — documentation-only recipe edit with no production lines or files, driven by 10 requirements and 4 verification scenarios (p=3.86).

## Goal

Make the `overlong-instruction` recipe in `ai/tasks/fix-agent-linter-warnings.md` able to clear overlong list-item and paragraph findings, not only overlong sentences, so a fix pass clears a block finding with a meaning-preserving split instead of failing its edit-and-undo cycle and leaving a safe warning unresolved.

## Requirements

1. For an `Overlong sentence` finding, the recipe keeps the current instruction: split the unit at a clause boundary, insert a sentence break there, and change only the punctuation and capitalization the break requires.
2. For an `Overlong paragraph` finding, the recipe instructs splitting the paragraph into two paragraphs at a clause boundary: end the sentence at the boundary, insert the blank line, and capitalize the next word.
3. For an `Overlong list item` finding, the recipe instructs splitting the item into two list items at a clause boundary, using the same marker style and indentation as the original item.
4. In every branch, no words move, nothing is reordered, and no clause is ever deleted to get under a ceiling; only the punctuation, capitalization, blank line, or list marker the split requires changes.
5. In every branch, the split repeats until each resulting sentence, paragraph, or list item sits at or under its effective ceiling as named in the warning message and in `agent-lint/src/rules/overlong-instruction/rule.ts`.
6. The leave-alone outcome stays: a split that would strand a condition, an exception, or a positionally referenced item, including ordered-list numbering a reader relies on, leaves the unit alone and reports it unresolved.
7. The separate meaning review and the scoped rerun in Step 4 of `ai/tasks/fix-agent-linter-warnings.md` stay exactly as they stand, so a block finding still present after a split (same message and count) undoes the edit and stays unresolved.
8. No code changes: `agent-lint/src/rules/overlong-instruction/rule.ts` and `agent-lint/src/rules/overlong-instruction/rule.test.ts` keep passing untouched.
9. The edited task file draws no new warning, and a full `npm run lint:agents` run after the edit exits 0 with no error lines and the same warn lines by rule, file, and message as before the edit apart from line shifts.
10. A manual trace shows one over-ceiling list item and one over-ceiling paragraph each split by the rewritten recipe into halves at or under their ceilings, with no words moved, reordered, or deleted.

## Design decisions

- Branch on the finding type named in the warning message, because the rule already reports sentence, list-item, and paragraph findings with distinct message prefixes and distinct ceilings, so the recipe needs no new classification of its own.
- Keep the sentence branch word for word in substance, because it already clears sentence findings and the backlog entry asks only to extend the recipe to the block findings it cannot reach.
- Split a paragraph with a blank line and a list item with a second marker, because those are the only changes that put each half in its own block for the rule's segmentation while moving no words.
- Repeat the split rather than requiring one split to land both halves under a ceiling, because a block far over its ceiling needs more than one clause boundary and each repeated split is still only punctuation, capitalization, a blank line, or a marker.
- Keep the leave-alone guard, the Step 4.2 meaning review, and the Step 4.3 scoped rerun unchanged, because they are what catch a split that strands a condition, an exception, or a relied-on ordered-list number before anything ships.

## Preserved behavior

1. The rule's messages, ceilings, and reporting positions continue unchanged, and the regression that must never occur is a block or sentence finding disappearing, moving, or changing count because of this edit; the representative existing test `reports fixture paragraphs and list items through the registry at warn with the seven NDJSON fields` in `agent-lint/src/rules/overlong-instruction/rule.test.ts` pins those messages and positions and must keep passing untouched.
2. A sentence at or under its ceiling still draws no sentence finding and a list item or paragraph at or under its ceiling still draws no block finding, pinned by the representative existing test `reports nothing when every sentence sits at or under its ceiling` in `agent-lint/src/rules/overlong-instruction/rule.test.ts`.

## Assumptions

1. The effective ceilings default to 100, 200, and 400 words in `agent-lint/src/rules/overlong-instruction/rule.ts:6`, quoted as `const DEFAULT_SENTENCE_MAX_WORDS = 100;`, `const DEFAULT_LIST_ITEM_MAX_WORDS = 200;`, and `const DEFAULT_PARAGRAPH_MAX_WORDS = 400;`, and the warning messages name the effective ceiling, quoted at `agent-lint/src/rules/overlong-instruction/rule.ts:56` as `` `Overlong list item: ${block.words.length} words (maximum ${listItemMaxWords})` ``.
2. The root configuration enables the rule at the same ceilings in `agent-lint.config.json:21`, quoted as `"overlong-instruction": { "severity": "warn", "sentence_max_words": 100, "list_item_max_words": 200, "paragraph_max_words": 400 }` in substance across lines 21-26.
3. The recipe to extend is the single `overlong-instruction` paragraph at `ai/tasks/fix-agent-linter-warnings.md:167`, quoted as `` `**`overlong-instruction`** — split the overlong unit at a clause boundary.``.

## Existing functionality

1. The rule's branch classification in `agent-lint/src/rules/overlong-instruction/rule.ts:51`, quoted as `const isListItem = isListItemLine(firstLine.slice(firstNonBlankIndex(firstLine)));`, already separates list-item blocks from paragraph blocks and reports each kind with its own message, so the recipe branch reuses that distinction from the message alone.
2. The separate meaning review at `ai/tasks/fix-agent-linter-warnings.md:128` and the scoped single-rule rerun at `ai/tasks/fix-agent-linter-warnings.md:143` already judge every fix by meaning and by the violated rule on the target file, so the extended recipe reuses both unchanged.

## Implementation steps

Rewrite only the `overlong-instruction` recipe paragraph under "Recipes by rule" in `ai/tasks/fix-agent-linter-warnings.md` so it branches by the finding type in the warning message: the sentence branch keeps the current sentence-break instruction; the paragraph branch splits into two paragraphs at a clause boundary by ending the sentence, inserting the blank line, and capitalizing the next word; the list-item branch splits into two items at a clause boundary with the same marker style and indentation. State the shared limits in every branch — move no words, reorder nothing, never delete a clause, change only the punctuation, capitalization, blank line, or list marker the split requires — and state that the split repeats until each resulting unit is at or under its effective ceiling as named in the message and in `agent-lint/src/rules/overlong-instruction/rule.ts`. Keep the leave-alone sentence for a split that would strand a condition, an exception, or a positionally referenced item, extended to ordered-list numbering a reader relies on, and keep the existing sentence deferring to the Step 4.2 meaning review; touch no other paragraph of Step 4, so the scoped rerun and its undo-on-still-present outcome stay exactly as they stand. Keep the new recipe text itself from drawing a new warning: every sentence stays well under the sentence ceiling and the paragraph stays under the paragraph ceiling. After this edit, run `$janissary/scripts/run.mjs check-diff` and fix any failure before moving on.

## Tests

This is a documentation-only change to a playbook under `ai/`, so it adds no automated tests: testing practices forbids automated coverage of files in the repository's `ai/` tree, and no application behavior changes. The existing tests in `agent-lint/src/rules/overlong-instruction/rule.test.ts` must keep passing untouched, which `$janissary/scripts/run.mjs check-diff` and the manual lint comparison below confirm. The traces in Verification cover Requirements 2, 3, 4, and 5 by hand, and the before/after `npm run lint:agents` comparison covers Requirements 8 and 9.

## Out of scope

- Any change to `agent-lint/src/rules/overlong-instruction/rule.ts`, its tests, its fixtures, `agent-lint.config.json`, severities, or ceilings.
- Any change to the Step 4 meaning review, the scoped rerun, the leave-alone list, or the guardrails in `ai/tasks/fix-agent-linter-warnings.md` beyond the one recipe paragraph.
- Any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`; documentation there is owned by `update-documentation.md`.
- Tuning ceilings or splitting units a message does not report.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after the recipe edit and after any test adjustment, expecting a clean pass. Run `npm run lint:agents` before the edit and again after it, expecting exit 0 with no error lines both times and, after the edit, the same warn lines by rule, file, and message as before apart from line shifts, with the edited file drawing no new warning; the pre-edit baseline on this branch is 31 warns including 18 `overlong-instruction` warns and 8 in `ai/tasks/fix-agent-linter-warnings.md`. Trace one over-ceiling list item through the rewritten recipe by hand: choose a clause boundary, end the first item there, start the second item with the same marker and indentation, and count both halves at or under the list-item ceiling named in its message, with every word present in its original order. Trace one over-ceiling paragraph the same way, with a blank line at the boundary and both halves at or under the paragraph ceiling. Read the Step 4.2 review and Step 4.3 scoped-rerun text and the `git diff` for `ai/tasks/fix-agent-linter-warnings.md`: the visible failure is any change outside the one recipe paragraph, any instruction to delete or move words, or a block split that leaves a half over its ceiling; a spec change is not expected because `product/specs/agent-lint.md` already states the unchanged messages and ceilings the recipe now branches on.
