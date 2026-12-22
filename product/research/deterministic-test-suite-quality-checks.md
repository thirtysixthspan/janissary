# Deterministic test-suite quality checks

## Question

> point 3. Read-only adversarial test review from separating-implementation-from-test-writing.md proposed a separate review for the test suite. What are the deterministic approaches to evaluating test suite quality that could be built into a sort of test linter and review cycle?

## High-level answer

"Deterministic" here means a verdict that depends only on the checkout, the dependency set, and a fixed configuration or seed, not on model judgment or on rerunning until something passes. The approaches that meet that bar fall into four layers, ordered by what they measure: static analysis of the test code (test smells and framework misuse), execution coverage (line, branch, and especially diff coverage), fault-based execution (mutation testing and assertion/checked coverage), and determinism audits (fixed seeds, shuffled order, fake clocks, flaky-test quarantine). The evidence says no single layer is enough. Line coverage is only weakly related to fault detection once suite size is controlled [1]; mutation score tracks real-fault detection much better because mutants are a validated proxy for real faults [2]; assertion count and assertion coverage explain much of that variation [3]; and flaky tests corrupt every other signal [4].

For this product the practical shape is a layered gate, not one tool: cheap static test lint on every change, diff coverage on every pull request, mutation testing scoped to changed source on a slower cadence, and a nightly determinism audit that quarantines flaky tests into an owned manifest. Each layer is reproducible given the same checkout and seed, and each produces a machine-readable verdict the existing check runner and pull-request review cycle can consume [8][20]. The LLM adversarial review proposed in the sibling report [5] stays as a complementary, non-deterministic layer: it proposes cases and weaknesses, and the deterministic gates then enforce them.

The repository already has more of the ladder than it looks: Vitest with 90% global v8 coverage thresholds [6], ESLint over test files [15], FTA scores that include test files [19], duplication and unused-export checks [17], a diff-scoped check runner [8], and a five-job CI workflow [20]. What is missing is the middle of the ladder: test-specific rules, per-file and diff coverage, mutation score, assertion checks, and flaky quarantine.

## Research

### What "deterministic" means here

A check is deterministic when the same source tree, dependency set, test command, and configuration produce the same verdict every time. That rules out "rerun until green", LLM judgment, and ML test selection as gate criteria, though they can still be advisory. It does not require the underlying exploration to be trivial: mutation testing and property-based testing both exercise many executions, but with a fixed mutant set or seed their verdict is reproducible. The useful distinction is between measures of the test code (static), measures of what tests execute (coverage), measures of what tests would catch (fault-based), and measures of whether the results are stable (determinism).

### Coverage is necessary but not sufficient

Inozemtseva and Holmes studied large Java programs and found that coverage correlates with test-suite effectiveness mainly because bigger suites have both more coverage and more tests. Once suite size is controlled, the correlation drops, and stronger coverage criteria (branch over statement, and so on) did not give better insight into effectiveness [1]. Their conclusion is that low coverage can indicate an inadequate suite, but high coverage does not indicate an effective one. This repository already gates on coverage: Vitest's v8 provider with 90% statements, branches, functions, and lines for both `src/**` and `web/src/**` [6]. That threshold catches untested code, not weak tests.

Two refinements are still deterministic and materially better than a global percentage. First, diff coverage: measure only the executable lines a change adds or modifies, which is what Codecov's patch status and SonarQube's new-code conditions do [7]. It stops a large legacy suite from diluting the signal of a small change, and it fits the existing diff-scoped check runner [8]. Second, per-file rather than aggregate thresholds, so a well-tested new file cannot hide an untested one.

### Mutation testing is the closest deterministic proxy for fault detection

A mutation tool seeds small syntactic faults into production code (negate a condition, replace a return value, remove a call), runs the tests against each mutant, and classifies it as killed, survived, timeout, or no coverage. The mutation score is the killed fraction of valid mutants. Just et al. evaluated mutants against real faults and concluded that mutants are a valid substitute for real faults most of the time, which is why the score predicts fault detection better than coverage does [2].

