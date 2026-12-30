# feat(agent-lint): add a missing-script-reference rule for scripts named in instruction files

**Complexity: 7/10** — ~230 added lines, 26 requirements, ~32 test scenarios (p=7.13)

## Goal

Add a `missing-script-reference` rule to agent-lint that reports a task or guideline naming a script that doesn't exist. Tasks run scripts by path or by runner name, and task modules now hold their own scripts, but no rule checks either form: `missing-task-reference` covers only `.md` paths outside fenced code, and `missing-package-script` covers only npm script names. A moved or renamed script therefore passes the lint, and the task fails only when an agent runs it.

The rule runs at `error`, so a false finding blocks a correct instruction file. Much of the work is telling a literal script reference apart from text that only looks like one: a value the shell fills in, a module import, a file given to another command, or a list of extensions.

## Requirements

Script paths:

1. A path ending in a checked extension that names no existing regular file is reported once per occurrence, in text order, at the path's first character — feature text: "It checks `.mjs` and `.sh` paths".
2. Paths are checked in prose — feature text.
3. Paths are checked in inline code — feature text.
4. Paths are checked in fenced code blocks — feature text: "because commands often sit in fences".
5. A relative path resolves as `missing-task-reference` resolves one, including the `./` and `$janissary/` forms — feature text: "reusing that rule's path resolution, `$janissary/` handling".
6. A bare file name with no `/`, such as `manifest.mjs`, is not checked — user answer.
7. A path containing a placeholder or glob character, such as `<script>.mjs`, is not reported — feature text.
8. A path whose value the shell supplies, such as `$root/scripts/x.mjs` or `~/x.sh`, is not reported — feature text: "ignores placeholder paths".
9. A path that git ignores, such as `temp/find-bugs/viewer.mjs`, is not reported — feature text: "files a task creates while it runs".

Runner names:

10. The name passed to `scripts/run.mjs` is checked, and one that resolves to no script is reported at the name's first character — feature text.
11. A name resolves as the runner does: `<name>.mjs`, then `<name>.sh`, then the exact name, all inside the runner's own `scripts/` directory — feature text.
12. Names are read only in inline code and fenced code blocks, so the English word after `run.mjs` in plain text is never taken as a name — user answer.
13. A runner command with no literal name reports nothing: a bare `run.mjs`, a trailing `# comment`, a flag, a quoted name, or a placeholder such as `<name>` — feature text: "ignores placeholder paths".
14. A name that matches only a directory, such as `e2e`, is reported — feature text: "naming a script that doesn't exist".
15. A runner name that is also shaped like a path, such as `e2e/session.mjs`, is checked only as a runner name — feature text: "resolved as the runner does".

Wording:

16. The rule's explanation is exactly `A script named in an instruction file must exist.` — user answer.
17. The message is `Script not found: <reference>`, for example `Script not found: scripts/old.mjs` or `Script not found: check-dif` — user answer. The reference is shown without its quotes, the backslashes that escape its characters, or the punctuation that ends a sentence.
18. When only letter case differs, the message appends ` (case differs from <on-disk path>)` — feature text and user answer. For the runner name `Check-Diff` after `./scripts/run.mjs`, the on-disk path is `./scripts/check-diff.mjs`. The hint also names a script found with `.sh` added or by its exact name. A mismatch found only under the installation root gives the plain message.

Options:

19. The rule accepts `extensions`, a list of extensions written with their dots that replaces the default list. Any extension can be listed, including `.js`, `.cjs`, `.ts`, `.py` and one of several parts such as `.d.ts` — user answers.
20. Without the option, the list is `.mjs` and `.sh`. This repository's config uses that default — user answer.
21. An `extensions` value that is not a non-empty list of usable extensions is a config error — user answer: "must not be empty, and each entry must start with a dot". `"."`, `".mjs "` and `".sh."` can match no sensible path and are refused too.

Rollout:

