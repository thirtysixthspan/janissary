# feat(agent-lint): add a missing-script-reference rule for scripts named in instruction files

**Complexity: 7/10** — ~230 added lines, 26 requirements, ~32 test scenarios (p=7.13)

## Goal

Add a `missing-script-reference` rule to agent-lint that reports a task or guideline naming a script that doesn't exist. Tasks run scripts by path or by runner name, and task modules now hold their own scripts, but no rule checks either form: `missing-task-reference` covers only `.md` paths outside fenced code, and `missing-package-script` covers only `npm run` names. A moved or renamed script therefore passes the lint today, and the task fails only when an agent runs it.

## Requirements

Script paths:

1. A path ending in a checked extension that names no existing regular file is reported once per occurrence, in text order, at the path's first character — feature text: "It checks `.mjs` and `.sh` paths".
2. Paths are checked in prose — feature text.
3. Paths are checked in inline code — feature text.
4. Paths are checked in fenced code blocks — feature text: "because commands often sit in fences".
5. A path resolves as `missing-task-reference` resolves one, including the `./` and `$janissary/` forms — feature text: "reusing that rule's path resolution, `$janissary/` handling".
6. A bare file name with no `/`, such as `manifest.mjs`, is not checked — user answer.
7. A path containing a placeholder or glob character, such as `<script>.mjs`, is not reported — feature text.
8. A path whose value the shell supplies, such as `$root/scripts/x.mjs` or `~/x.sh`, is not reported — feature text: "ignores placeholder paths".
9. A path that git ignores, such as `temp/find-bugs/viewer.mjs`, is not reported — feature text: "files a task creates while it runs".

Runner names:

10. The name passed to `scripts/run.mjs` is checked, and one that resolves to no script is reported at the name's first character — feature text.
11. A name resolves as the runner does: `<name>.mjs`, then `<name>.sh`, then the exact name, all inside the runner's own `scripts/` directory — feature text.
12. Names are read only in inline code and fenced code blocks, so the English word after `run.mjs` in plain text is never taken as a name — user answer.
13. A runner command with no literal name reports nothing: a bare `run.mjs`, a trailing `# comment`, a flag, or a placeholder such as `<name>` — feature text: "ignores placeholder paths".
14. A name that matches only a directory, such as `e2e`, is reported — feature text: "naming a script that doesn't exist".
15. A runner name that is also shaped like a path, such as `e2e/session.mjs`, is checked only as a runner name — feature text: "resolved as the runner does".

Wording:

16. The rule's explanation is exactly `A script named in an instruction file must exist.` — user answer.
17. The message is `Script not found: <reference as written>`, for example `Script not found: scripts/old.mjs` or `Script not found: check-dif` — user answer.
18. When only letter case differs, the message appends ` (case differs from <on-disk path>)` — feature text and user answer. For the runner name `Check-Diff` after `./scripts/run.mjs`, the on-disk path is `./scripts/check-diff.mjs`.

Options:

19. The rule accepts `extensions`, a list of extensions written with their dots that replaces the default list. Any extension can be listed, including `.js`, `.cjs`, `.ts` and `.py` — user answers.
20. Without the option, the list is `.mjs` and `.sh`. This repository's config uses that default — user answer.
21. An `extensions` value that is not a non-empty list of dot-prefixed strings is a config error — user answer: "must not be empty, and each entry must start with a dot".

Rollout:

22. The rule ends at `error` in `agent-lint.config.json`, and the current tree reports nothing, all in one pull request — user answer.
23. The examples at `ai/guidelines/running-scripts.md:15` become `scripts/<name>.sh` and `scripts/<name>.mjs` — user answer.
24. `agent-lint/README.md` describes the rule and tells authors to write an illustrative script path with a `<name>` placeholder — feature text and user answer.
25. The sentence in `ai/guidelines/task-modules.md` that says the lint doesn't check script paths is updated — feature text.
26. A test proves that `instruction-override` yields no target candidate for a script path — user answer (preserved-behavior selection; no existing test covers it).

