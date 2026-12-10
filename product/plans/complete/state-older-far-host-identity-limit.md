# State that an older far host sets no harness identity variables

**Complexity: 1/10** — no production code lines or files, 4 requirements, 0 test scenarios (p=2.71)

## Goal

Pull request #2464's description says an older far host "ignores the new fields and just doesn't set the model or effort variables until it's updated". That understates the limit. The far host builds every harness variable itself, `JANISSARY_HARNESS` included, so a far host running a Janissary from before this change sets none of `JANISSARY_HARNESS`, `JANISSARY_MODEL`, or `JANISSARY_EFFORT`. The new delegation guideline stops as blocked when `JANISSARY_HARNESS` is unset, so every playbook delegation from a harness on that host stops, rather than running with the harness's default model and effort as the description implies. The spec's "Harness identity variables" section says remote harness tabs get the variables without naming this version limit either. Stating the real upgrade requirement in both places tells a user on a not-yet-updated remote host why delegation is blocked and what fixes it. Behavior doesn't change.

## Requirements

1. The pull request body's third paragraph replaces the sentence beginning "An older far host ignores the new fields" with one saying an older far host ignores the new spawn-frame fields and, because it builds the harness environment itself, sets none of `JANISSARY_HARNESS`, `JANISSARY_MODEL`, or `JANISSARY_EFFORT`. From the backlog entry: "rewrite the sentence that begins 'An older far host ignores the new fields' to say an older far host ignores the new spawn-frame fields and, because it builds the harness environment itself, sets none of `JANISSARY_HARNESS`, `JANISSARY_MODEL`, or `JANISSARY_EFFORT`".
2. The same sentence says the delegation guideline therefore stops as blocked in a harness on that host until its Janissary is updated. From the backlog entry: "so the delegation guideline stops as blocked in a harness on that host until its Janissary is updated".
3. Every other paragraph and sentence of the pull request body stays exactly as written, and the title is unchanged.
4. `product/specs/harness.md` "Harness identity variables" gains one sentence stating the same limit: a remote harness on a far host running an older Janissary has none of the three variables until that host is updated, so a playbook delegation from it stops as blocked. From the backlog entry: "In product/specs/harness.md, section 'Harness identity variables', add one sentence stating the same limit."

## Design decisions

- Change no code. The version dependence comes from the far host building the variables with its own `harnessSpawnEnv` (Assumption 1, Assumption 2), and the pull request deliberately adds no version gate (Assumption 3). The limit is a deliberate ceiling, so the fix is to state it.
- Place the spec sentence directly after "A remote harness gets them from the far host, which builds them from its own launch.", since that is the sentence the limit qualifies.
- Phrase the spec sentence in user-visible terms (an older Janissary on the far host, a blocked delegation) with no function names or file paths, per the spec conventions.
- Apply the description correction after the push, as the task requires, editing only the one sentence.

## Preserved behavior

None found

## Assumptions

1. The far host builds the harness environment with its own `harnessSpawnEnv`. `src/remote/serve-harness-env.ts:24`: "`harnessSpawnEnv({`" called from `farHarnessEnv` with `model: frame.model, effort: frame.effort`.
2. `JANISSARY_HARNESS` is built in the same place as the model and effort variables. `src/harness/scratch-dir.ts:63`: "`...harnessIdentityEnv(options.name, options.model, options.effort)`". A far host from before this change has no `harnessIdentityEnv`, so it sets none of the three.
3. The near side sends the new fields with no version gate. `src/remote/pty-session.ts:132`: "`...(model !== undefined && { model }),`".
4. The delegation guideline stops when the variable is unset. `ai/guidelines/harness-delegation.md:13`: "`Status: blocked — JANISSARY_HARNESS is unset, so the caller's harness is unknown`".
5. The spec sentence the new one follows. `product/specs/harness.md:461`: "A remote harness gets them from the far host, which builds them from its own launch."

## Existing functionality

1. The "Harness identity variables" section, `product/specs/harness.md:457` "### Harness identity variables", is extended with one sentence.

## Implementation steps

Build command for each step: `$janissary/scripts/run.mjs check-diff`.

1. In `product/specs/harness.md` "Harness identity variables", add the version-limit sentence after "A remote harness gets them from the far host, which builds them from its own launch."
2. After the branch is pushed, read the current pull request body, replace only the sentence beginning "An older far host ignores the new fields" with the corrected sentence, and apply the full body with `gh pr edit --body-file ./temp/pr-body.md`. For example, the third paragraph then reads "… the same way it builds every other harness variable. An older far host ignores the new fields and, because it builds the harness environment itself, sets none of `JANISSARY_HARNESS`, `JANISSARY_MODEL`, or `JANISSARY_EFFORT`, so the delegation guideline stops as blocked in a harness on that host until its Janissary is updated. `janus init`'s Codex shell filter …".

## Tests

Documentation-only plan with no code changes: the edits are a spec sentence and the pull request description, which get no automated tests per [Testing practices](../../../ai/guidelines/testing-practices.md#what-to-cover). Verify by reading them against the code.

## Out of scope

- Adding a protocol version gate or a fallback that builds the variables on the near side for an older far host.
- Changing the delegation guideline's blocked stop.
- Other open backlog entries on this pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `farHarnessEnv` in `src/remote/serve-harness-env.ts` and `harnessSpawnEnv` in `src/harness/scratch-dir.ts` and confirm the far host builds all three variables itself, so an older far host sets none. Read the new sentence in `product/specs/harness.md` "Harness identity variables" and the corrected sentence in the pull request body with `gh pr view 2464 --json body`, and confirm both name all three variables and the blocked delegation. A sentence that still names only the model and effort, or a body whose other paragraphs changed, shows the edit is incomplete.