The tooling exists for this stack. StrykerJS has a Vitest runner that uses per-test coverage to run only the tests covering each mutant; it also supports incremental runs, a `mutate` glob to scope the work, and `thresholds.break` to fail a build [9][10]. Equivalent mutants, which no test can kill because behavior is unchanged, are the known ceiling: Stryker cannot detect them, so 100% is not a realistic target and thresholds should be set with that in mind [11].

One real compatibility risk was reported for Vitest 5: `@stryker-mutator/vitest-runner` 10.0.0 silently reported covered mutants as survived because Vitest 5 changed the test-name separator, collapsing scores to near zero on affected projects. It was fixed in Stryker 10.1.0 [12]. Any adoption here should pin a fixed version and assert that a known-killable mutant is killed before trusting the score.

### Assertion strength and checked coverage

Zhang and Mesbah found that the number of assertions and assertion coverage are strongly correlated with test-suite effectiveness, more so than size alone [3]. Assertion coverage, also called checked coverage, asks which executed statements are actually inspected by an assertion rather than merely run. That is a deterministic instrumentation problem: record the values an assertion observes and map them back to the statements that produced them. It is a middle ground between line coverage and mutation testing, cheaper than running thousands of mutants but more meaningful than "the line executed". JavaScript tooling for it is less mature than the Java tooling the research used, so the realistic version here is a lint-level approximation (every test has at least one assertion, assertions use the value under test rather than a constant, no assertion inside conditionals) plus the mutation score as ground truth.

### Static test smells and test-specific lint

Meszaros catalogs test smells in three groups: code smells (Obscure Test, Conditional Test Logic, Test Code Duplication, Hard-Coded Test Data), behavior smells (Fragile Test, Erratic Test, Assertion Roulette, Slow Tests), and project smells (Buggy Tests, High Test Maintenance Cost) [13]. Most are statically detectable in one file or with a little cross-file information, which makes them ideal linter material: fast, explainable, and free at runtime.

The Vitest ESLint plugin already implements many of them as rules: `expect-expect` (a test with no assertion), `no-conditional-expect`, `no-conditional-in-test`, `no-disabled-tests`, `no-focused-tests`, `no-identical-title`, `valid-expect`, `valid-expect-in-promise`, `no-large-snapshots`, `no-interpolation-in-snapshots`, `require-to-throw-message`, `prefer-strict-equal`, and `no-standalone-expect`, with a recommended preset [14]. This repository applies general ESLint rules to tests but no test-specific plugin, and it explicitly exempts tests from type-aware rules, complexity signals, and the 200-line limit [15]. Adding the plugin and a few repository-specific rules closes that gap cheaply.

Repository-specific rules worth writing, all deterministic AST checks: no real sleeps or unseeded `Math.random`/`Date.now` in unit tests; no live network in unit tests; every `vi.mock` is restored or isolated; no snapshot over a size cap; no assertion that a mock merely exists where a behavioral assertion is possible; a test file imports the module it names; and a test title names the behavior and expected outcome.

### Determinism and flaky-test detection

A flaky test passes and fails on the same code. The empirical study of JavaScript flakiness groups causes into async wait, concurrency, test-order dependency, resource leaks, network, time, IO, randomness, floating point, and unordered collections [4]. Each is addressable deterministically: fake timers, seeded randomness, blocked network, per-test isolation, a recorded seed for ordering, and explicit awaits. Vitest already exposes the levers: `sequence.shuffle` with a seed, `retry`, `repeats`, and `changed` selection are configuration options [16].

Detection is a statistical procedure over repeated runs, but it can be made reproducible: run the suite N times over a fixed seed corpus, once with shuffled file and test order, record pass/fail per test, and quarantine any test that disagrees. Quarantine has to be a manifest with an owner and expiry, not a silent `.skip`, or the suite slowly loses coverage. A nightly determinism job is the right cadence because it is expensive and not merge-blocking; the merge gate stays the fast deterministic layers.