22. The rule ends at `error` in `agent-lint.config.json`, and the current tree reports nothing, all in one pull request — user answer.
23. The examples in `ai/guidelines/running-scripts.md` become `scripts/<name>.sh` and `scripts/<name>.mjs` — user answer.
24. `agent-lint/README.md` describes the rule and tells authors to write an illustrative script path with a `<name>` placeholder — feature text and user answer.
25. The sentence in `ai/guidelines/task-modules.md` that says the lint doesn't check script paths is updated — feature text.
26. A test proves that `instruction-override` yields no target candidate for a script path — user answer (preserved-behavior selection; no existing test covers it).

Which paths are literal, all from review findings:

27. A path joined, within one shell word, to a quoted part or a `$(…)` substitution is not reported when the text before it in that word holds `$` or `=`, as in `"$dir"/x.sh`, `$(pwd)/x.sh` and `--log="logs/x.sh"`. A quoted path that is its own word is still reported, whatever quotes the earlier words hold.
28. A path after an option and a space, as in `--log logs/x.sh`, is still reported.
29. A path starting with `/` is not checked, and neither is a name after a runner whose path starts with `/`.
30. A path that runs straight into `$` or a closed `<name>` placeholder is not reported, as in `scripts/deploy.sh.$ENV` and `scripts/deploy.sh.<env>`. In code the same holds for `*`, `?`, `{` and a closed bracket expression such as `[12]`. A path before Markdown emphasis, a question mark, a redirect, a `}`, `<br>` or a closing tag is still reported.
31. In code, a path joined to a closed bracket expression before it is not reported, as in `scripts/[ab]tool/deploy.sh`.
32. A path with an unlisted second suffix, such as `config/setup.sh.template`, is not reported. When listed extensions overlap or follow one another, the whole path is checked, as in `a/x.sh.mjs` by default.
33. Text that only lists extensions, such as `.mjs/.sh` or `.js/.mjs`, is not reported. `missing/.sh` and `.config/.setup.sh` still are.
34. A path with a quoted or escaped space is read whole, as in `node "docs/my tools/build.mjs"` and `bash my\ dir/x.sh`. A quoted command is read word by word, as in `bash -c "node missing/x.mjs"`. Quoted text that could be either is reported only when neither the whole text nor its last word names a script.
35. `&` and `&&` separate commands even without spaces. A single `&` is part of the word in a quoted word, in a web address, and after a backslash in code.
36. In code, the quoted path of a module import is not reported, whatever the fence's language. An import that Node evaluates on the same line and in the same span or fence, through `-e`, `-p`, `--eval` or `--print`, is still reported, and so is one in plain text.
37. A change of directory is not followed, and the spec and README say so.
38. A fence inside a blockquote is read like any other, and a finding points at the character's place in the file.

Which runners are run, and what their names hold, all from review findings:

