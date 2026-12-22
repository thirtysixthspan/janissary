# Deterministic comment quality checks

Research date: 22 December 2026.

## Question

> for Proposal 2: Add an automated comment-review gate from comments-in-ai-written-codebases.md, what are deterministic approachs that can be used to check comment quality?

## High-level answer

"Deterministic" here means the same checkout, dependency set, and configuration always produce the same verdict: rules, parsers, dictionaries, and executed examples qualify; model judgment and rerun-until-clean do not. Within that bar, four families of checks are practical. Shape and hygiene rules catch banners, trailing comments, unbounded blocks, bare TODO markers, and `eslint-disable` comments with no reason. Prose linters read comment text for filler, weasel words, jargon, spelling, and inclusive language. Doc-contract checks compare a doc comment against the signature and symbols it describes, so stale parameter names, undefined types, and dead `{@link}` targets fail. Lifecycle checks re-parse commented-out code, expire TODO conditions, verify links, and run examples embedded in comments.

The evidence says these layers cover the mechanical half of comment quality well and the semantic half badly. A decade of comment-quality research finds consistency between comment and code the dominant studied attribute, with much assessment still manual or heuristic [1]. The eleven-type comment-smell taxonomy includes misleading, obvious, and non-local comments, which no deterministic rule can decide [2]. Detecting those smells automatically is model-based research [3], and the strongest verified mitigations are dynamic: executable examples and document testing [4][5]. Redundancy is the same story: CRAIC scores comment entailment with a trained model, not a rule [6].

For this repository the gate should be layered and honest: zero-dependency ESLint rules for shape and markers, a comment-text rule engine for the agent-specific smells (agent-lint already covers filler phrases and placeholder markers for instruction files), and doc-contract validation for exported API comments. Proposals 1-4 compare those routes. None of them certifies that a comment is true; that residual belongs to review and executable checks.

## Research

### The deterministic boundary and the smell taxonomy

A comment check is deterministic when the same source tree, dependency set, and configuration produce the same verdict every time. That admits regular expressions, AST queries, dictionaries, and executed examples. It excludes trained classifiers, LLM judges, and rerunning until green.

Comment quality is broader than text. The inline-comment smell taxonomy from Jabrayilzade et al., built from a multivocal literature review and 2,447 labeled comments from four Java and four Python projects, names eleven smells: misleading, obvious, no comment on non-obvious code, commented-out code, irrelevant, too much information, task, attribution, non-local, vague, and beautification [2]. The formal and text-level smells map onto deterministic tools. The semantic ones, especially misleading, obvious, and non-local, do not. A 2025 follow-up works toward automated detection on the same labeled dataset [3].

Rani et al.'s systematic literature review of the last decade reviewed 47 relevant papers and found 21 comment-quality attributes in the literature, with only four studied much and consistency between comment and code dominating [1]. It also observes that researchers rely on manual assessment and specific heuristics rather than automated assessment. That is the gap an automated gate would narrow.

### Shape and hygiene

This is the cheapest layer and the only one ESLint core still partly owns. `no-warning-comments` flags TODO, FIXME, and XXX, `no-inline-comments` bans comments trailing code, and `capitalized-comments` fixes casing; the formatting rules `spaced-comment` and `multiline-comment-style` are deprecated in core and have moved to `@stylistic` [7].

Length budgets exist as community rules. `eslint-plugin-comment-length` caps comment line length with an autofix [8], and `eslint-plugin-no-comment-slop` bundles `max-comment-lines`, `no-banner-comment`, `no-trailing-comment`, `no-trailing-period`, `no-em-dash`, `no-jargon`, `no-foreign-syntax`, and `prefer-jsdoc-for-exports`, aimed at AI-written comments [9].

Directive comments have their own plugin: `eslint-comments/require-description` requires a `-- reason` on `eslint-disable`, and ESLint's `linterOptions.reportUnusedDisableDirectives` reports directives that are no longer needed [10][11]. TypeScript directives are covered by `@typescript-eslint/ban-ts-comment`, whose recommended settings already require a description after `@ts-expect-error` and ban `@ts-ignore` and `@ts-nocheck` [12].

These rules are fast, precise, and explainable. They also check almost none of the smells that matter most: a perfectly formatted comment can be false.

### Prose checks

