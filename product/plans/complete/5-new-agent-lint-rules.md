# Add five new agent-lint rules

**Complexity: 7/10** — ~325 added lines across five new rule modules, 28 requirements, ~42 test scenarios (p=7.36)

## Goal

agent-lint ships one rule, `broken-relative-link`, which checks that relative Markdown links in agent instruction files resolve. The feature "5 new agent-lint rules" adds five more checks chosen from `research/lint-rules.md` for value per line of code: invisible and bidirectional Unicode characters, hardcoded secrets, unclosed code fences, unresolved placeholder markers, and empty or placeholder link destinations. Each one catches a defect that human review misses or that an agent misreads as an instruction. The unclosed-fence rule also protects agent-lint itself, because an unclosed fence makes `maskCode` hide the rest of the file from every masked rule. All five rules have zero hits in the current `ai/**/*.md` and `AGENTS.md` tree, so the repository enables them at `"error"` without first cleaning up any instruction file.

## Requirements

Each requirement quotes the feature text (the `## development` entry in `product/backlog/features.md`, "add five lint rules to agent-lint as described in research/lint-rules.md") or a settled user answer.

General

1. A rule reports invisible and bidirectional Unicode characters in the raw file text. Feature text: "It's one code-point range scan over the raw text, report U+XXXX + position, exempt ZWJ inside emoji sequences per the catalogue strategy."
2. A rule reports hardcoded secrets of unambiguous provider shapes in the raw file text, code fences included. Feature text: "Restrict v1 to unambiguous provider shapes … over raw text including code fences, suppress ${…}/<…> placeholders, and never echo the match in the NDJSON message."
3. A rule reports an unclosed fenced code block. Feature text: "One unclosed fence silently swallows the rest of the rendered file — and it also defeats agent-lint itself."
4. A rule reports unresolved placeholder markers in prose. Feature text: "a leftover TODO/TBD/[INSERT …]/{{var}} in shipped instructions is read by an agent as a task or as content … a word-boundary dictionary scan over maskCode(text) prose (fences and code spans masked)."
5. A rule reports empty or placeholder link destinations. Feature text: "[x](), [x](#) and [x](TODO) currently pass clean … flag the empty/placeholder set, exempting the [//]: # comment idiom."
6. The rule ids are `invisible-unicode`, `hardcoded-secret`, `unclosed-code-fence`, `placeholder-marker`, and `empty-link-destination` (user answer).
7. Each new rule is registered in the rule registry, so a config can enable it by id. A rule absent from a config's `rules` does not run (existing config semantics).
8. The root `agent-lint.config.json` enables all five new rules at `"error"`, so `npm run lint:agents` and the CI `agent-lint` job fail on any hit (user answer: "Enable all five as error").
9. `npm run lint:agents` from the repository root, with all six rules enabled, prints nothing and exits 0 on the current tree (user answer: protect "Clean run on current tree"). No existing test pins this. The CI `agent-lint` job (`.github/workflows/ci.yml`, `npm run lint:agents`) is the check that must pass on the PR.

`invisible-unicode`

10. It reports one violation per run of consecutive invisible characters, at the line and column of the run's first character. The message is `<N> invisible character: <code points>` for a run of one and `<N> invisible characters: <code points>` otherwise. Each code point is written `U+` plus at least four uppercase hex digits, separated by single spaces: `1 invisible character: U+202E`, `3 invisible characters: U+200B U+200B U+200B` (user answers: "One violation per run", "Pluralized count"). Columns count UTF-16 code units, like `broken-relative-link`'s.
11. It does not report U+FEFF at offset 0 of the file (a byte-order mark), and it reports U+FEFF at any other position (user answer: "Exempt a BOM at offset 0 only").
12. It does not report an invisible character in a grapheme cluster that contains an emoji. ZWJ emoji sequences, U+FE0F emoji presentation, keycaps, and tag-sequence flags therefore pass. It does report an invisible character in a cluster with no emoji, such as a ZWJ after a letter (user answer: "Any invisible character inside an emoji grapheme cluster").

`hardcoded-secret`

