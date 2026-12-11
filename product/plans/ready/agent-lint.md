# feat(agent-lint): add a zero-dependency linter for agent instruction files

**Complexity: 7/10** — ~600 added lines in a new self-contained package, 36 requirements, 45 test scenarios (p=7.59)

## Goal

Add agent-lint, a custom rule-based linter for the agent-facing Markdown under `ai/` and `AGENTS.md`. It lives in a self-contained `agent-lint/` package whose TypeScript source is under `agent-lint/src/`, so it can later move to its own repository. Like ESLint, it reads a root `agent-lint.config.json`, checks every configured file against the enabled rules, and streams each violation as soon as it is found, with the rule id, the rule's explanation, the file location and the severity. Each rule is its own module under `agent-lint/src/rules/`. The first release ships one rule, `broken-relative-link`. It is the most valuable rule in `research/lint-rules.md` that needs no runtime dependency and only simple text parsing. The linter runs only in a new `agent-lint` CI job, so broken cross-references in agent instructions are caught before they reach `master` without slowing any local command.

## Requirements

Package and configuration:

1. The linter is a self-contained package in `agent-lint/`. It has its own `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.mjs`, vitest test suite and `README.md`, and it installs separately from the root package — feature text: "custom linter stored in /linter with /linter/src containing typescript source"; user answers: "use agent-lint for directory name and config file too", "the agent-linter directory should be self contained with its own test suite and eslint configuration. the goal is to eventually move the linter to another repo", "Own package.json and package-lock.json, installed separately".
2. The linter's compiled runtime imports only Node built-in modules. `agent-lint/package.json` has no `dependencies`, only `devDependencies` — feature text: "can be implemented without external dependencies and simple text parsing".
3. The linter reads `agent-lint.config.json` from the current working directory by default — feature text: "the config file should be stored in the root directory at linter.config.json"; user answer: "use agent-lint for directory name and config file too".
4. A `--config <path>` argument makes the linter read that file instead. The `files` and `ignores` globs, link destinations that start with `/`, and every reported `file` path resolve against the config file's own directory — scope-extras answer: "--config <path> flag"; user answer: "The config file's own directory".
5. The configuration's `files` key is a list of glob patterns naming the files to lint. Its optional `ignores` key is a list of glob patterns whose matches are removed — user answer: "Glob include list plus optional ignore list".
6. A file matched by more than one `files` pattern is linted once — follows from requirement 5.
7. The configuration's `rules` key maps a rule id to `"error"`, `"warn"` or `"off"`. Only rules set to `"error"` or `"warn"` run, and each violation carries its rule's configured severity — user answer: "Rule-id to severity map".
8. The linter reads every configured file and checks it against every enabled rule — feature text: "read in any files specified in the configuration and parse each for compliance with a set of enabled rules".
9. Each of these is a config error, reported before any file is linted: the config file is missing; it is not valid JSON; `files` is missing, empty or not a list of strings; `ignores` or `rules` has the wrong shape; a rule id is unknown; a severity is not `"error"`, `"warn"` or `"off"`; a `files` pattern matches no file — user answer: "Fail fast with exit 2 and one clear message".
10. `--config` without a path, any other flag, and any positional argument are config errors whose `message` names the bad argument — follows the "Fail fast with exit 2 and one clear message" answer.

Output and exit codes:

11. Each violation is printed to stdout as one JSON object on its own line (NDJSON) with exactly these fields — feature text: "signalled as output with rule id, rule explanation, violation file location, violation severity"; user answers: "json", then "One JSON object per line (NDJSON)":
    - `ruleId`
    - `explanation`
    - `file`, the path relative to the config file's directory with `/` separators
    - `line` and `column`, both 1-based, pointing at the opening `[` of the link, image or reference definition
    - `severity`, `"error"` or `"warn"`
    - `message`