## Design decisions

- The rule lives in `agent-lint/src/rules/missing-script-reference/rule.ts` and is registered directly after `missing-task-reference` — feature text.
- Both rules share one existence checker, and each keeps its own way of finding references. The resolution, `$janissary/` handling, case hints and gitignore filter now private to `missing-task-reference` move to `agent-lint/src/fs/missing-references.ts`. Runner-name parsing stays with the new rule. Sources: [eslint-plugin-n check-existence](https://raw.githubusercontent.com/eslint-community/eslint-plugin-n/master/lib/util/check-existence.js), [eslint-plugin-n no-missing-require](https://raw.githubusercontent.com/eslint-community/eslint-plugin-n/master/lib/rules/no-missing-require.js), [eslint-plugin-import moduleVisitor](https://raw.githubusercontent.com/import-js/eslint-plugin-import/main/utils/moduleVisitor.js).
- The shared checker takes references that each carry the text as written, its offset, and an ordered list of candidate paths to try. A `.md` path or a script path has one candidate. A runner name has three, each formed by replacing the runner's own file name, so `$janissary/scripts/run.mjs check-diff` tries `$janissary/scripts/check-diff.mjs` first. The `./` and `$janissary/` handling and the case hints then need no second implementation. A reference is reported only when every candidate fails under every base, and the first case mismatch in that order supplies the hint.
- The caller tells the checker whether a match must be a regular file. The new rule requires one. `missing-task-reference` keeps accepting whatever exists, so its results don't change.
- `referencedPaths` takes an optional extension list that defaults to `.md`, so its two present callers are untouched. With several extensions, a token ends at the earliest one that isn't followed by a path character.
- Only literal references are checked. The new rule drops a path token that contains `$` anywhere but a leading `$janissary/`, or that contains `~`, `=` or `:`. That covers shell variables, home paths, `--log=<path>` arguments and `origin/master:<path>` revisions. The `.md` rule's placeholder set stays as it is. Sources: [ShellCheck SC1090](https://www.shellcheck.net/wiki/SC1090), [ShellCheck SC1091](https://www.shellcheck.net/wiki/SC1091), [eslint-plugin-n no-missing-require docs](https://raw.githubusercontent.com/eslint-community/eslint-plugin-n/master/docs/rules/no-missing-require.md).
- A small scanner reads the runner name, with no shell parser and no new dependency. It finds `scripts/run.mjs` preceded by the start of its run or a `/`, then needs a space or tab and a name on the same line. The name starts with a letter or digit and runs through every following letter, digit, `.`, `_`, `-` and `/`. A name whose full run is directly followed by a placeholder character or `$` is dropped. Quoted names are not read, which is a deliberate limit: none exist today, and stripping one quote pair is the upgrade. Sources: [POSIX shell command language](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html), [Git's shell test linter](https://code.googlesource.com/git/+/HEAD/t/lib-shell-parser.pl), [shell-quote](https://raw.githubusercontent.com/ljharb/shell-quote/main/README.md).
- A name counts as code when `maskCode` blanks its first character. That reuses the existing fence and span rules instead of adding another parser.
- Runner names are checked whatever `extensions` lists, because the runner's own lookup is fixed.
- Runner names are matched by exact letter case, so macOS and Linux CI agree. This is slightly stricter than the runner on a case-insensitive disk. Sources: [no-unresolved](https://raw.githubusercontent.com/import-js/eslint-plugin-import/main/docs/rules/no-unresolved.md), [forceConsistentCasingInFileNames](https://www.typescriptlang.org/tsconfig/forceConsistentCasingInFileNames.html), [Node.js on filesystems](https://nodejs.org/en/learn/manipulating-files/working-with-different-filesystems).
- The config errors are `extensions must be a non-empty list of strings starting with "."` and `unknown option "<key>"`, each after the existing `invalid option for rule "missing-script-reference": ` prefix.
- A `$janissary/` reference that is gone from the checkout still passes on a machine whose `janissary` installation has the old file, as `missing-task-reference` already behaves. CI sets no `janissary`, so it catches the reference there.
- `defaultRuleSeverities` lists the rule at `error` from the start, like every other rule. Only the repository config passes through `warn`.

## Preserved behavior

1. `missing-task-reference` keeps skipping fenced code. It must never report a path inside a fenced code block, even though the new rule reads fences. Pinned by "does not report a path inside a fenced code block" in `agent-lint/src/rules/missing-task-reference/rule.test.ts`.
2. `missing-task-reference` keeps its messages, letter-case hints and `$janissary/` lookup. A `$janissary/` hint must never lose its prefix or come from the environment root. Pinned by "keeps the config-directory $janissary/ case hint when the environment root is set" in the same file.
3. `missing-task-reference` stays silent about gitignored paths. A gitignored path must never be reported, and must never suppress the reports around it. Pinned by "reports missing paths around a gitignored path in order" in the same file.

## Assumptions

1. The path extractor hard-codes its extension: `agent-lint/src/markdown/referenced-paths.ts:39`, `run.indexOf('.md', from)`.
2. The extractor has one consumer besides `missing-task-reference`: `agent-lint/src/rules/instruction-override/target-candidates.ts:82`, `referencedPaths(fenceMaskedSlice)`.
3. The runner tries three candidates inside `scripts/`: `scripts/run.mjs:23`, `` [`${name}.mjs`, `${name}.sh`, name] ``.
4. `checkExactPath` never looks at the file type, so it reports a directory as found: `agent-lint/src/fs/exact-path.ts:45`, `return { status: 'found' }`. Running `scripts/run.mjs e2e` fails with `MODULE_NOT_FOUND`, so a directory name is a broken command.
5. `temp/` is gitignored: `.gitignore:3`, `temp/`.
6. A runner command can be followed by a comment instead of a name: `ai/guidelines/running-scripts.md:8`, `# lists all available scripts`.
7. A prototype of these rules checked 177 paths and 117 runner names on the current tree and reported two paths, both illustrative: `ai/guidelines/running-scripts.md:15`, `bash scripts/foo.sh` and `node scripts/foo.mjs`. It reported no runner name and found none in plain text.
8. The repository's root ESLint run excludes the package: `eslint.config.mjs:215`, `'agent-lint/'`.
9. A rule without `validateOptions` rejects every option, so the new rule must supply one: `agent-lint/src/config.ts:72`, `const validateOptions = rule.validateOptions`.

## Existing functionality

1. Path bases, `$janissary/` handling and case hints: `agent-lint/src/rules/missing-task-reference/rule.ts:39`, `tokenBases`, and `:73`, `caseHint`. Move them to the shared checker.
2. The batched gitignore filter: `agent-lint/src/rules/missing-task-reference/rule.ts:83`, `gitIgnoredPaths`. Move it too, keeping its filter that drops candidates outside the config directory, because one outside path makes git fail for the whole batch.
3. Exact-case lookup: `agent-lint/src/fs/exact-path.ts:18`, `checkExactPath`. Call it unchanged.
4. Path extraction that already skips placeholders, URLs and link destinations: `agent-lint/src/markdown/referenced-paths.ts:105`, `referencedPaths`. Extend it with the extension list.
5. Finding a command and its name in raw text: `agent-lint/src/rules/missing-package-script/invocations.ts:182`, `npmInvocations`. Follow its shape for the runner scanner.
6. Code masking that keeps offsets: `agent-lint/src/markdown/mask-code.ts:161`, `maskCode`.
7. A rule that validates its options: `agent-lint/src/rules/overlong-instruction/rule.ts:21`, `validateOverlongOptions`.
8. The registry and default severities: `agent-lint/src/rule-registry.ts:17`, `ruleRegistry`, and `:38`, `defaultRuleSeverities`.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command and must leave it green. The root checks exclude agent-lint, so every step that touches the package also runs its own `test`, `typecheck` and `lint` scripts, after `npm ci --prefix agent-lint`.

1. **Share the existence checker.** Create `agent-lint/src/fs/missing-references.ts` from the private helpers and types in `missing-task-reference/rule.ts`. It exposes one function that takes the lint file, the references, the message prefix, whether a regular file is required, and the report callback, and it reports the missing ones in the order given. Reduce `missing-task-reference` to extracting paths from the fence-masked text and calling it with the prefix `Referenced file not found: `. Leave that rule's tests unedited.
2. **Let the extractor take extensions.** Add the optional list to `referencedPaths`. Before and after this step, compare the tokens and offsets it returns for every file the root config lints, using a throwaway script outside the tree, and confirm they are identical. Findings alone prove little, because both present rules report nothing on a clean tree. Sources: [ruff-ecosystem](https://raw.githubusercontent.com/astral-sh/ruff/main/python/ruff-ecosystem/README.md), [Clippy lintcheck](https://raw.githubusercontent.com/rust-lang/rust-clippy/master/lintcheck/README.md), [eslint-remote-tester](https://raw.githubusercontent.com/AriPerkkio/eslint-remote-tester/master/README.md). Add the `instruction-override` test from requirement 26.
3. **Add the rule at `warn`.** Add the runner scanner as `agent-lint/src/rules/missing-script-reference/runner-names.ts` and the rule as `rule.ts` beside it. The rule extracts script paths from the raw text, drops the ones that aren't literal and the ones that start where a runner name starts, merges both kinds by offset, and calls the shared checker with the prefix `Script not found: `. Register it in `ruleRegistry` and `defaultRuleSeverities`, add it at `error` to the exact severity map that `agent-lint/src/run-cli.test.ts` pins, and add it to `agent-lint.config.json` at `warn` after `missing-task-reference`.
4. **Clear the tree and raise to `error`.** Run `npm run lint:agents` and read every `missing-script-reference` finding. Rewrite the two examples in `ai/guidelines/running-scripts.md`. If the tree has gained other findings by then, correct a stale path and give an illustrative one a placeholder. Then set the rule to `error`.
5. **Update the specs and guidance.** In `product/specs/agent-lint.md`, add a "Missing script references" section after "Missing task references", change "all 14 rules" to 15, and describe `extensions` with the other options. In `agent-lint/README.md`, add the rule's section and its source, and update the opening description, both rule counts, the config example, the list of rules that accept options, and the list of what `line` and `column` point at. The source is the "Missing referenced script file" entry in `product/research/lint-rules.md`. In `ai/guidelines/task-modules.md`, replace "The agent lint doesn't check script paths, so check them yourself." with a sentence saying that the lint reports a missing script path but skips placeholder paths and bare file names, so check those yourself.

## UI design

1. The surface is the linter's existing NDJSON finding line on standard output. It adds no flag, stream or field. A missing runner name prints like this:

```json
{"ruleId":"missing-script-reference","explanation":"A script named in an instruction file must exist.","file":"ai/tasks/example.md","line":12,"column":29,"severity":"error","message":"Script not found: check-dif"}
```

2. A run with no findings prints nothing. A bad `extensions` value prints the existing one-line config error on standard error and exits 2, as `overlong-instruction` does for its options.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with a `fixtures/` directory run through `runCli` as the neighboring rules do:

- A missing `.mjs` path and a missing `.sh` path are each reported with all seven fields, in prose, inline code and a fence (requirements 1–4, 16, 17).
- Existing paths pass in the plain, `./`, `../` and `$janissary/` forms, and a missing `$janissary/` path is reported as written (5).
- A path that names a directory is reported (1).
- A bare name, a placeholder, `$root/…`, `~/…`, `--log=…` and `origin/master:…` report nothing (6–8).
- A gitignored path reports nothing while the missing paths around it are reported (9).
- A path differing only in letter case gets the hint (18).
- A runner name that exists as `.mjs`, as `.sh` or by its exact name passes (11).
- A missing name in inline code and in a fence is reported at its own column, and the same words in prose are not (10, 12).
- A name matching only a directory is reported, and `e2e/session.mjs` after the runner passes with no path finding (14, 15).
- A runner name differing only in letter case gets the on-disk path as its hint, keeping the written `./` or `$janissary/` prefix (18).
- A missing path and a missing name on one line are reported in text order (1, 10).
- `extensions` set to `.ts` reports a missing `.ts` path, ignores a missing `.mjs` path, and still checks runner names (19). The default checks `.mjs` and `.sh` only (20).
- An empty list, a non-list, an entry without a dot and an unknown option each exit 2 with the exact message (21).

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`, by direct call: a name after each runner form, then none for a bare runner, a comment, a flag, `<name>`, `name-<x>`, a name on the next line, and `other-run.mjs name` (10, 13).

`agent-lint/src/markdown/referenced-paths.test.ts`: several extensions at once, with the earliest qualifying one ending the token (19).

`agent-lint/src/rules/instruction-override/target-candidates.test.ts`: a `.mjs` and a `.sh` path yield no candidate (26).

`agent-lint/src/run-cli.test.ts`: "gives every registered rule a default severity" gains the new rule at `error`, because it pins the whole map (22).

The existing `missing-task-reference` tests stay unedited and cover the shared checker. Requirements 22–25 change config and prose and are checked under Verification, because tests must not assert the contents of `ai/`.

## Out of scope

- Package scripts, which `missing-package-script` covers, and link destinations, which `broken-relative-link` covers.
- Checking `.js`, `.cjs`, `.ts` or `.py` paths in this repository. A prototype reported 112 more lines in 22 files, most of them made-up examples. The option leaves this open — user answer.
- Suggesting a similar name for a missing runner name, and linting `skills/` — offered and not chosen.
- An exemption list or comment for illustrative paths — offered and not chosen.
- Scripts inside a user's own project. The rule checks only the files agent-lint is configured to lint, against that config's directory and the installation.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

The root `agent-lint.config.json` lists 15 rules at error severity. The README and `product/specs/agent-lint.md` describe the same messages and `.mjs` and `.sh` defaults as `rule.ts`. The examples in `ai/guidelines/running-scripts.md` and `ai/guidelines/task-modules.md` distinguish runner names from module scripts. The root `package.json` shows that the lint command builds the CLI. A clean result requires a run.

The assertions for `fixtures/main.md` lines 4, 21, 22 and 31 in `rule.test.ts` cover missing paths, the existing `pr-commit` name, the missing `check-dif` name and mixed findings in text order. `runCli` in `agent-lint/src/run-cli.ts` returns 1 for errors. `pendingReport` in `agent-lint/src/fs/missing-references.ts` checks all candidates, including the installation fallback for `$janissary/`. With that fallback absent, losing `scripts/pr-commit.sh` leaves the runner name unresolved wherever no other candidate exists.

The scratch example combines the two missing-reference cases. `scripts/old.mjs` has no tracked file at the root or under `ai/`. The `--file` option in `run-cli.ts` selects the scratch input while keeping the root configuration. The `.gitignore` entry for `temp/` matters because `reportMissingReferences` suppresses a finding when Git ignores any candidate. For the rename example, `ai/tasks/workspace/merge-change-to-master.md` contains a `pr-commit` command. `runnerCandidates` in `runner-names.ts` tries `.mjs`, `.sh` and the bare name in order.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Copy a task file to `ai/script-check.md`, a scratch copy to delete afterwards. Don't use `temp/`: git ignores it, so a missing relative path in a file there is silent, because one of its candidate paths is ignored. Change one runner name to `check-dif` and one script path to `scripts/old.mjs`, then run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Both are reported at the right line and column and the run exits 1. Missing or extra findings mean the rule is wrong.
- Temporarily rename `scripts/pr-commit.sh` and run `env -u janissary npm run lint:agents`. Every task that runs `pr-commit` is reported, and nothing else. Restore the name afterwards.
- Read the changed sentences in `ai/guidelines/running-scripts.md` and `ai/guidelines/task-modules.md`, and confirm the README, the spec and the config agree on 15 rules, the messages and the `extensions` default.