13. It reports a match of any of these shapes. A shape that starts with a letter prefix (every shape except the PEM header) is bounded: the character before the match is not a letter, digit, `_`, or `-`, and for the fixed-length shapes the character after the match is not a character of the shape's body alphabet. So a key embedded in a longer run of key characters is not reported. The shapes are the feature's v1 list plus the scope extras "More secret providers" and "JWT detection" and the OpenAI answer:
    - AWS access key IDs: `AKIA` or `ASIA` followed by exactly 16 characters of `A–Z` and `2–7`.
    - Anthropic API keys: `sk-ant-api03-` or `sk-ant-admin01-` followed by exactly 93 characters of `A–Z a–z 0–9 _ -` and then `AA`.
    - OpenAI API keys: `sk-proj-`, `sk-svcacct-`, or `sk-admin-` followed by at least 40 characters of `A–Z a–z 0–9 _ -`, with no `T3BlbkFJ` marker required (user answer).
    - GitHub tokens: `ghp_` followed by exactly 36 characters of `A–Z a–z 0–9`, or `github_pat_` followed by exactly 82 characters of `A–Z a–z 0–9 _`.
    - Slack tokens, as in gitleaks' `slack-bot-token` and `slack-user-token` rules: `xoxb-`, 10 to 13 digits, `-`, 10 to 13 digits, then any further characters of `A–Z a–z 0–9 -`; or `xoxp` or `xoxe`, then three repetitions of `-` followed by 10 to 13 digits, then `-` and 28 to 34 characters of `A–Z a–z 0–9 -`.
    - Google API keys: `AIza` followed by exactly 35 characters of `A–Z a–z 0–9 _ -`.
    - npm access tokens: `npm_` followed by exactly 36 characters of `A–Z a–z 0–9`.
    - Stripe live secret keys: `sk_live_` followed by 10 to 99 characters of `A–Z a–z 0–9`.
    - PEM private-key headers: `-----BEGIN`, then at most 100 characters of `A–Z 0–9 _ -` and space, then `PRIVATE KEY`. Only the header is matched.
    - JSON Web Tokens, by shape only: `eyJ` and one or more base64url characters (`A–Z a–z 0–9 _ -`), a `.`, `eyJ` and one or more base64url characters, a `.`, and one or more base64url characters. No segment is decoded (user answer: "Shape only").
