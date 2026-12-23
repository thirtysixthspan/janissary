<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* A test file with recorded lint violations can no longer be moved by the namespacing playbook, because its old violations fail lint at the new path and nothing says how to carry them over.

Severity: 4/10, Risk: 5/10

`eslint-suppressions.json` keys its counts by path, so a moved test file starts with none and every recorded violation is reported as an error. `product/specs/testing.md`, under "Test lint baseline", says so and tells the reader to prune, but a prune only drops the old entry. It also says the baseline only shrinks, and it offers `--suppress-rule` only for a newly added rule, so it gives no way to move the counts with the file. `ai/tasks/hygiene/improve-namespacing.md` requires each colocated test to move with its source. It also requires lint to end with 0 errors, forbids `eslint-disable`, allows no change to a test beyond import paths, and limits its edits to the moved files and their importers, which leaves out `eslint-suppressions.json`. No run can meet all of those rules for a group that has a recorded test. The baseline names 316 test files. Groups of three or more sources that this blocks include `src/remote/serve-*`, `src/harness/delegation/run-*`, `src/browser/e2e-*`, and `src/file-navigator/remote/port-*`. The plan, `product/plans/complete/vitest-test-lint-layer.md`, accepted that a renamed file loses its entries, but it doesn't mention this playbook. No test covers the case, and playbooks are checked by reading.

An unattended namespacing run does the whole move, fails at its last check, and undoes the work, or it breaks one of its own rules by editing assertions or the baseline by hand. A person who renames a recorded test has the same choice between fixing every old violation in the rename and an undocumented edit to the baseline. Either makes moves that change no behavior cost more, so files are likely to stay where they are.


* The pull request description says the lint rejects a new `expect` call that carries a literal message, but the rule allows it.

Severity: 3/10, Risk: 2/10

Under "A few behaviors to know when reviewing", the description says "`vitest/valid-expect` keeps the preset's one-argument limit, so a new `expect(value, 'message')` is reported even though Vitest supports it." In version 1.6.28 of `@vitest/eslint-plugin`, the `valid-expect` rule in `dist/index.mjs` returns without a report when `expect` has exactly two arguments and the second is a string literal or a template literal. It reports only a message in another form, such as a variable or a property. The baseline agrees. `scripts/ci-workflow.test.mjs` passes its messages as variables and has 4 recorded `vitest/valid-expect` violations. `src/application-commands.parity.test.ts`, `src/mcp/tts-tool.test.ts`, and `src/plugins/hosts/hosts-values.test.ts` pass template literals and have none. The bullet names no proof, and no case in `src/eslint-test-lint.test.ts` covers a second argument to `expect`. `product/specs/testing.md` doesn't make the claim, so only the description is wrong.

A reviewer approves a restriction that doesn't exist, or objects to it. A contributor who trusts the bullet removes useful failure messages from new tests, and one whose message is held in a variable isn't told that writing it as a template literal passes.