39. In code, a name is read only where the runner is the command being run. After another command, as in `git add scripts/run.mjs scripts/setup.sh`, the runner is an operand and the next word is checked as an ordinary path.
40. A name after a runner in quotes of its own is read, as in `"$janissary/scripts/run.mjs" check-dif`. A closing quote that doesn't pair with one directly before the runner makes no runner command.
41. The first argument of a runner that is run, and of any runner in prose, is never checked as a script path, whether or not a name is read there. A later path in the same command is still checked.
42. A runner joined to a quoted part or a substitution, as in `"$dir"/scripts/run.mjs e2e/session.mjs`, has no name read and its first argument skipped.
43. In code, a name is found after any number of continued lines, with LF or CRLF endings. In prose a trailing `\` is a line break, so a path on the next line is checked.
44. A name runs to the end of its shell word, so `check-diff:fast` is reported whole. A backslash before a character other than a letter or digit makes that character part of the name. All trailing `.`, `,`, `:` and `!` marks are dropped.
45. A name that runs into a placeholder, a variable, a bracket expression or a quoted part reports nothing.
46. A missing name reports nothing when git ignores any one of its three candidates.

Shared behavior, all from review findings:

47. Paths and runner names follow the same rules for quotes, escapes, apostrophes, substitutions and continued lines.
48. A path that holds a NUL, and a path beneath a symbolic link or in a submodule, never turns off the gitignore filter for the other paths in the file, in either reference rule.
49. The scans take time proportional to the length of the text, including one long line that holds thousands of paths, runners, quotes, imports or continuations.
50. The `.md` results of `referencedPaths` don't change for any text.
51. A test fails when the runner's lookup order and the rule's differ, and others prove which script the runner executes when several match and what it prints when none does.

## Design decisions

- The rule lives in `agent-lint/src/rules/missing-script-reference/rule.ts` and is registered directly after `missing-task-reference` — feature text.
- Both reference rules share one existence checker, and each keeps its own way of finding references. The resolution, `$janissary/` handling, case hints and gitignore filter that were private to `missing-task-reference` live in `agent-lint/src/fs/missing-references.ts`. Runner-name parsing stays with the new rule. Sources: [eslint-plugin-n check-existence](https://raw.githubusercontent.com/eslint-community/eslint-plugin-n/master/lib/util/check-existence.js), [eslint-plugin-n no-missing-require](https://raw.githubusercontent.com/eslint-community/eslint-plugin-n/master/lib/rules/no-missing-require.js), [eslint-plugin-import moduleVisitor](https://raw.githubusercontent.com/import-js/eslint-plugin-import/main/utils/moduleVisitor.js).
- The shared checker takes references that each carry the text as written, its offset, and an ordered list of candidate paths to try. A `.md` path has one candidate, and so does a script path unless it could also be the last word of a quoted command. A runner name has three, each formed by replacing the runner's own file name, so `$janissary/scripts/run.mjs check-diff` tries `$janissary/scripts/check-diff.mjs` first. The `./` and `$janissary/` handling and the case hints then need no second implementation. A reference is reported only when every candidate fails under every base, and the first case mismatch in that order supplies the hint.
- The caller tells the checker whether a match must be a regular file. The new rule requires one. `missing-task-reference` accepts whatever exists.
- The gitignore query asks git for a verdict on every path. When git stops at a path it refuses, the number of verdicts says which one. That path and the others beneath the same link or submodule count as not ignored, and git is asked again for the rest. A candidate that holds a NUL is dropped before the query, because NUL separates the paths git reads.
- `referencedPaths` takes an options object with `extensions`, `delimiter` and `ending`, each with its own default, so setting one never changes another. A token ends at the first listed extension that no path character follows. With `ending: 'adjoining'`, which only the script rule passes, it then runs on through each listed extension that overlaps or directly follows.
- Only literal references are checked. The rule drops a path token that contains `$` anywhere but a leading `$janissary/`, or that contains `~`, `=` or `:`. That covers shell variables, home paths, `--log=<path>` arguments and `origin/master:<path>` revisions. The `.md` rule's placeholder set stays as it is. Sources: [ShellCheck SC1090](https://www.shellcheck.net/wiki/SC1090), [ShellCheck SC1091](https://www.shellcheck.net/wiki/SC1091), [eslint-plugin-n no-missing-require docs](https://raw.githubusercontent.com/eslint-community/eslint-plugin-n/master/docs/rules/no-missing-require.md).
- An absolute path is skipped rather than looked up on the machine. `/tmp/install.sh` exists on one machine and not on another, and a lint must give the same result on both. `missing-task-reference` still resolves a leading `/` from the config directory.
- `--log logs/x.sh` has the same shape as `bash -x scripts/x.sh`, so a path after an option and a space stays checked. Skipping both would hide real missing scripts.
- A small forward scanner in `shell-parts.ts` owns the quoting rules, with no shell parser and no new dependency. It keeps a stack of open quotes and `$(…)` parts and records where each part's command and word start. The joined-prefix check, the command check, the ampersand check and the spaced-path check all read from it. Its answers don't depend on the order of the offsets it is asked for, and offsets in text order read the text once. Sources: [POSIX shell command language](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html), [Git's shell test linter](https://code.googlesource.com/git/+/HEAD/t/lib-shell-parser.pl), [shell-quote](https://raw.githubusercontent.com/ljharb/shell-quote/main/README.md).
- In prose, an apostrophe after a letter, digit or underscore is part of the word, so “don't” never opens a quote. A backtick always starts the scan afresh, so one code span can't affect the next.
- One expression decides which characters join a path to a shell value: `$` and `=`. `:` and `~` stay out, because a quoted JSON value such as `{"command":"scripts/x.mjs"}` is a literal reference.
- A `<…>` directly after a path is a placeholder unless it reads as a redirect: a space after the `<`, a space or a file descriptor before the `>`, or a backtick inside. `x.sh<in.txt>out.log` with no space has the shape of a placeholder and is skipped.
- What a quoted text with a space means depends on the words before it. After an interpreter such as `node` or `bash`, with only flags between, it is one path. After `-c` or `eval` it is a command. Anywhere else both readings are tried, and the finding names the whole text when a `/` comes before its first space, and the last word otherwise.
- A runner is run when every word before it, back to the start of its command, can lead into a command: `node`, a flag, an assignment, a shell word such as `then` or `xargs`, a prompt, a list marker, or a key ending in `:`. A list of commands that take files would never be complete, and each gap would be a false error. A gap in the list of leading words is only an unchecked name.
- An import is recognized by the words directly before the quoted path and not by the fence's language, because a fence often names none. Only an import on a line where `node` has an evaluation flag before it is looked up, since Node resolves that one from the working directory.
- Quoted names are not read, which is a deliberate limit. None exist today, and stripping one quote pair is the upgrade.
- A name counts as code when `maskCode` blanks its first character. That reuses the existing fence and span rules instead of adding another parser. `unquoteBlocks` replaces blockquote markers with spaces first, so offsets stay the same and the other rules' masking doesn't change.
- Runner names are checked whatever `extensions` lists, because the runner's own lookup is fixed. The runner's order is in `scripts/script-listing.mjs` and the rule's in `runner-names.ts`, because the lint package compiles only its own `src/`. A root test compares them, since CI runs the root tests and not the lint package's own.
- The rule drops trailing periods and other sentence marks so a sentence can end with a runner command. The runner keeps them, so `check-diff.` can pass the lint and fail when run.
- Runner names are matched by exact letter case, so macOS and Linux CI agree. This is slightly stricter than the runner on a case-insensitive disk. Sources: [no-unresolved](https://raw.githubusercontent.com/import-js/eslint-plugin-import/main/docs/rules/no-unresolved.md), [forceConsistentCasingInFileNames](https://www.typescriptlang.org/tsconfig/forceConsistentCasingInFileNames.html), [Node.js on filesystems](https://nodejs.org/en/learn/manipulating-files/working-with-different-filesystems).
- The config errors are `extensions must be a non-empty list of file extensions such as ".mjs" or ".d.ts"` and `unknown option "<key>"`, each after the existing `invalid option for rule "missing-script-reference": ` prefix.
- A `$janissary/` reference that is gone from the checkout still passes on a machine whose `janissary` installation has the old file, as `missing-task-reference` already behaves. CI sets no `janissary`, so it catches the reference there.
- `defaultRuleSeverities` lists the rule at `error`, like every other rule.

## Preserved behavior

1. `missing-task-reference` keeps skipping fenced code. It must never report a path inside a fenced code block, even though the new rule reads fences. Pinned by "does not report a path inside a fenced code block" in `agent-lint/src/rules/missing-task-reference/rule.test.ts`.
2. `missing-task-reference` keeps its messages, letter-case hints and `$janissary/` lookup. A `$janissary/` hint must never lose its prefix or come from the environment root. Pinned by "keeps the config-directory $janissary/ case hint when the environment root is set" in the same file.
3. `missing-task-reference` stays silent about gitignored paths. A gitignored path must never be reported, and must never suppress the reports around it. Pinned by "reports missing paths around a gitignored path in order" in the same file.
4. `missing-task-reference` resolves a leading `/` from the config directory. The new rule's skip must never reach it. Pinned by "passes a leading-/ path that exists relative to the config directory from a nested file" in the same file.
5. A Markdown path ends at its first qualifying `.md`. `a/b.md.md` must never be read as one longer path by the Markdown rules. Pinned by "yields at most one token per run through the first qualifying .md" in `agent-lint/src/markdown/referenced-paths.test.ts`.
6. An npm script name is read after spaces and tabs only. The shared space helper must never cross a line break. Pinned by the cases in `agent-lint/src/rules/missing-package-script/invocations.test.ts`.
7. The runner lists its scripts when it's given no name. Sharing its lookup order must never break that. Pinned by "lists only runnable scripts, each once" in `scripts/script-listing.test.mjs`.

## Assumptions

1. The path extractor reads `.md` paths unless its caller names other extensions: `agent-lint/src/markdown/referenced-paths.ts:128`, `extensions = ['.md']`.
2. The extractor has one consumer besides the two reference rules: `agent-lint/src/rules/instruction-override/target-candidates.ts:82`, `referencedPaths(fenceMaskedSlice)`.
3. The runner executes the first candidate that exists inside `scripts/`: `scripts/run.mjs:23`, `find(existsSync)`.
4. `checkExactPath` never looks at the file type, so it reports a directory as found: `agent-lint/src/fs/exact-path.ts:45`, `return { status: 'found' }`. Running `scripts/run.mjs e2e` fails with `MODULE_NOT_FOUND`, so a directory name is a broken command.
5. `temp/` is gitignored: `.gitignore:3`, `temp/`.
6. A runner command can be followed by a comment instead of a name: `ai/guidelines/running-scripts.md:8`, `# lists all available scripts`.
7. A prototype of these rules checked 177 paths and 117 runner names on the tree and reported two paths, both illustrative examples in `ai/guidelines/running-scripts.md`. It reported no runner name and found none in plain text.
8. The repository's root ESLint run excludes the package: `eslint.config.mjs:206`, `'agent-lint/'`.
9. A rule without `validateOptions` rejects every option, so the new rule supplies one: `agent-lint/src/config.ts:72`, `const validateOptions = rule.validateOptions`.
10. CI's `agent-lint` job runs only the linter, not the package's tests: `.github/workflows/ci.yml:72`, `npm run lint:agents`.

