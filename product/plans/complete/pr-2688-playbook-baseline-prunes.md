# Let playbooks that change tests keep the lint baseline in step

**Complexity: 1/10** — 0 added production lines, 0 production files, 9 requirements (p=3.20)

## Goal

Resolve the recorded review finding on pull request 2688: "The feature-removal playbook deletes and edits tests but does not allow or mention pruning the new lint baseline, so a removal leaves stale entries behind or fails lint with no permitted fix." An earlier repair fixed the same conflict in the namespacing playbook only. This one settles every playbook under `ai/tasks/`, so a run that changes a recorded test can finish with lint green and no stale entries, without breaking its own rules.

## Requirements

1. The feature-removal playbook allows `eslint-suppressions.json` to change, and only through `npx eslint . --prune-suppressions` (caller direction: "Allow eslint-suppressions.json to change only through `npx eslint . --prune-suppressions`").
2. It says when to prune: after deleting a recorded test, or after an edit removes a recorded violation (caller direction: "say when to run it").
3. Its file limits, verification, and report agree with that step, and the prune needs no question to the user (caller direction: "make the file limits, verification, and report agree").
4. Its verification catches a leftover entry for a deleted test, which lint doesn't report (from the finding: "neither the fast check nor the full lint in Step 9 reports the leftover entry").
5. Every playbook under `ai/tasks/` that can delete, move, or edit a test file is checked for a rule that forbids the prune or the rename (caller direction: "Settle the whole class in this one repair").
6. Each playbook with a real conflict allows the baseline change in one or two sentences and points at the "Test lint baseline" section of `product/specs/testing.md` (caller direction: "one or two sentences each, and point at the 'Test lint baseline' section").
7. Playbooks without a conflict are unchanged (caller direction: "Edit only those with a real conflict").
8. Every edit applies only when the project has an `eslint-suppressions.json` (caller direction: "word the edits conditionally").
9. The conflict-resolution playbook also allows conflict markers in the baseline to be resolved, since its closed file list would otherwise forbid that.

## Design decisions

- Count a conflict as real when a playbook can change a test and also has a closed file list that leaves the baseline out. A rule that lets the run add a file by updating its own plan isn't a conflict.
- Edit these nine playbooks:
  - `ai/tasks/feature/remove-an-existing-feature.md`: its list of changeable files is closed, and its third forbidden rule requires a question for anything else.
  - `ai/tasks/feature/build-a-feature.md`: it changes the files it lists and "nothing else", and stops when the plan missed a file.
  - `ai/tasks/fix-a-bug.md`, `ai/tasks/work-an-issue.md`, and `ai/tasks/resolve-technical-debt.md`: each lists its files and ends with "nothing else".
  - `ai/tasks/workspace/fix-build.md`: it changes implementation and tests "and nothing else", and must get the full lint green.
  - `ai/tasks/workspace/resolve-conflicts.md`: it lists its files and ends with "nothing else", and must get the full lint green.
  - `ai/tasks/hygiene/update-package.md`: its fixes may touch only "the files the errors point at", and ESLint's leftover-suppressions message names no file.
  - `ai/tasks/hygiene/update-package-outside-range.md`: it has the same rule, and its Step 10 reverts any other change on disk.
- Leave `ai/tasks/feature/work-pull-request-issue.md` alone. It lists allowed edits without closing the list, and its first forbidden rule lets a run add a file to its plan. The repair in `product/plans/complete/pr-2688-allow-bare-called-once.md` changed the baseline under those rules.
- Outside the feature-removal playbook, allow the rename of a moved test's entry as well as the prune, because those playbooks can move a test.
- In the feature-removal playbook, run the prune only once the step's other lint errors are fixed. A test that doesn't parse reports no violations, so a prune at that moment would drop its counts.

## Preserved behavior

None found

## Assumptions

1. The baseline holds only `*.test.*` files, so a playbook that never changes a test can't make it stale: `eslint.test-lint.mjs:92` `files: ['**/*.test.{ts,tsx,mjs}']`.
2. Lint exits 2 on leftover suppressions, and its message names the option to run and not the file: `node_modules/eslint/lib/cli.js:503` "There are suppressions left that do not occur anymore."
3. A prune drops an entry whose file is missing: `node_modules/eslint/lib/services/suppressions-service.js:120` `if (!fs.existsSync(absolutePath))`.

## Existing functionality

1. The rules the playbooks point at: `product/specs/testing.md:56` "### Test lint baseline".
2. The allowance an earlier repair gave the namespacing playbook: `ai/tasks/hygiene/improve-namespacing.md:49` "The only files you may touch".
3. The feature-removal playbook's revert, which already restores the baseline because it is tracked: `ai/tasks/feature/remove-an-existing-feature.md:228` `git checkout -- .`.

## Implementation steps

1. In `ai/tasks/feature/remove-an-existing-feature.md`, allow the prune in the opening paragraph, the "Allowed" list, and the third forbidden rule. Add the prune to Step 7, a check for leftover entries to Step 9, and a line to the Step 11 report. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In the other eight playbooks named above, add the allowance beside the rule that closes the file list. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Restore `product/backlog/pull-request.md` to its skeleton and promote this plan. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only plan with no code changes, so it adds no tests. Testing practices also forbids automated tests of files under `ai/`. Requirements 1 to 9 are verified by reading the playbooks against the spec.

## Out of scope

- Any change to a lint rule, source file, test, or baseline entry.
- Any change to `product/specs/testing.md`, which already describes the prune and the rename.
- A script that prunes the baseline or checks it for missing files.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read each edited playbook from start to finish against the "Test lint baseline" section, as a run that deletes a recorded test and as a run that fixes a recorded violation. The change is incomplete if any rule in it still forbids the prune, if a sentence assumes the baseline exists, or if a sentence allows an entry to be added or a count raised.