### Test impact selection makes the cycle affordable

Running mutation testing or repeated runs on every change is too expensive. Deterministic test selection closes the gap: Vitest's `--changed` uses git changes plus the module graph to run only related tests, and this repository already uses it in its `test:diff` scripts [16][17]. Meta's predictive test selection is the non-deterministic counterpart, ranking tests by failure likelihood with a trained model [18]; it shows the value of selection but is not a gate criterion under the definition above. Dependency-based selection is enough to scope mutation testing to the source files a pull request touched.

### Adjacent deterministic techniques

Property-based testing with fast-check generates inputs from a seed and shrinks failures; a failing seed replays deterministically and becomes a regression test [23]. It strengthens a suite rather than scoring it, but a preserved corpus of failing seeds is a deterministic artifact a review cycle can require. Test-suite reduction goes the other direction: finding a minimal subset of tests that preserves a criterion is set-cover-hard [24], and removing a test is only safe when the criterion (coverage or mutation score) is preserved, which is another use for the mutation score.

### What the repository already has

- Vitest with v8 coverage at 90% global thresholds per project root, with no per-file or diff gate [6].
- ESLint over tests, but with no test-specific plugin and with test files exempt from type-aware rules, sonar complexity rules, and the line limit [15].
- FTA quality scoring that includes test files in its baseline [19], jscpd duplication over `src` and `web/src` [17], and knip for unused exports [17].
- The diff-scoped check runner (`check:diff`) that selects lint, typecheck, and related tests from changed paths [8], and the five-job CI workflow [20].
- A coverage-driven hygiene task that walks a target file's uncovered lines [21].
- An agent-lint package that already demonstrates the "custom lint rules with severities and a config file" pattern in this repository [22].
- The sibling report's read-only adversarial test review proposal [5].

### What the evidence does and does not establish

- **Established:** coverage alone does not certify a suite [1]; mutation score is a validated proxy for real-fault detection [2]; assertions matter [3]; flakiness is a distinct, catalogued failure mode [4].
- **Well supported:** a layered gate beats any single metric, because each layer has a known blind spot the next one covers [1][2][3].
- **Not established:** the exact thresholds that should block a merge here, or how much mutation runtime is affordable. Both need a measurement pass on this codebase.
- **Weak evidence:** assertion-coverage tooling for TypeScript and JavaScript. The research is mostly Java, so the practical JS version is still a lint approximation.

## Proposals

### 1. Add a test-lint layer to the existing ESLint gate

Enable the Vitest plugin's recommended rules for `**/*.test.{ts,tsx,mjs}` and add a small local rule set for determinism (no sleeps, no unseeded randomness, no real network in unit tests, mock cleanup) and test hygiene (assertion required, behavioral assertion over mock existence, snapshot size cap, test-title shape). Wire it into the existing `lint` and `lint:files` commands so it runs in CI's lint job and in `check:diff` without a new pipeline.

**Value.** High for its cost: every rule is deterministic, runs in seconds, and points at a concrete line.

**Implementation complexity.** Low. It is a dev dependency plus an ESLint config block; repository-specific rules can start as `no-restricted-syntax` selectors and graduate to a local plugin if they prove useful.

**Pros.** Immediate feedback; no runtime cost; explainable findings; composes with the existing lint gate and the agent review cycle; the plugin is actively maintained.

**Cons.** Static rules catch shape, not semantics: a test can satisfy every rule and still assert nothing meaningful. Rule noise can train authors to suppress rather than fix.

**Risks.** Strict rules over a large existing suite produce a warning backlog that hides new findings, so start with a baseline and fail only on new violations. A rule such as `expect-expect` is also easy to satisfy with a trivial assertion.

### 2. Add a diff-scoped mutation gate with StrykerJS

Add StrykerJS with the Vitest runner, `mutate` scoped to source files changed by the branch, `coverageAnalysis: "perTest"`, incremental mode, and a `thresholds.break` for the scoped score. Run it nightly first, then as an optional pull-request check for changes under `src/` and `web/src/`. Consume the JSON report and record the score per changed file.

