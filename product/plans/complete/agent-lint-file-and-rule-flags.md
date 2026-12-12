# Add --file and --rule flags to agent-lint and a warning-fixing hygiene task

**Complexity: 6/10** — ~110 added production lines across 2 production files, 10 requirements, 20 scenarios (p=5.92)

Retrospective written after delivery, summarizing the work that shipped in this change and the decisions, corrections, and test evidence gathered along the way, including the in-session pivots from positional arguments to flags and the subagent test of the new hygiene task on a temporary checkout.

## Goal

Make agent-lint usable ad hoc on one file and one rule without hand-writing a scratch config, and give agents a safe playbook for clearing agent-lint warnings in existing instruction files. The first half removes the all-or-nothing config requirement from single-file checks; the second half uses that scoped form to prove each warning fix, while protecting the meaning of instruction text from well-intentioned rewrites.

## Requirements

1. Files can be named with repeated `--file` arguments, each a path or glob pattern, so one file or several globs form the lint scope, per the settled request to “take an optional list/glob of files as command line arguments so that a config is not required,” in flag form.
2. With `--config`, `--file` replaces the config's file list for that run while the config still supplies rules, per the settled “`--file` just override the files in the existing config.”
3. With no `--config`, `--file` uses a config in the current directory when one is present, per the settled “should use a config file in the root if present.”
4. With `--file` and no config present anywhere in play, the run proceeds on built-in default severities with no configuration required.
5. Repeated `--rule` arguments limit a run to the named rules, per the settled “runs just a single rule (multiple flags allowed)” and “it just limits the scope to a single rule.”
6. A named rule runs at its config severity when a config enables it, otherwise at its default severity when no config is present; a rule a config omits or sets off does not run even when named, per the settled “use the severity in the config or the default severity if no config is present.”
7. An unknown `--rule` id, a `--file` pattern matching no regular file, and a missing or empty `--file`/`--rule`/`--config` value are config errors naming the problem, with exit code 2 and no file read for the unknown-rule case.
8. A bare positional argument remains a config error, so `--file` is the only way to name files ad hoc.
9. The hygiene task iterates every warning, edits the target file, separately reviews each change for inappropriate meaning change, reruns just the violated rule on just the violating file to demonstrate correctness, and summarizes each change, defaulting to no change whenever appropriateness is in question.
10. On the final full run, new warnings are corrected iteratively through the same per-warning loop, a warning whose fix was reverted is left unresolved, and an error caused by an edit reverts that edit and leaves the preexisting warning unresolved.

## Design decisions

- Flags, not positionals: an initial positional-arguments design was replaced at the user's direction with repeatable `--file` and `--rule` flags, keeping one unambiguous naming mechanism and restoring positional arguments to config errors.
- `--file` replaces only the file list: when a config is in play it is still read and validated, its rules and severities apply, patterns resolve against its directory, and config ignores do not remove explicitly named files.
- Implicit config discovery for `--file`: with no `--config`, `agent-lint.config.json` in the current working directory is loaded when present and ignored (defaults used) only when absent; an explicitly named missing config still errors, distinguishing “no config wanted” from “config wanted but broken.”
- Built-in defaults mirror the root configuration's current severities (six rules at error, three style rules at warn), and a registered rule with no default entry runs at warn, so future rules do not break ad-hoc runs by default.
- `--rule` is an intersection filter over the enabled list (config-enabled or defaults), preserving that list's order and deduplicating repeated names, rather than synthesizing severities or overriding a config's off/omitted rules.
- Unknown-flag error text is normalized by stripping Node's positional-argument hint sentence, preserving the pre-existing short error contract while positionals are again disallowed.
- The hygiene task's scoped rerun demonstrates correctness narrowly (violated rule × target file); broader safety comes from the final full run's iterative loop, and doubtful meaning changes always defer to unresolved rather than asking or rewriting cleverly.
- Undo in the hygiene task is hunk-level git reversal against the committed version, with no backup files, because the repository is revision controlled.

## Preserved behavior

1. A no-argument run still reads `agent-lint.config.json` in the working directory and reports its configured files at configured severities; the representative pinned test is `exits 1 with one exact NDJSON line per file for the default error config` in `agent-lint/src/run-cli.test.ts`, and the regression it must never allow is silently changing severities or the default file list for config-driven runs.
2. Repeated `--config` flags still resolve last-value-wins; the representative pinned test is `lets the last repeated --config value win` in `agent-lint/src/run-cli.test.ts`.
3. Unknown flags remain config errors whose message names the flag; the representative pinned cases are the `--bogus`/`--help`/`-h` entries in the argument-error table in `agent-lint/src/run-cli.test.ts`.
4. A files pattern matching nothing remains a config error naming the pattern; the representative pinned test is `reports a files pattern matching nothing as a config error naming it` in `agent-lint/src/files.test.ts`.

## Assumptions

1. The flag names and repeatability are settled inputs from the user (“acceptable multiple times and accepts globs”), anchored in the parser at `agent-lint/src/run-cli.ts:33` (`function parseCliArgs`).
2. Rule ids and their registered set are settled by the registry at `agent-lint/src/rule-registry.ts:12` (`export const ruleRegistry`), so unknown-id detection is an own-property check against that registry.
3. The root configuration's severity split is the settled template for built-in defaults, at `agent-lint.config.json:4` (`"rules"`), mirrored by the map at `agent-lint/src/rule-registry.ts:28` (`export const defaultRuleSeverities`).
4. Glob expansion semantics (dedupe, sort, zero-match error) are settled by the existing expansion at `agent-lint/src/files.ts:25` (`export function expandFiles`) and are reused unchanged for `--file` patterns.

