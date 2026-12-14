# feat(agent-lint): add a missing-task-reference rule for backticked and prose Markdown paths

**Complexity: 7/10** — ~285 added lines across three new modules, 25 requirements, 34 test scenarios (p=7.16)

## Goal

Add a `missing-task-reference` rule to agent-lint so a Markdown file referenced in backticks or by an `execute`/`Read`/`Delegate` instruction must exist. Task files couple to each other mostly through backticked paths such as `ai/tasks/workspace/prepare-workspace.md` and `ai/shared/agents.md`, not through Markdown links. The existing `broken-relative-link` rule masks code and explicitly does not check "Paths in prose or backticks", so renaming, moving, or deleting a task or shared file silently breaks every caller at agent runtime. The new rule closes that gap at `error` severity. The same change fixes the genuinely broken references it finds in `ai/` today, so `npm run lint:agents` still exits 0 on the tree.

## Requirements

Rule contract:

1. The rule id is `missing-task-reference` and its explanation is exactly "A file referenced in backticks or by an execute or read instruction must exist." — feature text.
2. The rule runs at `error` in the root `agent-lint.config.json` and in the no-config defaults (`defaultRuleSeverities`) — feature text: "severity `error` (root `agent-lint.config.json` object and the no-config default".
3. The rule accepts no options; any option key in its config entry is the existing `invalid option for rule "missing-task-reference": unknown option "<key>"` config error — feature text: "no options in this version".
4. Each missing reference is reported once per occurrence, in text order, at the 1-based line and column of the path's first character. Two occurrences of the same missing path produce two reports — feature text.
5. The message is `Referenced file not found: <path as written>`, where the path is the extracted token without any `:<line>` suffix — feature text.
6. When no base finds the file but one base under the config directory finds it with different letter case, the message gains the suffix ` (case differs from <on-disk path>)`, with the token as written and each mismatched segment rewritten in its on-disk case, keeping the `./`, `../`, `/`, or `$janissary/` prefix — feature text: "mirroring `broken-relative-link`". When both the config-directory base and the file-directory base find a case mismatch, the first base in resolution order supplies the hint — settled answer (recommended default accepted).

Extraction:

7. Text inside fenced code blocks is not scanned, including a fenced example naming a nonexistent file. Inline code spans are scanned — feature text.
8. A path token is an optional `$janissary/`, `./`, `../`, or `/` prefix, then path segments, ending in `.md`, and it contains at least one `/` (the prefix counts, so `./sibling.md` is checked) — feature text: "followed by at least one directory segment", with its `./` sibling test case.
9. A path token inside a code span that also carries arguments is found: `` `execute ai/tasks/fix-a-bug.md "<bug text>"` `` yields `ai/tasks/fix-a-bug.md` — feature text.
10. A trailing `:<line>` suffix, a `#fragment`, or sentence punctuation after `.md` is not part of the token — feature text for `:<line>`; fragment and punctuation follow from "only file existence is checked here".
11. A token containing `<`, `>`, `*`, `?`, `{`, or `}` is skipped as a placeholder or glob — feature text.
12. A token with a URI scheme, or starting with `//`, is skipped — feature text.
13. A bare filename with no `/` is skipped — feature text.
14. A Markdown link or reference-definition destination is skipped, so a missing link target is reported once, by `broken-relative-link` — feature text. A backticked path in a link's text is not a destination and is checked.

Resolution:

15. A token with a leading `/` resolves from the config directory only — feature text.
16. A `$janissary/<path>` token passes when `<path>` exists with exact case under the config directory or, when the `janissary` environment variable is set, under that root. A case mismatch under the environment root counts as missing and gives no hint — feature text.
17. Any other token is tried against the config directory first, then against the containing file's directory — feature text.
18. A token whose every base resolves outside the config directory, or is missing there, is reported with the plain message, matching `broken-relative-link` — feature text.
19. A token that no base finds is not reported when git reports its config-relative path as ignored (for example `./temp/pr-body.md`, under `temp/` in the root `.gitignore`), because such a path names a scratch file the playbook tells the agent to write — settled answer (recommended default accepted). This holds even when a candidate segment is non-ASCII or contains a backslash, whose name git would C-style quote in newline mode: the comparison is against the unquoted name git returns in `-z` mode. When the config directory is not inside a git worktree or git cannot run, nothing is skipped and the token is reported.

