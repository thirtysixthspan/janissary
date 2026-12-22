# Adversarial test review by non-deterministic agents

## Question

> 3. Read-only adversarial test review from separating-implementation-from-test-writing.md, what are the evidenced based strategies for non-deterministic agent review of test suite quality? Are there test suite based practice lists that could be assembed and used as guidelines for an agent?

## High-level answer

The evidence does not support trusting a single agent review of a test suite. LLM judges are stochastic and self-preferring, and a reviewer that sees the implementation anchors on it. What the evidence supports is a compound strategy: treat the review as a stochastic measurement (repeat it, aggregate with strict agreement, report the variance), constrain it with deterministic scaffolding and information barriers, and grade it against executable oracles such as mutation testing rather than its own confidence. A read-only adversarial reviewer is best understood as a cheap generator of candidate findings that a deterministic gate or a second independent pass then filters.

Practice lists for test quality are plentiful and can be assembled into an agent guideline: the xUnit test smells, assertion-strength taxonomies, Arrange-Act-Assert obligation profiles (boundary values, control flow, oracle strength), flakiness indicators, mutation-qualification filters, and a layered coverage/effectiveness/risk/health metric stack. They are strong as checklists and weak as certificates. None alone establishes that a suite would catch a real bug, so a usable guideline couples each item to a detection method (static rule, executed check, or agent question) and to the deterministic gate that owns enforcement when one exists.

## Research

### What "non-deterministic agent review" means here

An agent review varies for two reasons: the model's sampling and the context it happened to assemble. SafeLLM4SE argues that generated outputs should be treated as realizations of a stochastic process, not deterministic artifacts, and distinguishes three things a single number hides: quality, stability, and estimation uncertainty. It notes that reporting one output, an average, best-of-N, or pass@k can mislead, and that even temperature zero does not guarantee determinism [1]. The same variance is measured, not assumed, in the mutation-graded benchmark below, which explicitly declines to claim determinism and reports run-to-run spread instead [9].

The biases are as important as the variance. LLM evaluators recognize their own generations and favor them, with the bias scaling with self-recognition [2]. A reviewer that sees the implementation anchors on it rather than judging the tests against the contract [3]. Critics also hallucinate: the CriticGPT authors report critiques preferred over human ones in 63% of cases on code with naturally occurring LLM errors and more bugs caught than paid human reviewers, but name hallucinated bugs as a limitation that can mislead people into "fixing" what was never broken [4]. OpenCodeReview motivates its design with the same two problems, unstable outcomes from unbounded tool use and context locality that caps what a diff-bounded reviewer can discover, plus hallucinated comments that erode trust [5].

### Strategies the evidence supports

#### 1. Treat the verdict as a distribution and report statistics

This is the strongest methodological evidence, because it is about how to know anything from a stochastic reviewer at all. SafeLLM4SE recommends adaptive sampling with confidence intervals, distribution-aware comparisons, effect sizes, and a minimum reporting standard for model configuration, reproducibility, and resource usage [1]. A practitioner account of evaluating non-deterministic agents reaches the same conclusions from the product side: define cases around outcomes rather than exact answers, generate a case dataset, and compare versions over a meaningful sample instead of one convincing demo [12]. For a test reviewer this means running the same review several times and reporting how often each finding appears, not quoting the best run.

#### 2. Ensemble judges and require agreement

Garg et al. evaluate 17 LLMs from four provider families and compare averaging, majority voting, and strict agreement for collapsing repeated judgments. Strict agreement is consistently the most effective aggregation: for single judges it improved average F1 by about +0.12 while majority voting improved it by only +0.02, and 3-judge ensembles raised median F1 from 0.57 to 0.80 within families and from 0.53 to 0.79 across families [6]. The lesson for a test reviewer is that repetition helps only when it is aggregated conservatively and diversified across models or tiers; a unanimous-only rule trades recall for precision, which is the right trade for advisory review noise.

#### 3. Put deterministic scaffolding around the agent

OpenCodeReview is the clearest engineering evidence that determinism can be injected into an uncertain agent. It fixes three pipeline points: rule-guided dispatch selects files and criteria instead of letting the agent triage freely, grounded file review replaces free exploration with a curated tool set, and an independent reflection step uses an asymmetric information boundary so the reflector sees only the diff and not the agent's exploration. It reports up to 2.17x higher SEM-F1 (25.10% vs 11.57%) than mainstream coding agents while using 5-15x fewer tokens on AACR-Bench, 200 real pull requests with 1,505 expert-verified comments [5]. None of this is test-specific, but every mechanism transfers: a fixed review rubric, a curated set of tools, and a separate falsification pass that cannot see the first pass's reasoning.

