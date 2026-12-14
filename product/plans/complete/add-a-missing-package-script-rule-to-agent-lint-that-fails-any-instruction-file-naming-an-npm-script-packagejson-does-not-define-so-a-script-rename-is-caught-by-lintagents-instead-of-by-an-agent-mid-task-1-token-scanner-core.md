# feat(agent-lint): add the core npm invocation token scanner for the missing-package-script rule

**Complexity: 5/10** — ~100 added production lines in one new module, 10 requirements, ~28 scenarios (p=5.54)

## Goal

Add the pure token scanner that a later `missing-package-script` rule will consume, so the work of finding literal `npm run` and `npm run-script` invocations in raw instruction text, and of extracting each script name with its exact offset, exists and is tested before any manifest loading, reporting, or registration lands. The source plan is `./product/plans/complete/add-a-missing-package-script-rule-to-agent-lint-that-fails-any-instruction-file-naming-an-npm-script-packagejson-does-not-define-so-a-script-rename-is-caught-by-lintagents-instead-of-by-an-agent-mid-task.md`. This subplan has no earlier subplan; `add-a-missing-package-script-rule-to-agent-lint-that-fails-any-instruction-file-naming-an-npm-script-packagejson-does-not-define-so-a-script-rename-is-caught-by-lintagents-instead-of-by-an-agent-mid-task-2-scanner-flags-prefix.md` later extends this scanner in place and `add-a-missing-package-script-rule-to-agent-lint-that-fails-any-instruction-file-naming-an-npm-script-packagejson-does-not-define-so-a-script-rename-is-caught-by-lintagents-instead-of-by-an-agent-mid-task-4-register-rule-reporting.md` later first consumes its offsets for reporting. It delivers only the scanner module and its unit tests; no rule reads it yet, so existing lint behavior is unchanged.

## Requirements

1. A new pure module `agent-lint/src/rules/missing-package-script/invocations.ts` exports `npmInvocations` and the `NpmInvocation` type; `npmInvocations` takes the raw text and returns `NpmInvocation` values in text order, each carrying exactly a `name` field and an `offset` field in this subplan (subplan 2 adds a `prefix` field to the same shape) — source requirement 4 (offset and text-order part), shared with subplan 4, which reports at that offset. The `offset` is the JavaScript string index (UTF-16 code units) of the name token's first character in the input text, before any trailing-colon strip, so it can be passed straight to `positionAt`. Empty text and text with no matched invocation both return an empty array.
2. The scanner walks the text it is given as-is, with no fence masking, so a name inside a fenced code block or an inline code span is yielded like one in prose — source requirement 6 (scanner part), shared with subplan 4.
3. A `run` or `run-script` invocation is matched: a literal lowercase `npm`, then the exact command token `run` or `run-script` (case-sensitive, and followed by a space or tab, a line break, or end of text, so `npm RUN build`, `npm runx build`, and `npm runner build` do not match), then a name token — source requirement 7 (the basic form; recognised flags and `--prefix` arrive in subplan 2). Matching is case-sensitive throughout.
4. The name is the leading maximal run of `[A-Za-z0-9:_-]` characters in the token after `run`/`run-script`, with exactly one trailing colon stripped from that run as sentence punctuation, so `npm run build:` yields `build` and `npm run build::` yields `build:` — source requirement 10. Any following character outside that set (for example `.` or `,`) ends the run, and the rest of the token is not part of the name. If stripping leaves an empty name (the token was a single `:`), that token yields no result.
5. The `npm`, command, and name tokens of one invocation are separated by one or more spaces or tabs on a single line; an invocation split across a line break does not match — source requirement 11 (basic-form part), shared with subplan 2 for flag tokens. No other character separates invocation tokens: carriage returns and line feeds are line breaks, not separators, and characters such as a backtick do not separate npm from the command or the command from the name.
6. The `npm` must be a literal token of its own: the character before it is absent or is not a letter, digit, `_`, `-`, `.`, or `/`, and the character after it is a space or tab, so `xnpm run <name>`, `npmrc`, and `/usr/bin/npm run <name>` do not match — source requirement 12.
7. Arguments after the name are ignored, including a trailing `--` separator and what follows it; scanning resumes after the name token (the token ends at the next space, tab, carriage return, line feed, or end of text), so a second invocation later in the text is still found — source requirement 13.
8. A bare `npm run` or `npm run-script` with no following name token on the line (including when only trailing spaces or tabs remain before the line break or end of text) is skipped and yields nothing — source requirement 14.
9. A following token whose first character is outside `[A-Za-z0-9:_-]`, or whose first character is `-`, yields no name and no result — source requirement 15. The `-` guard applies even though `-` is a name character in later positions, so flag-like tokens yield nothing, as in `npm run <name>`, `npm run {name}`, `npm run $NAME`, `npm run *`, and `npm run --silent <name>`; a token starting with a digit, `_`, or `:` is not guarded by this requirement and is handled by requirement 4.
10. The walk is linear in the text length, modelled on `referencedPaths`, and uses no invocation mega-regex, so it cannot trip agent-lint's own `security/detect-unsafe-regex` error — source Design decisions (token-run scanner, discarded capture-group alternative).