## Existing functionality

1. Path bases, `$janissary/` handling and case hints, moved from `missing-task-reference` to the shared checker: `agent-lint/src/fs/missing-references.ts:58`, `tokenBases`, and `:92`, `caseHint`.
2. The batched gitignore filter, moved beside it: `agent-lint/src/fs/git-ignored.ts:60`, `gitIgnoredPaths`. Candidates outside the config directory never reach it, because one outside path makes git fail for the whole batch.
3. Exact-case lookup, called unchanged: `agent-lint/src/fs/exact-path.ts:18`, `checkExactPath`.
4. Path extraction that already skips placeholders, URLs and link destinations, extended with options: `agent-lint/src/markdown/referenced-paths.ts:126`, `referencedPaths`.
5. Finding a command and its name in raw text, whose shape the runner scanner follows: `agent-lint/src/rules/missing-package-script/invocations.ts:172`, `npmInvocations`. Its space helpers moved to `agent-lint/src/markdown/spaces.ts`.
6. Code masking that keeps offsets: `agent-lint/src/markdown/mask-code.ts:161`, `maskCode`, and `:60`, `nextFence`, now exported for blockquoted fences.
7. A rule that validates its options: `agent-lint/src/rules/overlong-instruction/rule.ts:21`, `validateOverlongOptions`.
8. The registry and default severities: `agent-lint/src/rule-registry.ts:18`, `ruleRegistry`, and `:40`, `defaultRuleSeverities`.
9. The regular-file check, moved out of `agent-lint/src/files.ts`: `agent-lint/src/fs/regular-file.ts:3`, `isRegularFile`.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command and must leave it green. The root checks exclude agent-lint, so every step that touches the package also runs its own `test`, `typecheck` and `lint` scripts, after `npm ci --prefix agent-lint`.