#### 4. Use adversarial, falsification-first prompts and information barriers

The proposal that started this question asks one question per test: which plausible wrong implementation would this test reject? It edits nothing and proposes missing cases [3]. That framing is adversarial by construction and has a checkable unit of output, unlike "review this suite". CriticGPT supports the value of a dedicated critic role and also shows its ceiling: critics catch more bugs than humans but hallucinate, while human-machine teams catch similar numbers with fewer hallucinations [4]. Separation matters too: the sibling report finds that patch and test errors can agree when one trajectory writes both, that weak independent tests can reduce repair success from 61.2% to 57.3%, and that strong ones raise it to 65.3% [3]. A reviewer who has not seen the implementation is a weaker anchor than one who has, even when both run the same base model.

#### 5. Grade the reviewer with executable, judge-free oracles

Mutation testing gives an adversarial grader that cannot be talked into a different verdict. The llm-testgen-bench harness first requires a generated suite to pass against the correct implementation or be marked invalid, then scores it on how many single-mutation variants it kills, reporting assertion kills separately from crashes and timeouts [9]. Its headline result is that only 25% of generated suites were even valid, but a valid suite averaged a 0.96 kill rate; off-by-one tasks produced zero valid suites out of nine. For review, the same instrument can grade the reviewer: a finding that a test is weak should predict a surviving mutant, and a test the reviewer approves should kill the mutants its contract implies. Two cautions apply. Mutation and coverage scores are context-dependent: a large replication study finds them meaningful when comparing models in regression-style settings where the code is assumed bug-free, but unreliable when the code under test may itself be buggy and the goal is to expose it [7]. And a suite can satisfy coverage with meaningless tests, since 35% of non-fail-to-pass tests in TDD-Bench achieved perfect coverage [3].

#### 6. Review obligations, not aggregate scores

BlindSpotEval shows why a reviewer needs a construct-level checklist rather than a coverage number. Aligned with Arrange-Act-Assert, it scores Boundary-Value Adequacy, Control-Flow Adequacy, and Oracle Strength, with execution reliability assessed first. Across 14,320 generated Java tests it finds 19.7% failing to execute, 15.6% of failures being wrong-oracle failures that still contribute coverage, null/negative/empty argument coverage of only 34.8%/23.8%/38.8% against above 93% for booleans, catch-block and default-group scores of 0.100 and 0.312, and weak oracles for object returns and exceptions [8]. These are exactly the categories an adversarial reviewer should ask about, and they are missed by aggregate metrics by construction.

### Practice lists that can be assembled into a guideline

Several mature lists already exist. They differ in what they certify, so a guideline should say which layer each belongs to.

| List | Source | What it contributes | Limit |
|---|---|---|---|
| Test smells (about 19 types) | Meszaros and the testsmells.org catalog [14] | Named, mostly statically detectable defects: assertion-free, tautological, assertion roulette, eager test, mystery guest, conditional logic, sleep | Catches shape, not semantics; a smell-free test can still assert nothing meaningful |
| Assertion-strength taxonomy | AST study of 204,673 test files [10] | Classifies assertions as weak, strong, or ambiguous; exposes "assertion drift" (11.58% unclassified in agent tests vs 1.46% human) | Depends on the assertion vocabulary; semantic strength needs the value under test |
| AAA obligation profile | BlindSpotEval [8] | Per-record boundary values, per-construct control flow (catch, default, throw), per-assertion oracle target (scalar, object, exception) | Java-centric; needs adaptation to the framework at hand |
| Flakiness indicators | Agent-test study [10] and the JavaScript flaky-test study cited in the deterministic sibling report [15] | Static candidates (file I/O, unseeded randomness, wall clock, network, async waits, order dependence) before dynamic reruns | Candidates are not confirmed flakes; dynamic reruns are expensive |
| Acceptance filters for generated tests | Meta's TestGen-LLM [11] | Require a candidate to build, pass reliably, increase coverage, and stay non-flaky; 75% built, 57% passed reliably, 25% increased coverage, and 73% of recommendations were accepted | Filters certify improvement over the existing suite, not the suite's absolute quality |
| Metric stack and merge-gate rubric | Hiep Lam, parts 1 and 6 [13][16] | Four layers (reachability, effectiveness, risk targeting, trust/health) and a diff-scoped scorecard with starting thresholds: diff coverage ≥90%, mutation ≥80%, no smells, near-zero flakiness, minutes of runtime | Thresholds are practitioner defaults, not laws; tune per module risk |
| Mutation-graded evaluation protocol | llm-testgen-bench [9] | Valid-first, deterministic mutant generation, dedup by source, assertion kills separated from crash kills, variance reported | Equivalent mutants depress scores; small corpora and local models limit generalization |
| Project-specific rules | Repository guidance [17][18][19] | What this project requires: regression red-first, test-only hygiene tasks, review dimensions, diff-scoped checks | No test-specific lint plugin and no test-quality review dimension yet, per the deterministic sibling report [15] |

