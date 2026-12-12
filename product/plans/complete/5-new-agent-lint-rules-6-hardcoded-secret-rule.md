# Add the hardcoded-secret rule to agent-lint

**Complexity: 6/10** — ~90 added production lines, 2 existing files edited, 8 requirements, 26 scenarios (p=5.82)

Source plan: `./product/plans/complete/5-new-agent-lint-rules.md`. This is subplan 6 of 6; it depends on `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md`, whose shared position module it uses for reporting positions. It does not depend on subplans 2 to 5 to compile or pass its own tests, but in build order it lands last, after subplans 2 to 5, so the final slices in Requirements 7 and 8 and Verification 3 presuppose their registry, root-config, spec, and README entries are already in place. It is the subplan that completes the feature: after it lands, all five new rules are registered and enabled.

## Goal

Add the `hardcoded-secret` rule so unambiguous provider-shaped API keys, tokens, private-key headers, and JSON Web Tokens in instruction files are reported over the raw text, code fences included, without ever echoing the matched secret. This is step 6 of the source plan: one new rule module and its patterns module, its registry and root-config entries, its tests, a spec section for this rule, and a README section whose root-config example lists all six rules, landing green on its own and completing the root config at `"error"` for every rule.

## Requirements

1. A rule with id `hardcoded-secret` (source requirement 6 slice) reports hardcoded secrets of unambiguous provider shapes in the raw file text, code fences included, and never echoes the match in the NDJSON message (source requirement 2).
2. It reports a match of any of these shapes. A shape that starts with a letter prefix (every shape except the PEM header) is bounded: the character before the match is not a letter, digit, `_`, or `-`, and for the fixed-length shapes (AWS, Anthropic, GitHub, Google, and npm) the character after the match is not a character of the shape's body alphabet, so a key embedded in a longer run of key characters is not reported, with the start or end of the text counting as satisfying the bound; no after-bound is imposed on a variable-length shape beyond the body its pattern consumes (source requirement 13, bounding rule):
   - AWS access key IDs: `AKIA` or `ASIA` followed by exactly 16 characters of `A–Z` and `2–7`.
   - Anthropic API keys: `sk-ant-api03-` or `sk-ant-admin01-` followed by exactly 93 characters of `A–Z a–z 0–9 _ -` and then `AA`.
   - OpenAI API keys: `sk-proj-`, `sk-svcacct-`, or `sk-admin-` followed by at least 40 characters of `A–Z a–z 0–9 _ -`, with no `T3BlbkFJ` marker required.
   - GitHub tokens: `ghp_` followed by exactly 36 characters of `A–Z a–z 0–9`, or `github_pat_` followed by exactly 82 characters of `A–Z a–z 0–9 _`.
   - Slack tokens, as in gitleaks' `slack-bot-token` and `slack-user-token` rules: `xoxb-`, 10 to 13 digits, `-`, 10 to 13 digits, then zero or more further characters of `A–Z a–z 0–9 -`; or `xoxp` or `xoxe`, then three repetitions of `-` followed by 10 to 13 digits, then `-` and 28 to 34 characters of `A–Z a–z 0–9 -`.
   - Google API keys: `AIza` followed by exactly 35 characters of `A–Z a–z 0–9 _ -`.
   - npm access tokens: `npm_` followed by exactly 36 characters of `A–Z a–z 0–9`.
   - Stripe live secret keys: `sk_live_` followed by 10 to 99 characters of `A–Z a–z 0–9`.
   - PEM private-key headers: `-----BEGIN`, then at most 100 characters of `A–Z 0–9 _ -` and space, then `PRIVATE KEY`; only the header is matched.
   - JSON Web Tokens, by shape only: `eyJ` and one or more base64url characters (`A–Z a–z 0–9 _ -`), a `.`, `eyJ` and one or more base64url characters, a `.`, and one or more base64url characters; no segment is decoded.
