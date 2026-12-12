# Add the empty-link-destination rule to agent-lint

**Complexity: 5/10** — ~60 added production lines, 3 existing files edited, 7 requirements, 9 scenarios (p=5.40)

Source plan: `./product/plans/complete/5-new-agent-lint-rules.md`. This is subplan 3 of 6; it depends on `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md`, after whose position move `link-destinations.ts` has headroom under the 200-line limit for the label field and whose masked scanning this rule reuses. It does not depend on subplan 2.

## Goal

Add the `empty-link-destination` rule so inline links, images, and reference definitions with an empty or placeholder destination are reported, covering `[x]()` and `[x](#)`, which pass clean today, and giving `[x](TODO)`-style destinations their placeholder message. This is step 3 of the source plan: add the optional reference-definition label to the link-destination parser, then add the rule module, its registry and root-config entries, its tests and fixture, and its spec and README sections, landing green on its own.

## Requirements

1. A rule with id `empty-link-destination` (source requirement 6 slice) reports an inline link, image, or reference definition, in `maskCode` output, whose destination after trimming whitespace is empty, `#`, or exactly one of `TODO`, `TBD`, `FIXME`, `XXX`, `PLACEHOLDER`, or `.` (case-sensitive). An empty `<>` destination counts as empty. A destination with a real fragment, such as `#setup`, is not reported (source requirements 5 and 24).
2. It does not report a reference definition whose label is exactly `//`, so the `[//]: # (comment)` idiom passes. A reference definition with any other label, such as `[docs]: #`, is reported, and so is an inline `[x](#)` (source requirement 25). The exemption applies only when the `label` field is set, so an inline link whose link text is `//`, such as `[//](#)`, is still reported.
3. It reports at the line and column of the link's opening `[` — for an image, the `[` after the `!`, not the `!` itself — with the message `Link destination is empty or a placeholder: <destination>`, where `<destination>` is the destination exactly as `linkDestinations` yields it. The emptiness check trims whitespace (Requirement 1); the message does not trim. `[x]()` reads `Link destination is empty or a placeholder: ` with nothing after the colon and space, and `[x](TODO)` reads `Link destination is empty or a placeholder: TODO` (source requirement 26).
4. `LinkDestination` gains an optional `label` field, set only for reference definitions to the raw text between the opening `[` and its matching `]`; inline links and images leave the property unset, not set to an empty string. Existing consumers that ignore the field behave exactly as before.
5. The rule is registered in `ruleRegistry` under its id with its explanation (source requirements 7 and 27 slice, see Design decisions for the exact text). A rule absent from a config's `rules` does not run, per existing config semantics.
6. The root `agent-lint.config.json` enables `empty-link-destination` at `"error"` alongside the rules enabled by earlier subplans (source requirement 8 slice, shared with subplans 2, 4, 5, and 6). `npm run lint:agents` from the repository root, with every rule enabled so far, prints nothing and exits 0 on the current tree (source requirement 9 slice).
7. `product/specs/agent-lint.md` gains one section for this rule stating what it reports and does not report, including the case-sensitive placeholder set, that a real `#fragment` passes, and that a reference definition labelled exactly `//` passes. `agent-lint/README.md`'s `## Rules` section documents the rule in the same shape as `broken-relative-link`, the intro claim that this release has exactly one rule is removed in this change if subplan 2 has not already removed it, and is absent either way after this subplan lands, and the JSON config example in `## Configuration` lists every rule registered so far at `"error"`, matching the root config (source requirement 28 slice).

## Design decisions

- The rule is its own module `agent-lint/src/rules/empty-link-destination.ts` implementing the existing `Rule` contract over `linkDestinations(maskCode(file.text))`, following `broken-relative-link` and the source plan's design decisions, with relative imports written with the `.js` extension as in `agent-lint/src/rules/broken-relative-link.ts:3` `from '../markdown/link-destinations.js'`. It scans masked text, so links in fences and code spans are not reported, and it reports in the order `linkDestinations` yields entries.
- The rule follows markdownlint MD042 semantics as the source plan adopts them: empty, whitespace-only, `#`, and empty `<>` are empty, links and images are checked alike, and a `#fragment` passes. `linkDestinations` already yields an empty string for both `()` and `<>` and yields image destinations, so no parser change beyond the label field is needed. Trimming decides whether a destination counts (Requirement 1); the yielded, untrimmed destination is what the message carries (Requirement 3).
- The explanation is exactly `A Markdown link must have a real destination.` (source requirement 27 slice).
- Rules do not coordinate: `[x](TODO)` may also be reported by `broken-relative-link` and by the placeholder-marker rule of subplan 4, and `[x](.)` is reported here while `broken-relative-link` accepts it as a directory. `broken-relative-link` is not changed by this subplan, per the source plan.
- No runtime dependency is added.