Assembly is the hard part, not collection. A guideline an agent can actually follow should give, for each item, the observable it checks, how to detect it (a lint rule, an executed command, or a question the agent must answer with a concrete counterexample), what evidence counts, and who enforces it. The lists above supply the first and third parts; the second is where most of them are vague.

### What the repository already has

- `review-pull-request` reviews a pull request across description fidelity, plan fidelity, functionality gaps, technical debt, and security, with reading as its only instrument and no test-quality dimension [17].
- `test-pull-request` tests an open pull request's behavior and records failures; it judges the product, not the test suite [18].
- `improve-test-coverage` writes tests but may not edit existing tests or source, so it can add coverage but cannot review or repair a suite's oracle quality [19].
- `subagent` runs a role in a fresh workspace and returns a distilled result, which is the isolation a read-only reviewer needs [20]; agents in one tab still share a memory store, so isolation is contextual, not epistemic [15].
- The diff-scoped check runner and the 90% Vitest coverage thresholds are the deterministic half of the gate [21][22].
- Two sibling reports already cover the surrounding ground: separation of test writing [3] and deterministic test-suite checks [15]. This report fills the gap between them, the non-deterministic review layer.

### What the evidence does and does not establish

- **Established:** LLM judges are stochastic and can prefer their own output [1][2][6]; strict agreement beats majority voting across the studied configurations [6]; aggregate coverage and mutation scores do not reveal which behavioral obligations a suite misses [8]; mutation kill rate is a deterministic, judge-free grading signal [9]; test-smell, assertion-strength, AAA-obligation, and flakiness catalogues exist and have been applied at scale [8][10][14].
- **Well supported:** deterministic scaffolding and asymmetric reflection reduce hallucinated comments [5]; adversarial critic roles find bugs but need filtering [4]; a reviewer without implementation context anchors less [3]; practice lists are useful as review prompts and as lint inputs [13][15].
- **Not established:** the optimal ensemble size, aggregation rule, or model mix for test review specifically; how much a read-only test reviewer improves real suites; whether it finds defects mutation testing misses; the cost/benefit in this repository.
- **Weak evidence:** the numeric thresholds in practitioner rubrics [13][16], and generalization from Java or Python AST studies to this TypeScript codebase [8][10].

## Proposals

### 1. Assemble a test-quality guideline for agents from the existing practice lists

Write a guideline (either a new `ai/guidelines/test-quality-review.md` or an extension of [testing-practices.md](../../ai/guidelines/testing-practices.md)) organized by the four layers: reachability (coverage is necessary, not sufficient), effectiveness (assertion strength, smells, mutation), risk targeting (diff and critical paths), and trust (flakiness, determinism, speed). Add an agent-specific section for assertion drift, happy-path bias, missing boundary and exception obligations, and file-I/O or randomness leaks. Each item states its detection method and whether a deterministic check owns it.

**Value.** High. It is reusable by every test-writing and review task, and it makes the existing deterministic gates easier to interpret.

**Implementation complexity.** Low. It is a document edit plus cross-links, with no new tooling.

**Pros.** Cheap; consistent with the repository's guideline-driven architecture; gives the review task below a rubric to cite instead of inventing one; can be reviewed and improved like any other agent guidance.

**Cons.** Lists do not enforce themselves, and a long checklist can become ritual. Some thresholds are practitioner defaults rather than measured for this codebase.

