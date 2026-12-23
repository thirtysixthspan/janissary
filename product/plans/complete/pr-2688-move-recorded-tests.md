# Say how to carry recorded lint violations over when a test file moves

**Complexity: 1/10** — 0 added production lines, 0 production files, 7 requirements (p=3.04)

## Goal

Resolve the recorded review finding on pull request 2688: "A test file with recorded lint violations can no longer be moved by the namespacing playbook, because its old violations fail lint at the new path and nothing says how to carry them over." After the change, a person or an agent who moves a recorded test renames its entry in the baseline, and the move passes lint without hiding anything it broke.

## Requirements

1. The spec says to carry a moved test's entry over by changing its path key in `eslint-suppressions.json` and leaving its rules and counts unchanged (caller direction: "rename the file's path key in eslint-suppressions.json from the old path to the new one and leave its rules and counts unchanged").
2. The spec says why re-recording with `--suppress-rule` is wrong for a move (caller direction: "Unlike re-recording with --suppress-rule, that can't hide a violation the move introduced").
3. The spec's sentences on renames, pruning, and "only shrinks" agree with the new step, and the prune advice for a deleted file stays (caller direction: "so that the sentences about renames, pruning, and "only shrinks" agree with it. Keep the prune advice for a deleted file").
4. The namespacing playbook allows `eslint-suppressions.json` as a touched file, for renaming the moved tests' path keys only (caller direction: "allow eslint-suppressions.json as a touched file for renaming the moved tests' path keys only").
5. The playbook has a step for the rename where its recipe moves tests (caller direction: "add the step where the recipe moves tests").
6. The playbook's final lint check, file lists, and report agree with that step (caller direction: "make its final lint check and any commit or file list agree").
7. The playbook doesn't treat a baseline entry as a hard-coded path that blocks the group (from the finding: "No run can meet all of those rules for a group that has a recorded test").

## Design decisions

- Edit `ai/tasks/hygiene/improve-namespacing.md`. The finding is that the playbook's own rules can't all be met, so the spec alone can't resolve it.
- Put the rename at the end of the playbook's Step 5a, after its `git status` check, because that check expects to see renames and nothing else.
- Make the playbook step apply only when the project has an `eslint-suppressions.json`, because playbooks ship to other projects.
- Forbid adding entries, raising counts, and `--suppress-rule` in the playbook's lint check, beside its ban on `eslint-disable`.
- Leave `ai/tasks/hygiene/improve-modularity.md` alone. Its move relocates only the source file and updates tests in place as importers, and it has no closed list of files that would exclude the baseline.
- Leave `ai/tasks/research/find-namespaces.md` alone. It moves nothing, and its check for hard-coded paths doesn't read the baseline.

## Preserved behavior

None found

## Assumptions

1. ESLint looks counts up by the linted file's own path: `node_modules/eslint/lib/services/suppressions-service.js:154` `if (!suppressions[relativeFilePath])`, version 10.7.0.
2. A file over its recorded count has every violation of that rule reported: `node_modules/eslint/lib/services/suppressions-service.js:173` `violationsCount <= suppressionsCount`.
3. `--suppress-rule` records whatever the file holds when it runs: `node_modules/eslint/lib/services/suppressions-service.js:72` `suppressions[relativeFilePath][ruleId] =`.
4. A prune drops an entry whose file is missing, counts included: `node_modules/eslint/lib/services/suppressions-service.js:120` `if (!fs.existsSync(absolutePath))`.

## Existing functionality

1. The spec section to correct: `product/specs/testing.md:56` "### Test lint baseline".
2. The playbook's list of files it may touch: `ai/tasks/hygiene/improve-namespacing.md:49` "The only files you may touch".
3. The playbook's undo, which already restores the baseline because it is tracked: `ai/tasks/hygiene/improve-namespacing.md:211` `git reset --hard HEAD`.

## Implementation steps

1. In "Test lint baseline" in `product/specs/testing.md`, add a paragraph on moving a recorded test, and correct the sentences on renames, shrinking, and pruning around it. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/hygiene/improve-namespacing.md`, allow the key rename wherever the playbook limits its edits, add the step to 5a, and bring Step 6's lint check and Step 7's report into line. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Remove the resolved entry from `product/backlog/pull-request.md`, leave the other unchanged, and promote this plan. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only plan with no code changes, so it adds no tests. Testing practices also forbids automated tests of files under `ai/`. Requirements 1 to 7 are verified by reading both documents and by the trial move under Verification.

## Out of scope

- Any change to `eslint-suppressions.json`, a lint rule, or source code.
- A script that renames baseline keys.
- Fixing recorded violations.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then move `src/file-navigator/remote/port-git.test.ts`, which has 3 recorded violations, to `src/file-navigator/remote/port/git.test.ts`, fix its import paths, and lint it after each step:

1. With the baseline untouched, lint reports the 3 old violations and exits 1.
2. With the path key renamed, lint exits 0.
3. With one more bare `toHaveBeenCalled()` added, lint reports 4 violations and exits 1.

Revert the move afterwards. Then read the playbook from start to finish as if moving that group. The change is incomplete if any sentence still limits edits to import paths without allowing the key rename, or if the spec still tells a reader to prune after a rename.
