<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The pull request description cites the wrong line of the test-lint module as the source of the title pattern.

Severity: 1/10, Risk: 2/10

Under "Behavior examples", the description's proof for the title report says the text "comes from the pattern at `eslint.test-lint.mjs:52`". That line is now the end of the `restrictedMatchers` list, and the pattern, `AT_LEAST_THREE_WORDS`, sits two lines lower. The repair in `product/plans/complete/pr-2688-soft-and-polled-snapshots.md` added comment lines above it after `product/plans/complete/pr-2688-description-proof-anchors.md` had set the anchor. That earlier plan promises that every transcript names the code or test that proves it, and calls the correction incomplete if a cited line doesn't exist. The case "rejects a title with %s" in `src/eslint-test-lint.test.ts` only counts the reports, as the description says, so this line is the only proof given for the message text. The description's other line references still match.

A reviewer who follows the reference lands on unrelated code and cannot confirm the claim from it, which makes the other references less trusted as well.


* Baseline entries for a deleted or renamed test file stay in the baseline without lint reporting them, which the testing spec does not say.

Severity: 1/10, Risk: 2/10

The "Test lint baseline" section of `product/specs/testing.md` says "The baseline only shrinks", "A renamed file loses its entries", and "One limit is known", which is the shared `no-restricted-syntax` count. ESLint 10.7.0 looks for leftover counts only in the files it linted: `applySuppressions` in its `lib/services/suppressions-service.js` loops over the lint results and never visits an entry in `eslint-suppressions.json` whose file is gone. Deleting or renaming a recorded test file therefore leaves its old entries in place, and `npm run lint` does not exit 2 for them. They go away only when someone runs `npx eslint . --prune-suppressions`, which also drops entries whose file does not exist. Every entry on this branch names an existing file, so nothing is stale today. No test covers the baseline file.

A test file later created at an old path inherits the recorded counts, so new sleeps, bare call checks, or conditionals in it pass lint up to those counts. A contributor who prunes for an unrelated fix also gets removals in the diff that the spec does not explain.