Wiring and acceptance:

20. The rule is registered in `ruleRegistry` and `defaultRuleSeverities`, and the key-parity test lists it at `error` — feature text.
21. `product/specs/agent-lint.md` gains a per-rule section, and its count of error rules in the no-config defaults becomes seven — feature text.
22. `agent-lint/README.md` gains a Rules entry and a Sources entry, its rule count becomes eleven, its error-rule enumerations become seven, and its configuration example lists the rule — feature text.
23. `ai/tasks/fix-agent-linter-warnings.md` gains no recipe and is not edited, so it still acts only on warn findings and stops on errors — feature text.
24. These genuinely broken references in `ai/` are fixed in the referring file — settled answers (recommended defaults accepted):
    - `feature/build-a-feature.md` and `feature/plan-a-new-feature.md` in `ai/tasks/research/find-feature-gaps.md` and `ai/tasks/research/find-feature-ideas.md` become `ai/tasks/feature/build-a-feature.md` and `ai/tasks/feature/plan-a-new-feature.md`.
    - The backticked link text `../guidelines/imports-and-barrel-files.md` in `ai/tasks/hygiene/improve-namespacing.md` becomes `../../guidelines/imports-and-barrel-files.md`, matching the link's own destination.
    - The example argument `product/plans/ready/example.md` in `ai/tasks/feature/create-a-feature-map.md` becomes the placeholder `product/plans/ready/<plan>.md`.
    - `./product/plans/ready/sql-path.md` in `ai/tasks/feature/plan-a-new-feature.md` becomes `./product/plans/complete/sql-path.md`, and the sentence calls it a completed plan rather than "the plan currently in `ready/`".
25. The `agent-lint` package builds, typechecks, lints, and tests green on its own scripts, and `npm run lint:agents` from the repository root exits 0. Any further hit found then is fixed in the referring file when it is a genuine broken reference, or, when it is a proven example or placeholder, rewritten into a form the skip rules above already cover (as for `example.md`), never by narrowing the rule to `ai/` paths — feature text.

## Design decisions

