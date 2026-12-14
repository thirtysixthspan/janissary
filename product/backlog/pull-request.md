<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Implement the sentence and list-item ceilings the overlong-instruction rule already accepts, which currently do nothing.

Existing Issue: The rule validates `sentence_max_words` and `list_item_max_words` and the branch carries a tested `sentenceUnits`, yet `check` reads only `paragraph_max_words` and skips every list-item block, so two of its three options silently change nothing and a long sentence or list item is never reported. Severity: 7/10

Existing Risk: 6/10 - An author who configures `sentence_max_words` believes long sentences are capped, ships an instruction nobody can absorb in one reading, and the unused unit splitter drifts away from the rule it was written for.

Proposal Risk: 2/10 - The work reuses an existing tested splitter inside the existing block loop; the plausible failure is a misplaced line or column for wrapped units, which colocated tests pin.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2547 "implement the sentence and list-item ceilings the overlong-instruction rule already accepts". In agent-lint/src/rules/overlong-instruction/rule.ts add `DEFAULT_SENTENCE_MAX_WORDS` and `DEFAULT_LIST_ITEM_MAX_WORDS` beside `DEFAULT_PARAGRAPH_MAX_WORDS` (100 and 200 keep a sentence/list/paragraph scale), read them through `numericOption`, and replace the list-item `continue`: for a block whose first line is a list item compare `block.words.length` with the list-item ceiling and report at `block.firstLine` and `block.firstNonBlankColumn`, and for every block call `sentenceUnits(file.text, block.firstLine)` from `./sentence-units.js`, reporting each unit whose `words.length` exceeds the sentence ceiling at `unit.line` and `unit.column` with a message naming the count and the maximum. `sentenceUnits` already finds the block's last line and strips per-line markers, so pass the whole file text rather than `block.text`, and keep the paragraph check unchanged for non-list blocks. Add colocated cases to agent-lint/src/rules/overlong-instruction/rule.test.ts for a long sentence, a wrapped sentence reported at its true line and column, a flush and an indented long list item, and a sentence inside a list item; the existing fixture and option-validation tests must keep passing, and `sentence-units.ts` with its own tests should need no change.


* Enable the overlong-instruction rule in the repository's own agent-lint configuration so it runs on the guidance it targets.

Existing Issue: `overlong-instruction` is registered at warn, but the root agent-lint.config.json lists only the other eleven rules, and a rule absent from `rules` never runs, so `npm run lint:agents` never applies the new rule to ai/**/*.md or AGENTS.md. Severity: 4/10

Existing Risk: 4/10 - The rule is exercised only by its own fixtures and never against the repository's real instruction files, so a false positive or crash waits until someone enables it later, and the feature delivers no value in this repository meanwhile.

Proposal Risk: 1/10 - One warn entry in a JSON configuration cannot fail a run or change output for an already-clean file, and the ceilings are configurable if the tree is noisy.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2547 "enable overlong-instruction in the repository's agent-lint configuration". Add `"overlong-instruction": { "severity": "warn" }` to the `rules` object in agent-lint.config.json at the repository root beside the other warn rules, then run the built linter over ai/**/*.md and AGENTS.md as `npm run lint:agents` does. If the default ceilings flood the output, tune `paragraph_max_words`, `sentence_max_words`, or `list_item_max_words` in that entry rather than leaving the rule off, since warn hits do not fail the run. No source change is required: agent-lint already reads the root configuration, and agent-lint/src/run-cli.test.ts pins the default severity map.


* Update the agent-lint specification and README for the twelfth rule and its three options.

Existing Issue: product/specs/agent-lint.md still says only duplicate-block-across-files accepts options and describes overlong instructions as sentence units alone, while agent-lint/README.md still says the release has eleven rules, so neither document mentions the new rule's paragraph check or any of its options. Severity: 3/10

Existing Risk: 3/10 - A reader who configures agent-lint from these documents never discovers the rule, and one who tries an option the spec says no other rule accepts gets a config error they cannot explain.

Proposal Risk: 1/10 - Documentation edits change no behavior, and each count is checkable against agent-lint/src/rule-registry.ts.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2547 "document the overlong-instruction rule, its options, and its default severity". In product/specs/agent-lint.md, rewrite the Configuration file lookup sentence that counts seven error and four warn rules so it describes the built-in defaults (the registry now has seven error and five warn defaults), replace the Configuration section's claim that only duplicate-block-across-files accepts options with the three overlong options (`sentence_max_words`, `list_item_max_words`, and `paragraph_max_words`, each a positive integer, with `paragraph_max_words` defaulting to 400), and expand the Overlong instructions section to cover paragraph and list-item units, the report position and message for each ceiling, and the block-splitting behavior at indented list markers. In agent-lint/README.md, change "This release has eleven rules" to twelve, add an `overlong-instruction` entry to the Rules list and to the configuration example, and fix the sentence that says only duplicate-block-across-files accepts options. Describe each option as the code implements it, and say plainly when an option is accepted but not yet enforced rather than documenting behavior the code lacks.