14. It has no example-key exemption. Any text matching a shape is reported, including documented example keys such as AWS's `AKIAIOSFODNN7EXAMPLE` and a bare PEM private-key header in a code fence. Authors write a placeholder such as `<AWS_ACCESS_KEY_ID>` or `${ANTHROPIC_API_KEY}` instead (user answer: "No example exemption").
15. It does not report a placeholder. Text such as `sk-ant-<KEY>`, `AKIA${SUFFIX}`, or `ghp_{{token}}` matches no shape, because every shape needs its full body of key characters and none of `<`, `$`, `{` is a key character. Feature text: "suppress ${…}/<…> placeholders".
16. It reports each match, in text order, at the line and column where the match starts, with exactly the message `Possible secret found`. The message names neither the provider nor the matched text (user answers: "`Possible <type> found`", then "Generic only" for the type names, which narrows the feature text's "type and location only" to location only).

`unclosed-code-fence`

17. It reports a top-level fence still open at end of file once, at the line and column of the fence's first backtick or tilde, with exactly the message `Code fence is never closed; the rest of the file is treated as code` (user answer).
18. A closing fence may be followed by spaces or tabs, so a fence whose closing line ends in a tab is closed: `maskCode` stops masking there, and `unclosed-code-fence` does not report it (research suggestion adopted by the user, CommonMark 0.31.2 §4.5).

`placeholder-marker`

19. It reports, in `maskCode` output (user answer: "TODO, TBD, FIXME, XXX, PLACEHOLDER, [INSERT …], <INSERT …>, {{name}}"):
    - the uppercase words `TODO`, `TBD`, `FIXME`, `XXX`, and `PLACEHOLDER` as whole tokens;
    - a bracketed insertion `[INSERT …]` or `<INSERT …>` whose closing bracket is on the same line;
    - a `{{…}}` template variable with non-empty content on one line.
20. It also reports `TODO`, `FIXME`, `TBD`, or `XXX` in any letter case as a whole token immediately followed by `:`, such as `todo:`, `Todo:`, `fixme:`, or `tbd:` (scope extra "Lowercase `todo:` / `fixme:` markers"; user answer: "Any case … immediately followed by `:`").
21. It does not report:
    - a lowercase or mixed-case word with no following colon (`a todo list`, `Todo`);
    - a marker word inside a longer token (`TODOS`, `XXXL`, `TODO_LIST`, `mytodo`), where a token boundary is any neighbour that is not `A–Z a–z 0–9 _`;
    - any marker inside a fenced code block or code span.
22. It reports each occurrence once, at the line and column of the marker's first character, with the message `Unresolved placeholder: <marker>`. `<marker>` is the matched text as written, without a trailing colon: `Unresolved placeholder: TODO`, `Unresolved placeholder: {{project}}`, `Unresolved placeholder: todo` (user answer).
23. When a marker word lies inside a bracketed insertion or template variable, such as `[INSERT TODO items]` or `{{TODO}}`, it reports only the outer marker, once (user answer: "Report only the outer bracketed/template marker").

`empty-link-destination`

24. It reports an inline link, image, or reference definition, in `maskCode` output, whose destination after trimming whitespace is empty, `#`, or exactly one of `TODO`, `TBD`, `FIXME`, `XXX`, `PLACEHOLDER`, or `.` (case-sensitive). An empty `<>` destination counts as empty. A destination with a real fragment, such as `#setup`, is not reported (adopted MD042 semantics; user answer: "Same words as placeholder-marker plus `.`").
25. It does not report a reference definition whose label is exactly `//`, so the `[//]: # (comment)` idiom passes. A reference definition with any other label, such as `[docs]: #`, is reported, and so is an inline `[x](#)` (user answer: "Exempt reference definitions whose label is exactly `//`").
26. It reports at the line and column of the link's opening `[`, with the message `Link destination is empty or a placeholder: <destination>`. `<destination>` is the destination exactly as `linkDestinations` yields it. `[x]()` reads `Link destination is empty or a placeholder: ` with nothing after the colon and space, and `[x](TODO)` reads `Link destination is empty or a placeholder: TODO` (user answer).

Explanations and documentation

27. Each rule's `explanation` is exactly (user answer):
    - `invisible-unicode`: `Instruction files must not contain invisible or bidirectional control characters.`
    - `hardcoded-secret`: `Instruction files must not contain API keys, tokens, or private keys.`
    - `unclosed-code-fence`: `Every fenced code block must be closed.`
    - `placeholder-marker`: `Instruction files must not contain unresolved placeholder markers.`
    - `empty-link-destination`: `A Markdown link must have a real destination.`
28. `product/specs/agent-lint.md` gains one section per new rule stating what it reports and does not report. Its "Code in checked files" sentence on closing fences says spaces or tabs (requirement 18). `agent-lint/README.md`'s `## Rules` section stops saying "This release has exactly one rule" and documents each new rule in the same shape as `broken-relative-link`, with the root config example listing all six rules.

## Design decisions

- Each rule is its own module under `agent-lint/src/rules/`, implementing the existing `Rule` contract and registered in `ruleRegistry`, following `broken-relative-link` (feature text: "add five lint rules to agent-lint").
- No runtime dependency is added. The package uses only Node.js built-ins at runtime (`agent-lint/README.md`), and the Unicode work uses the engine's own regex property escapes and `Intl.Segmenter`.
- Rules do not coordinate. One defect may be reported by more than one rule: `[x](TODO)` by `broken-relative-link`, `empty-link-destination`, and `placeholder-marker`, and `[x](.)` by `empty-link-destination` while `broken-relative-link` accepts it as a directory. `broken-relative-link` is not changed (user answer: "Each rule stays independent").
- `invisible-unicode` and `hardcoded-secret` scan `file.text` raw, including code. `placeholder-marker` and `empty-link-destination` scan `maskCode(file.text)`, so markers and links in fences and code spans are not reported (feature text for each rule).
- An unclosed fence still masks the rest of the file for `broken-relative-link`, `placeholder-marker`, and `empty-link-destination`, matching the spec's "An unclosed fence covers the rest of the file". The `unclosed-code-fence` violation tells the author to fix the fence (user answer: "No change").
- `unclosed-code-fence` takes its fence state from the same scan `maskCode` runs. `mask-code.ts` exports one helper built on `fenceRun`/`isClosingFence` that returns the 0-based offset of the opening fence still open at end of file, or none. `maskFencedBlocks` and the rule both use that scan, so they can never disagree about where a fence ends. Only top-level fences are considered, as `maskCode` treats them, and the column points past any up-to-three-space indent to the first fence character. Sources: https://spec.commonmark.org/0.31.2/#fenced-code-blocks ; https://pkg.go.dev/github.com/jeduden/mdsmith/internal/rules/unclosedcodeblock ; https://docs.rs/crate/rumdl/0.2.4/source/docs/md046.md ; https://talk.commonmark.org/t/example-126-confusion-autoclosing-fence-blocks/4335
- `isClosingFence` accepts trailing tabs as well as trailing spaces (requirement 18). This is the one intended change to `maskCode` output, and it applies only to closers followed by a tab (user answer: "Adopt"; same CommonMark source).
- `invisible-unicode` finds characters with the regex property escapes `\p{Default_Ignorable_Code_Point}` and `\p{Bidi_Control}` under the `u` flag, not a hand-written code-point table. It uses `u` rather than `v` because the package's ES2023 target makes TypeScript reject `v` with TS1501. This covers every character the catalogue lists (bidi controls, ZWSP/ZWNJ/ZWJ, word joiner, soft hyphen, Hangul fillers, BOM, variation selectors), plus the Unicode Tags block U+E0000–E007F used for ASCII-smuggling prompt injection, and it stays current with Node's ICU data. For the emoji exemption (requirement 12), the rule splits the text into grapheme clusters with `Intl.Segmenter` (granularity `grapheme`) and skips a hit whose cluster also contains `\p{Extended_Pictographic}`, `\p{Regional_Indicator}`, or the combining keycap U+20E3. `\p{Emoji}` is not used, because it includes the digits, `#`, and `*`, so a stray ZWJ after a digit would be exempted (user answer: "Adopt"). Sources: https://www.unicode.org/reports/tr44/ ; https://www.unicode.org/Public/UCD/latest/ucd/PropList.txt ; https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Unicode_character_class_escape ; https://www.unicode.org/reports/tr51/ ; https://www.unicode.org/reports/tr29/ ; https://blogs.cisco.com/ai/understanding-and-mitigating-unicode-tag-prompt-injection
- `hardcoded-secret` is a plain list of patterns, each run over the whole raw text. gitleaks' literal-keyword pre-filter is not ported: instruction files are a few kilobytes, so the speed-up is not needed, and if it ever is, a per-pattern prefix check can be added without changing behavior. The shapes are ported from gitleaks' `gitleaks.toml`, adjusted by the user's answers (the OpenAI marker dropped, no `EXAMPLE` allowlist), and copied rather than depended on. Each pattern has a single bounded quantifier with no nesting, so it passes `security/detect-unsafe-regex`. Because the message is fixed, the table carries no provider names. Sources: https://raw.githubusercontent.com/gitleaks/gitleaks/master/config/gitleaks.toml ; https://github.com/gitleaks/gitleaks ; https://semgrep.dev/blog/2025/secrets-story-and-prefixed-secrets ; https://blog.github.com/engineering/platform-security/behind-githubs-new-authentication-token-formats/ ; https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
- `placeholder-marker` matches its uppercase words case-sensitively as whole tokens, which is how existing linters avoid prose false positives. The colon-suffixed form of requirement 20 is the only case-insensitive match. Sources: https://raw.githubusercontent.com/Frostbyte-Devs/aiproof/main/docs/rules/AIP015.md ; https://docs.rs/crate/rumdl/0.2.2/source/docs/md061.md ; https://eslint.org/docs/latest/rules/no-warning-comments ; https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md
- `empty-link-destination` follows markdownlint MD042, remark-lint-no-empty-url, and PyMarkdown MD042. Empty, whitespace-only, `#`, and empty `<>` are empty, links and images are checked alike, and a `#fragment` passes. `linkDestinations` already yields `''` for both `()` and `<>`, and it yields image destinations. To exempt `[//]: #`, `LinkDestination` gains an optional `label` field, set only for reference definitions to the raw text between the brackets. Inline links and images leave it unset. Sources: https://github.com/DavidAnson/markdownlint/blob/main/doc/md042.md ; https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-empty-url ; https://pymarkdown.readthedocs.io/en/latest/plugins/rule_md042/
- The rules that scan text for positions (`invisible-unicode`, `hardcoded-secret`, `placeholder-marker`, `unclosed-code-fence`) share the offset-to-line-and-column function that `link-destinations.ts` uses today. The function moves to its own module `agent-lint/src/markdown/position.ts` and is exported from there, so `link-destinations.ts` stays under the 200-line limit and no rule copies it.

## Preserved behavior

1. `maskCode` output is unchanged by the fence-scan refactor, except that a closing fence followed by a tab now closes (requirement 18). The same characters are blanked, an unclosed fence still masks to end of file, a closing line with extra text still does not close, and no line or column moves. Regression never allowed: a refactor that changes what is masked, so `broken-relative-link` starts or stops checking a link. Pinning tests: `agent-lint/src/markdown/mask-code.test.ts` "masks to end of file for an unclosed fence" and "does not close on a closing line with extra text".
2. `broken-relative-link` reports exactly what it reports today, including skipping destinations that start with `#` and destinations that are empty after stripping. Regression never allowed: `broken-relative-link` reporting `[x](#)` or `[x]()` now that `empty-link-destination` exists, or any message change. Pinning test: `agent-lint/src/rules/broken-relative-link.test.ts` "produces no violation for an empty or query-only destination".
3. `linkDestinations` yields the same destinations at the same positions after `LinkDestination` gains `label`. Regression never allowed: a destination dropped, duplicated, or reported at a different line or column, or a reference use yielded. Pinning test: `agent-lint/src/markdown/link-destinations.test.ts` "yields a reference definition once and not its uses".
4. Config semantics are unchanged: a rule absent from `rules` never runs, and an unknown rule id is a config error. Regression never allowed: a new rule running without being listed, or the registry change letting an unknown id through. Pinning test: `agent-lint/src/config.test.ts` "reports an unknown rule id".
5. Each violation is one NDJSON line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, `message`, in that order. Regression never allowed: a new rule adding, dropping, or reordering a field. Pinning test: `agent-lint/src/lint.test.ts` "writes the exact NDJSON line and hands the stub the LintFile".

## Assumptions

1. A rule is an object with `id`, `explanation`, and `check(file, report)`, and `report(line, column, message)` emits one violation: `agent-lint/src/rule.ts:12` `export interface Rule`, `:8` `export type Report`.
2. Rules are looked up by id in `agent-lint/src/rule-registry.ts:4` `export const ruleRegistry: Record<string, Rule>`, and a config naming an absent id is a config error: `agent-lint/src/config.ts` `` `unknown rule id "${id}"` ``.
3. Enabled rules run in the order the config lists them: `agent-lint/src/run-cli.ts:57` `for (const [id, severity] of Object.entries(config.rules))`.
4. `maskCode` blanks fenced blocks and code spans to spaces and keeps newlines, so masked offsets equal raw offsets: `agent-lint/src/markdown/mask-code.ts:129` `export function maskCode`, `:6` `function blankRange`.
5. An unclosed fence masks to end of file: `agent-lint/src/markdown/mask-code.ts:71` `function maskFencedBlocks` carries the open `fence` past the last line.
6. A closing fence today allows only trailing spaces: `agent-lint/src/markdown/mask-code.ts:40` `function isClosingFence` returns false on any character `!== ' '`.
7. `linkDestinations(maskedText)` yields each inline link, image, and reference definition destination with its 1-based line and column at the opening `[`, empty destinations included, and yields `''` for `<>`: `agent-lint/src/markdown/link-destinations.ts:199` `export function linkDestinations`, `:57` `function parseAngleDestination`.
8. Reference definitions are distinguished from inline links inside `destinationAt` by the `:` after the closing bracket: `agent-lint/src/markdown/link-destinations.ts:175` `function destinationAt`, `text[close + 1] === ':'`.
9. Offsets become 1-based line and column in `agent-lint/src/markdown/link-destinations.ts:194` `function positionAt`.
10. `broken-relative-link` skips destinations starting with `#` and destinations empty after stripping: `agent-lint/src/rules/broken-relative-link.ts:27` `destination.startsWith('#')`, `:146` `if (destination.length === 0)`.
11. The root config enables only `broken-relative-link`: `agent-lint.config.json` `"broken-relative-link": "error"`. The CI `agent-lint` job runs `npm run lint:agents`: `.github/workflows/ci.yml:72`.
12. The root `check-diff` does not lint, typecheck, or test the self-contained `agent-lint/` package. Its own scripts do that: `agent-lint/package.json` `"test": "vitest run"`, `"typecheck"`, `"lint"`.
13. The current tree has zero hits for all five rules and their extras in the files the root config lints (scanned during planning). The only placeholder-marker words are inside code spans (`ai/tasks/research/find-technical-debt.md:59`, `ai/tasks/feature/review-pull-request.md:163`), and the only `{{…}}` is inside a code span (`ai/tasks/update-documentation.md:141`).
14. The package targets ES2023, so the regex `v` flag is unavailable and `u` with binary property escapes is: `agent-lint/tsconfig.json:3` `"target": "ES2023"`, with `:4` `"lib": ["ES2024", "DOM"]` typing `Intl.Segmenter`.
15. agent-lint's ESLint config enforces 200 non-blank, non-comment lines per source file and exempts tests: `agent-lint/eslint.config.mjs:9` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`. `link-destinations.ts` has 193 such lines today, so it gains the `label` field only after `positionAt` moves out.

## Existing functionality

1. NDJSON emission: `agent-lint/src/lint.ts` `export function lintFiles` writes the seven fields for each `report` call. New rules emit through it unchanged.
2. Code masking: `agent-lint/src/markdown/mask-code.ts:129` `maskCode`, reused by `placeholder-marker` and `empty-link-destination`.
3. Fence matching: `agent-lint/src/markdown/mask-code.ts:14` `function fenceRun` and `:40` `function isClosingFence`, reused through the exported fence-scan helper by `unclosed-code-fence`.
4. Link destination parsing: `agent-lint/src/markdown/link-destinations.ts:199` `linkDestinations`, reused by `empty-link-destination`.
5. Position computation: `agent-lint/src/markdown/link-destinations.ts:194` `function positionAt`, moved to a shared module for the scanning rules.
6. Rule test pattern: `agent-lint/src/rules/broken-relative-link.test.ts` runs a fixture directory under `agent-lint/test-fixtures/broken-relative-link/` through `runCli` with recording I/O, and calls `check` directly on inline text through a `runRuleDirectly` helper.

## Implementation steps

Each step after the first lands one rule with its registry entry, root-config entry, tests, any fixture, spec section, and README section, so every commit is green and the root config never names an unregistered rule. For every step the build command is `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, `npm --prefix agent-lint run test`, and `npm run lint:agents`, because the root check-diff does not cover the package (assumption 12). No source file may exceed the 200-line limit.

1. **Shared position module and fence scan.** Move `positionAt` from `link-destinations.ts` into the new `agent-lint/src/markdown/position.ts` and export it, with `link-destinations.ts` importing it. In `mask-code.ts`, extract the line-by-line fence walk into an exported helper that reports the offset of a fence left open at end of file. `maskFencedBlocks` keeps its masking through the same walk. Let `isClosingFence` accept trailing tabs. Update the spec's closing-fence sentence. Add the `mask-code.test.ts` cases listed under Tests.
2. **`unclosed-code-fence`.** Add `agent-lint/src/rules/unclosed-code-fence.ts` using the helper and `positionAt`, register it, enable it at `"error"` in `agent-lint.config.json`, and add its spec and README sections. Example line for a file `main.md` whose line 5 is an unclosed ```` ``` ````: `{"ruleId":"unclosed-code-fence","explanation":"Every fenced code block must be closed.","file":"main.md","line":5,"column":1,"severity":"error","message":"Code fence is never closed; the rest of the file is treated as code"}`.
3. **`empty-link-destination`.** Add the optional `label` to `LinkDestination`, set in the reference-definition branch of `destinationAt`. Add `agent-lint/src/rules/empty-link-destination.ts` over `linkDestinations(maskCode(text))`, then register it, enable it, and add its spec and README sections.
4. **`placeholder-marker`.** Add `agent-lint/src/rules/placeholder-marker.ts`. It runs one left-to-right scan over the masked text: bracketed and template markers first, so a word inside one is consumed and not reported again (requirement 23), then whole-token words. Positions come from `positionAt`. Register it, enable it, and add its spec and README sections.
5. **`invisible-unicode`.** Add `agent-lint/src/rules/invisible-unicode.ts`. It walks grapheme clusters of the raw text, skips clusters that contain an emoji, groups consecutive invisible characters into runs (a run continues across cluster boundaries), and exempts a U+FEFF at offset 0. Register it, enable it, and add its spec and README sections. Example message: `3 invisible characters: U+200B U+200B U+200B`.
6. **`hardcoded-secret`.** Add `agent-lint/src/rules/hardcoded-secret.ts` with the pattern list. It reports each match in text order with `Possible secret found`. Register it, enable it, and add its spec and README sections. Test fixtures build fake keys at test time by concatenating a prefix and a generated body, so no file in the repository holds a literal string that a secret scanner (GitHub push protection or this rule) would flag.

## UI design

1. **Command-line output.** The only user-facing surface is `npm run lint:agents` and agent-lint's NDJSON stdout lines, in a terminal or the CI log. The five rules add no option, prompt, colour, or progress display. They add new `ruleId`, `explanation`, and `message` values (requirements 6, 10, 16, 17, 22, 26, 27) in the existing seven-field line format. Lines are written as each file is linted, in the order the config lists the rules (assumption 3). A clean run still prints nothing and exits 0, and any error-severity hit exits 1. There are no key bindings or interactive states.
2. **CI checks list.** The existing `agent-lint` check fails when any of the five rules reports a hit, because the root config enables them at `"error"` (requirement 8).

## Tests

All new tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the modules they cover. Each rule test file follows `broken-relative-link.test.ts`: one fixture run through `runCli` with recording I/O, which asserts the full seven-field line and exit code 1, plus direct `check` calls on inline text.

- `positionAt` gets no test file of its own after the move. `agent-lint/src/markdown/link-destinations.test.ts` "reports a later-line destination at its opening bracket with a tab counting as one character" already pins it.
- `agent-lint/src/markdown/mask-code.test.ts`, new cases:
  - The fence-scan helper returns the opening offset for an unclosed backtick fence, an unclosed tilde fence, and a 4-backtick fence with only a 3-backtick line after it, and returns none for a closed fence (requirement 17).
  - A closing fence followed by a tab closes, and text after it is not masked (requirement 18).
- `agent-lint/src/markdown/link-destinations.test.ts`, new cases: a reference definition carries its label, including `//`, and inline links and images carry none (requirement 25).
- `agent-lint/src/rules/unclosed-code-fence.test.ts`, fixture `agent-lint/test-fixtures/unclosed-code-fence/`:
  - An unclosed fence is reported once at its first fence character, including one indented three spaces (requirement 17).
  - Closed fences, a fence closed by a tab-trailed line, and a three-backtick one-line code span are not reported (requirements 17, 18).
  - The message and explanation are verbatim (requirements 17, 27).
- `agent-lint/src/rules/empty-link-destination.test.ts`, fixture `agent-lint/test-fixtures/empty-link-destination/`:
  - `[x]()`, `[x](<>)`, `[x]( )`, `[x](#)`, `![i](#)`, `[docs]: #`, and each placeholder word and `.` are reported at the opening `[` (requirements 24, 26).
  - `[x](#setup)`, `[//]: # (comment)`, a lowercase `[x](todo)`, and links in code are not reported (requirements 24, 25).
  - The empty-destination message ends in `: ` (requirement 26).
- `agent-lint/src/rules/placeholder-marker.test.ts`, fixture `agent-lint/test-fixtures/placeholder-marker/`:
  - Each uppercase word, `[INSERT …]`, `<INSERT …>`, and `{{name}}` is reported with its marker verbatim (requirements 19, 22).
  - `todo:`, `Todo:`, `fixme:`, and `tbd:` are reported without the colon (requirements 20, 22).
  - `a todo list`, `Todo`, `TODOS`, `XXXL`, `TODO_LIST`, `mytodo`, an unclosed `[INSERT` with no `]` on the line, an empty `{{}}`, and markers in a fence or code span are not reported (requirements 19, 21).
  - `[INSERT TODO items]` and `{{TODO}}` are reported once each (requirement 23).
- `agent-lint/src/rules/invisible-unicode.test.ts` has no checked-in fixture, because a fixture file would itself carry invisible characters that this repository's own review cannot see. The test writes its input with `\u` escapes in the test source, and its `runCli` case writes the file into an `mkdtemp` directory, as `agent-lint/src/config.test.ts` does with `mkdtempSync`:
  - A single U+202E is reported as `1 invisible character: U+202E`, and three consecutive U+200B as one violation at the first one's column (requirement 10).
  - A Tags-block character is shown with five hex digits (`U+E0041`) (requirement 10).
  - A leading BOM is not reported, and a BOM at offset 5 is (requirement 11).
  - A family ZWJ emoji, `✔️` (U+2714 U+FE0F), a keycap `1️⃣`, and a tag-sequence flag are not reported, while a ZWJ after a letter and a U+FE0F after a letter are (requirement 12).
  - Invisible characters inside a fence are reported (requirement 1).
- `agent-lint/src/rules/hardcoded-secret.test.ts` also has no checked-in fixture. Fake keys are assembled in the test from a prefix and a generated body (for example a repeated character of the right count), and the `runCli` case writes them into an `mkdtemp` directory:
  - One positive per shape in requirement 13, including inside a fence. Each is reported once at its first character with exactly `Possible secret found`, and the line holds no part of the key (requirements 13, 16).
  - `AKIAIOSFODNN7EXAMPLE` is reported (requirement 14).
  - `sk-ant-<KEY>`, `AKIA${SUFFIX}`, `ghp_{{token}}`, a 35-character `ghp_` body, and an `AKIA` key followed by a further key character are not reported (requirements 13, 15).
  - Two keys on one line are reported in text order (requirement 16).
- No separate registry test is added. Each rule test's `runCli` case passes the real `ruleRegistry` with a config naming the rule id, as `broken-relative-link.test.ts` does, and asserts the `ruleId` in the line. That pins registration under the right id (requirements 6, 7).

## Out of scope

- Every other rule in `research/lint-rules.md`.
- Generic `password=` assignments and entropy heuristics for secrets. Feature text: "Skip generic password= assignments and entropy heuristics in v1; that's where false positives live."
- Naming the secret provider in the message, and decoding JWT segments (user answers "Generic only", "Shape only").
- An exemption for documented example keys (user answer "No example exemption").
- Recognising fences inside block quotes and list items, inline disable comments, and the `HACK` marker (scope extras and dictionary options the user declined).
- Coordinating rules to avoid overlapping reports, and unmasking text after an unclosed fence (user answers).

## Verification

1. After each step, `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`.
2. `npm run lint:agents` from the repository root prints nothing, and `echo $?` prints `0`.
3. Temporarily append these lines to `AGENTS.md`: the text `TODO: fix`, the link `[docs](#)`, and a final line holding only ```` ``` ````. Rerun `npm run lint:agents`. Expect exactly three stdout lines, with `ruleId` `placeholder-marker` (message `Unresolved placeholder: TODO`), `empty-link-destination` (message `Link destination is empty or a placeholder: #`), and `unclosed-code-fence`, and exit code 1. Revert the change.
4. A failure shows as extra or missing stdout lines, any non-JSON line, a message that includes secret text, or a different exit code.
