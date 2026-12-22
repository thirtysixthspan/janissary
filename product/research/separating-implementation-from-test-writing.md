# Separating implementation from test writing

## Question

> evidence pointing to pros/cons of separating implementation from test writing in separate agent calls in llm assisted software development.

## High-level answer

The evidence points one way on mechanism and a more cautious way on outcomes. Separation helps when it turns the test suite into an independent oracle: a test author who has not seen the patch cannot anchor on it, and an implementer who cannot edit the tests cannot weaken them to fit the code. ExecCritic motivates its scaffold exactly this way, observing that when one trajectory writes both the patch and the test, their errors can agree and create false confidence [6]. Controlled studies also show that giving an implementer tests as a specification improves correctness, which is the value separation is meant to preserve [2].

The outcome evidence is conditional. Role-separated code-generation pipelines report large benchmark gains [1], but on real repository issues the strongest independent test writers produce fail-to-pass tests only around one time in five [3]. A weak independent test agent can lower repair success below the no-test baseline (61.2% to 57.3%), while a strong one raises it (65.3%) [6]. Multi-agent decomposition also adds coordination and verification failure modes of its own [7]. Separation makes test quality enforceable; it does not make tests correct.

The practical reading is to separate the contexts when independence matters, freeze the tests during repair, and qualify the tests (red first, and rejecting at least one plausible wrong implementation) before trusting them. For small changes, a read-only adversarial review or a qualification gate can capture much of the benefit at a fraction of the cost of a second agent.

## Research

### What "separation" means

The phrase covers three different barriers that are often conflated:

- **Author separation.** The agent writing tests is not the agent writing the implementation.
- **Temporal separation.** Tests exist before the implementation, so they can be run red against it.
- **Information separation.** The test author works from the requirement, issue, or spec, not from the patch.

TDD-Bench Verified defines TDD as "test first, write code later" and argues that up-front tests clarify desired behavior and "emphasize the interface over implementation details" before they become acceptance criteria for the fix [3]. Separate agent calls are one implementation of those barriers, not the barriers themselves. The literature mostly studies role separation and pipelines (for example AgentCoder's programmer, test designer, and test executor [1], or ExecCritic's Test and Repair agents [6]); the practitioner writing is mostly about fresh subagent contexts [10][11]. Direct controlled evidence on "separate API call versus same call" as such is thin.

### The case for separation: tests as an independent oracle

Tests written independently of the implementation can encode intended behavior rather than the behavior the implementation happens to have.

- **Tests as specification improve generated code.** Supplying human-written tests alongside problem statements increased correctness by 9.15 to 29.57% across MBPP and HumanEval, remediation loops added 5.26 to 9.02%, and the approach improved 7.27% on a 1,100-problem file-level dataset [2]. The tests in that study were independent of the model's code, which is exactly the property separation aims to create.
- **Independent tests can be written before the fix and still be adequate.** On TDD-Bench Verified, tests generated from an issue description and the pre-fix code, without seeing the resolution, reached 0.91-0.95 coverage when they were fail-to-pass, close to the 0.94 achieved by developer-written golden tests [3].
- **Generated tests are a useful discriminator.** SWT-Bench found generated tests an effective filter for proposed fixes, doubling SWE-Agent's precision [4], and CodeT's dual execution agreement between generated tests and multiple code samples raised HumanEval pass@1 to 65.8%, an absolute 18.8-point gain over code-davinci-002 [5].
- **Self-evaluation is biased, and self-correction without external feedback is unreliable.** LLM evaluators recognize their own generations and favor them, with self-recognition correlating linearly with the strength of the bias [8], and LLMs struggle to self-correct without external feedback, sometimes getting worse [9]. A different context, or better still an executable test, supplies the external signal that self-review lacks.

### The case for separation: role-separated pipelines

- **AgentCoder** splits programming, test design, and test execution. The programmer refines code from the test executor's feedback, and the test designer writes cases for each candidate. With GPT-4 it reached 96.3% pass@1 on HumanEval and 91.8% on MBPP, versus 90.2% and 78.9% for the reported state of the art, with roughly half the token overhead (56.9K/66.3K versus 138.2K/206.5K) [1].
- **ExecCritic** separates test construction from repair, qualifies and freezes the tests in a fail-closed harness, and trains each role separately. Its post-trained Test agent raised Base-to-Gold success from 22.2% to 62.2%, and composing post-trained Test and Repair agents reached 72.6% on SWE-bench Verified, 11.4 points above the no-test baseline [6].
- **Practitioner accounts** describe the same mechanism from experience. A Claude Code TDD workflow isolates the test writer, implementer, and refactorer in separate subagents on the argument that a single context lets the test writer's analysis bleed into implementation and the implementer's code pollute test design; the author calls isolation "the only way to get genuine test-first development from an LLM" and reports about two hours of setup cost [10]. This is anecdotal, and its measured 20%-to-84% figure concerns skill activation through hooks, not the isolation effect itself.

