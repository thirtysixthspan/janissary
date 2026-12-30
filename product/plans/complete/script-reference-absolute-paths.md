# fix(agent-lint): skip an absolute path in a script reference

**Complexity: 3/10** — ~3 added lines in 1 file, 6 requirements, ~8 test scenarios (p=4.36)

## Goal

Stop `missing-script-reference` from reporting a script that lives outside the project. In a command, a path starting with `/` means the root of the machine's filesystem, but the rule looks it up under the config directory. So `bash /tmp/install.sh` fails the lint with `Script not found: /tmp/install.sh`, and a wrong absolute path passes when the project happens to hold a file at the same relative path.

## Requirements

1. A script path starting with `/` is not reported, in a fenced code block, in an inline code span, or in prose. Entry text: "An absolute filesystem path in a command is looked up under the config directory, so a script outside the project is reported as missing."
2. A quoted path starting with `/` is not reported either, as in `node "/opt/missing/x.mjs"`. This is a boundary case of the same entry text.
3. A runner name after a runner path starting with `/` is not reported, as in `/opt/tool/scripts/run.mjs check-dif`. Spec text: "neither does a name after a runner whose own path holds a placeholder or a shell value".
4. A missing relative path beside an absolute one is still reported, including an argument after a runner path starting with `/`.
5. A relative path or runner joined to a shell value is still silent when what follows the join doesn't start with `/`, as in `"$dir/"missing/x.sh`. Spec text: "The same holds for a path joined, within one shell word, to a quoted part or a `$(…)` substitution". The present tests cover this only with paths that start with `/`, which requirement 1 now silences by itself.
6. The spec and the README say that absolute paths, and names after a runner given by an absolute path, are not checked.

## Design decisions

- The rule skips an absolute path rather than looking it up on the machine's filesystem. A script such as `/tmp/install.sh` exists on one machine and not on another, and a lint must give the same result on both.
- The skip covers prose and inline code as well as fences. An inline code span often holds a whole command, and nothing in the text tells `/scripts/x.mjs` meant from the project root apart from one meant from the filesystem root.
- A name after an absolute runner is skipped for the same reason as the path. The runner's directory isn't known, so neither are the scripts in it. The project's own runner is written as `./scripts/run.mjs` or `$janissary/scripts/run.mjs`, and both stay checked.
- The check goes in the rule, next to the one for literal paths, and applies to a path and a runner alike. `tokenBases` in the shared checker doesn't change, because `missing-task-reference` resolves a leading `/` from the config directory on purpose.

## Preserved behavior

1. `missing-task-reference` resolves a leading `/` from the config directory. An existing root-relative Markdown path must never be reported. Pinned by "passes a leading-/ path that exists relative to the config directory from a nested file" in `agent-lint/src/rules/missing-task-reference/rule.test.ts`.
2. `missing-task-reference` reports a leading-`/` path that names nothing under the config directory. The skip must never reach that rule. Pinned by "reports a leading-/ path present only relative to the containing file directory" in the same file.
3. Names after `./scripts/run.mjs` and `$janissary/scripts/run.mjs` are checked. A missing one must never become silent. Pinned by "reports a missing runner name in inline code and in a fence at the name" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.

## Assumptions

1. The shared checker gives a leading `/` one base, the config directory: `agent-lint/src/fs/missing-references.ts:55`, `if (token.startsWith('/'))`.
2. One filter decides whether a path and a runner are checked: `agent-lint/src/rules/missing-script-reference/rule.ts:41`, `function isLiteralAt`.
3. The path extractor splits at quotes, so a quoted absolute path is a token starting with `/`: `agent-lint/src/markdown/referenced-paths.ts:9`, `RUN_DELIMITERS`.

## Existing functionality

1. The filter for a path or runner at an offset: `agent-lint/src/rules/missing-script-reference/rule.ts:41`, `isLiteralAt`. Extend it.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Skip absolute references.** In `rule.ts`, have the filter that `scriptReferences` applies to paths and runners also refuse one that starts with `/`. Rename it from `isLiteralAt` to `isCheckedAt`, since an absolute path is literal and still not checked.
2. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, say that a path starting with `/` isn't checked, that a name after such a runner isn't either, and that this differs from how `missing-task-reference` treats a leading `/`.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with new lines at the end of `fixtures/main.md`:

- An absolute path in a fence, a quoted one, one in inline code, and one in prose report nothing, and a missing relative path on the same fenced line is reported (1, 2, 4).
- `check-dif` after `/scripts/run.mjs` and after `/opt/tool/scripts/run.mjs` reports nothing, and a missing relative path later in the second command is reported (3, 4).
- A relative path after a quoted variable, a quoted path after a variable, a relative path after a bare substitution, after a quoted substitution, and after a substitution that holds quotes report nothing, and neither does a name after a runner joined to a quoted variable (5).

The `missing-task-reference` tests stay unedited.

## Out of scope

- Checking whether an absolute path exists.
- A Windows path such as `C:/tools/x.mjs`, which is already skipped as a run holding `:`.
- The other entries in the pull request backlog.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

The absolute path guard in `isCheckedAt` in `rule.ts` applies to both paths and runner directories. In `fixtures/main.md` lines 53 and 56, `rule.test.ts` expects only the relative `missing/x.sh` on each line. The absolute install script and the name after the absolute runner produce no findings.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Write a fenced block holding `bash /tmp/install.sh`, `/opt/tool/scripts/run.mjs gone`, and `bash scripts/gone.sh` to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `scripts/gone.sh` is reported. A finding for `/tmp/install.sh` or `gone` means the fix is wrong. Delete the file afterwards.