3. It has no example-key exemption: any text matching a shape is reported, including documented example keys and a bare PEM private-key header in a code fence (source requirement 14). Authors write a placeholder such as an angle-bracketed variable name or a dollar-brace environment reference instead.
4. It does not report a placeholder: text with a placeholder interrupting the prefix or body matches no shape, because every shape needs its full body of key characters and none of `<`, `$`, or `{` is a key character (source requirement 15).
5. It reports each match, in text order, at the line and column where the match starts, with exactly the message `Possible secret found`; the message names neither the provider nor the matched text (source requirement 16).
6. The rule is registered in `ruleRegistry` under its id with its explanation (source requirements 7 and 27 slice, see Design decisions for the exact text). A rule absent from a config's `rules` does not run, per existing config semantics.
7. The root `agent-lint.config.json` enables `hardcoded-secret` at `"error"` alongside the rules enabled by earlier subplans, completing all five new rules at `"error"` (source requirement 8, whose earlier slices are owned by subplans 2 to 5). `npm run lint:agents` from the repository root, with all six rules enabled, prints nothing and exits 0 on the current tree (source requirement 9, final slice shared with subplans 2 to 5); the CI `agent-lint` job is the check that must pass.
8. `product/specs/agent-lint.md` gains one section for this rule stating what it reports and does not report, and `agent-lint/README.md`'s `## Rules` section documents it in the same shape as `broken-relative-link`, with the root-config example in that README's Configuration section now listing all six rules (source requirement 28 final slice). Neither the new spec section nor the README entry prints any literal secret-shaped string while documenting this rule, including the documented AWS example; describe prefixes, lengths, and alphabets in prose instead.

## Design decisions

- The rule is its own module `agent-lint/src/rules/hardcoded-secret.ts` implementing the existing `Rule` contract, following `broken-relative-link` at `agent-lint/src/rules/broken-relative-link.ts:168` `brokenRelativeLink`, but scanning `file.text` raw, code fences included, with positions from the shared position module delivered by subplan 1 (Assumption 4). The pattern list lives from the start in its own module `agent-lint/src/rules/hardcoded-secret-patterns.ts`, exporting the list as `hardcodedSecretPatterns` with no provider names attached, so neither new file approaches the 200-line limit (Assumption 8); the rule module imports it following the package's `.js`-extension import convention (Assumption 9).
- Text order is global, not per-pattern: the rule collects the start offset of every match from every pattern over the whole raw text, sorts the offsets ascending, and reports in that order, rather than reporting pattern by pattern in list order (Requirement 5). No literal-keyword pre-filter is ported, because instruction files are a few kilobytes, per the source plan.
- The shapes are ported from gitleaks' configuration, adjusted by the settled answers recorded in Requirement 2 (the OpenAI marker dropped, no example allowlist, JWT by shape only), and copied rather than depended on. Each pattern has a single bounded quantifier with no nesting, so it passes `security/detect-unsafe-regex` (Assumption 7).
- Because the message is fixed and generic, the pattern table carries no provider names.
- The explanation is exactly `Instruction files must not contain API keys, tokens, or private keys.` (source requirement 27 slice).
- No runtime dependency is added. Rules do not coordinate, and naming the provider in the message and decoding JWT segments are out of scope.

## Preserved behavior

1. Config semantics are unchanged: a rule absent from `rules` never runs, and an unknown rule id is a config error (source Preserved behavior 4, shared with subplans 2 to 5). Pinning test: `agent-lint/src/config.test.ts` "reports an unknown rule id".
2. Each violation is one NDJSON line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, `message`, in that order, and this rule's line never contains the matched secret (source Preserved behavior 5, shared with subplans 2 to 5; the no-secret-in-message half is pinned by this subplan's own tests). Pinning test: `agent-lint/src/lint.test.ts` "writes the exact NDJSON line and hands the stub the LintFile".
3. Masked rules are unaffected: this subplan makes no change to `maskCode` or to `broken-relative-link`, and this rule scans raw text, so `broken-relative-link` reporting is exactly as before except for the tab-closing correction delivered by subplan 1. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "masks to end of file for an unclosed fence".

## Assumptions