**Risks.** Cargo-culted thresholds and stale guidance. Mitigate by labeling each item as established, practitioner default, or open question, and by linking every item to the source that supports it.

### 2. Add a read-only adversarial test review task with an obligation checklist and agreement filtering

Create a review task, or a test-quality dimension of the existing pull-request review, in which a fresh read-only subagent receives the requirement or spec and the tests, answers one question per test ("which plausible wrong implementation would this reject?"), and lists missing obligations by category (boundary value, control flow, oracle target, flakiness). Run it three times with strict agreement, so only findings reported at least twice survive, and write survivors into the existing backlog format. Edit nothing.

**Value.** Medium to high. It is the cheapest way to catch tests that encode the implementation rather than the contract.

**Implementation complexity.** Low to medium. It needs a task prompt, a structured output format, three subagent runs, and a dedupe step against the backlog; the subagent and backlog machinery already exist [17][20].

**Pros.** No test execution needed; composes with the current review flow; agreement filtering directly implements the strongest evidence [6]; the checklist forces obligation-level findings rather than generic advice [8].

**Cons.** Three runs cost three times as much as one; the reviewer still sees the implementation unless the task deliberately withholds it, so anchoring remains [3]; it produces advice, not enforcement.

**Risks.** Noisy or generic findings, rubber-stamping, and shared blind spots from the same base model [2][4]. The agreement rule helps with noise but not with correlated error. Keep it advisory until proposal 4 shows it is calibrated.

### 3. Qualify tests by mutation score and use surviving mutants as review ground truth

Add a diff-scoped mutation run, nightly first, and require every new AI-written test either to kill at least one newly introduced mutant or to name the spec obligation it verifies. Then use the survivors as labeled defects for evaluating the reviewer: a survivor the reviewer predicted is a true positive, a killed mutant the reviewer flagged is a false positive.

**Value.** High. It is the only cheap deterministic measure that directly asks whether the tests would catch a wrong implementation [9], and it turns the reviewer's quality into something measurable.

**Implementation complexity.** Medium to high. It needs a mutation runner, diff scoping, a runtime budget, a baseline for existing survivors, and a report format.

**Cons.** Slow; equivalent mutants cap the score; flaky tests corrupt it; the Vitest 5/Stryker incompatibility documented in the sibling report shows the runner itself needs a self-check [15].

**Risks.** Trusting a broken runner, gaming with disable comments, and tests overfitted to mutants rather than the contract. Require a known-killable mutant check and count disable comments.

### 4. Evaluate the reviewer statistically before trusting it

Build a small corpus of seeded test-suite defects in real test files: assertion-free, tautological, boundary-missing, catch-block-missing, wrong-oracle, implementation-coupled, and flaky. Run the reviewer several times per case with fixed settings, and report per-defect recall, false-positive rate, and run-to-run agreement with confidence intervals, in the style SafeLLM4SE recommends [1]. Only enable it as a routine advisory once it clears a bar, and rerun the corpus whenever its prompt or model changes.

**Value.** Medium to high. It is regression protection for a non-deterministic component and the difference between "an agent looked" and "the review is known to find these defects".

**Implementation complexity.** Medium. It needs corpus construction, a runner that repeats the review, and a scoring script.

**Pros.** Measures the actual thing; exposes variance instead of hiding it; gives a defensible answer to whether the review is worth its tokens.

**Cons.** Corpus construction and maintenance; seeded defects may not represent organic ones; repeated runs are expensive.

**Risks.** Overfitting to the corpus, disputed ground truth, and treating a passed corpus as a certificate. Keep organic findings and mutation survivors in a held-out set.

## References

