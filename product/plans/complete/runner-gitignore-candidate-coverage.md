# Test an ignored shell script candidate for a runner name
**Complexity: 1/10** — One requirement and one test scenario with no production edits (p=2.32).

## Goal

The review found that “The gitignore test covers a single script path and leaves the runner's alternative candidates untested.” A generated shell script can be absent at lint time. A regression that checks only the first candidate would give its users a false error.

## Requirements

1. For the review case “`./scripts/run.mjs generated` with only `scripts/generated.sh` ignored and all three candidates absent, the result must be empty.” Require exit 0 and empty output and error streams.

## Design decisions

- Add a single ignore pattern to the existing fixture so Git can match the second candidate alone.
- Supply one inline command through the existing file reader callback so the test can assert the entire CLI result.

## Preserved behavior

1. An ignored path must never hide neighboring errors. Keep “skips a gitignored path and reports the missing paths around it” passing.
2. An unignored missing name must still produce a finding at the name. Keep “reports a missing runner name in inline code and in a fence at the name” passing.

## Assumptions

1. The fixture has the runner and no generated scripts. Its ignore file at `agent-lint/src/rules/missing-script-reference/fixtures/.gitignore:1` currently lists only `ignored/`.
2. The second candidate is the shell script, as shown by `agent-lint/src/rules/missing-script-reference/runner-names.ts:87` and its `[\`${name}.mjs\`, \`${name}.sh\`, name]` list.

## Existing functionality

1. Reuse `run` at `agent-lint/src/rules/missing-script-reference/rule.test.ts:21` to exercise the enabled rule with real Git.
2. The `candidates` mapping at `agent-lint/src/rules/missing-script-reference/rule.ts:69` supplies every path to the checker. The `relativePaths.some` condition at `agent-lint/src/fs/missing-references.ts:172` suppresses the finding when any candidate is ignored.

## Implementation steps

1. Add `scripts/generated.sh` to the fixture ignore file and test the inline command in `rule.test.ts`. Expect a silent exit 0. Run `$janissary/scripts/run.mjs check-diff`.
2. Clarify the runner example in `product/specs/agent-lint.md` so readers can predict the result when Git ignores only the shell script. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, run the CLI on the inline command from requirement 1 using the fixture configuration. Assert the exit code and both streams without mocking Git. Checking only the first path would produce a finding and exit 1.

## Out of scope

Changes to the lookup algorithm, other review entries and the PR description.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

The `.gitignore` in `agent-lint/src/rules/missing-script-reference/fixtures/` lists only `scripts/generated.sh` among the three candidates. The fixture has none of those files. The `generated` case in `rule.test.ts` beside `fixtures/` expects exit 0 and two empty streams. In `agent-lint/src/fs/missing-references.ts`, `reportMissingReferences` suppresses a finding if any candidate is ignored.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff` and the agent-lint tests. From the repository root run `git check-ignore -v agent-lint/src/rules/missing-script-reference/fixtures/scripts/generated.mjs agent-lint/src/rules/missing-script-reference/fixtures/scripts/generated.sh agent-lint/src/rules/missing-script-reference/fixtures/scripts/generated`. Only the shell script should appear. An empty result or an additional path would invalidate the test.