## Preserved behavior

1. `broken-relative-link` reports exactly what it reports today, including skipping destinations that start with `#` and destinations that are empty after stripping (source Preserved behavior 2). Regression never allowed: `broken-relative-link` reporting `[x](#)` or `[x]()` now that `empty-link-destination` exists, or any message change. Pinning test: `agent-lint/src/rules/broken-relative-link.test.ts` "produces no violation for an empty or query-only destination".
2. `linkDestinations` yields the same destinations at the same positions after `LinkDestination` gains `label` (source Preserved behavior 3, shared with subplan 1 which moves the position computation; the label behavior and its new tests land here). The only change to existing expectations is that reference-definition entries in `agent-lint/src/markdown/link-destinations.test.ts` gain the `label` property; every `destination`, `line`, and `column` stays as asserted today, and the pinning test keeps its name. Regression never allowed: a destination dropped, duplicated, or reported at a different line or column, or a reference use yielded. Pinning test: `agent-lint/src/markdown/link-destinations.test.ts` "yields a reference definition once and not its uses".
3. Config semantics are unchanged: a rule absent from `rules` never runs, and an unknown rule id is a config error (source Preserved behavior 4, shared with subplans 2, 4, 5, and 6). Pinning test: `agent-lint/src/config.test.ts` "reports an unknown rule id".
4. Each violation is one NDJSON line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, `message`, in that order (source Preserved behavior 5, shared with subplans 2, 4, 5, and 6). Pinning test: `agent-lint/src/lint.test.ts` "writes the exact NDJSON line and hands the stub the LintFile".

## Assumptions