1. **Share the existence checker.** `agent-lint/src/fs/missing-references.ts` exposes `reportMissingReferences`, which takes the lint file, the references, the message prefix, whether a regular file is required, and the report callback, and reports the missing ones in the order given. `git-ignored.ts` beside it holds the gitignore query and `regular-file.ts` the file check. `missing-task-reference` only extracts paths from the fence-masked text and calls the checker with the prefix `Referenced file not found: `.
2. **Let the extractor take options.** Give `referencedPaths` its `extensions`, `delimiter` and `ending` options. Before and after this step, compare the tokens and offsets it returns for every file the root config lints, using a throwaway script outside the tree, and confirm they are identical. Findings alone prove little, because both present rules report nothing on a clean tree. Sources: [ruff-ecosystem](https://raw.githubusercontent.com/astral-sh/ruff/main/python/ruff-ecosystem/README.md), [Clippy lintcheck](https://raw.githubusercontent.com/rust-lang/rust-clippy/master/lintcheck/README.md), [eslint-remote-tester](https://raw.githubusercontent.com/AriPerkkio/eslint-remote-tester/master/README.md). Add the `instruction-override` test from requirement 26.
3. **Read shell text once.** In `agent-lint/src/rules/missing-script-reference/`, `shell-parts.ts` holds the scanner and `command-position.ts` the reader that says whether a word is the command being run. `joined-prefix.ts` and `joined-suffix.ts` decide what is joined before and after a path, `ampersands.ts` which `&` is part of a word, and `spaced-path.ts` which path holds a space. `last-before.ts` is the binary search they share for ordered offsets.
4. **Add the rule.** `runner-names.ts` finds each runner once with `scanRunners`, which returns the names and the offsets of the first arguments, and `module-import.ts` recognizes imports and Node evaluations. `rule.ts` reads the text through `agent-lint/src/markdown/unquote-blocks.ts`, extracts script paths, drops the ones that aren't literal and the ones in a runner's first-argument position, merges both kinds by offset, and calls the shared checker with the prefix `Script not found: `. Register the rule in `ruleRegistry` and `defaultRuleSeverities`, and add it to `agent-lint.config.json` after `missing-task-reference`.
5. **Tie the lookup orders.** Export `runnerCandidates` from `scripts/script-listing.mjs` and use it in `scripts/run.mjs`. The rule has a function of the same name.
6. **Clear the tree.** Run `npm run lint:agents` and read every `missing-script-reference` finding. Rewrite the two examples in `ai/guidelines/running-scripts.md`, then set the rule to `error`.
7. **Update the specs and guidance.** In `product/specs/agent-lint.md`, add a "Missing script references" section after "Missing task references", change the rule count to 15, describe `extensions` with the other options, and state what git does with a path it refuses. In `product/specs/script-runner.md`, say which script runs when several share a name. In `agent-lint/README.md`, add the rule's section and its source, and update the opening description, both rule counts, the config example, the list of rules that accept options, and the list of what `line` and `column` point at. The source is the "Missing referenced script file" entry in `product/research/lint-rules.md`. In `ai/guidelines/task-modules.md`, say that the lint reports a missing script path but skips placeholder paths and bare file names, so authors check those themselves.

## UI design

1. The surface is the linter's existing NDJSON finding line on standard output. It adds no flag, stream or field. A missing runner name prints like this:

```json
{"ruleId":"missing-script-reference","explanation":"A script named in an instruction file must exist.","file":"ai/tasks/example.md","line":12,"column":29,"severity":"error","message":"Script not found: check-dif"}
```

2. A run with no findings prints nothing. A bad `extensions` value prints the existing one-line config error on standard error and exits 2, as `overlong-instruction` does for its options.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts` runs the rule through `runCli`, on a `fixtures/` directory and on synthetic Markdown:

- Missing `.mjs` and `.sh` paths are reported with all seven fields in prose, inline code and a fence, and each occurrence is reported (1–4, 16, 17).
- Existing paths pass in the plain, `./`, `../` and `$janissary/` forms, and a missing `$janissary/` or `../` path is reported as written (5). A path that names a directory is reported (1).
- A bare name, a placeholder, `$root/…`, `~/…`, `--log=…`, `origin/master:…` and an absolute path report nothing (6–8, 29).
- A gitignored path reports nothing while the missing paths around it are reported, and so does a runner name when git ignores only its `.sh` candidate (9, 46).
- A path or a runner name that differs only in letter case gets the hint, including for a `.sh` and an exact-name script. A directory in another case and a mismatch in the installation root get none (14, 18).
- Names that exist as `.mjs`, `.sh` or exactly pass. Missing names are reported at their own column in code and never in prose (10–12). A name shaped like a path is reported once and only as a name (15).
- Paths joined to a shell value, before or after, report nothing, and separate quoted paths, paths after an option and a space, and paths before emphasis, redirects or markup are reported (27, 28, 30, 31).
- Second suffixes, repeated endings and lists of extensions (32, 33).
- Paths that hold a space, in every quoting form and in quoted commands (34).
- Ampersands between commands, in quoted words, in web addresses and after a backslash (35).
- Imports in fences, spans and prose, evaluated imports in each flag form, and imports on a line that evaluates nothing (36).
- A path after `cd`, and fences in blockquotes (37, 38).
- Runners as operands, in quotes, joined to a shell value and continued across lines, with the first argument skipped and later paths reported (13, 39–43).
- Names that hold a colon, an escaped space or a comma are reported whole (44).
- One table gives the same quoted lead to a path and a runner name and expects both to be read alike (47).
- A NUL, a symbolic link and a submodule each leave the gitignore filter on (48).
- Lines of 30,000 paths, imports or quoted values and of 100,000 quotes, substitutions or `node` words finish with exactly the expected findings (49).
- `extensions` replaces the default list, still checks runner names, accepts endings with several parts, digits, capitals, `_` and `-`, and refuses every unusable value with the exact message. An unknown option is refused too (19–21).

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts` calls the scanner directly: each runner form with its directory and offsets, every leading word, every operand form, quoted and continued runners, the characters a name can and can't hold, trailing marks, long words and long lines (10, 13, 39–45, 49).

`joined-prefix.test.ts`, `shell-parts.test.ts`, `command-position.test.ts` and `spaced-path.test.ts` beside it check that each reader gives the same answer when its offsets go backward (47).

`agent-lint/src/markdown/referenced-paths.test.ts`: several extensions at once, an explicit `.md` list that ends as the default does, the `'adjoining'` ending, and an ampersand that stays inside a Markdown path (19, 32, 50).

`agent-lint/src/rules/missing-task-reference/rule.test.ts`: the existing tests stay unedited and cover the shared checker. Two new ones cover a NUL and a path beneath a symbolic link (48).

`agent-lint/src/rules/instruction-override/target-candidates.test.ts`: a `.mjs` and a `.sh` path yield no candidate (26).

`agent-lint/src/run-cli.test.ts`: "gives every registered rule a default severity" gains the new rule at `error`, because it pins the whole map (22).

`scripts/script-listing.test.mjs`: the two lookup orders are equal, a trailing period is kept, the runner executes only the first match when names collide, and a name that matches nothing exits 1 with `run: script not found: publish` on standard error (51).

Requirements 22–25 change config and prose and are checked under Verification, because tests must not assert the contents of `ai/`.

## Out of scope

- Package scripts, which `missing-package-script` covers, and link destinations, which `broken-relative-link` covers.
- Checking `.js`, `.cjs`, `.ts` or `.py` paths in this repository. A prototype reported 112 more lines in 22 files, most of them made-up examples. The option leaves this open — user answer.
- Suggesting a similar name for a missing runner name, and linting `skills/` — offered and not chosen.
- An exemption list or comment for illustrative paths — offered and not chosen.
- Scripts inside a user's own project. The rule checks only the files agent-lint is configured to lint, against that config's directory and the installation.
- Following a change of directory, and checking whether an absolute path exists.
- Reading a quoted runner name, or a runner command in plain text.
- Telling an option's value from a script by knowing each command's options.
- Shell comments, here-documents, `$'…'` strings and backtick substitutions as grammar of their own. A path or a runner joined to a backtick substitution counts as standing next to a code span.
- Other paths that resolve from a module, such as `vi.mock('./x.mjs')` and `new URL('./x.mjs', import.meta.url)`, an incomplete import, and an import with a comment or a quoted name before `from`. They are still reported.
- Splitting a line into commands when looking for a Node evaluation. An import after `node build.mjs && deno --eval` on one line is reported. Code passed to `node -e` on a later line than the flag is not.
- A path whose last piece after a space has no `/`, as in `"docs/my build.mjs"`. It is skipped like a bare file name.
- A name with alternative endings, such as `check-diff.mjs/.sh`, and a path split by a comma inside braces.
- Adding the lint package's own tests to CI.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

The root `agent-lint.config.json` lists 15 rules at error severity. The README and `product/specs/agent-lint.md` describe the same messages and `.mjs` and `.sh` defaults as `rule.ts`. The examples in `ai/guidelines/running-scripts.md` and `ai/guidelines/task-modules.md` distinguish runner names from module scripts. The root `package.json` shows that the lint command builds the CLI. A clean result requires a run.

In `rule.test.ts`, "reports missing paths in inline code", "passes a runner name that exists as .mjs, as .sh, or by its exact name", "reports a missing runner name in inline code and in a fence at the name" and "reports missing paths and runner names on one line in text order" cover the four basic cases on `fixtures/main.md`. `runCli` in `agent-lint/src/run-cli.ts` returns 1 for errors. `pendingReport` in `agent-lint/src/fs/missing-references.ts` checks all candidates, including the installation fallback for `$janissary/`. With that fallback absent, losing `scripts/pr-commit.sh` leaves the runner name unresolved wherever no other candidate exists.

`scriptReferences` in `rule.ts` shows the order of the checks on a path: the runner's first argument, a second suffix and a list of extensions first, then a space, then literal text and what is joined before and after. `createShellScanner` in `shell-parts.ts` is the only place that reads quotes. `scanRunners` in `runner-names.ts` supplies both the names and the skipped arguments.

The scratch example below combines the two missing-reference cases. `scripts/old.mjs` has no tracked file at the root or under `ai/`. The `--file` option in `run-cli.ts` selects the scratch input while keeping the root configuration. The `.gitignore` entry for `temp/` matters because `reportMissingReferences` suppresses a finding when git ignores any candidate. For the rename example, `ai/tasks/workspace/merge-change-to-master.md` contains a `pr-commit` command. `runnerCandidates` in `runner-names.ts` tries `.mjs`, `.sh` and the bare name in order.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Copy a task file to `ai/script-check.md`, a scratch copy to delete afterwards. Don't use `temp/`: git ignores it, so a missing relative path in a file there is silent, because one of its candidate paths is ignored. Change one runner name to `check-dif` and one script path to `scripts/old.mjs`, then run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Both are reported at the right line and column and the run exits 1. Missing or extra findings mean the rule is wrong.
- Write a fenced block to the same scratch file holding `bash "$dir"/x.sh`, `bash /tmp/install.sh`, `"$janissary"/scripts/run.mjs e2e/session.mjs`, `git add scripts/run.mjs scripts/gone.sh`, `bash my\ dir/gone.sh` and `./scripts/run.mjs check-diff:fast`, and run the same command. Only `scripts/gone.sh`, `my dir/gone.sh` and `check-diff:fast` are reported. Any other finding means a literal check is wrong.
- Compare the tokens and offsets `referencedPaths` returns for the two Markdown callers with those from `master`, over `ai/**/*.md` and `AGENTS.md`, raw and fence-masked. Any difference means the Markdown rules read different paths.
- Temporarily rename `scripts/pr-commit.sh` and run `env -u janissary npm run lint:agents`. Every task that runs `pr-commit` is reported, and nothing else. Restore the name afterwards.
- Read the changed sentences in `ai/guidelines/running-scripts.md` and `ai/guidelines/task-modules.md`, and confirm the README, the spec and the config agree on 15 rules, the messages and the `extensions` default.
