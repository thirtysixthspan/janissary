# Describe the playbooks' new lint-baseline permission in the #2688 description

**Complexity: 1/10** — 0 added production lines, 0 production files, 7 requirements (p=3.04)

## Goal

Resolve the recorded review finding on pull request 2688: "The pull request description never says that the change also edits ten agent playbooks, including new permission for their runs to change the lint baseline." After the correction, a reviewer learns from the "What" section that unattended runs may now change `eslint-suppressions.json`, why, and within what limits.

## Requirements

1. The "What" section says that playbooks which can move, delete, or edit tests may now update `eslint-suppressions.json` (from the finding: "do not mention a playbook or `ai/tasks/`").
2. It gives the reason: their closed file lists would otherwise leave a run stuck on the baseline, or leave stale entries (caller direction: "why").
3. It states what each playbook may do, including where they differ (caller direction: "state the limits exactly as they are, including where they differ").
4. It says that no playbook may add an entry or raise a count (caller direction: "never adding an entry or raising a count").
5. It says that the change goes beyond the original plan and came out of review (caller direction).
6. It says that the playbooks ship in the package, and that reading them is their only check (from the finding: "the changed playbooks also reach other projects" and "reading them is the only check they get").
7. It gives no count of changed files and cites no commit SHA (caller direction).

## Design decisions

- Change the description only. The playbooks already say what the repairs intended.
- Put the text at the end of the "What" section's prose, before "A few behaviors to know when reviewing", because it is a separate part of the change and not a lint behavior.
- Name each playbook beside its limit. The limits differ, so a general sentence would be wrong for some of them.

## Preserved behavior

None found

## Assumptions

1. Five playbooks allow a prune or the rename of a moved test's entry, and name nothing else: `ai/tasks/feature/build-a-feature.md:3`, `ai/tasks/fix-a-bug.md:3`, `ai/tasks/work-an-issue.md:3`, `ai/tasks/resolve-technical-debt.md:5`, and `ai/tasks/workspace/fix-build.md:3`, each with "to prune it with `npx eslint . --prune-suppressions` or rename a moved test's entry".
2. The conflict playbook allows the same two changes and the resolution of conflict markers: `ai/tasks/workspace/resolve-conflicts.md:3` "beyond resolving conflict markers in it".
3. The namespacing playbook allows only the rename: `ai/tasks/hygiene/improve-namespacing.md:49` "rename **only that test's path key** and leave its rules and counts unchanged".
4. The feature-removal playbook allows only the prune: `ai/tasks/feature/remove-an-existing-feature.md:17` "change that file in no other way".
5. The two package-update playbooks allow only the prune, and only when lint reports leftover suppressions: `ai/tasks/hygiene/update-package.md:119` and `ai/tasks/hygiene/update-package-outside-range.md:156`, each with "lint reports leftover suppressions".
6. The package ships the playbooks: `package.json:98` `"ai",`.
7. The original plan, `product/plans/complete/vitest-test-lint-layer.md`, mentions no playbook.

## Existing functionality

1. The rules the playbooks point at: `product/specs/testing.md:56` "### Test lint baseline".
2. The repairs that changed the playbooks: `product/plans/complete/pr-2688-move-recorded-tests.md` and `product/plans/complete/pr-2688-playbook-baseline-prunes.md`.
3. The description is applied from a file after the push: `ai/tasks/feature/work-pull-request-issue.md:145` `gh pr edit <reference> --body-file ./temp/pr-body.md`.

## Implementation steps

1. Read each changed playbook's diff against `master` and settle its limit. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Restore `product/backlog/pull-request.md` to its skeleton, promote this plan, then commit and push. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the text to the description and apply it with `gh pr edit --body-file`, leaving every other paragraph unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only plan with no code changes, so it adds no tests. The requirements are verified by reading the live description against the playbooks.

## Out of scope

- Any change to a playbook, source file, test, spec, or lint configuration.
- The other sections of the description and the title.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the live description beside `git diff origin/master...HEAD -- ai/`. The correction is incomplete if a changed playbook is missing, if a stated limit differs from the playbook's own words, or if any other paragraph of the description changed.
