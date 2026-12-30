# Correct script reference boundaries and review examples
**Complexity: 5/10** — ~52 added lines, 4 files, 7 production requirements (p=5.66)

## Goal

Resolve the grouped review of missing script references so authors get diagnostics for the full script name and reviewers can trace the examples to the enabled rule.

## Requirements

1. Skip a bracket glob in code such as `bash scripts/gone.sh[12]` ("bracket globs").
2. Report the full repeated ending in `scripts/setup.sh.sh` ("repeated extensions").
3. Follow a configured ending through a different ending and back to the first, as in `tools/x.sh.mjs.sh` ("repeated extensions").
4. Read the runner name after `LOG=$(basename "$(pwd)")` ("nested substitutions").
5. Skip an import in a separate code span after a Node example ("separate code spans").
6. Report a missing import passed through `--eval=` ("attached Node flags").
7. Report a missing require passed through `--print=` ("attached Node flags").
8. Keep one lookalike that exercises the prefix check ("redundant lookalike tests").
9. Demonstrate a whole default compound path in a diagnostic ("configured suffixes").
10. Show that an explanatory sentence can yield a name ("sentences read as commands").
11. Show that an unknown prefix can hide a name ("leading words").
12. Test a missing quoted first argument ("first arguments").
13. Explain how trailing periods affect candidate lookup ("trailing periods").
14. Test the plain message for an installation-only case mismatch ("installation hints").
15. Limit the baseline claim to what the registry establishes ("baseline transcript").
16. Identify the CLI entry point and output assertion ("screenshots").
17. Distinguish CI configuration from a run result ("CI result").
18. Verify clean examples with the rule enabled ("clean-config proof").

## Design decisions

- Match a closed bracket expression in code at the same boundary as other glob suffixes. Keep prose brackets available for Markdown.
- Scan dots in order and extend the first qualifying path while another ending overlaps or touches it. Keep the default Markdown lookup for the two existing callers.
- Track nested substitutions and quote state on the current logical line. Replace completed outer substitutions with one word and retain open command boundaries.
- Limit Node evaluation to the current span and accept the equals form of long flags. Keep the assignment check tied to the evaluation argument.
- Use the actual CLI and fixture files for clean cases. Cite those assertions in the PR and retain the read-only instructions.

## Preserved behavior

1. One scan supplies names and argument offsets. A second scan would duplicate work. Keep "collects code names and the paths to skip across code and prose".
2. The space-separated long print flag reports the missing path. Keep "reports a missing require path passed to node --print".
3. A later option value stays silent. Keep "ignores an import-shaped option value after the Node evaluation argument".
4. A separate Markdown path after punctuation stays separate. Keep "yields at most one token per run through the first qualifying .md".
5. An open substitution can start a command. Keep "reads a name when the runner is run after an open substitution".
6. Unlisted suffixes stay silent. Keep "does not report a path whose extension is followed by a second suffix".
7. Long lines without evaluation flags stay silent. Keep "skips a module import after 100,000 node words without an evaluation flag".

## Assumptions

1. The earlier repair is present in `agent-lint/src/rules/missing-script-reference/rule.ts:76` at `scanRunners(text, isCode)`.
2. The installation contributes no case hint under `suppliesHint: false` in `agent-lint/src/fs/missing-references.ts:76`.
3. The runner passes the original argument in `scripts/run.mjs:23` at `runnerCandidates(name)`.

## Existing functionality

1. Reuse `runsIntoValue` in `agent-lint/src/rules/missing-script-reference/joined-suffix.ts:4` for script and runner suffixes.
2. Reuse `isPathChar` in `agent-lint/src/markdown/referenced-paths.ts:32` to qualify endings.
3. Extend `commandWordsBefore` in `agent-lint/src/rules/missing-script-reference/command-position.ts:49` after line continuation handling.
4. Extend `evaluationEnd` in `agent-lint/src/rules/missing-script-reference/module-import.ts:5`.
5. Use `run` in `agent-lint/src/rules/missing-script-reference/rule.test.ts:21` for exact CLI output.

## Implementation steps

1. Extend the suffix matcher and tokenEnd for bracket globs and repeated extensions. The missing `a/x.sh.mjs` produces one full diagnostic. Run `$janissary/scripts/run.mjs check-diff`.
2. Group nested substitutions in command-position.ts so the assignment before the runner still allows a name. Run `$janissary/scripts/run.mjs check-diff`.
3. Bound evaluationEnd to the current span and recognize attached values in module-import.ts. An evaluated missing import produces one finding. Run `$janissary/scripts/run.mjs check-diff`.
4. Add the tests below and update the script section of product/specs/agent-lint.md and agent-lint/README.md. Run `$janissary/scripts/run.mjs check-diff`.
5. Promote this plan and drain the resolved entry. Run `$janissary/scripts/run.mjs check-diff`. Publish the branch before correcting the named paragraphs of PR 2857.

## UI design

1. Keep existing CLI output. Each missing reference prints one NDJSON record at the first character. A clean example leaves both streams empty and exits zero.

## Tests

- In agent-lint/src/markdown/referenced-paths.test.ts check repeated and overlapping endings in either order and the default Markdown boundary (2–3).
- In agent-lint/src/rules/missing-script-reference/runner-names.test.ts check nested assignments, operands, the prefix boundary and the sentence and unknown word examples (4, 8, 10–11).
- In agent-lint/src/rules/missing-script-reference/rule.test.ts check code and prose brackets, compound names, the nested assignment, separate spans, attached flags, a quoted argument and the installation mismatch (1–7, 9, 12, 14). Run each clean example with the rule selected and assert both streams and the exit code (18).
- In scripts/script-listing.test.mjs check the literal period against the runner's candidates (13). Read the registry, CLI, CI and config references for the description (15–17).

## Out of scope

Shell execution, changes to runner lookup, and changes to the application UI.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

Compare the published PR 2857 description with the assertions in `agent-lint/src/rules/missing-script-reference/rule.test.ts`. The full-reference table covers repeated endings, `check-dif` after a nested substitution and imports with attached evaluation flags. The clean cases select the rule explicitly and check both streams and exit 0 for the bracket glob, separate span and quoted argument. The installation-only mismatch has no case hint.

The neighboring `runner-names.test.ts` covers the sentence and unknown prefix. `scripts/script-listing.test.mjs` keeps the literal period in each candidate. Compare the baseline claim with the registry on master. The branch registry, `agent-lint/src/cli.ts`, `agent-lint.config.json` and `.github/workflows/ci.yml` establish the entry point, rule selection and CI command. The published run result is separate evidence.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff`, the agent-lint tests, lint and typecheck, then `npm run lint:agents`. In a fresh scratch file under `ai/`, repeat the examples above with the CLI and select `missing-script-reference`. Expect the full paths, the misspelled name and the evaluated imports. A bracket glob or a sample import in another span must produce no finding. Remove the scratch file from the disposable checkout and compare the live description with the assertions.