1. A rule carries `id`, `explanation`, and `check(file, report)`: `agent-lint/src/rule.ts:12` `export interface Rule`.
2. `report(line, column, message)` emits one violation: `agent-lint/src/rule.ts:8` `export type Report`.
3. `LintFile.text` carries the raw file text this rule scans: `agent-lint/src/rule.ts:4` `text: string`.
4. Subplan `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md` has delivered the shared position module exported from `agent-lint/src/markdown/position.ts` under the same name and contract as the function formerly at `agent-lint/src/markdown/link-destinations.ts:194` `function positionAt`.
5. Rules are looked up by id and an unknown id is a config error: `agent-lint/src/rule-registry.ts:4` `export const ruleRegistry`, `agent-lint/src/config.ts:69` `Object.hasOwn(registry, id)`.
6. The package uses only Node.js built-ins at runtime: `agent-lint/README.md:18` "uses only Node.js built-ins at runtime".
7. The package ESLint config rejects unsafe regexes: `agent-lint/eslint.config.mjs:41` `'security/detect-unsafe-regex': 'error'`.
8. The package ESLint config enforces 200 counted lines per non-test source file and exempts tests: `agent-lint/eslint.config.mjs:9` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`, with tests turned off at `:47` `'max-lines': 'off'`.
9. Relative imports in the package carry the `.js` extension under NodeNext resolution: `agent-lint/tsconfig.json:5` `"module": "NodeNext"`, as in `agent-lint/src/rules/broken-relative-link.ts:5` `from '../rule.js'`.
10. The root `check-diff` does not typecheck or test the `agent-lint/` package: `scripts/diff-checks.mjs:48` selects root typecheck and tests only for `src/` changes and at `:49` only for `web/` changes, and the root ESLint config ignores the package at `eslint.config.mjs:210` `'agent-lint/'`; the package's own scripts do that work at `agent-lint/package.json:8` `"typecheck"`, `:9` `"test"`, `:10` `"lint"`.
11. The CI `agent-lint` job runs the root lint at `.github/workflows/ci.yml:61` `agent-lint:` and `:72` `- run: npm run lint:agents`.
12. The current tree has zero hits for this rule in the files the root config lints, namely `ai/**/*.md` and `AGENTS.md` at `agent-lint.config.json:2` (source plan Assumption 13 in `./product/plans/complete/5-new-agent-lint-rules.md`), so enabling the rule at `"error"` needs no cleanup of existing files.

## Existing functionality

1. The shared position module delivered by subplan 1, for offset-to-line-and-column conversion: exported `positionAt` from `agent-lint/src/markdown/position.ts`, with the contract formerly at `agent-lint/src/markdown/link-destinations.ts:194` `function positionAt`.
2. The rule contract, registry, and NDJSON emission: `agent-lint/src/rule.ts:12` `Rule`, `agent-lint/src/rule-registry.ts:4` `ruleRegistry`, and `agent-lint/src/lint.ts:16` `lintFiles`, following `agent-lint/src/rules/broken-relative-link.ts:168` `brokenRelativeLink`.
3. The direct-check test helper: `agent-lint/src/rules/broken-relative-link.test.ts:50` `runRuleDirectly` calls `check` on inline text and collects reports.
4. The end-to-end `runCli` pattern with the real registry: `agent-lint/src/rules/broken-relative-link.test.ts:31` `runCli(['--config', config], fixtureDir, ruleRegistry, io)` against the signature at `agent-lint/src/run-cli.ts:46` `export function runCli`, with recording I/O whose `readFile` reads real files at `agent-lint/src/rules/broken-relative-link.test.ts:27`; this rule's case substitutes an `mkdtempSync` directory for the checked-in fixture directory, following `agent-lint/src/config.test.ts:36` `mkdtempSync(path.join(tmpdir(), ...))` and its cleanup at `:50` `rmSync(dir, ...)`.
5. The documentation shapes to extend: the `broken-relative-link` entry at `agent-lint/README.md:104` (explanation line, then what it reports and does not report), the root-config example listing only that rule today at `agent-lint/README.md:49`, and the per-rule `###` spec sections such as `product/specs/agent-lint.md:27` `### Broken relative links`.

## Implementation steps

1. Add `agent-lint/src/rules/hardcoded-secret-patterns.ts` holding the pattern list in Requirement 2, each pattern a single bounded quantifier with no nesting and no provider names, and `agent-lint/src/rules/hardcoded-secret.ts` collecting every match offset over `file.text`, sorting offsets ascending, and reporting each match with the fixed message and no matched text. Add the tests named under Tests, and register the rule in `ruleRegistry` under `hardcoded-secret` in the same change, so the tree is green with the rule registered but not yet enabled in the root config. Build and proof: `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test` all pass, because the root check does not cover this package (Assumption 10).
2. In the same change, append `hardcoded-secret` at `"error"` in `agent-lint.config.json` after the rules already enabled there, without reordering them, so all six rules are enabled; add its spec section, and add its README `## Rules` entry with the Configuration-section root-config example listing all six rules. Build and proof: `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test` all pass, and `npm run lint:agents` is clean as in Verification 2. This subplan is green on its own and completes the feature; no later subplan is needed for it to compile or pass.

## UI design