Vale is the strongest fit because it parses TypeScript comments natively. Its tree-sitter query finds `comment.line` and `comment.block`, strips decoration, and can even parse a comment body as Markdown, so one style can serve code comments and documentation [13][14]. `alex` finds insensitive language [15], `write-good` flags passive voice, weasel words, and clichés [16], and `cspell` checks spelling with C-style comment patterns available for scoping [17]. `textlint` composes those libraries, but it works on Markdown and plain text, so applying it to comments needs an extraction step [18].

Prose rules are dictionaries and regular expressions. They catch vague, bloated, and jargon-filled comments; they cannot separate a correct explanation from a plausible wrong one, and short comments give little context, so false positives are the main cost.

### Doc contracts

This is the highest-value deterministic family because it cross-checks two artifacts. `eslint-plugin-jsdoc` provides `check-param-names` (each `@param` must match a real parameter), `require-returns-check` (a `@returns` tag on a function that returns nothing), `no-undefined-types` (types that resolve to nothing), `check-tag-names`, and `require-description` [19]. `eslint-plugin-tsdoc` validates TSDoc syntax [20]. TypeDoc adds link and coverage validation: `validation.invalidLink` fails unresolvable `{@link}` targets, `invalidPath` fails relative links to missing files, `notExported` catches references to symbols outside the docs, and `notDocumented` can ratchet documentation coverage by reflection kind [21].

These catch the mechanical misleading cases: a renamed parameter, a removed return, a dead link, a doc block that no longer parses. None catches a wrong but well-formed description.

Executable examples close part of that gap. Doctest-style tools evaluate usage examples embedded in comments and compare the output [4]. The sibling report found document testing the one technique that correlated with comment accuracy where consistency detection did not [5]. In TypeScript this means running `@example` blocks through the project's test runner: deterministic, but it requires examples to exist and to be sandboxed.

### Lifecycle and markers

TODO comments are the one comment class with an established deterministic vocabulary. Potdar and Shihab identified 62 patterns after reading 101,762 comments, and keyword matching for TODO, FIXME, HACK, and XXX remains the standard detector [22]. ESLint exposes `no-warning-comments`; SonarJS exposes `todo-tag` and `fixme-tag` [23]. `unicorn/expiring-todo-comments` goes further by attaching a condition (a date, a package version, an engine range, a dependency added or removed) and reporting when the condition is satisfied, though date checks are opt-in since v65 [24]. Ownership can be enforced the same way: require a ticket key or an owner in the TODO text, which `sonarjs/todo-tag` already treats as handled for Jira-style keys [25]. `tickgit` externalizes the same data into a tracked backlog with git history [26].

Commented-out code is detectable by reparsing the comment body as code; Sonar's S125 does exactly that [27]. Two caveats matter here. `eslint-plugin-sonarjs`'s `no-commented-code` silently reports nothing when the project uses typescript-eslint's `projectService` mode, which this repository does [28]. And the rule is a heuristic that can mistake prose ending in statement-like punctuation for code.

Links inside comments can be checked by a link checker in plaintext mode, such as `lychee` [29].

### Redundancy and staleness

This is where determinism ends. CRAIC defines comment entailment: a comment whose meaning is inferable from the code adds little information [6]. Its detector is a deep model with roughly 80% agreement with human judgments, not a rule, and it found Javadoc tags at least twice as predictable from code as free-form sentences, evidence that tag boilerplate is usually redundant [6]. Staleness is the dominant risk in the sibling report's evidence: outdated comments lower correctness in exactly the regions they describe [5]. Inconsistency detection and repair research (CCISolver) is model-based and its repair is imperfect [5][30].

Deterministic proxies exist but are weak. A comment whose content words all appear in nearby identifiers is suspect. So is `@param x - The x`, a comment that repeats the signature, or a comment naming a symbol that no longer exists in the file. Each has false positives, and none establishes redundancy or staleness, only that it is possible. The honest deterministic gate stops at contracts and markers and leaves this class to review or ML.

### Metrics and budgets