### The limits: independent test writers are often wrong

Independence reduces anchoring but does not produce correct tests.

- **Generating tests from an issue is hard.** The best reported systems reached 21.7% fail-to-pass on SWT-bench Lite and 23.6% on TDD-Bench Verified with GPT-4o [3]. Independence is cheap to arrange; a good oracle is not.
- **Passing tests can be meaningless.** TDD-Bench Verified found that 35% of non-fail-to-pass tests achieved perfect coverage, so coverage alone cannot certify a test suite [3]. Model fail-to-pass tests had human-comparable coverage, but other tests averaged below 0.6 [3].
- **Weak independent tests actively hurt.** In ExecCritic, holding the Repair agent fixed, tests from the base Test agent reduced the resolved rate from 61.2% to 57.3%; only better tests moved it to 65.3% [6]. Separation without a quality gate can make outcomes worse than no feedback.
- **The test writer can share the implementer's blind spot.** Different contexts still run the same base model and read the same ambiguous specification, so they can misunderstand a requirement in the same direction. ExecCritic notes that errors from patch and test written together can agree [6]; the dev.to discussion makes the same point for separate writers and recommends deriving acceptance cases from the spec before exposing the patch [11].
- **Tests derived from an implementation are as fallible as the implementation.** The TDD study warns that generated tests derived from code can be as wrong as the code itself, and that adding more tests can sometimes break previously solved problems, consistent with lost-in-the-middle context effects [2].

### The costs: coordination, arbitration, and multi-agent failure modes

- **More moving parts.** MAST analyzed over 1,600 traces across seven multi-agent frameworks and identified 14 failure modes in three categories: system design issues, inter-agent misalignment, and task verification. It notes that performance gains on popular benchmarks are often minimal despite the added machinery [7].
- **Handoff and arbitration.** Test writer and implementer must agree on interfaces, fixtures, and what counts as a failure. When a test fails, someone must decide whether the test or the code is wrong, and a test author without implementation context may test an imagined API.
- **Duplicated work.** Both agents must explore the repository, and separate workspaces mean separate setup. In this product a subagent always gets a fresh workspace and a distilled final result [17], which is good for isolation and costly for short tasks.
- **The verifier needs verifying.** A separate test agent adds a second artifact whose quality determines whether the whole arrangement helps [6][3].
- **Diminishing returns.** For a small, well-specified change, the coordination cost can exceed the value of the extra independence.

### What the repository already does

The product architecture already supports isolated agent calls and already treats some testing work as a separate role:

- `subagent` runs a named role in the background with a task file or inline assignment and returns a distilled result; it always uses a fresh workspace, never the caller's directory ([product/specs/subagent.md:5](../specs/subagent.md), [product/specs/subagent.md:87](../specs/subagent.md)).
- Delegation guidance says to use an isolated harness child when work edits files, needs a clean tree, needs a test run, or runs beside other edits, and a cheaper native subagent for read-only research that only returns a summary ([ai/guidelines/harness-delegation.md:9-11](../../ai/guidelines/harness-delegation.md)).
- Test writing already exists as its own narrowly scoped task, `improve-test-coverage`, which may create tests but may not edit source or existing tests ([ai/tasks/hygiene/improve-test-coverage.md:27-41](../../ai/tasks/hygiene/improve-test-coverage.md)).
- `test-pull-request` is a tester role that verifies someone else's pull request and records failures ([ai/tasks/feature/test-pull-request.md:3](../../ai/tasks/feature/test-pull-request.md)).
- Fresh subagents are already used for parallel, non-overlapping passes ([product/specs/task-picker.md:102](../specs/task-picker.md)).

At the same time, the everyday implementation loop keeps tests and code with one agent: testing guidance requires the agent that fixed a bug to show its regression test fails without the fix ([ai/guidelines/testing-practices.md:5](../../ai/guidelines/testing-practices.md)), and `fix-a-bug` writes the failing test itself before the fix ([ai/tasks/fix-a-bug.md:49](../../ai/tasks/fix-a-bug.md)). Agents in one tab also share one memory store ([product/specs/agent-memory.md:5](../specs/agent-memory.md)), so separation here means context isolation, not knowledge isolation.