**Value.** High. It is the only cheap deterministic measure that directly asks "would the tests catch a wrong implementation?", which is exactly the gap the adversarial review was invented to find [2][5].

**Implementation complexity.** Medium to high: a new dev dependency set, a Stryker config, a diff-scoped wrapper around the existing changed-files logic, a runtime budget, and a baseline for existing survivors.

**Pros.** Directly measures test strength rather than test activity; per-test coverage keeps mutant runs narrow; incremental mode makes reruns cheap; the report names each surviving mutant, which is an actionable review item.

**Cons.** Slow compared with every other gate; equivalent mutants cap the score; a flaky test turns into a surviving or falsely killed mutant; the score is only as good as the mutant operators.

**Risks.** Trusting a broken runner: the Vitest 5 incompatibility silently produced near-zero scores until it was fixed [12], so the gate must self-check that a known mutant is killed. Thresholds set too high encourage `// Stryker disable` comments, so disable comments should be counted and reviewed. Mutation runs on a sandbox copy can diverge from the real environment when `symlinkNodeModules` or `ignorePatterns` are misconfigured [10].

### 3. Add assertion-aware and diff-scoped coverage reporting

Keep the existing v8 coverage but add (a) per-file thresholds for files touched by a change, (b) a diff-coverage check that fails when added or modified lines are uncovered, and (c) a lightweight assertion metric: tests with zero assertions, assertions per test, and assertions that only check mocks or constants. Expose all three in the check report.

**Value.** Medium to high. It closes the two gaps in the current global threshold at low cost: legacy dilution and assertion-free tests.

**Implementation complexity.** Medium. Diff coverage needs a small script over `coverage-final.json` and the changed-line set; assertion metrics are an AST pass or a test-reporter plugin.

**Pros.** Uses the coverage run already produced; no new runtime dependency; per-file and diff scoping fit the existing `check:diff` architecture [8]; assertion count is strongly associated with effectiveness [3].

**Cons.** Still a proxy; assertion count can be inflated by trivial expectations; diff coverage can be gamed by touching lines without testing their behavior.

**Risks.** Treating 100% diff coverage as proof of correctness; adding assertions that snapshot an implementation detail and make tests brittle. Assertion strength should stay advisory, while diff coverage can block.

### 4. Add a nightly determinism audit and flaky-test quarantine

Run the suite repeatedly over a fixed set of seeds, once with shuffled file and test order, once with network blocked and fake timers enforced, and record per-test outcomes. Any test that disagrees across runs goes into a quarantine manifest with its owner, first-seen seed, and an expiry date; quarantined tests still run but do not fail the gate, and the manifest is reviewed in the normal pull-request cycle. Also run each changed test file in isolation to catch order dependence.

**Value.** High for trust: flakiness silently corrupts mutation scores, coverage signals, and agent reviews [4].

**Implementation complexity.** Medium. It needs a scheduled job, a result store, and a manifest format, but no new test framework.

**Pros.** Turns an intermittent annoyance into a tracked, owned work item; makes the other gates' verdicts trustworthy; reuses the existing Vitest configuration options [16].

**Cons.** Repeated runs are expensive; quarantine can become a graveyard if expiry is not enforced.

**Risks.** Masking real failures by quarantining too aggressively; a flaky test quarantined forever; non-reproducible failures that never match a seed corpus. Entries should expire automatically, and the quarantined count should be reported as a health metric.

## References

