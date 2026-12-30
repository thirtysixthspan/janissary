# test(agent-lint): cover case hints for .sh and exact-name scripts

**Complexity: 1/10** — no production lines or files, 2 requirements, 2 test scenarios (p=2.76)

## Goal

Pin the case hint for a runner name whose script is found with `.sh` added or by its exact name. The rule gives the right hint today, but both existing cases match a `.mjs` script, the first candidate. A change that took the hint from the first candidate only would pass every test. An author who miscased a shell script's name would then get a plain "not found" message for a script that exists.

## Requirements

1. A test fails when a runner name that differs only in letter case from a `.sh` script is reported without that script's on-disk path. Spec text: "then with `.sh` added" and "When only letter case differs, the hint shows the on-disk script path after the runner's prefix as written".
2. A test fails when a runner name that differs only in letter case from a script with no added extension is reported without that script's on-disk path. Spec text: "then exactly as written", with the same hint sentence.

## Design decisions

- The cases go through the rule and its fixture, because the rule builds the three candidates and the shared check picks the hint. A test of either part alone would miss the other.
- Both cases use the `./scripts/run.mjs` prefix. The existing test already covers how the written prefix carries into the hint, so repeating each case with `$janissary/` would add nothing.
- No production code or spec changes. The rule already does what the spec says.

## Preserved behavior

1. A name that differs only in case from a `.mjs` script gets that script's path as the hint. The hint must never be lost or point elsewhere. Pinned by "adds the on-disk path after the written runner prefix when a name differs only in case" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A name that matches only a directory in another case gets no hint. The directory must never be offered as a script. Pinned by "reports a runner name that matches only a directory, without a case hint" in the same file.

## Assumptions

1. The hint is the first mismatch across all candidates: `agent-lint/src/fs/missing-references.ts:158`, `firstMismatch ??= trial.mismatch`.
2. The candidates are tried in the runner's order: `agent-lint/src/rules/missing-script-reference/rule.ts:54`, `` [`${name}.mjs`, `${name}.sh`, name] ``.

## Existing functionality

1. The helper that returns a fixture line's findings: `agent-lint/src/rules/missing-script-reference/rule.test.ts:36`, `function atLines`. Reuse it.
2. The fixture scripts `scripts/pr-commit.sh` and `scripts/plain`, already named with their exact case: `agent-lint/src/rules/missing-script-reference/fixtures/main.md:21`, `./scripts/run.mjs pr-commit`. No new fixture script is needed.

## Implementation steps

1. **Add the cases.** Append two lines to the end of `fixtures/main.md`, because the tests address the file by line number. Add one test to `rule.test.ts` directly after the existing case-hint test for runner names. Use `$janissary/scripts/run.mjs check-diff` as the build command. The root checks exclude agent-lint, so also run the package's own `test`, `typecheck` and `lint` scripts.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with two new lines at the end of `fixtures/main.md`:

- `Pr-Commit` reports `Script not found: Pr-Commit (case differs from ./scripts/pr-commit.sh)` (1).
- `Plain` reports `Script not found: Plain (case differs from ./scripts/plain)` (2).

The `missing-task-reference` tests stay unedited.

## Out of scope

- Changing how the hint is chosen or which candidates are tried.
- The other entry in the pull request backlog.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

The fixture contains `scripts/pr-commit.sh` and `scripts/plain`. Lines 60 and 61 of `fixtures/main.md` differ from those names in case. The assertions in `rule.test.ts` expect both on-disk paths in the hints. `runnerCandidates` in `runner-names.ts` puts those choices after `.mjs`, and `pendingReport` in `agent-lint/src/fs/missing-references.ts` retains the first mismatch across candidates.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- In `pendingReport`, take the hint from the first candidate only and run the package's tests. Only the new test fails, with both messages missing their hints. If every test passes, the cases don't reach the choice of hint. Restore the code afterwards.