- The rule is a per-file `check` in `agent-lint/src/rules/missing-task-reference/rule.ts`, following `broken-relative-link`. No `checkAll`, because each finding depends on one file only.
- Fence-only masking is a new `maskFences` export in `agent-lint/src/markdown/mask-code.ts` that runs the existing private `maskFencedBlocks` without `maskCodeSpans`. `maskCode` itself is unchanged — feature text: "the existing `maskCode` blanks spans too, which is wrong here".
- The extractor is a pure function in a new `agent-lint/src/markdown/referenced-paths.ts`. It takes fence-masked text and returns each token with its start offset, in text order. It splits the text into runs at whitespace, backtick, `(`, `)`, `[`, `]`, `"`, `'`, `,`, `;`, and `|`. In each run, the token is the run's prefix through the first `.md` that ends the run or is followed by a character other than a letter, digit, `_`, `-`, or `/`. A run with no such `.md` yields nothing. The token starts at the run's start, so the reported column is the run's first character. The skip checks (requirements 11–14) apply to the token, and the scheme and `//` checks apply to the run's start.
- A link destination is recognised locally: a run is a destination when the characters before it are `](`, or `]:` followed by spaces or tabs, allowing one line break between, the same separation `linkDestinations` accepts. Angle-bracket destinations already contain `<` and are skipped by requirement 11. This deliberately does not reuse `linkDestinations` offsets, because `LinkDestination` carries only the `[` position and `agent-lint/src/markdown/link-destinations.ts` is at 198 non-blank lines, so adding a destination offset there would breach the 200-line cap.
- Path resolution is shared. `resolveDestination`, `relativeSegments`, `toAbsolute`, `absoluteSegments`, `onDiskDestination`, and the `Resolved` type move from `agent-lint/src/rules/broken-relative-link/rule.ts` into a new `agent-lint/src/fs/resolve-path.ts`. `resolveDestination` takes its base directory as an argument instead of choosing it from a leading `/`, and `broken-relative-link` keeps choosing its own base (config directory for `/`, else the file's directory). Both rules then build the case hint the same way.
- `checkExactPath` needs no change. Its first parameter is already the root it walks from and refuses to leave (see Assumptions 2–3), so the rule calls it with the config directory and with the `$janissary` root. The parameter is not renamed — feature text asked to generalise it, and it already is general.
- The `janissary` environment variable is read from `process.env` when the rule checks a `$janissary/` token, and resolved with `path.resolve`. An empty value counts as unset.
- The git-ignore skip uses one `git check-ignore -z --stdin` subprocess per linted file, and only when that file has at least one would-be report with a candidate. So a clean tree spawns no git process. It runs with the config directory as its working directory, with no shell and a fixed argument list, and receives the deduplicated config-relative resolved paths of each would-be report from each base that resolves inside the config directory on standard input only, joined with NUL characters and a trailing NUL, never as command-line arguments; it splits standard output on NUL while filtering empty entries instead of splitting on newlines, so a candidate whose name git would C-style quote (a non-ASCII or backslash name) round-trips unquoted and compares exactly. Exit 0 means some paths are ignored, exit 1 means none are, and any other exit or spawn failure means none are skipped. The rule collects a file's would-be reports first, filters them, and emits the rest in text order. The helper (`gitIgnoredPaths`) is a private function in the rule file and uses `spawnSync` from `node:child_process`; it stayed there because the rule file is under the 200-line cap. Research suggestion, adopted: AsItIs's stale-path rule "reads `.gitignore` files ... and skips any path they cover" (https://asitis.app/rules/stale-path); `git check-ignore` `--stdin` and its exit codes (https://git-scm.com/docs/git-check-ignore). It keeps the "no options" and "no new dependencies" constraints. It also keeps local and CI runs consistent: a developer whose `temp/pr-body.md` exists passes on existence, and a fresh CI clone passes on the ignore.
- No new dependency is added — feature text.

## Preserved behavior

1. `broken-relative-link` keeps reporting each missing link exactly once, with its case-differing hint rewritten segment by segment, after its resolution helpers move to `agent-lint/src/fs/resolve-path.ts`, keeps resolving a leading-slash destination from the config directory, and keeps reporting a destination escaping the config directory with the plain message and no case hint. It must never change a message, a position, or which links it reports. Pinned by `agent-lint/src/rules/broken-relative-link/rule.test.ts` "reports both case-differing segments from a subdirectory file", "resolves a leading-slash destination from the config directory", and "reports a destination escaping the config directory with the plain message and no case hint" (and the rest of that file).
2. `maskCode` keeps blanking both fenced blocks and inline code spans, preserving length and line positions, after `maskFences` is added beside it. It must never stop masking spans. Pinned by `agent-lint/src/markdown/mask-code.test.ts` "preserves length and line positions and turns a tab inside code into one space".
3. `checkExactPath` keeps treating a path outside its root as missing and keeps returning the full on-disk path for a case-only mismatch. It must never resolve a sibling reached through `..`. Pinned by `agent-lint/src/fs/exact-path.test.ts` "reports missing for an existing sibling file reached only by a parent segment".
4. Every registered rule keeps a default severity. The key-parity test must never pass with a rule missing from `defaultRuleSeverities`. Pinned by `agent-lint/src/run-cli.test.ts` "gives every registered rule a default severity", whose expected map gains `'missing-task-reference': 'error'`.

## Assumptions

1. `broken-relative-link` blanks code before reading link destinations — `agent-lint/src/rules/broken-relative-link/rule.ts:172` "`linkDestinations(maskCode(file.text))`".
2. `checkExactPath` walks from its first argument and returns `found`, `missing`, or `case-mismatch` with an `onDiskPath` — `agent-lint/src/fs/exact-path.ts:18` "`export function checkExactPath(configDir: string, resolvedPath: string): ExactPathResult`".
3. `checkExactPath` returns `missing` for a path outside its first argument — `agent-lint/src/fs/exact-path.ts:20` "`if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))`".
4. `positionAt` turns a text offset into a 1-based line and column — `agent-lint/src/markdown/position.ts:1` "`export function positionAt(text: string, index: number)`".
5. Non-test agent-lint sources are held to 200 non-blank, non-comment lines — `agent-lint/eslint.config.mjs:9` "`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`".
6. A per-file rule receives no options; only `checkAll` does — `agent-lint/src/lint.ts:67` "`rule.check(file, report);`".
7. A rule with no `validateOptions` rejects any option key — `agent-lint/src/config.ts:80` "`const unknown = Object.keys(options)[0];`".
8. `temp/` is gitignored at the repository root — `.gitignore:3` "`temp/`".
9. The warnings playbook acts only on warn findings — `ai/tasks/fix-agent-linter-warnings.md:51` "Act only on findings with `\"severity\":\"warn\"`".
10. CI runs agent-lint only through `npm run lint:agents` after `npm ci --prefix agent-lint` — `.github/workflows/ci.yml:71` "`npm ci --prefix agent-lint`".

## Existing functionality

1. Destination resolution and case-hint rewriting, to move into `agent-lint/src/fs/resolve-path.ts` and reuse — `agent-lint/src/rules/broken-relative-link/rule.ts:76` "`function resolveDestination(file: LintFile, destination: string): Resolved`", `:101` "`function relativeSegments(configDir: string, segments: string[]): string[] | null`", and `:114` "`function onDiskDestination(`".
2. URI-scheme test, copied into the new rule — `agent-lint/src/rules/broken-relative-link/rule.ts:7` "`const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]{1,31}:/;`".
3. Fence walking, reused by `maskFences` — `agent-lint/src/markdown/mask-code.ts:112` "`function maskFencedBlocks(text: string, chars: string[]): void`".
4. Exact-case existence walk, reused for both roots — `agent-lint/src/fs/exact-path.ts:18` "`export function checkExactPath`".
5. Offset-to-position conversion — `agent-lint/src/markdown/position.ts:1` "`positionAt`".
6. Rule registry and default severities — `agent-lint/src/rule-registry.ts:13` "`export const ruleRegistry`" and `:30` "`export const defaultRuleSeverities`".
7. Fixture-driven rule tests through `runCli`, with `atLine` and `runRuleDirectly` helpers — `agent-lint/src/rules/broken-relative-link/rule.test.ts:23` "`function runFixture(config = 'agent-lint.config.json')`".

## Implementation steps

Install agent-lint's own dependencies first: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, which root ESLint ignores and root vitest does not include. So every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. **Extract shared resolution.** Create `agent-lint/src/fs/resolve-path.ts` holding the moved helpers from Existing functionality 1, with `resolveDestination` taking `(baseDir, destination)`. Update `broken-relative-link/rule.ts` to import them and pass its own base. No behaviour change. Build: `$janissary/scripts/run.mjs check-diff` plus the agent-lint scripts; the unchanged `broken-relative-link` tests prove it.
2. **Add fence-only masking and the extractor.** Export `maskFences` from `mask-code.ts`. Add `referenced-paths.ts` per the extraction design decision, with unit tests. Build: `$janissary/scripts/run.mjs check-diff` plus the agent-lint scripts.
3. **Add the rule.** Add `rules/missing-task-reference/rule.ts` with its private git-ignore helper, register it in `ruleRegistry` and `defaultRuleSeverities` at `error`, update the parity test, and add the fixtures and rule tests. Do not add it to the root config yet, so `lint:agents` stays green. Build: `$janissary/scripts/run.mjs check-diff` plus the agent-lint scripts.
4. **Fix references and enable the rule.** Apply the five `ai/` text fixes in requirement 24. Add `"missing-task-reference": { "severity": "error" }` to the root `agent-lint.config.json` after `broken-relative-link`. Run `npm run lint:agents` and resolve any further hit per requirement 25. Build: `$janissary/scripts/run.mjs check-diff` plus `npm run lint:agents` exiting 0.
5. **Spec and README.** Add a "Missing task references" section to `product/specs/agent-lint.md` after "Broken relative links", describing extraction, skips, resolution order, the git-ignore skip, and the message. Change its "the six rules the root configuration sets to error" to seven. In `agent-lint/README.md`, add a `### \`missing-task-reference\`` entry after `broken-relative-link` in the same "It reports / It does not report" shape, add a sources paragraph under `## Sources` built from the `research/lint-rules.md` entries "Missing referenced path or file" and "Missing @import or reference target", change "This release has ten rules." to eleven, update the six-error-rule sentence and enumerations near the top and in the `--file` section to seven, add the rule to the configuration example, and extend the opening summary. Under `broken-relative-link`, change "Paths in prose or backticks are not checked." to say they are checked by `missing-task-reference`. Build: `$janissary/scripts/run.mjs check-diff`.

Example finding, one NDJSON line on stdout:

```
{"ruleId":"missing-task-reference","explanation":"A file referenced in backticks or by an execute or read instruction must exist.","file":"ai/tasks/example.md","line":12,"column":10,"severity":"error","message":"Referenced file not found: ai/tasks/workspace/prepare-workspce.md"}
```

## UI design

1. **Command line.** The only surface is the existing agent-lint NDJSON stream from `npm run lint:agents` or `node agent-lint/dist/cli.js`. Each finding is one line with the same seven fields as every other rule, in file order then text order, and an error finding makes the run exit 1. No flag, prompt, or colour is added. This matches the existing output contract in `agent-lint/README.md` "Output format" — settled by established behaviour.

## Tests

New `agent-lint/src/rules/missing-task-reference/rule.test.ts` with `fixtures/` (an `agent-lint.config.json` whose `files` list names only the root and nested `.md` files under test, a `.gitignore` naming `scratch/`, and an `install/` tree for `$janissary` that the config does not lint), following `broken-relative-link/rule.test.ts`. A `beforeEach` stubs `janissary` to `''` with `vi.stubEnv` so an ambient value from a Janissary tab never leaks in, and an `afterEach` calls `vi.unstubAllEnvs`. The git-ignore cases rely on the fixtures sitting inside the repository's git worktree, which holds for any checkout:

- Passes: an existing config-relative path referenced from a nested file (reqs 8, 17); a `./` sibling (8, 17); a `../` path that re-enters (17); a `$janissary/` path present only under a fixture install root set with `vi.stubEnv('janissary', …)` (16); a span carrying trailing arguments (9); a token followed by `:12` and by `#section` (10).
- Reports: a missing span path (4, 5); a missing bare prose path (4); a missing `execute` argument (9); a missing token followed by `:12` and by `#section`, reported without the suffix (4, 5, 10); a case-only mismatch with the hint, including `./`, `/`, and `../` prefixed hints, the first-base hint when both bases mismatch, and a `$janissary/` hint with its prefix restored, kept even when the environment root is set (6); a `../` path resolving outside the config directory with the plain message (18); a leading-`/` path present only relative to the containing file's directory, reported plainly (15); a `$janissary/` path missing with the variable unset or empty, a case-only mismatch under the environment root, and a `$janissary/../outside.md` token climbing out of the environment root, each reported plainly with no hint from that root (16); the same missing path twice, as two reports in text order (4); a backticked path in a link's text (14).
- Skips: each placeholder character, a glob, a bare filename, a scheme URL, a `//` path, fenced content including a fenced example naming a nonexistent file, a missing inline link destination and a missing reference-definition destination (7, 11–14); a missing path under the fixture's gitignored `scratch/` and under `ignored/`; a hinted would-be report whose token case is gitignored (`scratch/pr-body.md` against the on-disk `Scratch/Pr-Body.md`); the missing paths around a gitignored path, still reported in text order with only the ignored path suppressed; and a gitignored absent path with a non-ASCII name (`ignored/café.md`) (19).
- Not inside a git worktree: calling the rule's `check` directly with a `LintFile` whose `configDir` is a fresh `mkdtempSync` directory under `os.tmpdir()` and whose text names `ignored/b.md` still reports it plainly, and the temporary directory is removed afterwards (19).
- Config: an option key on the rule is a config error with exit 2 (3).

New `agent-lint/src/markdown/referenced-paths.test.ts`: each run delimiter bounds a run; the token ends before `:`/`#`/sentence punctuation and a `.mdx` ending does not match, while a later qualifying `.md` in the same run after a non-qualifying one still yields the prefix through it; at most one token per run, through the first qualifying `.md`; `./`, `../`, `/`, and `$janissary/` prefixed forms are kept and a bare filename is skipped; a span carrying trailing arguments yields only the path; offsets are carried in text order starting at each run's start; an inline destination is skipped immediately after `](` and across one line break after `](`, a reference destination after `]:` and across one line break, and two line breaks after the opener yield the token instead; a backticked path in a link's text is yielded while that link's destination is skipped; each placeholder character in a token is skipped and one after the token's `.md` does not skip it; a scheme URL and a `//` path are skipped at the run start; and combined with `maskFences`, fenced text yields nothing while an inline span path is yielded.

`agent-lint/src/markdown/mask-code.test.ts`: `maskFences` blanks fenced blocks including a tilde fence to the end of an unclosed fence, leaves inline spans intact, and preserves length and line positions, while the existing `maskCode` tests keep passing.

`agent-lint/src/run-cli.test.ts`: the parity test's expected map gains the rule at `error` (20).

No test covers files under `ai/`; the five text fixes are verified by `npm run lint:agents` and by reading, per testing practices.

## Out of scope

- Validating the section, step, or anchor inside the target file (feature text).
- Non-`.md` references: scripts, directories, globs (feature text).
- Bare filenames (feature text).
- Cycle or depth analysis of the reference graph (feature text).
- Options, ignore lists, and inline disable comments for this rule; scratch paths are handled by the git-ignore skip.
- Skipping lines by example or creation wording such as "e.g." or "create" (research suggestion, discarded because it can hide real broken references, and the one example hit is fixed in the text).
- Paths wrapped in `*` or `_` emphasis, which contain `*` and are skipped as globs; none exist in `ai/` today.
- Adding agent-lint's own tests to CI.
- `@path` import syntax: a leading `@` is not a recognised prefix, and no linted file uses one today.
- Shell-expanded paths other than `$janissary/`, such as `$root/...` or `~/...`: none appear in `ai/` or `AGENTS.md` today, so they get no special skip and are checked as written. If one appears, add a skip for runs holding `$` outside a leading `$janissary/`, or starting with `~`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

Manual check, from the repository root:

1. Run `npm run lint:agents`. Expect exit 0 and no `missing-task-reference` line. A line naming one of the five fixed files means a text fix is incomplete.
2. Temporarily rename `ai/shared/agents.md` to `ai/shared/agents-x.md` and rerun. Expect exit 1 and one `missing-task-reference` error line per backticked or prose reference to `ai/shared/agents.md`, each with `Referenced file not found: ai/shared/agents.md` (or the reference's own spelling, such as `./ai/shared/agents.md`), alongside `broken-relative-link` lines for any Markdown link to it. Rename it back and rerun to confirm exit 0.
3. Read `ai/tasks/fix-agent-linter-warnings.md` and confirm it is unchanged and still stops on error-severity findings.
4. From `agent-lint/src/rules/missing-task-reference/fixtures/`, run the built CLI with the fixture config and confirm no line is printed for the non-ASCII gitignored token (`ignored/café.md`) or the other ignored fixture tokens, while the neighbouring missing tokens are still reported; a printed `Referenced file not found` line for the non-ASCII token shows the `-z` comparison is incomplete.