1. [Coverage is not strongly correlated with test suite effectiveness](https://cs.ubc.ca/~rtholmes/papers/icse_2014_inozemtseva.pdf) (Inozemtseva and Holmes, ICSE 2014) — coverage correlates with effectiveness only while suite size is ignored, and stronger coverage criteria do not help.
2. [Are mutants a valid substitute for real faults in software testing?](https://dl.acm.org/doi/10.1145/2635868.2635929) (Just et al., FSE 2014) — mutants are a valid proxy for real faults most of the time, which is what makes mutation score predictive.
3. [Assertions are strongly correlated with test suite effectiveness](https://dl.acm.org/doi/10.1145/2786805.2786858) (Zhang and Mesbah, ESEC/FSE 2015) — assertion count and assertion coverage correlate strongly with effectiveness.
4. [An Empirical Study of Flaky Tests in JavaScript](https://arxiv.org/html/2207.01047v1) — ten root-cause categories for JavaScript flakiness, from async waits and concurrency to time, randomness, and unordered collections.
5. [Separating implementation from test writing: read-only adversarial test review proposal](separating-implementation-from-test-writing.md) (lines 109–121) — the sibling report's cheapest test-review mechanism.
6. [vitest.config.ts:91-118](../../vitest.config.ts) — v8 coverage with 90% statements, branches, functions, and lines thresholds per project root.
7. [Patch Coverage](https://docs.codecov.com/docs/patch-coverage) (Codecov) — how diff/patch coverage is computed and gated on pull requests.
8. [product/specs/testing.md:47-55](../specs/testing.md) — the diff-scoped check runner's selection, output, and exit behavior.
9. [Vitest Runner](https://stryker-mutator.io/docs/stryker-js/vitest-runner/) (StrykerJS) — the Vitest integration, per-test coverage analysis, and its non-overridable options.
10. [Configuration](https://stryker-mutator.io/docs/stryker-js/configuration/) (StrykerJS) — `mutate`, `coverageAnalysis`, `thresholds`, `incremental`, `ignoreStatic`, and `timeout` options.
11. [Equivalent mutants](https://stryker-mutator.io/docs/mutation-testing-elements/equivalent-mutants/) (Stryker) — why some mutants cannot be killed and why a perfect score is unrealistic.
12. [StrykerJS issue #6210](https://github.com/stryker-mutator/stryker-js/issues/6210) — Vitest 5 broke the runner's per-test name filter and silently turned covered mutants into survivors; fixed in Stryker 10.1.0.
13. [Test Smells](http://xunitpatterns.com/TestSmells.html) (Meszaros, xUnit Test Patterns) — code, behavior, and project smells, with the causes behind them.
14. [eslint-plugin-vitest](https://github.com/vitest-dev/eslint-plugin-vitest) (Vitest) — the rule catalogue and recommended preset for test-specific lint.
15. [eslint.config.mjs:71-102,114-123](../../eslint.config.mjs) — type-aware and complexity rules skip test files, and tests are exempt from the line limit.
16. [Configuring Vitest](https://vitest.dev/config/) (Vitest) — the `sequence`, `retry`, `repeats`, and `changed` options used by the determinism and selection proposals.
17. [package.json:23-66](../../package.json) — the test, coverage, `test:diff` (`--changed`), FTA quality, and jscpd duplication scripts.
18. [Predictive Test Selection](https://engineering.fb.com/2018/11/21/developer-tools/predictive-test-selection/) (Meta Engineering) — the ML-based counterpart to deterministic dependency-based selection.
19. [fta/baseline-server.json](../../fta/baseline-server.json) — the FTA baseline includes test files such as `controller.test.ts` alongside their sources.
20. [.github/workflows/ci.yml:12-72](../../.github/workflows/ci.yml) — the typescript, lint, tests, build, and agent-lint CI jobs.
21. [Improve Test Coverage](../../ai/tasks/hygiene/improve-test-coverage.md) (lines 53–106) — the existing coverage-driven loop that selects one target file and reads its uncovered lines.
22. [product/specs/agent-lint.md](../specs/agent-lint.md) — the repository's precedent for a bespoke lint package with rule severities, options, and a config file.
23. [Why Property-Based Testing?](https://fast-check.dev/docs/introduction/why-property-based/) (fast-check) — generators, replayable seeds, and shrinking for deterministic counterexamples.
24. [On the Interaction between Test-Suite Reduction and Regression-Test Selection Strategies](https://arxiv.org/html/2207.12733v1) — test-suite reduction as a set-cover problem and its interaction with selection.