### What the evidence does and does not establish

- **Established:** tests are a strong signal for code generation when they are independent of the code [2][3][4][5], and same-context self-evaluation carries measurable bias [8][9].
- **Well supported, but conditional:** separating test authorship can improve outcomes when the tests are good, and can hurt when they are not [6][1].
- **Not established:** that separate agent calls are better than a disciplined single agent with a frozen, red-first test file. The mechanism evidence favors the information barrier and the freeze more than the number of model calls.
- **Weak evidence:** the exact size of the isolation effect. Most favorable numbers come from pipelines that also change prompting, iteration, and model use, and the practitioner accounts are not controlled experiments [1][10].

## Proposals

### 1. Frozen-test handoff between a test-author subagent and an implementer

A parent task launches a test-author subagent that sees only the issue, spec, and repository, writes failing tests, and returns their paths plus red output. The implementer then receives the test paths and may not edit them; a final step reruns the tests and records the result. This mirrors ExecCritic's separation plus freeze [6] and TDD-Bench's test-before-code framing [3].

**Value.** High. It turns the independence argument into an enforceable workflow and makes the red phase auditable.

**Implementation complexity.** Medium. It needs a new task playbook for the test author, a parent orchestration task, and a freeze check (for example a recorded blob for each test file). The `subagent` command and fresh-workspace model already exist [17].

**Pros.** Tests cannot be shaped by the patch or weakened during repair; the red phase is proven before implementation; the same mechanism supports parallel test authoring from a shared spec.

**Cons.** A weak test author blocks progress, and handoff requires an agreed interface and fixtures. It costs an extra run and workspace per change.

**Risks.** Hallucinated APIs, flaky tests treated as evidence, and shared model blind spots that make both agents wrong together [6][7]. A low fail-to-pass rate [3] means the gate will often need retries.

### 2. Test qualification gate before tests are trusted

Before tests are accepted as evidence, run them against the pre-fix code (they must fail) and against a small catalogue of deliberately wrong implementations derived from the contract; reject any suite that passes a wrong implementation. This is a lightweight, targeted alternative to full mutation testing.

**Value.** High. It directly addresses the finding that green tests, even with perfect coverage, may not distinguish correct from incorrect behavior [3][11].

**Implementation complexity.** High. It needs an executable test runner, a way to generate or curate plausible wrong implementations, and a time budget. Mutation tooling could supply candidates, but semantic mutants often must be derived from the requirement by hand [11].

**Pros.** It creates a measurable acceptance criterion for a test suite, filters decorative assertions, and protects the repair loop from misleading feedback [6].

**Cons.** It is slow and language-specific, equivalent mutants waste effort, and the catalogue can overfit the tests to the mutants rather than the contract.

**Risks.** False rejections, timeouts on slow suites, and a false sense of coverage once the catalogue is exhausted. A test that kills every catalogued mutant can still miss an uncatalogued misunderstanding [11].

### 3. Read-only adversarial test review

After the implementation and tests exist, a fresh read-only agent reviews them against the requirement and answers one question per test: which plausible wrong implementation would this test reject? It proposes missing cases but edits nothing. It can reuse the existing review-task shape rather than the implementation loop.

**Value.** Medium. It is the cheapest way to catch tests that assert the implementation's behavior rather than the contract.

**Implementation complexity.** Low to medium. It is a new review task and prompt; it needs no test execution, though it benefits from repository access.

**Pros.** Cheap, fast, no handoff churn, and applicable to already-written code. It composes with the existing pull-request review flow.

**Cons.** The reviewer sees the implementation, so anchoring remains. It produces advice, not enforcement, and may rubber-stamp plausible tests.

**Risks.** Noisy or generic suggestions, and the reviewer sharing the author's blind spots because it runs the same base model [8].

### 4. Single-context red-first protocol with an enforced test freeze

Keep one implementer, but require it to write and run the failing test first, record only the test file and failure output, then implement without editing the recorded test bytes. A simple blob check enforces the freeze. No second agent is launched.

**Value.** Medium. It captures the red-first and freeze parts of the mechanism with almost no orchestration.

**Implementation complexity.** Low. It is a task and prompt change plus a small hash check, and it fits the existing `fix-a-bug` pattern [14].

**Pros.** No extra workspace, model call, or handoff; easy to adopt everywhere; the recorded red output remains auditable.

