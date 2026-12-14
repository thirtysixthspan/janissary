# Overlong instruction 8 — document the rule in the README, the spec, and the fix task

**Complexity: 5/10** — ~70 added documentation lines across 3 files, 5 requirements and 13 verification checks (p=5.33).

Source plan: `./product/plans/complete/add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading.md`. Depends on: `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-7-enable-in-root.md`.

## Goal

Land the three companion updates the rule needs in one change: the README's rule section and every count or enumeration it carries, the spec's "Overlong instructions" subsection and its warn count, and the fix-warnings task's recipe plus its warn count. The landing run is already green after the previous subplan, so these edits are documentation that must keep `npm run lint:agents` exiting 0 with no new warning: the one edited instruction file (`ai/tasks/fix-agent-linter-warnings.md`) still draws exactly the warn lines it drew before, and the README and spec are outside the linter's file list.

## Requirements

1. `agent-lint/README.md` gains a `### \`overlong-instruction\`` section in the existing "Explanation / It reports / It does not report" shape, stating the three units and the option each is measured against with its default, the sentence masking, the no-suppression behavior, the reported positions, and the three exact messages, and naming the catalogue entries it implements as provenance: "Overlong sentences", "Overlong list-item rule", and "Oversized prose block / wall of text" in `research/lint-rules.md`. No Sources paragraph is copied in; most rules carry none, and the catalogue entries hold their URL lists (source Requirement 24).
2. The same README change corrects every rule count and warn enumeration it carries (source Requirement 25):
   - the opening summary gains the new check and its purpose clause;
   - the "Run it in this repository" expectations name five warn rules and the new rule's three pinned options;
   - the stand-alone section's warn list gains it;
   - the `--file` default-severities list gains it as `warn`;
   - the configuration example gains its entry with all three options at their defaults, matching the root config's entry;
   - the configuration prose that today says only `duplicate-block-across-files` accepts options now covers both option-bearing rules, with the stale "Only" sentence corrected;
   - the output-format position list gains the overlong positions: the first non-blank character of an overlong list item or paragraph, and the first character of an overlong sentence;
   - the rule count becomes twelve, including the standalone "This release has eleven rules." sentence.
3. `product/specs/agent-lint.md` gains an "Overlong instructions" subsection after "Generic instructions" stating the three units, the thresholds and their defaults, the masking, the no-suppression behavior, and the exact messages (`Overlong sentence: <n> words (maximum <option>)`, `Overlong list item: <n> words (maximum <option>)`, and `Overlong paragraph: <n> words (maximum <option>)`, where `<option>` is the effective ceiling as a number), and its hardcoded counts are corrected: seven error rules unchanged, and "the four it sets to warn" in the configuration-lookup section becomes five. The Configuration section's option list names the three overlong options beside the duplicate-blocks ones, so the spec never documents a rule as optionless (source Requirement 26).
4. `ai/tasks/fix-agent-linter-warnings.md` gains an `overlong-instruction` recipe under "Recipes by rule" prescribing a split at a clause boundary: insert a sentence break and change only the punctuation and capitalization the break requires, move no words, reorder nothing, and never delete a clause. The task's existing separate meaning review applies to each resulting unit, and its leave-alone guardrails apply unchanged when a split would strand a condition, exception, or positionally referenced item; such a unit stays unresolved. The same edit corrects its "four rules run at warn severity" sentence to five (source Requirement 27).
5. The edited instruction file draws no new warning: `npm run lint:agents` before and after the edits reports the same warn lines by rule, file, and message apart from shifted line numbers, with `overlong-instruction` still at exactly the 19 subplan 7 recorded (9 `Overlong sentence`, 9 `Overlong list item`, 1 `Overlong paragraph`) and no error line in either run. New prose that draws a warning is shortened rather than accepted.

## Design decisions

- Follow each document's existing shape rather than invent one: the README section goes after `generic-instruction` and before `## Sources`, mirroring its sibling rule sections; the spec subsection goes after "Generic instructions" at the end of the per-rule prose; and the fix-task recipe goes after `generic-instruction` and before `duplicate-instruction`, keeping the `Any other warn-severity rule` catch-all last.
- Correct counts by searching for each number word and each warn enumeration in the file rather than by memory. The README carries the same warn list four times on three lines (`agent-lint/README.md:14` twice, `:26`, and `:54`) plus its config example, so a missed spot is likely otherwise.
- Place the README example's `overlong-instruction` entry after `duplicate-block-across-files` and before `filler-phrase`, matching the root config order subplan 7 sets, and keep its three options at their defaults so the example and the root config stay identical.
- Quote the rule's three messages verbatim in the README section and the spec subsection, with `<option>` resolved to the effective numeric ceiling rather than the option name: the source plan's example `Overlong sentence: 152 words (maximum 100)` shows the number, so `maximum sentence_max_words` is wrong.
- Name the three catalogue entries in prose as the section's provenance. Do not copy their Source URL lists into the README's `## Sources`, which stays as it is.
- The recipe's split rule: split at a clause boundary so each resulting unit is still a complete instruction, change only the punctuation and capitalization the break requires, move no words, and never delete a clause to get under the ceiling. If a split would strand a condition, exception, or positionally referenced item, leave the unit alone and report it unresolved; the task's existing meaning review and leave-alone list then apply unchanged.