## Existing functionality

1. `expandFiles` in `agent-lint/src/files.ts:25` already expands globs against a base directory, drops directories, deduplicates overlapping patterns, sorts matches, and errors on zero-match patterns; `--file` patterns reuse it verbatim.
2. `loadConfig` in `agent-lint/src/config.ts:80` already validates config files, ignores, and rule ids/severities; explicit and implicit config loading both go through it so validation cannot drift between entry paths.
3. `lintFiles` in `agent-lint/src/lint.ts:16` already reports paths relative to a base directory and tracks error-severity hits for exit codes; the no-config mode passes the working directory as that base.

## Implementation steps

1. Rework CLI parsing and enabled-rule resolution in `agent-lint/src/run-cli.ts`: add multiple-value `--file` and `--rule` options with empty-value validation, normalize repeated `--config` as before, add the built-in default severity map beside the registry in `agent-lint/src/rule-registry.ts`, load the working-directory config implicitly when `--file` is present and one exists, and filter enabled rules by any `--rule` selection. Observable result: `node agent-lint/dist/cli.js --file ai/tasks/fix-a-bug.md --rule filler-phrase` prints only that rule's warn line for that file and exits 0, while a bare positional file exits 2 naming the unexpected argument. Build command for this and every following step: `$janissary/scripts/run.mjs check-diff`.
2. Extend `agent-lint/src/run-cli.test.ts` with fixtures for ignores and single-rule configs, covering implicit-config `--file`, explicit-missing-config, glob/dedupe/sort, absolute paths, dash-leading patterns, ignores bypass for explicit files, zero-match and directory-only patterns, default-map coverage of the real registry, and `--rule` filtering, accumulation, off/omitted non-enablement, and unknown ids.
3. Update `agent-lint/README.md` and `product/specs/agent-lint.md` in the same change, documenting flag forms, config discovery, severity precedence, and error cases so docs and behavior cannot drift.
4. Add `ai/tasks/fix-agent-linter-warnings.md` modeled on `remove-deadcode.md`: named/handed-over/whole-report scoping, leave-alone list, per-warning meaning review, scoped violated-rule rerun, and the iterative final-run loop with error revert. Its scoped-rerun mechanism evolved during the session from a scratch config to positional arguments to the shipped `--file`/`--rule` form, and its backup step was replaced with git hunk reversal.
5. Test the hygiene task on a temporary full copy of the checkout in a subagent run (including the uncommitted CLI changes), fix the two recipe ambiguities it exposed (verb-role filler phrases; generic-tail deletion scope), and package the result: PR gate first (an initial test failure traced to the skipped node-pty install script under `--ignore-scripts`, remedied with the workspace rebuild step), then one conventional commit, push, and an open pull request with no screenshots because the change has no web UI surface.

## Tests

- `agent-lint/src/run-cli.test.ts` gained scenario coverage for every requirement above, including edge paths: missing/empty flag values, unknown rule ids, zero-match and directory-only `--file` patterns, dash-leading patterns, absolute paths, overlapping-pattern deduplication, config-ignores bypass, and implicit versus explicit config discovery; the full agent-lint suite finished at 249 passing tests with typecheck and its own ESLint clean.
- Live CLI transcripts demonstrated single-file, single-rule, multi-rule, glob, config-plus-flags, zero-match (exit 2), and positional-rejection (exit 2) behavior against real files.
- The hygiene task was exercised end to end by a subagent on a temporary checkout: 20 baseline warnings became 12 unresolved (quoted examples and doubtful verb-uses deferred by design) with 8 meaning-reviewed fixes, each proven by its scoped rerun, and a final full run already clean.
- The pull-request gate (`pr-check-gate`) passed typecheck, lint, and the full server/client test suites after rebuilding node-pty's install artifacts.

## Out of scope

- Fixing the remaining real warnings in this repository's instruction files; the hygiene task was tested only on a disposable copy, so the main tree's deferred warnings remain for a future warranted run.
- The dirty-tree guard the subagent test identified (snapshotting starting status/diff so Step 5 does not condemn pre-existing hunks) — recorded here as a follow-up candidate, deliberately not folded into this change.
- Server, web client, wire protocol, and root config severity changes; the root `agent-lint.config.json` is untouched.
- Screenshots and merging the pull request; the PR is opened for review only.

## Verification

- `$janissary/scripts/run.mjs check-diff` reported lint clean for the changed files.
- `npm --prefix agent-lint test`, `run typecheck`, and `run lint` passed (249 tests).
- `npm run lint:agents` reported no findings for the new task file itself, and scoped runs such as `--config ./agent-lint.config.json --file ai/tasks/fix-a-bug.md --rule filler-phrase` printed exactly the one expected line.
- `$janissary/scripts/run.mjs pr-check-gate --quiet` passed typecheck, lint, and tests after the node-pty rebuild; the branch was pushed and the pull request opened against `master`.