1. A rule is an object with `id`, `explanation`, and `check(file, report)`: `agent-lint/src/rule.ts:12` `export interface Rule`, `:8` `export type Report`.
2. `linkDestinations(maskedText)` yields each inline link, image, and reference definition destination with its 1-based line and column at the opening `[`, empty destinations included, and yields an empty string for `<>`: `agent-lint/src/markdown/link-destinations.ts:199` `export function linkDestinations`, `:57` `function parseAngleDestination`, `:1` `export interface LinkDestination`.
3. Reference definitions are distinguished from inline links inside `destinationAt` by the `:` after the closing bracket: `agent-lint/src/markdown/link-destinations.ts:175` `function destinationAt`, `:183` `text[close + 1] === ':'`.
4. `broken-relative-link` skips destinations starting with `#` and destinations empty after stripping: `agent-lint/src/rules/broken-relative-link.ts:27` `destination.startsWith('#')`, `:146` `destination.length === 0`.
5. `link-destinations.ts` has 193 counted lines today under the 200-line limit at `agent-lint/eslint.config.mjs:9` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`, and after subplan 1 moved `positionAt` (`agent-lint/src/markdown/link-destinations.ts:194` `function positionAt`) out to `agent-lint/src/markdown/position.ts` it has headroom for the label field and its plumbing, provided the counted total stays at or under 200 (Verification 1).
6. The root `check-diff` does not cover the `agent-lint/` package: `scripts/ci-workflow.test.mjs:78` "keeps agent-lint out of the root build, lint, test, check and check:full scripts", and the package's own scripts do that work at `agent-lint/package.json:8` `"typecheck"`, `:9` `"test"`, `:10` `"lint"`.
7. The current tree has zero hits for this rule in the files the root config lints, `"files": ["ai/**/*.md", "AGENTS.md"]` at `agent-lint.config.json:2` (source plan Assumption 13 slice), and the root config enables its listed rules at `"error"` at `agent-lint.config.json:5` `"broken-relative-link": "error"`.

## Existing functionality

1. Link destination parsing: `agent-lint/src/markdown/link-destinations.ts:199` `linkDestinations`, reused over masked text, extended only by the optional label.
2. Code masking: `agent-lint/src/markdown/mask-code.ts:129` `maskCode`, reused so links in code are not reported.
3. The rule contract, registry, and NDJSON emission: `agent-lint/src/rule.ts:12` `Rule`, `agent-lint/src/rule-registry.ts:4` `ruleRegistry`, and `agent-lint/src/lint.ts:16` `lintFiles`, following `agent-lint/src/rules/broken-relative-link.ts:168` `brokenRelativeLink`. `broken-relative-link` reads only `destination`, `line`, and `column` from each entry at `agent-lint/src/rules/broken-relative-link.ts:172`, so it ignores the new `label` field unchanged.
4. The rule test pattern: `agent-lint/src/rules/broken-relative-link.test.ts:50` `runRuleDirectly` calls `check` directly on inline text, and its fixture run through `runCli` with recording I/O at `:31` pins registration under the fixture config's rule id. Its fixture config names one rule at `"error"` for `main.md` at `agent-lint/test-fixtures/broken-relative-link/agent-lint.config.json:3`.

## Implementation steps

1. Add the optional `label` to `LinkDestination` in `link-destinations.ts` and thread it through `destinationAt` and `linkDestinations`, set in the reference-definition branch to the raw text between the opening `[` and its matching `]`, leaving inline links and images unset and every yielded destination and position unchanged. In the same step, update the existing reference-definition expectations in `agent-lint/src/markdown/link-destinations.test.ts` to include `label` (Preserved behavior 2) and add the new label cases under Tests. Build command and the check that proves this step green: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification. This step alone is green and lands on its own because the new field is additive, `broken-relative-link` ignores it, and no rule, registry, or config entry changes yet; the counted line total of `link-destinations.ts` stays at or under 200 (Assumption 5).
2. Add `agent-lint/src/rules/empty-link-destination.ts` over `linkDestinations(maskCode(text))` implementing Requirements 1 to 3, with `.js`-extension imports as in Design decisions. In the same change, register it in `ruleRegistry`, enable it at `"error"` in `agent-lint.config.json` so the root config never names an unregistered rule, add its spec section and README entry per Requirement 7, and add its rule tests and fixture under Tests. Build command and the check that proves this step green: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification. This subplan is green on its own; no later subplan is needed for it to compile, typecheck, or pass tests.

## UI design

1. Command-line output only: `npm run lint:agents` and agent-lint's NDJSON stdout lines gain a new `ruleId`, `explanation`, and `message` value in the existing seven-field format. No new option, prompt, colour, or progress display is added. A clean run still prints nothing and exits 0; any error-severity hit exits 1.
2. The existing CI `agent-lint` check fails when this rule reports a hit, because the root config enables it at `"error"` (Requirement 6).

## Tests

All new tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the modules they cover, following the `broken-relative-link.test.ts` pattern: one fixture run through `runCli` with recording I/O asserting the full seven-field line and exit code 1, plus direct `check` calls on inline text. That `runCli` case passes the real `ruleRegistry` with a config naming the rule id, which pins registration under the right id (source requirements 6 and 7 slice); no separate registry test is added. The fixture directory `agent-lint/test-fixtures/empty-link-destination/` holds a `main.md` with one case per line and its own `agent-lint.config.json` naming `main.md` and `empty-link-destination` at `"error"`, in the shape of the `broken-relative-link` fixture config (Existing functionality 4). Assertions are by fixture line, as in `broken-relative-link.test.ts`, so each reported line and column is pinned.

- `agent-lint/src/markdown/link-destinations.test.ts`: existing reference-definition expectations gain only the `label` property (Preserved behavior 2). New cases: a reference definition carries its label, including `[//]: #` carrying `//` (Requirements 2 and 4); an inline link and an image carry no `label` property (Requirement 4).
- `agent-lint/src/rules/empty-link-destination.test.ts`, fixture `agent-lint/test-fixtures/empty-link-destination/`: `[x]()`, `[x](<>)`, and `[x]( )` are reported at the opening `[` with the empty-destination message ending in `: ` (Requirements 1 and 3); `[x](#)`, `![i](#)` (at the `[` after the `!`), and `[docs]: #` are reported with the destination `#` in the message (Requirements 1 to 3); `[x](TODO)`, `[x](TBD)`, `[x](FIXME)`, `[x](XXX)`, `[x](PLACEHOLDER)`, and `[x](.)` are each reported with the destination verbatim (Requirements 1 and 3); `[x](#setup)`, `[//]: # (comment)`, a lowercase `[x](todo)`, and links in a fenced block and in a code span are not reported (Requirements 1 and 2).

## Out of scope

- Changing `broken-relative-link` to report empty destinations itself; it keeps skipping them (Preserved behavior 1).
- Validating fragments, such as checking that `#setup` names a heading; a real fragment simply passes.
- Exempting an inline link or image whose link text is `//`; only a reference definition carrying the `label` field is exempt (Requirement 2).
- The other four rules, which are subplans 2, 4, 5, and 6.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root check-diff does not cover this package (Assumption 6). No source file exceeds the 200 counted-line limit, including `link-destinations.ts` after the label plumbing (Assumption 5).
2. `npm run lint:agents` from the repository root prints nothing and `echo $?` prints `0` (Requirement 6).
3. Manual end-to-end check: temporarily append a line holding `[manual](#)` to `AGENTS.md`, then rerun `npm run lint:agents`. Expect exactly one extra stdout line, with `ruleId` `empty-link-destination`, explanation `A Markdown link must have a real destination.`, and message `Link destination is empty or a placeholder: #`, and exit code 1. Remove the appended line and rerun to confirm the clean result of Verification 2 again.
4. A failure shows as extra or missing stdout lines, a destination reported at other than its opening bracket, an empty-destination message that does not end in `: `, or a different exit code.