1. Command-line output only: `npm run lint:agents` and agent-lint's NDJSON stdout lines gain a new `ruleId`, `explanation`, and `message` value in the existing seven-field format, written as each file is linted in the order the config lists the rules. The message is always exactly `Possible secret found` and never contains the matched text, its provider, or any part of the secret. No new option, prompt, colour, or progress display is added. A clean run still prints nothing and exits 0; any error-severity hit exits 1.
2. The existing CI `agent-lint` check fails when this rule reports a hit, because the root config enables it at `"error"` (Requirement 7).

## Tests

All new tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the modules they cover, following the `broken-relative-link.test.ts` pattern for the direct `check` calls plus a `runCli` case. That `runCli` case passes the real `ruleRegistry` with a config naming the rule id, which pins registration under the right id (source requirements 6 and 7 slice); no separate registry test is added. Unlike `broken-relative-link`, this rule has no checked-in fixture: the `runCli` case creates its directory with `mkdtempSync` (Existing functionality 4), writes the input file and a config enabling `hardcoded-secret` at `"error"` there, runs `runCli` with recording I/O whose `readFile` reads those files, and cleans the directory up afterwards, so no file in the repository holds a contiguous literal string a secret scanner would flag.

- `agent-lint/src/rules/hardcoded-secret.test.ts` has no checked-in fixture. Fake keys are assembled in the test from a prefix and a generated body of the right length and alphabet, so no file in the repository holds a contiguous literal string a secret scanner would flag. Direct `check` cases: one positive for every prefix variant in Requirement 2 — both AWS forms (`AKIA` and `ASIA`), both Anthropic prefixes, all three OpenAI prefixes, both GitHub forms, the `xoxb-`, `xoxp-`, and `xoxe-` Slack forms, Google, npm, Stripe, the PEM header, and a JWT assembled from its three segments — each reported once at its first character with exactly `Possible secret found` and no provider name (Requirements 2 and 5). The PEM positive is a bare private-key header inside a fenced code block, pinning both the raw scan over fences and the no-exemption rule (Requirements 1 and 3). The documented AWS example key is reported, assembled in the test source from its prefix and body parts with no contiguous literal (Requirement 3). Not reported: the placeholder forms `sk-ant-<KEY>`, `AKIA${SUFFIX}`, and `ghp_{{token}}`; a `ghp_` token with a 35-character body; an AWS-shaped key followed by a further character of its body alphabet; and an AWS-shaped key immediately preceded by a letter (Requirements 2 and 4). Two keys on one line, a Stripe-shaped key first and an AWS-shaped key second, are reported in text order at ascending columns, pinning the global sort over per-pattern order (Requirement 5).
- The `runCli` case in the same file writes one generated fake key into the `mkdtemp` directory described above and asserts exit code 1 with exactly one NDJSON line whose seven fields are in the existing order, with rule id `hardcoded-secret`, the exact explanation from Design decisions, severity `"error"`, and message `Possible secret found`, and whose line contains neither the full fake key nor any provider name (Requirements 2, 5, and 6).

## Out of scope

- Generic `password=` assignments and entropy heuristics for secrets, excluded by the source plan.
- Naming the secret provider in the message, decoding JWT segments, and any example-key exemption.
- A literal-keyword pre-filter for speed, which the source plan explicitly does not port.
- Coordinating with other rules to suppress overlapping reports, and reordering rules already enabled in the root config by subplans 2 to 5.
- The other four rules, which are subplans 2 to 5.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root check-diff does not cover this package. No source file exceeds the 200-line limit.
2. `npm run lint:agents` from the repository root prints nothing and `echo $?` prints `0`, with all six rules enabled (Requirement 7). This is the final slice of source requirement 9.
3. End-to-end manual check completing the feature: temporarily append the text `TODO: fix`, the link `[docs](#)`, and a final line holding only a code fence to `AGENTS.md`; rerun `npm run lint:agents`; expect exactly three stdout lines in total — one with rule id `placeholder-marker` (message `Unresolved placeholder: TODO`), one with rule id `empty-link-destination` (message `Link destination is empty or a placeholder: #`), and one with rule id `unclosed-code-fence` — with no line from `hardcoded-secret` or any other rule, and exit code 1; then revert the appended lines. Line order across rules follows the order the root config lists them, so this check asserts the three rule ids, messages, and exit code, not their sequence. This check exercises subplans 2, 3, and 4 together and is owned here as the final integration check, while those subplans own their rules' requirements.
4. A failure shows as extra or missing stdout lines, any non-JSON line, a message that includes secret text, a different exit code, or a literal secret-shaped string in the new spec or README text.