Comment density, the ratio of comment lines to code plus comment lines, is trivial to compute and widely reported [31]. It measures volume, not quality: the same density can be one essential invariant or ten paraphrases, and a high ratio says nothing about relevance. Better deterministic budgets are local: a per-block line budget (as in `max-comment-lines` [9]) and documentation coverage per exported symbol (TypeDoc's `notDocumented` [21]). A density trend can expose a change that adds 200 lines of narration, but it should stay advisory.

### What this repository already has

- `eslint.config.mjs` extends `ts.configs.recommended` and `unicorn.configs['flat/recommended']`, enables type-aware rules through `projectService`, and sets no comment-specific rules; `max-lines` skips comments [32].
- The TypeScript recommended config already enables `ban-ts-comment` with its description requirement [12], and unicorn's recommended config already enables `expiring-todo-comments` with date checks off [24].
- `eslint-plugin-sonarjs` is installed, but only three rules are configured (complexity, duplicate string, identical functions); `no-commented-code` and `todo-tag` are off, and `no-commented-code` would be inert under `projectService` [32][28].
- `agent-lint` lints `ai/**/*.md` and `AGENTS.md` only, with rules for filler phrases, placeholder markers, overlong instructions, duplicate instructions, broken links, and secrets. Its primitives are text-level and could be repointed at comment bodies [33][34].
- `package.json` has no jsdoc, tsdoc, typedoc, Vale, cspell, textlint, or alex tooling [35].
- CI runs an `agent-lint` job [36], and the code guidelines forbid deleting comments to meet the line limit [37].

### What the evidence establishes

- **Established:** deterministic checks can cover comment shape, prose, doc contracts, markers, links, and examples; each family has maintained tooling [7][13][19][21][22].
- **Well supported:** doc-contract and executable checks catch the most consequential mechanical drift, because they compare the comment with something other than itself [4][5][19][21].
- **Not established:** what thresholds or rules actually improve comment quality, and how often redundancy heuristics are right. Both need calibration on this codebase.
- **Weak:** deterministic detection of misleading, obvious, non-local, or stale comments. The current work there is ML or dynamic analysis [3][6][30].

## Proposals

### 1. Turn on a zero-dependency ESLint comment baseline

Enable a small block in `eslint.config.mjs`: `no-warning-comments` for TODO/FIXME/XXX, `no-inline-comments`, `capitalized-comments` if the repo tolerates it, `@typescript-eslint/ban-ts-comment` with a `descriptionFormat` requiring a ticket, `unicorn/expiring-todo-comments` with `checkDates: true`, `linterOptions.reportUnusedDisableDirectives: 'error'`, and `sonarjs/todo-tag` or `no-warning-comments` but not both. Add `@stylistic` and `eslint-comments` only if the deprecated formatting rules and directive descriptions are wanted.

**Value.** Immediate coverage from packages already installed, and it makes today's accidental coverage explicit [12][24][32].

**Implementation complexity.** Low: one config block and a decision about two optional dev dependencies.

**Pros.** Fast, deterministic, explainable, already wired into CI and `check:diff`; rules can start as warnings; nothing new to maintain.

**Cons.** Shallow: markers and formatting only, no prose or contract checks; `sonarjs/no-commented-code` is inert under `projectService`; `no-warning-comments` only reads the start of a comment [25][28].

**Risks.** Noise from TODOs in fixtures and vendor text; suppression instead of fixes; a false sense that comments are now checked.

### 2. Extend agent-lint to lint comment bodies

Add a comment extractor for TypeScript and TSX (the TypeScript compiler API is already a dev dependency), feed comment text into the existing rule engine, and add rules for the agent-specific smells named in the parent report: filler, step narration, change history, chat asides, elision markers, and unowned TODOs [5][33][34]. Keep the Markdown run as it is and add a code-file config with its own rule set.

**Value.** Reuses a tested engine, config format, severity model, and NDJSON output, and it can encode this project's WHY-first policy in rules that no off-the-shelf tool implements [34].

**Implementation complexity.** Medium: an extractor, a plain-text masking mode (the current masker assumes Markdown), a handful of rules with tests, and config entries.

**Pros.** One tool for Markdown and comments; project-specific rules; no new ecosystem; rules are unit-testable and easy to tune.

**Cons.** Rebuilds pieces of ESLint, Vale, and jsdoc; redundancy heuristics need calibration; false positives on legitimate prose; maintenance burden.

**Risks.** Noisy rules get disabled; extraction edge cases (JSX, template literals, directive comments); scope creep into natural-language understanding.

### 3. Adopt Vale with a project comment style

Install Vale, point it at `.ts` and `.tsx`, and write a project style for comments: filler phrases, jargon, weasel words, change history, chat asides, inclusive language, terminology, sentence length, and owned TODOs [13][14].

**Value.** Native comment parsing with no extraction code, prose rules ESLint cannot express, and one style usable across code comments and the `documentation/` site [13].

**Implementation complexity.** Medium: a binary dependency, `.vale.ini`, a style package, tuning, and a CI step.

**Pros.** Purpose-built for prose; format-aware scopes (`comment.line` versus `comment.block`); YAML rules are easy to review; mature tool.

**Cons.** A second linter and configuration language; regex-level rules with no code semantics; false positives on identifiers and URLs unless token ignores are set; binary distribution in CI.

**Risks.** Rule sprawl and style drift; warnings ignored; a comment can pass style and still be wrong.

### 4. Add doc-contract validation and executable examples

Add `eslint-plugin-jsdoc` with `check-param-names`, `require-returns-check`, `no-undefined-types`, and `require-description`; `eslint-plugin-tsdoc`; and a TypeDoc run with `validation.invalidLink`, `invalidPath`, `notExported`, and a `notDocumented` ratchet for new files [19][20][21]. Then run `@example` blocks through Vitest as doctests [4].

**Value.** Highest signal per finding: it catches stale names, dead links, missing docs, and false examples, and it is the only proposal that checks a comment's claims rather than its words [4][5][19][21].

**Implementation complexity.** Medium to high: new dev dependencies, a `tsdoc.json`, a TypeDoc configuration, an example runner, and a sandbox for examples.

**Pros.** Catches mechanical drift where it is most costly; scales with the public API; actionable output; deterministic.

**Cons.** Only doc comments, not inline rationale; TSDoc tag rules conflict with plain JSDoc habits; TypeDoc needs entry points; example execution adds runtime and fragility.

**Risks.** Ratcheting `notDocumented` too early creates a backlog; wrong examples pass until executed; the gate pressures authors into filler docs, which the evidence says is worse than no comment [5]. Start with links and parameter checks, then coverage on new files, then examples.

## References

1. [A Decade of Code Comment Quality Assessment: A Systematic Literature Review](https://arxiv.org/abs/2209.08165) (Rani et al., 2022): reviews 47 papers, finds 21 quality attributes with comment-code consistency dominating, and notes the reliance on manual assessment and heuristics.
2. [Taxonomy of inline code comment smells](https://link.springer.com/article/10.1007/s10664-023-10425-5) (Jabrayilzade et al., Empirical Software Engineering 2024): derives 11 inline comment smell types from a multivocal literature review and labeled comments.
3. [Towards Automated Detection of Inline Code Comment Smells](https://dl.acm.org/doi/10.1145/3756681.3756988) (EASE 2025): follow-up work on automated detection using the labeled comment-smell dataset.
4. [doctest: Doctests for JavaScript](https://github.com/davidchambers/doctest) (Chambers): finds usage examples in comments, evaluates them, and verifies the documented output.
5. [Comments in AI-written codebases](comments-in-ai-written-codebases.md) (this project's sibling report): the evidence on comment value and drift, including document testing and the Proposal 2 gate this question extends.
6. [Deep Learning to Detect Redundant Method Comments](https://arxiv.org/abs/1806.04616) (Louis, Dash, Barr, Sutton, 2018): defines comment entailment and scores redundancy with a trained model.
7. [ESLint rules reference](https://eslint.org/docs/latest/rules/) (ESLint): lists `no-warning-comments`, `no-inline-comments`, and `capitalized-comments`, and marks the formatting comment rules deprecated in favor of `@stylistic`.
8. [eslint-plugin-comment-length](https://www.npmjs.com/package/eslint-plugin-comment-length): limits comment line length and autofixes the formatting.
9. [eslint-plugin-no-comment-slop](https://github.com/jantimon/eslint-plugin-no-comment-slop): bundles AI-comment rules for block length, banners, trailing comments, punctuation, jargon, foreign syntax, and JSDoc on exports.
10. [eslint-comments/require-description](https://eslint-community.github.io/eslint-plugin-eslint-comments/rules/require-description.html) (eslint-plugin-eslint-comments): requires a `-- reason` after ESLint directive comments.
11. [Report unused eslint-disable comments](https://eslint.org/docs/latest/use/configure/rules#report-unused-eslint-disable-comments) (ESLint): the `linterOptions.reportUnusedDisableDirectives` setting.
12. [ban-ts-comment](https://typescript-eslint.io/rules/ban-ts-comment) (typescript-eslint): bans or requires descriptions after `@ts-*` directives; enabled by the recommended config.
13. [Code](https://vale.sh/docs/formats/code) (Vale): the source-code comment formats, including TypeScript `.ts` and `.tsx`, and how grammars find comments.
14. [Scopes](https://vale.sh/docs/scopes) (Vale): `comment`, `comment.line`, and `comment.block` selectors.
15. [alex](https://github.com/get-alex/alex) (get-alex): catches insensitive or inconsiderate language.
16. [write-good](https://github.com/btford/write-good) (Ford): flags passive voice, weasel words, clichés, and wordy prose.
17. [In-document settings](https://cspell.org/docs/Configuration/document-settings) (CSpell): comment-specific include patterns and inline disable directives for spell checking.
18. [textlint](https://textlint.github.io/) (textlint): a pluggable natural-language linter for Markdown and plain text.
19. [eslint-plugin-jsdoc](https://github.com/gajus/eslint-plugin-jsdoc) (Gajus): the JSDoc rule catalogue used here for parameter, return, type, tag, and description checks.
20. [eslint-plugin-tsdoc](https://tsdoc.org/pages/packages/eslint-plugin-tsdoc) (TSDoc): validates TypeScript doc comments against the TSDoc specification.
21. [Validation options](https://typedoc.org/documents/Options.Validation.html) (TypeDoc): `invalidLink`, `invalidPath`, `notExported`, `notDocumented`, and the related coverage options.
22. [An Exploratory Study on Self-Admitted Technical Debt](http://users.encs.concordia.ca/~eshihab/pubs/Potdar_ICSME2014.pdf) (Potdar and Shihab, ICSME 2014): identifies 62 comment patterns that indicate self-admitted technical debt.
23. [SonarJS rule list](https://github.com/SonarSource/SonarJS/blob/master/packages/analysis/src/jsts/rules/README.md) (SonarSource): documents `todo-tag`, `fixme-tag`, `no-commented-code`, and the rest of the SonarJS rules.
24. [expiring-todo-comments](https://github.com/sindresorhus/eslint-plugin-unicorn/blob/main/docs/rules/expiring-todo-comments.md) (eslint-plugin-unicorn): attaches expiry conditions to TODO comments and reports when they are met, with date checks off by default.
25. [Who finishes a TODO?](https://www.ultracite.ai/research/todo-comments) (Ultracite Research, 2026): measures what `no-warning-comments`, `sonarjs/todo-tag`, and related rules actually report across 77 cases.
26. [tickgit](https://github.com/augmentable-dev/tickgit) (augmentable): scans TODO comments into a tracked backlog with git history.
27. [Sections of code should not be commented out](https://sonarsource.github.io/rspec/#/rspec/S125/javascript) (SonarSource, S125): the rule that re-parses comment bodies to detect commented-out code.
28. [eslint-plugin-sonarjs: S125 never reports under parserOptions.projectService](https://community.sonarsource.com/t/eslint-plugin-sonarjs-s125-no-commented-code-never-reports-under-parseroptions-projectservice/186866) (Sonar Community, 2026): a confirmed false negative when `projectService` is enabled.
29. [lychee](https://github.com/lycheeverse/lychee) (lycheeverse): a link checker that falls back to plaintext extraction for unsupported file formats.
30. [CCISolver: End-to-End Detection and Repair of Method-Level Code-Comment Inconsistency](https://arxiv.org/abs/2506.20558): model-based inconsistency detection and imperfect repair.
31. [Metric definitions](https://docs.sonarsource.com/sonarqube-cloud/managing-your-projects/metric-definitions) (SonarQube Cloud): defines comment lines and comment density.
32. [eslint.config.mjs:16-17,62,78,96-101](../../eslint.config.mjs): the project lint configuration; no comment rules are set, `max-lines` skips comments, `projectService` is enabled, and only three sonarjs rules are configured.
33. [agent-lint.config.json:2-31](../../agent-lint.config.json): the repository's agent-lint file list and rule severities.
34. [agent-lint/README.md:3,142-410](../../agent-lint/README.md): describes the Markdown-only scope, the fourteen rules, and the rule engine's behavior.
35. [package.json:9-66,135-173](../../package.json): the dependency and script list, which contains no prose or doc-comment tooling.
36. [.github/workflows/ci.yml:61-72](../../.github/workflows/ci.yml): the CI `agent-lint` job that runs `npm run lint:agents`.
37. [ai/guidelines/code-guidelines.md:5-7](../../ai/guidelines/code-guidelines.md): comments are excluded from the 200-line limit, and removing them to meet it is forbidden.