12. Nothing else is written to stdout: no summary line, no array brackets, no banner — user answer: "One JSON object per line (NDJSON)".
13. Each violation is written when its rule reports it, before the next file is read — feature text: "render violations to output as they are found".
14. A config error or internal failure is written to stderr as one JSON object on one line with the fields `error` (`"config"` or `"internal"`) and `message`, for example `{"error":"config","message":"unknown rule id \"broken-link\""}` — user answer: "A JSON object on stderr".
15. When a matched file cannot be read, the linter writes an `internal` error naming the file and the system error code, lints no further files, and exits 2. Violations already written stay written — user answer: "Abort immediately with exit 2".
16. The exit code is 0 when no error-severity violation was found, including when only `"warn"` violations were found. It is 1 when at least one error-severity violation was found, and 2 on a config error or internal failure — adopted research suggestion (ESLint's exit codes).

The `broken-relative-link` rule:

17. Each rule is implemented in its own module under `agent-lint/src/rules/` — feature text: "each rule should be implemented in its own module in /linter/src/rules/".
18. The first release ships exactly one rule, `broken-relative-link` ("Broken relative link target", `research/lint-rules.md:149`). An inline link, image or `[label]: destination` reference definition whose relative destination names no existing file or directory is a violation — feature text: "Begin the implementation by enabling the single most valuable rule"; user answers: "Broken relative link target", "broken-relative-link".
19. The rule's explanation is exactly `A relative Markdown link must point at a file or directory that exists.` — user answer: "broken-relative-link".
20. A destination that exists as a directory, with or without a trailing slash, is valid — user answer: "An existing directory counts as a valid target".
21. Letter case is checked exactly on every platform. A destination that exists only in different letter case is a violation, including on case-insensitive filesystems such as macOS's default — user answer: "Case-exact check on every platform".
22. A destination containing a `<...>`, `{{...}}` or `${...}` placeholder is never reported — user answer: "Skip targets containing placeholders".
23. Links inside fenced code blocks and inline code spans are never reported. A link whose text is a code span, such as `` [`x`](../y.md) ``, is still checked — adopted research suggestion (code masking).
24. Destinations with a URI scheme such as `https:` or `mailto:`, destinations starting with `//`, and destinations starting with `#` are never reported. A `?query` or `#fragment` on a relative destination is ignored for the existence check — adopted research suggestion (destination normalisation).
25. A percent-encoded destination such as `my%20file.md` is checked as its decoded path `my file.md` — adopted research suggestion (destination normalisation).
26. A missing destination's `message` is `Link target not found: <target>`, where `<target>` is the destination exactly as written. A case-only mismatch's `message` is `Link target not found: <target> (case differs from <on-disk>)`. `<on-disk>` is the destination with each mismatched path segment rewritten in the case found on disk — user answer: "Raw target plus case hint".

Repository wiring:

27. The root `agent-lint.config.json` lints `ai/**/*.md` and `AGENTS.md`, ignores `ai/AGENTS_TEMPLATE.md`, and sets `broken-relative-link` to `"error"`. The template is ignored because its links are written relative to the repository it is copied into — user answers: "ai/**/*.md and AGENTS.md", "Fix the real link; add ai/AGENTS_TEMPLATE.md to ignores".
28. The link `../../AGENTS.md` at `ai/tasks/workspace/prepare-workspace.md:14` is corrected to `../../../AGENTS.md`, so a run over the root config reports no violations and exits 0 — user answer: "Fix the real link".
29. The root `package.json` gains `build:agent-lint`, which compiles agent-lint to `agent-lint/dist/`, and `lint:agents`, which runs `build:agent-lint` and then `node agent-lint/dist/cli.js` — user answers: "Compile with tsc to agent-lint/dist", "build:agent-lint compiles; lint:agents runs build:agent-lint then node agent-lint/dist/cli.js".
30. `.github/workflows/ci.yml` gains a separate `agent-lint` job. It checks out, sets up Node 24 with the npm cache keyed on `agent-lint/package-lock.json`, installs agent-lint's dependencies with `npm ci --prefix agent-lint`, and runs `npm run lint:agents`. It does not run agent-lint's own tests, typecheck or ESLint — user answers: "New separate CI job", "Job agent-lint, script lint:agents", "Only install, build and run the lint".
31. The linter run is not added to the root `build`, `lint`, `test`, `check`, `check:full` or `check-diff` — feature text: "only add the linter run to the full build that runs in ci".
32. The root ESLint, TypeScript, vitest and knip configurations do not lint, compile, test or scan anything under `agent-lint/` — user answer: "the agent-linter directory should be self contained".
33. A new test pins the root `package.json` `build` script as exactly `tsc && npm run build:web`. No existing test covers it — preserved-behavior answer: "npm run build unchanged".
34. `scripts/ci-workflow.test.mjs` fails when the `agent-lint` job, its `npm ci --prefix agent-lint` install, or its `npm run lint:agents` run goes missing — follows requirement 30 and the existing test's purpose.
35. `agent-lint/README.md` explains how to install, build and run the linter, the `--config` argument, every `agent-lint.config.json` key, the output format and the exit codes. It lists every available rule with its id, its explanation, and what it does and does not report — user answer: "add a readme that explain how to use the linter and enumerates and explains the available rules".
36. The "Pull request CI" section of `product/specs/testing.md` describes the fifth job, `agent-lint` — AGENTS.md: "when a change alters behavior, update the matching spec".

## Design decisions

- agent-lint is its own npm package with its own lockfile, installed with `npm ci --prefix agent-lint`, rather than an npm workspace member or a consumer of the root `node_modules`. Moving it to another repository is then a directory move (user answers on self-containment and on a separate install).
- agent-lint is compiled with its own `tsc` into the gitignored `agent-lint/dist/` and run as plain JavaScript with `node`. It is not run through `tsx` or Node's type stripping (user answer: "Compile with tsc to agent-lint/dist"). The root `.gitignore` entry `dist/` is unanchored, so it already covers `agent-lint/dist/`.
- agent-lint's `devDependencies` are `typescript`, `@types/node`, `vitest`, `eslint`, `typescript-eslint`, `eslint-plugin-security` and `eslint-plugin-sonarjs`. Each is pinned to the version range the root `package.json` uses today (user answers: "vitest", "Mirror the root rules that apply to src/").
- agent-lint's `eslint.config.mjs` mirrors the root rules that apply to `src/`: `max-lines` at 200, the four type-aware `@typescript-eslint` rules, `security/detect-unsafe-regex` and `security/detect-eval-with-expression`, and `sonarjs/cognitive-complexity` at 15. The 200-line limit is exempted for test files, as at the root (user answer: "Mirror the root rules that apply to src/").
- The package is ESM (`"type": "module"`) and compiles with `module` and `moduleResolution` set to `nodenext`, matching the root `tsconfig.json`. Relative imports carry `.js` extensions.
- Command-line arguments are parsed with `parseArgs` from `node:util` in strict mode, as `src/cli-args.ts` does, and its errors become config errors.
- Config globs are expanded with `globSync` from `node:fs`, as `src/open/glob.ts` does, with `cwd` set to the config file's directory. Only regular files are kept, and the result is sorted, so output order is the same on every run.
- Before extracting links, the rule replaces every character of a fenced code block or inline code span with a space, keeping newlines, so line and column positions stay exact. It follows CommonMark: a fence is 3 or more of one backtick or tilde character indented at most 3 spaces, and it closes only on the same character with at least as many and nothing after it. An unclosed fence runs to end of file. A code span closes only on a backtick run of the same length. This keeps example links inside code, such as the placeholder in `ai/tasks/update-documentation.md:145`, from being reported. Sources: https://spec.commonmark.org/0.31.2/ ; https://docs.rs/lychee-lib/0.24.2/src/lychee_lib/extract/markdown.rs.html ; https://github.com/becheran/mlc
- Link destinations are parsed as CommonMark describes, from inline links, images and `[label]: dest` reference definitions alike: the `<...>` form or a bare form with balanced parentheses, ending at whitespace before an optional title. A destination with a URI scheme of 2–32 characters starting with a letter is skipped, as are `//` and `#` destinations. The last of these also covers the `[//]: #` comment idiom at the top of the `ai/personas/` files. A `?query` and `#fragment` are stripped and the path is decoded with `decodeURI`, falling back to the raw path if decoding throws. A relative path resolves against the containing file's directory, and a leading `/` resolves from the config directory, as GitHub resolves it from the repository root. Sources: https://spec.commonmark.org/0.31.2/ ; https://github.com/facebook/docusaurus/pull/4407 ; https://app.unpkg.com/markdownlint-rule-relative-links@5.1.2/files/README.md
- The case-exact check walks the resolved path one segment at a time below the config directory. It compares each segment with the names `readdirSync` lists for its parent, so the result does not depend on the filesystem's case sensitivity.
- Each violation is written with a synchronous write to stdout's file descriptor, so it reaches the stream before the next file is read and the final exit cannot drop it. The exit code is set through `process.exitCode`, never `process.exit()`. Sources: https://eslint.org/docs/latest/use/command-line-interface ; https://nodejs.org/api/process.html
- Each rule module under `agent-lint/src/rules/` exports a rule object with `id`, `explanation` and a `check(file, report)` function. `file` carries the config-relative path, the absolute path, the text and the config directory, and `report` takes a 1-based line, a 1-based column and a message. Severity lives only in the config. The engine adds the rule id, explanation, file and severity to every report, and finds enabled rules through a registry module that lists every rule by id. Sources: https://raw.githubusercontent.com/DavidAnson/markdownlint/HEAD/doc/CustomRules.md ; https://eslint.org/docs/latest/extend/custom-rules ; https://github.com/remarkjs/remark-lint/tree/main/packages/unified-lint-rule
- The name agent-lint is used for the directory, the config file and the CI job, with `lint:agents` as the root package script (user answer: "Job agent-lint, script lint:agents" plus "use agent-lint for directory name and config file too").

## Preserved behavior

1. The existing CI jobs `typescript`, `lint`, `tests` and `build` still each run `npm ci` and then `npm run typecheck`, `npm run lint`, `npm run test` and `npm run build` respectively. Regression that must never occur: the agent-lint run is added as a step inside one of these jobs, or one of their commands changes. Pinned by `scripts/ci-workflow.test.mjs` "has a %s job that installs dependencies and runs %s".
2. `check-diff` selects exactly the checks it selects today and never runs `lint:agents`. Regression that must never occur: `selectChecks` gains an agent-lint check. Pinned by `scripts/diff-checks.test.mjs` "runs today's commands without a base".

## Assumptions

1. CI's pull-request workflow has four jobs. Each one checks out, sets up Node 24 with `cache: npm`, runs `npm ci`, and then runs one command — `.github/workflows/ci.yml:58` "`- run: npm ci`" followed by `.github/workflows/ci.yml:59` "`- run: npm run build`".
2. The root TypeScript project compiles only `src/` — `tsconfig.json` "`\"rootDir\": \"src\"`" and "`\"include\": [\"src/**/*.ts\"]`".
3. The root vitest projects include only `src/` and `scripts/` tests — `vitest.config.ts:13` "`include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`".
4. Root `npm run lint` is `eslint .`, so it walks into `agent-lint/` unless it is ignored — `package.json` "`\"lint\": \"eslint . --cache --concurrency=auto\"`"; the global ignore list is `eslint.config.mjs:210` "`ignores: ['dist/', 'temp/', ...`".
5. Root knip scans only `src/` and `web/src/` — `knip.json` "`\"project\": [\"src/**/*.{ts,tsx}\", \"web/src/**/*.{ts,tsx}\"]`".
6. The root `.gitignore` ignores `dist/` and `node_modules/` at any depth — `.gitignore` "`dist/`" and "`node_modules/`".
7. The broken link is the only real violation in the files the root config covers today — a scan of `ai/**/*.md` and `AGENTS.md` during planning found `ai/tasks/workspace/prepare-workspace.md:14` "`[`AGENTS.md`](../../AGENTS.md)`" plus three template-relative links in `ai/AGENTS_TEMPLATE.md` (lines 9, 13 and 36).
8. CI and local development run Node 24 — `.nvmrc` "`24`"; `ci.yml` "`node-version: 24`".
9. New package versions must pass the supply-chain gate before installation — `AGENTS.md` "Check package updates against the supply-chain blocklist before changing their versions."

## Existing functionality

1. `scripts/ci-workflow.test.mjs:24` "`describe('pull request CI workflow'`" parses `ci.yml` into job blocks with `jobBlocks()` and pins each job's install and run steps; the new `agent-lint` assertions reuse `jobBlocks()`.
2. `src/cli-args.ts:1` "`import { parseArgs } from 'node:util';`" is the house pattern for strict argument parsing.
3. `src/open/glob.ts:23` "`matches = globSync(pattern, { cwd });`" is the house pattern for built-in glob expansion.
4. `eslint.config.mjs:74` "`files: ['src/**/*.ts', 'src/**/*.tsx', 'web/src/**/*.ts', 'web/src/**/*.tsx']`" and the blocks after it are the rule sets agent-lint's own ESLint config copies.
5. `research/lint-rules.md:149` "`### Broken relative link target`" is the catalogue entry for the first rule, and its sources are listed in the README.

## Implementation steps

1. **Scaffold the package.** Before installing, run `$janissary/scripts/run.mjs check-malicious-package` on every chosen devDependency version, and pick another version if one is blocked or quarantined. Create `agent-lint/package.json` (`"name": "agent-lint"`, `"private": true`, `"type": "module"`, no `dependencies`). Its scripts are `build` (`tsc -p tsconfig.json`), `typecheck`, `test` (`vitest run`) and `lint` (`eslint .`). Then add:
   - `agent-lint/tsconfig.json`, with `rootDir` `src`, `outDir` `dist`, strict mode, `nodenext`, and test files excluded.
   - `agent-lint/eslint.config.mjs`, per the design decision above.
   - `agent-lint/package-lock.json`, generated with `npm install --prefix agent-lint`, then audited with `check-malicious-package --audit ./agent-lint/package-lock.json`.
   - `agent-lint/src/rule.ts`, holding the `Rule`, `LintFile`, `Report` and `Severity` types, so the package has source to typecheck from the first commit.

   The ESLint config scopes its type-aware, security and sonarjs blocks to `src/**/*.ts` excluding `*.test.ts`, with `projectService` and `tsconfigRootDir` set like the root block at `eslint.config.mjs:74`. Add `'agent-lint/'` to the root global ignore list at `eslint.config.mjs:210` so root `eslint .` skips the package. No `vitest.config.ts` is added, because vitest's defaults already find `src/**/*.test.ts` and exclude `node_modules/` and `dist/`. When `check-diff` passes a changed `agent-lint/` file to ESLint explicitly, ESLint prints its "File ignored" warning and does not fail; that is expected. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck` and `npm --prefix agent-lint run lint`.
2. **Engine.** Add these modules under `agent-lint/src/`, each under 200 lines:
   - `config.ts` — reads the config, validates it, and throws a `ConfigError` with the messages from requirements 9 and 10.
   - `files.ts` — glob expansion with `globSync`, ignore removal, de-duplication, regular-file filter, sorting, and the zero-match check.
   - `lint.ts` — reads each file in order through the injected `readFile`, runs every enabled rule, and writes each report through `writeOut` immediately as one `JSON.stringify` line with the fields in requirement 11's order. It returns whether an error-severity violation was seen. A read failure throws an internal error carrying the file path and the error's `code`.
   - `run-cli.ts` — exports a function that takes the argument list, the working directory and an injected `{ readFile, writeOut, writeErr }` I/O object, and returns the exit code 0, 1 or 2. It parses `--config` with `parseArgs` directly (strict, one string option), calls the modules above, and catches config and internal errors, writing each as one `JSON.stringify` line through `writeErr`.
   - `cli.ts` — the entry point compiled to `dist/cli.js`. It calls the `run-cli.ts` function with `process.argv.slice(2)`, `process.cwd()` and the production I/O, and assigns the result to `process.exitCode`. The production `writeOut` and `writeErr` are `writeSync` on file descriptors 1 and 2, and `readFile` is `readFileSync`.
   - `rule-registry.ts` — maps each rule id to its rule module. It starts empty, and step 3 adds the first entry. It is a plain lookup table, not a re-exporting barrel.

   Example: with a config that sets an unknown rule, `node dist/cli.js --config fixtures/x.json` prints `{"error":"config","message":"unknown rule id \"nope\""}` to stderr and exits 2. Tests for each module land in the same step. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `run lint` and `run test`.
3. **The `broken-relative-link` rule.** Add these modules:
   - `agent-lint/src/markdown/mask-code.ts` — blanks fences and code spans.
   - `agent-lint/src/markdown/link-destinations.ts` — yields each inline link, image and reference definition with its 1-based line and column and its raw destination.
   - `agent-lint/src/fs/exact-path.ts` — the case-exact existence check, returning found, missing, or the on-disk spelling.
   - `agent-lint/src/rules/broken-relative-link.ts` — applies the skip rules, normalises the destination, calls the check, and reports the messages from requirement 26.

   Register the rule in `rule-registry.ts`. Fixtures live under `agent-lint/test-fixtures/broken-relative-link/`, a small tree with a `agent-lint.config.json` that tests run with `--config`. Example output line: `{"ruleId":"broken-relative-link","explanation":"A relative Markdown link must point at a file or directory that exists.","file":"ai/tasks/workspace/prepare-workspace.md","line":14,"column":474,"severity":"error","message":"Link target not found: ../../AGENTS.md"}`. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `run lint` and `run test`.
4. **Repository wiring.** In one commit, so the run is green from its first CI appearance:
   - Add the root `agent-lint.config.json` from requirement 27.
   - Fix `ai/tasks/workspace/prepare-workspace.md:14`.
   - Add the root `build:agent-lint` (`npm --prefix agent-lint run build`) and `lint:agents` scripts.
   - Add the `agent-lint` job to `.github/workflows/ci.yml`.
   - Extend `scripts/ci-workflow.test.mjs` with the `agent-lint` job assertions and the root `build` script pin.
   - Update `product/specs/testing.md`'s "Pull request CI" section.

   Build command: `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must print nothing and exit 0.
5. **README.** Write `agent-lint/README.md` per requirement 35, with the rule's explanation copied verbatim from the rule module. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Command line.** The only user-facing surface is the `npm run lint:agents` command and its output in a terminal or the CI log. It has no interactive input, prompts, colour or progress display. A clean run prints nothing and exits 0. Each violation is one NDJSON line on stdout, and each config or internal error is one JSON line on stderr (requirements 11–16). The `--config <path>` argument is the only option. Its style follows ESLint's command-line conventions for exit codes and its `files`/`ignores` config vocabulary.
2. **CI checks list.** The pull request's checks list shows a new check named `agent-lint` beside `typescript`, `lint`, `tests` and `build`. Its log shows the violation lines.

## Tests

agent-lint's own suite runs with `npm --prefix agent-lint run test`, and its files sit beside the modules they cover:

- `agent-lint/src/config.test.ts` — one case per config error in requirement 9, each with its exact message; a valid config with `"off"` disables its rule (req 7).
- `agent-lint/src/files.test.ts`, against a fixture tree:
  - `files` globs resolve against the config directory (req 4, 5).
  - `ignores` removes matches (req 5).
  - Overlapping patterns lint a file once (req 6).
  - The result is sorted, and a matched directory is dropped.
  - A pattern matching nothing is a config error (req 9).
- `agent-lint/src/lint.test.ts`, which injects a recording `readFile` and `writeOut` so reads and writes land in one ordered event log:
  - Every violation line parses as JSON with exactly the seven field names of requirement 11.
  - Lines arrive in file order, the first file's violations are written before the second file is read (req 13), and nothing else reaches stdout (req 12).
  - A `"warn"` violation carries `"warn"` (req 7).
  - When `readFile` throws `EACCES` for the second file, linting stops with an `internal` error naming that file and `EACCES`. The first file's violations are already written, and the third file is never read (req 15).
- `agent-lint/src/run-cli.test.ts` — calls the `run-cli.ts` function with fixture configs and recording I/O. It asserts the exit codes: 0 when clean, 1 for an error violation, 0 for warnings only, and 2 for config and internal errors (req 16). It also asserts the one-line stderr JSON shape for both error kinds and an empty stdout on a config error (req 14). It also checks the arguments: with no argument the working directory's `agent-lint.config.json` is used (req 3), `--config` picks a different file (req 4), and a missing value, an unknown flag and a positional argument each give a config error naming the argument (req 10). It spawns no process, so the suite needs no prior build.
- `agent-lint/src/markdown/mask-code.test.ts`:
  - Backtick and tilde fences.
  - A 3-backtick line inside a 4-backtick fence does not close it.
  - An unclosed fence runs to end of file.
  - Code spans with matched and unmatched backtick runs.
  - A link whose text is a code span is kept (req 23).
  - Line and column positions are unchanged.
- `agent-lint/src/markdown/link-destinations.test.ts` — inline links, images, reference definitions, `<...>` destinations, destinations with balanced parentheses, destinations followed by titles, and 1-based line and column at the opening `[` (req 11, 18).
- `agent-lint/src/fs/exact-path.test.ts` — exact match, missing path, case-only mismatch returning the on-disk spelling, and directories (req 20, 21).
- `agent-lint/src/rules/broken-relative-link.test.ts`, against `agent-lint/test-fixtures/broken-relative-link/`:
  - A missing file is reported with message and explanation verbatim (req 18, 19, 26).
  - Existing file and directory targets, with and without a trailing slash, pass (req 20).
  - A case mismatch is reported with the case hint (req 21, 26).
  - Placeholder destinations are skipped (req 22).
  - Links in code are skipped (req 23).
  - `https:`, `mailto:`, `//` and `#` destinations are skipped, and `?query`/`#fragment` are stripped (req 24).
  - `%20` decodes to a space (req 25).
  - A leading `/` resolves from the config directory (req 4).
  - The `[//]: #` comment idiom is skipped (req 24).

Root suite (`npm test`):

- `scripts/ci-workflow.test.mjs`:
  - New: the `agent-lint` job exists and runs `npm ci --prefix agent-lint` before `npm run lint:agents` (req 30, 34).
  - New: the root `build` script is exactly `tsc && npm run build:web` (req 33).
  - New: no root `build`, `lint`, `test`, `check` or `check:full` script mentions `agent-lint` or `lint:agents` (req 31).
  - The existing four-job cases must keep passing (preserved behavior 1).
- `scripts/diff-checks.test.mjs` "runs today's commands without a base" must keep passing unchanged (preserved behavior 2).

## Out of scope

- Every rule in `research/lint-rules.md` other than `broken-relative-link`. That includes "Invalid link fragment or anchor" (the `#fragment` part is not checked), "Reference or link resolves outside project root", and "Missing referenced path or file" (paths in prose and backticks are not checked).
- Linting only files named on the command line, GitHub Actions annotation output, and anchor validation (declined scope extras).
- Inline disable directives.
- A human-readable output format and a summary line (user answer: NDJSON only).
- Running agent-lint's own tests, typecheck or ESLint in CI (user answer: "Only install, build and run the lint"), and covering agent-lint's source with the root `check-diff` (user answer: self-contained).
- Running the linter as part of root `build`, `lint`, `check` or `check-diff`.
- Indented (4-space) code blocks and HTML blocks; links inside them are still checked.
- Publishing agent-lint to npm or moving it to its own repository.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step.
2. `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint` and `npm --prefix agent-lint run test` all pass.
3. `npm run lint:agents` from the repository root prints nothing and exits 0 (`echo $?` prints `0`).
4. Temporarily change the fixed link in `ai/tasks/workspace/prepare-workspace.md` back to `../../AGENTS.md` and rerun `npm run lint:agents`. Expect exactly one stdout line, the example in step 3 of the implementation steps, and exit code 1. Revert the change.
5. Temporarily set `broken-relative-link` to `"nope"` in `agent-lint.config.json` and rerun. Expect a single stderr line, `{"error":"config","message":...}` naming the bad severity, nothing on stdout, and exit code 2. Revert.
6. A failure shows as extra or missing stdout lines, any non-JSON line, or a different exit code.