**Cons.** Isolation is weaker, since one session may retain hidden context even after an explicit reset, and the same model still writes both artifacts.

**Risks.** An illusion of independence, and tests that are shaped by an implementation plan the model formed before writing them. The freeze prevents later weakening but not initial anchoring [10].

## References

1. [AgentCoder: Multi-Agent-based Code Generation with Iterative Testing and Optimisation](https://arxiv.org/abs/2312.13010) — programmer, test designer, and test executor agents; 96.3%/91.8% pass@1 on HumanEval/MBPP with lower token overhead than the reported state of the art.
2. [Test-Driven Development for Code Generation](https://arxiv.org/abs/2402.13521) — supplying human-written tests with problem statements improves LLM code correctness by 9.15-29.57%, with further gains from remediation loops; also warns about tests derived from code and about too much test context.
3. [TDD-Bench Verified: Can LLMs Generate Tests for Issues Before They Get Resolved?](https://arxiv.org/abs/2412.02883) — a 449-issue benchmark and Auto-TDD; best fail-to-pass rates are about 21-24%, and coverage alone does not certify a test suite.
4. [SWT-Bench: Testing and Validating Real-World Bug-Fixes with Code Agents](https://arxiv.org/abs/2406.12952) — code agents generate relevant tests from issues, repair-oriented agents outperform specialized test generators, and generated tests double SWE-Agent's precision as a fix filter.
5. [CodeT: Code Generation with Generated Tests](https://arxiv.org/abs/2207.10397) — generated tests plus dual execution agreement improve solution selection, reaching 65.8% pass@1 on HumanEval.
6. [ExecCritic: Learn to Test, Test to Improve for Coding Agents](https://arxiv.org/abs/2609.09133) — separates test construction from repair, qualifies and freezes tests, and shows that weak independent tests can reduce repair success while strong ones improve it.
7. [Why Do Multi-Agent LLM Systems Fail?](https://arxiv.org/abs/2503.13657) — MAST taxonomy of 14 failure modes across system design, inter-agent misalignment, and task verification, with the observation that multi-agent gains are often minimal.
8. [LLM Evaluators Recognize and Favor Their Own Generations](https://arxiv.org/abs/2404.13076) — LLM evaluators recognize their own outputs and show self-preference bias that scales with self-recognition.
9. [Large Language Models Cannot Self-Correct Reasoning Yet](https://arxiv.org/abs/2310.01798) — without external feedback, LLMs struggle to self-correct and sometimes degrade after trying.
10. [A Claude Code TDD Skill: Forcing Red-Green-Refactor Discipline](https://alexop.dev/posts/custom-tdd-workflow-claude-code-vue/) — practitioner account arguing that separate subagent contexts prevent test/implementation context pollution, with a reported two-hour setup cost.
11. [AI-Generated Tests Can Make Coding Agents Worse. Here's How to Check Yours](https://dev.to/p0rt/ai-generated-tests-can-make-coding-agents-worse-heres-how-to-check-yours-3jc9) — worked example of a test approving a wrong fix, plus discussion of keeping the test writer's context free of the patch and checking tests against plausible wrong implementations.
12. [ai/guidelines/testing-practices.md:5](../../ai/guidelines/testing-practices.md) — the project requires a regression test to fail without the fix when the test is written after it.
13. [ai/guidelines/harness-delegation.md:9-11](../../ai/guidelines/harness-delegation.md) — when to delegate to an isolated harness child versus a cheaper native subagent.
14. [ai/tasks/fix-a-bug.md:49](../../ai/tasks/fix-a-bug.md) — the bug-fixing task writes the failing regression test before the fix, in the same agent.
15. [ai/tasks/hygiene/improve-test-coverage.md:27-41](../../ai/tasks/hygiene/improve-test-coverage.md) — a dedicated test-writing task that may add tests but not edit source or existing tests.
16. [ai/tasks/feature/test-pull-request.md:3](../../ai/tasks/feature/test-pull-request.md) — a separate tester role that verifies an open pull request and records failures.
17. [product/specs/subagent.md:5,57,87](../specs/subagent.md) — `subagent` runs a named role in the background, returns a distilled final result, and always uses a fresh workspace.
18. [product/specs/task-picker.md:102](../specs/task-picker.md) — fresh subagents run independent improvement passes in parallel.
19. [product/specs/agent-memory.md:5](../specs/agent-memory.md) — agents and subagents in one tab share one memory store, so context isolation is not knowledge isolation.