## Design decisions

- The scanner is a separate pure module in the rule folder, following the `hardcoded-secret` split of `patterns.ts` from `rule.ts`, and modelled on the run walk in `agent-lint/src/markdown/referenced-paths.ts` — source Design decisions.
- Each result carries the name token's own offset, so the reporting subplan converts it with `positionAt` and no capture-group indices are needed — source Design decisions (the regex `d` flag alternative is discarded).
- This subplan delivers only the flag-free basic forms. Recognised flags, `--prefix` capture, shorthands, and the exclusion suite are added by subplan 2 by extending this same module and its tests, which keeps this checkpoint small and green while the scanner is still read by no rule. Until subplan 2 lands, forms it will later match yield nothing here (`npm --silent run build` and `npm test` are not matched because the token after `npm` is not `run`/`run-script`), while `npm run env` yields `env` as an ordinary name (the `env` skip is subplan 2's).
- The walk is a single forward pass that never rewinds. It models the index walk of `referencedPaths` at `agent-lint/src/markdown/referenced-paths.ts:105` "`export function referencedPaths(text: string): ReferencedPath[]`", but it does not reuse that module's delimiter set (`RUN_DELIMITERS` at `agent-lint/src/markdown/referenced-paths.ts:8` "`RUN_DELIMITERS`") or its space-or-tab helper, which also accepts a carriage return at `agent-lint/src/markdown/referenced-paths.ts:62` "`char === '\r'`" — invocation tokens end only at a space, tab, carriage return, line feed, or end of text, and only a space or tab separates them. After a failed attempt that consumed a valid literal `npm` (a non-`run` command token, a bare `run`, a guarded name token, or a name emptied by the colon strip), scanning resumes after the last consumed token, so a later invocation in the same text is still found; after a rejected `npm` literal (requirement 6), scanning resumes after that literal.

## Preserved behavior

None found

## Assumptions

1. A per-file rule later receives the linted file with its raw `text` — `agent-lint/src/rule.ts:4` "`text: string;`" and `agent-lint/src/rule.ts:19` "`check: (file: LintFile, report: Report) => void;`" — so the scanner can take plain text and stay pure and rule-independent.
2. The run-scanner precedent walks delimiter-bounded runs carrying start offsets — `agent-lint/src/markdown/referenced-paths.ts:105` "`export function referencedPaths(text: string): ReferencedPath[]`".
3. `positionAt` converts a UTF-16 string offset into a 1-based line and column — `agent-lint/src/markdown/position.ts:1` "`export function positionAt(text: string, index: number): { line: number; column: number }`" — which is the consumer of the offsets this subplan yields.
4. Non-test agent-lint sources are held to 200 non-blank, non-comment lines, and `security/detect-unsafe-regex` is an error — `agent-lint/eslint.config.mjs:9` "`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`" and `agent-lint/eslint.config.mjs:41` "`'security/detect-unsafe-regex': 'error'`" — so the scanner is a hand walk with no nested quantified alternations.
5. Relative imports between agent-lint TypeScript modules carry the `.js` extension, as every sibling rule file does — `agent-lint/src/rules/hardcoded-secret/rule.ts:1` "`from '../../markdown/position.js'`".
6. The agent-lint package defines the `build`, `typecheck`, `lint`, and `test` scripts the Implementation steps and Verification name — `agent-lint/package.json:9` "`\"test\": \"vitest run\"`" with the other three at `:7` to `:10`.

## Existing functionality

1. The forward index walk carrying run start offsets whose shape this scanner models (its delimiter set is not reused — see Design decisions) — `agent-lint/src/markdown/referenced-paths.ts:105` "`referencedPaths`".
2. The raw-text scan shape of `hardcoded-secret`, whose text handling this scanner follows without copying its regex patterns — `agent-lint/src/rules/hardcoded-secret/rule.ts:8` "`check: (file, report) => {`" scanning `pattern.exec(file.text)` at `agent-lint/src/rules/hardcoded-secret/rule.ts:13` "`pattern.exec(file.text)`".
3. The direct-call unit-test shape with exact expected offsets, which the scanner tests below follow — `agent-lint/src/markdown/referenced-paths.test.ts:46` "`it('carries start offsets in text order starting at each run start', () => {`".

## Implementation steps

1. Install agent-lint's own dependencies first: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. An audit exit of 0 permits installing the locked tree, including its quarantined locked versions; never install or update a blocked or quarantined-proposed version.
2. Add `agent-lint/src/rules/missing-package-script/invocations.ts` implementing requirements 1 to 10, exporting `npmInvocations` as a pure function over raw text, and `agent-lint/src/rules/missing-package-script/invocations.test.ts` covering the Tests section below. No other file changes in this subplan: no rule, no registration, no config entry, so `npm run lint:agents` is unchanged by this step. Build: `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green, leaving the tree green.

## Tests

New `agent-lint/src/rules/missing-package-script/invocations.test.ts` with direct calls to `npmInvocations`, importing `describe`, `expect`, and `it` from `vitest` and the scanner from `./invocations.js`, colocated with its source and following the exact-offset assertion shape of Existing functionality 3. Parenthesised numbers cite this subplan's requirements:

- Yields the name `build` at offset 8 for `npm run build`, and the name `build` at its name token offset for `npm run-script build` (1, 3).
- Yields two occurrences of the same invocation on one line in text order with their own offsets, and resumes after a name so `npm run build -- --quiet` yields only `build` while a later invocation in the same text is still found (1, 7).
- Strips exactly one trailing colon: `npm run build:` yields `build`, `npm run build::` yields `build:`, and an internal colon survives in `npm run check:diff`; a single-colon token yields nothing and a double-colon token yields `:` (4).
- Ends the name at following punctuation, so `npm run build.` and `npm run build,` yield `build`, and `(npm run build)` yields `build` at the offset after the opening parenthesis (4, 6).
- Matches with runs of spaces and with a tab in each separator position (between `npm` and the command, and between the command and the name), and does not match an invocation split by a line feed between `npm` and the command or between the command and the name, nor one split by a CRLF line ending between the command and the name (5).
- Does not match `xnpm run missing`, `npmrc run missing`, or `/usr/bin/npm run missing`, nor the case or exactness variants `NPM run build`, `npm RUN build`, `npm runx build`, and `npm runner build` (3, 6).
- Yields nothing for bare `npm run` and bare `npm run-script` at end of line or end of text, including bare forms followed only by trailing spaces (8).
- Yields nothing for `npm run <name>`, `npm run {name}`, `npm run $NAME`, `npm run *`, and `npm run --silent missing`, but still finds a real invocation later on the same line after a placeholder (`npm run <name> npm run build` yields only `build`) (7, 9).
- Yields a name inside a fenced code block and inside an inline code span in the given raw text, proving the scanner itself applies no fence masking (2).
- Returns an empty array for empty text and for text containing no invocation (1).
- Yields nothing yet for `npm --silent run build` and `npm test` (the token after `npm` is not `run`/`run-script` in this subplan), while `npm run env` yields `env` as an ordinary name (3; Design decisions).

## Out of scope

- Recognised flags, `--prefix` capture, shorthands, the `env` exclusion, and the alias and builtin exclusion suites — subplan 2.
- Loading any `package.json`, reporting findings, and registering any rule — subplans 3 and 4.
- Enabling the rule in any configuration and documenting it — subplan 5.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Manual check: read `invocations.ts` beside `invocations.test.ts` and confirm every requirement 1 to 10 is cited by at least one Tests bullet above with the stated result, that the scanner applies no fence masking and imports no rule, manifest, or registry module, and (`git status`) that no file other than the two new scanner files changed.
