# Validate feature-map Git evidence arguments

**Complexity: 4/10** — About 14 added lines across three executable workflows and seven requirements (p=4.94).

## Goal

Keep feature-map evidence reads confined to the intended commits and repository paths. The recorded finding identifies revision fields, paths, and symbols drawn from memory notes and plans as inputs that need validation before Git inspection.

## Requirements

1. “Require a stored SHA to be exactly one full object ID for this repository” before passing it to Git. An absent field still permits legacy verification.
2. “Verify it resolves to a commit” before using a supplied ID for ancestry or content checks.
3. “Split refs into their checkout-relative path and anchor” and reject malformed or escaping paths.
4. “Pass all data as literal argument values with proper argument boundaries and Git pathspec handling.” Paths with spaces and symbols with punctuation must still identify their exact evidence.
5. “Apply the same rule to deferred refs” in the builder and orchestrator post-publication checks.
6. “Preserve committed evidence requirements” for fresh seeds, retained records, historical source-plan references, and published work.
7. “Continue past an invalid fact.” Valid facts remain eligible for verification when another candidate has invalid evidence.

## Design decisions

- Keep the argument rules in the seeder's verification section, which already owns the repository evidence and record format. Link to those rules from the builder and orchestrator checkpoints. [Assumption 1](#assumptions)
- Use the checkout's storage object format and a repository commit lookup. Compare the returned commit ID to the supplied ID so a full ID for a tag cannot stand in for its target.
- Check the exact committed tree entry and read the blob or use a fixed-string search. Keep ref anchors separate from Git path arguments, including when resolving a historical source-plan move.

## Preserved behavior

1. Filtered exports include every matching record in full. Validation of individual facts must never turn that export into a limited search. Keep `returns every match with its full content when there are more than 50` in `src/memory/actions.test.ts` passing.
2. A read of a missing store leaves it absent. Evidence validation must never create a store. Keep `does not create the store on an export call for a well-formed id` in `src/memory/actions.test.ts` passing.

## Assumptions

1. `ai/tasks/feature/create-a-feature-map.md:21` says “verify each Git-backed claim and its repository references against that commit.” These checks can share one repository argument rule.
2. `ai/guidelines/shared-memory.md:5` defines refs as `path` or `path#symbol`. The `#` delimiter divides the path from the symbol or section.
3. `ai/tasks/feature/build-a-feature.md:65` says “Keep the ref's section anchor, if any.” The historical read can keep validating the same anchor when changing paths.
4. `ai/tasks/feature/build-a-complex-feature.md:102` says “verify each accepted candidate and its refs at that published SHA.” Deferred checks already have a publication checkpoint.

## Existing functionality

1. `ai/tasks/feature/review-pull-request.md:65–72` checks hexadecimal revision input before using `git rev-parse --verify`. Reuse that ordering with the stricter full-ID rule.
2. `ai/tasks/feature/review-pull-request.md:122` places the `git grep` pattern after `-e` and uses `--` to delimit path arguments.
3. `ai/tasks/feature/build-a-complex-feature.md:64` uses `git --literal-pathspecs diff` for the exact source-plan move. Keep the exact rename check and pass the validated paths separately.

## Implementation steps

1. Update `ai/tasks/feature/create-a-feature-map.md` under Verify the facts and Reconcile the map. Specify the stored SHA syntax and type checks, checkout-relative ref parsing, exact committed file reads, literal argument handling, and what happens when evidence is invalid. Run `$janissary/scripts/run.mjs check-diff`.
2. Apply the shared rule in `ai/tasks/feature/build-a-feature.md` during Step 2a, immediate fact verification, and Step 7. Apply it to the source-plan move check and deferred checks in `ai/tasks/feature/build-a-complex-feature.md`. Resolve the promotion parent to a verified commit ID and keep the original map key. Run `$janissary/scripts/run.mjs check-diff`.
3. Update shared agent memory in `product/specs/agent-guidance.md` and feature-map creation in `product/specs/task-picker.md` with the evidence acceptance rule. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

These Markdown workflows have no new automated tests. Read the edited sections and follow their references for these cases.

- **Invalid revision** (1, 2, 7). Follow a symbolic or shortened revision, multiple `SHA:` fields, and a full ID for a non-commit. Confirm that failed checks skip the affected evidence and the next fact can still be verified.
- **Path with spaces** (3, 4). Walk a committed file with a space or wildcard character in its name and confirm the check addresses that exact file. Walk an absolute path and a path containing a parent segment and confirm both fail before file inspection.
- **Punctuation in a symbol** (3, 4). Use `read(path)` as the anchor of a ref. Check that the symbol is searched literally and is separate from the path.
- **Historical source-plan reference** (1, 2, 3, 6). Walk an ordinary citation from before the promotion, including a legacy record with no `SHA:`. Confirm the historical and current evidence checks use the same anchor at the original and completed paths respectively.
- **Deferred refs after a retry** (4, 5, 6, 7). In standalone Step 7, follow the PR opener's Step 4 push through a failed attempt and a successful transport retry. Follow a later screenshot commit and confirm evidence is checked at the implementation commit captured after the successful push. Then exhaust the standalone push retries and confirm there is no deferred write, even if the remote branch already exists. In complex Step 5, advance the existing PR branch and follow a successful push after the rebase and diff checks. Check one valid ref and an invalid ref on a different candidate at the new published implementation commit. Verify a plan move against that commit's first parent and confirm only the verified candidate can be reconciled.
- **Standalone committed evidence** (2, 6, 7). Walk a candidate found in local changes only and a stale stored record. Confirm the local-only fact cannot be recorded and a retained record can be corrected from independently verified committed evidence.

## Out of scope

- Deferred refs that need remapping when a work-unit plan moves, deferred create reporting, and PR description citations. Each has its own recorded finding.
- Memory storage, export behavior, and command help.

## Verification

Run `npm --silent run check:diff -- --quiet` and `git diff --check`. Follow the six reading checks from the seeder, builder, and orchestrator, and confirm both specs describe the same evidence rules. Confirm the PR backlog retains the other three entries byte-for-byte.
