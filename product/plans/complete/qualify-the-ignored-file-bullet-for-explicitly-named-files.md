# Qualify the ignored-file bullet for explicitly named files

**Complexity: 1/10** — no production lines, files, or new units; 2 ignored-file requirements and 2 pinned run-cli scenarios (p=2.76)

## Goal

Qualify the ignored-file bullet in the `duplicate-block-across-files` entry of `agent-lint/README.md`, so the README matches its own file-argument section, `product/specs/agent-lint.md`, and the code. The entry currently lists any file the run's configuration ignores under what the rule does not report, but configuration ignores do not remove a file named with `--file`, so an ignored file named explicitly is linted and its blocks can be indexed and reported in a cross-file cluster.

## Requirements

1. The does-not-report bullet in the README's `duplicate-block-across-files` entry covers only files removed by the run's configuration ignores from the configuration-selected file list.
2. That bullet states that a file named with `--file` is linted even when the configuration ignores it, so its blocks can be indexed and reported in a cross-file cluster.
3. No code, configuration, spec, or test file changes; the spec and the run-cli tests already state and pin the ignores semantics.
4. No other rule entry or severity statement changes in the diff.

## Design decisions

- Reword only the final does-not-report bullet in the `duplicate-block-across-files` entry, because the recorded entry names exactly that bullet and its `any file the run's configuration ignores` ending.
- State the `--file` exception in the same bullet, because the contradiction is between that bullet and the README's file-argument section, and a reader meeting the exception beside the claim does not need to hunt for it.
- Change no code, configuration, spec, or tests, because `agent-lint/src/run-cli.ts` already passes no ignores when `--file` names files, the spec already states that semantics, and the run-cli tests already pin both halves of it.

## Preserved behavior

1. With no `--file` argument, a file matched by the configuration ignores is removed from the run and its blocks are not indexed; the regression that must never occur is an ignored configuration-selected file appearing in a cross-file cluster. The representative existing test is `applies config ignores when no --file files are given` in `agent-lint/src/run-cli.test.ts`, and it must keep passing unchanged.
2. A file named with `--file` is linted even when the configuration ignores would remove it; the regression that must never occur is the reworded bullet being read as, or implemented as, a new removal of explicitly named files. The representative existing test is `lints a --file file even when config ignores would remove it` in `agent-lint/src/run-cli.test.ts`, and it must keep passing unchanged.

## Assumptions

1. `agent-lint/README.md:271` contains `any file the run's configuration ignores`, the bullet ending to reword.
2. `agent-lint/README.md:53` contains `config ignores do not remove files named with --file`, the settled file-argument wording to match.
3. `agent-lint/README.md:52` contains `It lints the config's files patterns minus its ignores`, settling that ignores apply to the configuration-selected list when no `--file` is given.
4. `product/specs/agent-lint.md:7` contains `are not removed by its ignores list`, settling that `--file` arguments replace the files a configuration names and are not removed by its ignores.
5. `product/specs/agent-lint.md:73` contains `appears in two or more of the files selected for a run`, settling that the rule reports blocks across the selected files, which includes a file named with `--file`.
6. `agent-lint/src/run-cli.ts:131` contains `hasFiles ? [] : loaded.config.ignores`, settling that a `--file` run passes no ignores while a no-`--file` run applies the configuration ignores.
7. `agent-lint/src/run-cli.test.ts:231` contains `lints a --file file even when config ignores would remove it`, settling that the tests already pin the bypass.

## Existing functionality

1. The README's Arguments section at `agent-lint/README.md:53` already states that config ignores do not remove files named with `--file`, so the rule entry can mirror it without a code or spec change.
2. The file selection at `agent-lint/src/run-cli.ts:131` already expands `--file` patterns with an empty ignores list and configuration patterns with the configuration ignores, so both halves of the reworded bullet reuse that settled behavior.
3. The run-cli tests at `agent-lint/src/run-cli.test.ts:223` and `agent-lint/src/run-cli.test.ts:231` already pin applying ignores with no `--file` and linting a `--file` file despite ignores, so verification reruns them unchanged.

## Implementation steps

1. Reword the final does-not-report bullet in the `duplicate-block-across-files` entry of `agent-lint/README.md` so it covers only files removed by the run's configuration ignores from the configuration-selected file list, and state in the same bullet that a file named with `--file` is linted even when the configuration ignores it, so its blocks can be indexed and reported in a cross-file cluster. No other bullet, rule entry, or severity statement changes. The build command is `$janissary/scripts/run.mjs check-diff`.
2. Read the edited bullet against `agent-lint/README.md:53`, `product/specs/agent-lint.md:7`, and `agent-lint/src/run-cli.ts:131` and confirm the bullet now matches the file-argument bypass and no unqualified ignored-file claim remains in the entry. The build command is `$janissary/scripts/run.mjs check-diff`.
3. Confirm the diff for the fix itself touches only `agent-lint/README.md`, with no code, configuration, spec, or test change and no other rule entry or severity statement changed. The build command is `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change with no new tests. Verify by reading `agent-lint/README.md` against its Arguments section, `product/specs/agent-lint.md`, and `agent-lint/src/run-cli.ts`, and by running the existing run-cli tests unchanged: `applies config ignores when no --file files are given` and `lints a --file file even when config ignores would remove it` in `agent-lint/src/run-cli.test.ts` must pass, pinning that ignores apply to the configuration-selected list and not to a file named with `--file`.

## Out of scope

- No change to file selection, ignores handling, rule code, or configuration.
- No change to `product/specs/agent-lint.md`, which already states the ignores semantics.
- No change to any test.
- No change to any other rule entry or severity statement in `agent-lint/README.md`.
- No change to `help/` pages, none of which describe this rule or flag.
- No change to `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then read the edited bullet in `agent-lint/README.md` against `agent-lint/README.md:53`, `product/specs/agent-lint.md:7`, and `agent-lint/src/run-cli.ts:131`: the bullet must cover only files removed by ignores from the configuration-selected list and must state that a file named with `--file` is linted even when the configuration ignores it, and the two pinned run-cli tests named under Tests must pass unchanged. The edit is incomplete if any unqualified ignored-file claim remains in the entry, if a code, configuration, spec, or test file changed, or if any other rule entry or severity statement changed.