## Preserved behavior

None found.

## Assumptions

1. The README states the rule count at `agent-lint/README.md:136` "`This release has eleven rules.`".
2. The README's opening summary at `agent-lint/README.md:3` lists every rule's purpose in one sentence.
3. The README's warn lists sit at `agent-lint/README.md:14` twice (the run expectations and the root-config description), `:26` (the stand-alone run), and `:54` (`--file` defaults).
4. The README's configuration example is the JSON block at `agent-lint/README.md:66-91`.
5. The "Only `duplicate-block-across-files` accepts options in this release" sentence is at `agent-lint/README.md:95`.
6. The output position list is at `agent-lint/README.md:108`.
7. The spec's count sentence is `product/specs/agent-lint.md:7` "`the four it sets to warn run at warn`".
8. The spec's per-rule sections run through the end of the file at `product/specs/agent-lint.md:97` "`A listed generic instruction in prose is reported...`".
9. The fix task's count sentence is `ai/tasks/fix-agent-linter-warnings.md:95` "`In the current \`agent-lint.config.json\`, four rules run at warn severity.`".
10. The fix task's recipes are the bold rule entries after "Recipes by rule" at `ai/tasks/fix-agent-linter-warnings.md:159`, from `:161` through the catch-all at `:179`.
11. The root config is the authority for the README example and its pinned options: `agent-lint/README.md:79` "`\"duplicate-block-across-files\": {`" duplicates `agent-lint.config.json:13` "`\"duplicate-block-across-files\": {`" today, and subplan 7 adds `overlong-instruction` beside it at that anchor with all three options at their defaults.

## Existing functionality

1. The README's rule-section shape, to extend in place — `agent-lint/README.md:138` "`### \`broken-relative-link\``" with its `Explanation:` / `It reports:` / `It does not report:` paragraphs starting at `:140`.
2. The spec's per-rule sections, to follow for the new subsection — `product/specs/agent-lint.md:93` "`### Generic instructions`".
3. The fix task's per-rule recipes, to follow for the new one — `ai/tasks/fix-agent-linter-warnings.md:161` "`**\`filler-phrase\`**`" through the catch-all at `:179`.
4. The catalogue entries that supply the section's provenance and sources — `research/lint-rules.md:758` "`### Overlong sentences`", `:660` "`### Overlong list-item rule`", and `:99` "`### Oversized prose block / wall of text`".

## Implementation steps

Each step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm run lint:agents` from the repository root, which must still exit 0 with no new warn line. `lint:agents` lints `ai/**/*.md` and `AGENTS.md`, so it checks the fix-task edit; the README and spec are outside its file list and are checked by reading. Subplan 7 already installed agent-lint's dependencies and enabled the rule, so nothing is installed here.

1. Edit `agent-lint/README.md`: add the rule section after `generic-instruction` and correct the summary, the four warn lists on three lines, the config example, the options sentence, the position list, and the rule count. Run the build commands above.
2. Edit `product/specs/agent-lint.md`: add "Overlong instructions" after "Generic instructions", change "four" to "five" in the configuration-lookup sentence, and add the three overlong options to the Configuration section's option list. Run the build commands above.
3. Edit `ai/tasks/fix-agent-linter-warnings.md`: add the recipe after the `generic-instruction` recipe and change "four rules run at warn severity" to five, then confirm the before-and-after `npm run lint:agents` warn lines are unchanged apart from line shifts. Run the build commands above.

## Tests

No automated test. This is a documentation-only change, and `ai/` files get no automated coverage by the testing practices. Verify by reading the three edited files against requirements 1–5: every stale count is corrected, the README example matches the root config, the spec and fix task state the same behavior the rule implements, and the before-and-after `npm run lint:agents` warn lines match by rule, file, and message.

## Out of scope

- Splitting the 19 warned instruction units the enabled rule reports.
- Any page under `documentation/user-documentation/` or `documentation/developer-documentation/`; the README and spec are the rule's own documents.
- Changing the rule, its thresholds, or the root configuration.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and then `npm run lint:agents` from the repository root, expecting exit 0, no error line, and the same warn lines as the pre-edit run by rule, file, and message (line numbers may shift), with `overlong-instruction` still at 19 (9 sentences, 9 list items, 1 paragraph). Read `agent-lint/README.md`, `product/specs/agent-lint.md`, and `ai/tasks/fix-agent-linter-warnings.md`: a remaining "eleven rules", a warn list or "four warn" enumeration still missing the rule, or the "Only `duplicate-block-across-files` accepts options" sentence is the visible failure, as is a README example that disagrees with `agent-lint.config.json` or a message written with the option name where the number belongs. The fix-task recipe must say split at a clause boundary, move no words, and never delete a clause, and must defer to the task's existing meaning review when a split would strand a condition, exception, or positionally referenced item.