1. [SafeLLM4SE: Statistical Evaluation and Reporting for LLM-based Software Engineering Systems](https://arxiv.org/abs/2609.37294) (Ortin) — treats LLM outputs as a stochastic process and prescribes confidence intervals, effect sizes, and minimum reporting standards; notes temperature zero does not guarantee determinism.
2. [LLM Evaluators Recognize and Favor Their Own Generations](https://arxiv.org/abs/2404.13076) (Panickssery et al.) — self-preference bias in LLM evaluators, as summarized in the sibling report [3].
3. [Separating implementation from test writing](separating-implementation-from-test-writing.md) (this project) — evidence on role and information separation, anchoring, weak independent tests, and the original read-only adversarial review proposal.
4. [LLM Critics Help Catch LLM Bugs](https://arxiv.org/abs/2407.00215) (McAleese et al.) — trained critics preferred over human critiques in 63% of cases and catching more bugs, with hallucinated findings as a named limitation.
5. [OpenCodeReview: Determinism over Non-Determinism for Cost-Effective Agent-Based Code Review](https://arxiv.org/abs/2608.09290) (Li et al.) — rule-guided dispatch, grounded file review, and asymmetric independent reflection; 2.17x SEM-F1 with 5-15x fewer tokens on AACR-Bench.
6. [Mitigating Non-Determinism in LLM-Based Judges through Ensembling](https://arxiv.org/abs/2612.31630) (Garg et al.) — strict agreement is the most effective aggregation across 17 LLMs; 3-judge ensembles raise median F1 from 0.57 to 0.80 within families.
7. [Do Coverage and Mutation Scores of LLM-Generated Test Suites Correlate with Their Effectiveness?](https://arxiv.org/abs/2607.22880) (Zhao et al.) — the value of coverage and mutation is context-dependent, reliable in regression-style settings and unreliable when the code under test may be buggy.
8. [Beyond Coverage and Mutation: A Blind-Spot Analysis of LLM-Generated Unit Tests](https://arxiv.org/abs/2610.32548) (Shi et al.) — obligation-level metrics for Arrange-Act-Assert and the systematic blind spots they expose in generated tests.
9. [llm-testgen-bench](https://github.com/Real-Atef/llm-testgen-bench) (Real-Atef) — mutation-graded, judge-free evaluation of generated pytest suites, with valid-first scoring and assertion kills separated from crashes.
10. [Beyond Test Presence: Assessing the Quality and Robustness of Agent-Generated Tests in Open-Source Projects](https://arxiv.org/abs/2607.12068) (Jhanglani et al.) — AST analysis of 204,673 test files for assertion strength, edge-case coverage, and flakiness indicators, naming assertion drift.
11. [Automated Unit Test Improvement using Large Language Models at Meta](https://arxiv.org/abs/2402.09171) (Alshahwan et al.) — TestGen-LLM's improvement-assuring filters and industrial acceptance data.
12. [How to evaluate the quality of non-deterministic agents](https://www.algolia.com/blog/ai/evaluate-quality-non-deterministic-agents) (Cleary) — define cases by outcome, generate a dataset, and compare versions statistically rather than by demo.
13. [Beyond Coverage, Part 1: The Test-Quality Metric Catalog](https://hieplam.github.io/memo/posts/test-quality-part-1-metric-catalog) (Lam) — the four-layer metric stack from reachability to trust, with sources.
14. [Test Smells](https://testsmells.org/pages/testsmells.html) (Meszaros; test-smell catalog) — the catalog of about 19 test smells an agent reviewer can scan for.
15. [Deterministic test-suite quality checks](deterministic-test-suite-quality-checks.md) (this project) — the deterministic counterpart: coverage limits, mutation testing, assertion strength, static smells, flakiness, and a layered gate proposal.
16. [Beyond Coverage, Part 6: The Agentic Merge-Gate Readiness Rubric](https://hieplam.github.io/memo/posts/test-quality-part-6-readiness-rubric) (Lam) — a diff-scoped scorecard with starting thresholds and an autonomy ladder.
17. [ai/tasks/feature/review-pull-request.md:156-164](../../ai/tasks/feature/review-pull-request.md) — the existing five-dimension pull-request review (`### The five dimensions`), which has no test-quality dimension.
18. [ai/tasks/feature/test-pull-request.md:3](../../ai/tasks/feature/test-pull-request.md) — the existing tester role, which drives the app and records failures rather than reviewing the test suite.
19. [ai/tasks/hygiene/improve-test-coverage.md:27-41](../../ai/tasks/hygiene/improve-test-coverage.md) — the existing test-writing task's safe and blocked work, including the ban on editing existing tests.
20. [product/specs/subagent.md:5,87](../specs/subagent.md) — `subagent` runs a named role in the background with a fresh workspace and returns a distilled result.
21. [product/specs/testing.md:47-55](../specs/testing.md) — the diff-scoped check runner's selection, output, and exit behavior.
22. [vitest.config.ts:91-118](../../vitest.config.ts) — v8 coverage with 90% thresholds per project root, the deterministic coverage half of the gate.
