# Non-deterministic agent review of code comments

## Question

> Proposal 2: Add an automated comment-review gate from comments-in-ai-written-codebases.md. what are the evidenced based strategies for non-deterministic agent review of comments in code? Are there comment best practice lists that could be assembed and used as guidelines for an agent?

## High-level answer

An agent that reviews comments is useful but not trustworthy as a single pass. Comment-smell detection is a hard, fine-grained classification problem for LLMs: the best LLM detector in the comment-smell studies reached a median macro F1 of 0.41 and 72% accuracy on the smell taxonomy [13], and GPT-4 reached 55% accuracy, 0.56 F1, and 0.28 MCC even after each comment was paired with its code [12]. The semantic smells that matter most, misleading, obvious, and non-local comments, are exactly the ones models detect worst, and existing comment-consistency detectors showed no statistically significant relationship with comment accuracy while test execution did [18]. The evidence therefore supports a compound strategy rather than a single prompt: deterministic checks own the mechanical classes; the agent extracts each comment's claims and tries to falsify them against code, symbols, specs, links, and tests; the reviewer is independent of the author and never sees the author's rationale; the pass is repeated and only strictly agreeing findings survive; what can be executed is executed; and the reviewer is calibrated on known defects before its verdict is treated as a gate.

Best-practice lists exist and can be assembled. Google's style guides [28], PEP 257 [29], TSDoc [30], Stack Overflow's nine rules [27], the eleven-type inline comment smell taxonomy [11], the prompt-residue taxonomy for agent comments [36], comment-entailment work on redundancy [37], and this project's own comments report [1] overlap on a core: keep comments that carry information the code cannot express (decisions, invariants, external constraints, provenance, warnings), delete restatement, keep doc comments contract-accurate, and update comments with the code. The missing part is not the list but the assembly: each item needs an observable, a detection method, the evidence that counts, and an owner that enforces it.

What the evidence does not establish: no study evaluates an end-to-end agent comment-review gate, most comment datasets are Java and Python, and the numeric thresholds in practitioner rubrics are defaults rather than measurements for this codebase. That argues for an advisory reviewer that writes findings to a backlog, not for an automatic gate that deletes comments.

## Research

### 1. The review target: comments are claims, not prose

Rani et al. reviewed 47 papers spanning a decade and found 21 comment-quality attributes, with consistency between comment and code the dominant one, and observed that assessment still relies heavily on manual judgment and heuristics [38]. The eleven-type inline smell taxonomy [11] makes the split concrete: commented-out code, task markers, attribution, and beautification are text-level and mechanically detectable, while misleading, obvious, non-local, and vague comments require understanding the code-comment pair. A review agent is therefore strongest as a reader checking a specific claim, not as a judge assigning a quality label.

Every comment is a bundle of claims: that a parameter means a particular thing, that a function returns a particular shape, that an invariant holds, that a workaround exists for a named external bug, that a link still resolves, that a caller must do something first. Each claim can be checked against an artifact, the signature, the call sites, the spec, a test, or the linked page, or it cannot. This reframing matters because the LLM comment studies show a sharp difference between abstract classification and concrete comparison. GPT-4's accuracy rose from 34% to 55% when the prompt included the code segment each comment annotates, and its F1 for "obvious" comments rose from 11% to 39% [12]. The model could not reliably assign a smell label, but it improved when comparing a comment with code.

The practical consequence is that a reviewer prompt should ask for a claim, a check, and a counterexample, not for a score. "Rate this comment's quality" asks the model to invent a standard on every call; "quote the claim, name the artifact that would falsify it, and show the evidence" gives it a task with a checkable unit of output.

### 2. How accurate are LLM comment reviewers?

**Smell classification is weak to moderate.** Oztas et al. had GPT-4 classify 2,211 comment-code pairs across ten categories (nine smells plus "not a smell"). With augmented context, GPT-4 reached 55% accuracy, 0.56 F1, and 0.28 MCC; a Random Forest on engineered features reached 69% accuracy and 0.44 MCC, though over six categories after minority classes were dropped [12]. The per-category results are more instructive than the aggregate: "obvious" improved from 0.11 to 0.39 F1 with context, non-local information stayed at zero, and commented-out code was only recognized for Java because the prompt's example was Java [12].

**Few-shot helps detection, not repair.** Çağlar et al. evaluated four LLMs on detection and repair with zero-shot and few-shot prompts, reporting medians across runs. o3-mini with few-shot prompting was best at detection with macro F1 0.41, MCC 0.50, and 72% accuracy; for repair, zero-shot prompts were better, with the best median SBERT score 0.61, and the authors warn that repair can introduce new smells [13]. Both studies expose run-to-run variation, which is the non-determinism a reviewer design has to absorb.

**Trained consistency models do better on their own task.** Specialized systems detect code-comment inconsistency with 72.3% accuracy (DocChecker [19]), and a fine-tuned CodeLLaMA produced correct comment updates in 65.0% of just-in-time and 55.9% of post-hoc cases by manual evaluation [20]. Later work reports gains over fine-tuned general LLMs for just-in-time inconsistency detection by modeling structured code diffs [21]. These are narrow, fine-tuned tasks rather than general review, but they show that inconsistency is learnable and that a general-purpose agent is not the strongest tool for it.

**Executable checks beat prose checks.** In the most directly relevant experiment, nine existing techniques for filtering inaccurate LLM comments, four consistency detectors, four similarity measures, and one LLM inaccuracy detector, showed no statistically significant difference between accurate and inaccurate comments; generating tests from a comment and running them did correlate with accuracy [18]. That is the same conclusion as the parent report's staleness section [1]: the comment that can be executed can be checked.

**Drift is the norm.** Analyzing more than 3,000 GitHub projects, Tan et al. found that most contained at least one outdated code-element reference at some point in their history [14]. Just-in-time updating research exists because comments fall out of sync with every code change: CUP matched developers' own updates exactly in 16.7% of test samples, seven times the best baseline [15], and CUP² split the problem into an obsolete-comment detector and an updater trained on over four million code-comment change samples [16]; Panthaplackel et al. learned edit actions for the same task [17]. None of these updaters is reliable enough to replace review, but all of them support reviewing comments at diff time, where the change that invalidates a comment is visible.

**What this establishes.** LLMs can recognize some comment problems, especially when given the code and a narrow comparison, but their semantic detection is far from a certificate. Deterministic tools own the text-level smells. The agent should own the claim-level checks it can support with evidence, and executable verification should own whatever can be run.

### 3. What makes an agent's finding actionable

The literature on agent-generated review comments is about comments as review output, not comments in code, but it measures exactly what a comment-review gate needs: whether a finding leads to a change. In 54,713 review comments from Copilot, Cursor, and Codex across 341 Python repositories, 71.4% were resolved, varying by agent from 72.9% (Copilot) to 54.8% (Codex), and the authors study comment characteristics that predict usefulness [22]. Microsoft's study of 1.5 million review comments found 69% useful or somewhat useful, single-comment threads far more often useful than multi-participant ones (88% versus 51%), and an automated classifier separating useful from useless comments with 89.1% precision and 85.1% recall [23]. In OpenDev, usefulness depended on technical contribution but also on comprehensibility and politeness [24]. Comparing ChatGPT-4 Turbo with human reviewers on 240 pull requests, Crupi et al. found the model raised only about a tenth of the issues humans raised (23% with partial matches) while writing 2.4 times as many comments, around a third of them generic [25]. And in agent-authored PRs, documentation gaps are among the dominant themes human reviewers raise [26].

The transferable lesson is to optimize precision and actionability over volume: a finding should name the exact comment, the violated obligation, a concrete counterexample or failing check, and the smallest fix. Silence is better than a generic note, because a comment that cannot be acted on consumes the reader's trust and the token budget without changing the code.

### 4. Non-determinism: variance, bias, and aggregation

**The verdict is a distribution.** SafeLLM4SE argues that generated outputs should be treated as realizations of a stochastic process, reports quality, stability, and estimation uncertainty separately, and recommends confidence intervals, effect sizes, and a minimum reporting standard; even temperature zero does not guarantee determinism [31]. The comment-smell studies above show run-to-run variation, and the repair study reports medians across runs for this reason [12][13].

**The reviewer has biases.** LLM evaluators recognize their own generations and favor them, with the bias scaling with self-recognition [32]. A reviewer that sees the implementation anchors on it, and a reviewer from the same model family as the author likely shares its paraphrase bias [3]. Critics also hallucinate: the CriticGPT authors report critiques preferred over human ones in 63% of cases on code with natural LLM errors, more bugs caught than paid human reviewers, and hallucinated bugs as a named limitation that can make people "fix" what was never broken [33].

**Aggregation matters more than repetition.** Across 17 LLMs from four families, strict agreement was consistently the most effective way to collapse repeated judgments: about +0.12 average F1 for single judges against +0.02 for majority voting, and 3-judge ensembles raised median F1 from 0.57 to 0.80 within families [34].

**Scaffolding can inject determinism.** OpenCodeReview fixes rule-guided dispatch, grounded file review with a curated tool set, and an independent reflection step behind an asymmetric information boundary, reporting up to 2.17x SEM-F1 over mainstream coding agents with 5-15x fewer tokens on a 200-PR benchmark [35].

For a comment reviewer, the design implication is to hold the prompt, model, and checklist fixed, repeat the pass, aggregate conservatively, and report agreement, rather than quoting the best of N findings.

### 5. Strategies the evidence supports

1. **Run deterministic checks first and give the agent only the residual.** Shape and hygiene rules, prose linters, doc-contract checks, marker expiry, and link checks cover the classes that map to syntax [2]. The LLM studies show those are not where its strength lies: it fails at semantic labels [12][13], and its accuracy improves when it compares a comment with code rather than when it assigns a category. The agent should receive the deterministic output and be asked only the semantic questions that remain.

2. **Extract claims and falsify them one at a time.** For each comment in scope, quote the claim, name the artifact that would prove it false (signature, call site, spec statement, test, linked target), and either produce that evidence or abstain. This is the comment-specific form of the adversarial, falsification-first review that the sibling report finds supported for tests [3], and it matches the tasks where comment models did best: concrete comparisons with context [12][18].

3. **Make the reviewer independent and blind to the author's rationale.** Use a fresh subagent [9] that sees the diff, the file, and the specs, but not the author's reasoning, plan justification, or first-pass findings. A separate reflection pass that receives only the claims and the candidate findings, not the first pass's exploration, implements OpenCodeReview's asymmetric boundary [35] and counters self-preference [32].

4. **Repeat and keep only strict agreements.** Run the same checklist three times (or with diverse models) and keep a finding only when at least two runs report it, while recording the agreement rate [34][31]. For an advisory reviewer, trading recall for precision is the right trade, because generic or hallucinated findings are the dominant failure [25][33].

5. **Use an obligation checklist with binary verdicts, evidence, and abstention.** One obligation per question, pass/fail/not applicable, a required evidence anchor, and no aggregate score. Rubric research and practitioner guidance converge on this shape: observable criteria, exceptions, and a way to say unknown [39]. The comment smell taxonomy supplies the obligations [11], and "not a smell" must be an available verdict so the reviewer does not manufacture findings.

6. **Scope to the diff: changed comments and comments next to changed code.** Staleness is introduced by changes, and outdated comments harm exactly the changed regions they describe [1]. CUP-style evidence shows that code-comment co-changes are the learnable signal [15][16][17]. Reviewing the whole file is expensive and mostly re-litigates comments that nobody touched; reviewing the diff targets rot where it is created.

7. **Separate detection from repair, and verify the repair.** Let the reviewer propose a fix, but apply it under deterministic checks and a second review, because LLM repair can introduce new smells and overfit the prompt [13]. Where the repair makes a claim executable, prefer a test or assertion to a rewritten sentence [1][18].

8. **Verify what can be executed.** Doc-contract checks, link checks, `@example` blocks through Vitest, and assertions derived from invariants are deterministic oracles over a probabilistic reviewer [2][18]. A comment whose claims cannot be executed is exactly where human sign-off or a second independent pass should be required.

9. **Calibrate the reviewer before trusting it.** Seed a corpus of real comment defects (restatement, stale `@param`, wrong return doc, wrong invariant, commented-out code, unowned TODO, chat aside, prompt residue), run the reviewer several times, and report per-defect recall, precision, and agreement with confidence intervals [31][39]. Re-run the corpus whenever the prompt or model changes. Until then the gate is advisory.

10. **Write findings to a backlog, not into the code.** The repository already routes review findings through a structured backlog entry with severity, risk, and a concrete proposal [5]; a comment-review dimension should do the same, leaving the decision to delete a load-bearing comment to a person.

### 6. Best-practice lists and how to assemble them

Several mature lists exist, and they differ in what they certify:

| List | Source | What it contributes | Limit |
|---|---|---|---|
| Style-guide comment sections | Google C++ style guide [28] | File, class, function, variable, and implementation comment obligations; comment "don'ts"; punctuation and TODO format | C++-specific examples; prose guidance with no detection |
| Docstring conventions | PEP 257 [29] | What a doc comment states: summary, arguments, returns, side effects, exceptions, restrictions; not a signature restatement | Python-shaped; informational, not enforceable |
| Doc-comment tags | TSDoc [30] | A grammar and tag set for TypeScript: `@param`, `@returns`, `@throws`, `@remarks`, `@example`, `@link`, `@deprecated` | Syntax only; a well-formed tag can be wrong |
| Nine comment rules | Stack Overflow [27] | No duplication, don't excuse unclear code, a clear comment implies clear code, dispel confusion, explain unidiomatic code, link copied code and references, comment bug fixes, mark incomplete work | A practitioner essay; examples are Java |
| Inline smell taxonomy | Jabrayilzade et al. [11] | Eleven named smells, as a negative checklist for review | Labels are subjective; many need code semantics |
| Prompt-residue taxonomy | CodeBust [36] | Agent-specific smells: restated prompts, step narration, chat asides, elision markers | Descriptive; no ground-truth prevalence |
| Comment entailment | CRAIC [37] | A formal test for redundancy: can the comment be inferred from the code? | Detector is a trained model (about 80% human agreement), not a rule |
| Keep/delete split | This project's comments report [1] | Keep decisions, invariants, constraints, provenance, warnings; verify doc blocks; delete restatement | Inferential, not measured on an AI-only codebase |

The lists agree on content and disagree on machinery. Assembly should therefore produce a table in which every item has five fields: the check, the observable it looks at, how it is detected (lint rule, executed check, or agent question), what evidence counts, and who owns enforcement. It should also label each item's support as established, practitioner default, or open question, so a later reader can tell which parts are measured.

A condensed candidate checklist for an agent, built from those lists:

| Check | Observable | Detection | Evidence that counts | Owner |
|---|---|---|---|---|
| Restatement | Comment paraphrases the adjacent statements | Agent question plus entailment heuristic | The comment and the code lines it duplicates | Review |
| Contradiction | Claim disagrees with code | Agent falsification plus doc contracts | A named symbol, signature, or call site that contradicts it | Review |
| Stale doc tag | `@param` names a non-parameter, wrong return type, dead link | jsdoc/tsdoc/TypeDoc checks [2] | The check's own output | Lint |
| Unowned TODO | TODO/FIXME/HACK without owner, ticket, or expiry | no-warning-comments, expiring-todo-comments [2] | The rule's output | Lint |
| Agent residue | Restated prompt, step narration, chat aside, elision marker | agent-lint-style text rules [36] | The matched text | Lint |
| Commented-out code | Comment body reparses as code | Sonar S125-style reparse [2] | The parsed fragment | Lint |
| Non-local information | Comment explains a distant symbol here | Agent question | The distance and the better location | Review |
| Load-bearing prose | Invariant or constraint exists only in a comment | Agent question plus document testing | A failing assertion or test that the comment predicts | Review/test |
| Misleading workaround | Comment explains confusing code instead of fixing it | Agent question | A concrete simpler rewrite or a bug | Review |
| Secret | Credential in comment text | hardcoded-secret [7] | The rule's output | Lint |

Each row is small, but together they show the shape of the guideline: the lint rows are already automatable, and the review rows are where a non-deterministic agent earns its place.

### 7. What this repository already has

- `ai/guidelines/code-guidelines.md` has sections on file size, modularization, and linting, but no comment policy; it only excludes comments from the 200-line limit and forbids deleting them to meet it [4].
- Feature and issue tasks say "No comments unless the plan specifies them" [6], which is a stronger default than the evidence supports for load-bearing comments but a defensible one for agent-written prose.
- `review-pull-request` judges description fidelity, plan fidelity, functionality gaps, technical debt, and security, and the technical-debt dimension already names leftover TODO/FIXME/HACK markers; there is no comment-quality dimension [5].
- `agent-lint` runs on `ai/**/*.md` and `AGENTS.md` with rules for filler phrases, placeholder markers, generic instructions, instruction overrides, hardcoded secrets, duplicate instructions, and overlong instructions [7]. Its text primitives are the closest existing machinery for comment-body rules.
- `eslint.config.mjs` contains no comment-specific rules [8].
- `subagent` runs a role in a fresh workspace and returns a distilled result [9], which is the isolation a read-only reviewer needs.
- The question is the single ready item in `product/backlog/research.md` [10].
- Three sibling reports already cover the surrounding ground: the parent comments report [1], the deterministic checks [2], and the adversarial test review [3].

## Proposals

### Proposal 1: Add a comment-quality dimension to review-pull-request, with a falsification checklist and strict-agreement filtering

**Value.** Catches stale, misleading, redundant, and residue comments at diff time, when rot is cheapest to fix, and gives the existing review a place to record them. The evidence that semantic comment review is the weak link [12][13] is also the reason to make it a structured, repeated, evidence-demanding pass rather than a generic "review the comments" instruction.

**Implementation complexity.** Low to medium. It needs a checklist, a structured output format, three subagent runs (or two plus one reflection pass), and a dedupe step against the existing backlog; the subagent and backlog machinery already exist [5][9].

**Pros.** No new dependencies; composes with the current review flow; strict agreement directly implements the strongest aggregation evidence [34]; obligation-level findings avoid generic advice [11]; read-only, so it cannot damage code.

**Cons.** Three runs cost three times as much; the reviewer still shares blind spots with the author's model [32]; it produces advice, not enforcement; the strongest semantic checks remain unverifiable.

**Risks.** Noisy or generic findings that erode trust [25][33], rubber-stamping, and false positives on load-bearing comments. Mitigate with abstention, evidence anchors, and an advisory-only start.

### Proposal 2: Write a consolidated ai/guidelines/comments.md whose every item names its detection method and evidence label

**Value.** Gives authoring and review one checklist, closes the current gap where code-guidelines says nothing about comments [4] while tasks say "no comments unless the plan specifies" [6], and encodes the keep/delete split the parent report found [1]. It is the list the agent reviewer consumes, versioned like any other guidance.

**Implementation complexity.** Low. A document edit plus cross-links, no tooling.

**Pros.** Cheap; consistent with the repository's guideline-driven architecture; reusable by every task; each item can be labeled established, practitioner default, or open, so the guidance ages honestly; easy to review and revise.

**Cons.** Unenforced; the WHY/WHAT boundary is subjective; a long checklist can become ritual; it does not catch staleness by itself.

**Risks.** Over-deletion of a constraint comment that reads like restatement, guideline fatigue, and cargo-culted rules. Mitigate by requiring an example and a source per item, and by tying review items to the executable checks where they exist.

### Proposal 3: Extend agent-lint to TypeScript comment bodies, then let the agent review only the semantic residue

**Value.** Moves the text-level classes (prompt residue, step narration, chat asides, placeholders, unowned TODOs, hardcoded secrets) into a deterministic, testable rule engine, which shrinks the non-deterministic reviewer's job to the claims it can actually check. The comment studies show the LLM is weakest exactly where rules cannot go [11][12][13], and the deterministic sibling report already makes the tooling case [2].

**Implementation complexity.** Medium. It needs a TypeScript comment extractor, a plain-text masking mode (the current masker assumes Markdown), a handful of rules with tests, and config entries [7].

**Pros.** One tool for Markdown and comments; project-specific rules; no new ecosystem; rules are unit-testable and tunable; it gives the review a stable pre-filter.

**Cons.** Rebuilds parts of ESLint and Vale; extraction edge cases (JSX, template literals, directive comments); false positives on legitimate prose; maintenance burden.

**Risks.** Noisy rules get disabled, and the reviewer then silently loses its pre-filter. Track suppressions and keep the rule set small.

### Proposal 4: Calibrate the reviewer on a seeded comment-defect corpus and document testing before promoting it to a gate

**Value.** Turns "an agent looked at the comments" into a measured claim. Seed real defects into real files, run the reviewer several times, and report per-defect recall, precision, and agreement with confidence intervals [31][39]; for doc comments, add document testing as the oracle [18]. Only promote the reviewer from advisory to gate after it clears a bar.

**Implementation complexity.** Medium. Corpus construction, a repeat runner, and a scoring script; the document-test runner is the main new piece.

**Pros.** Measures the actual thing; exposes variance instead of hiding it; protects against prompt or model regressions; gives a defensible answer about cost/benefit.

**Cons.** Corpus maintenance; seeded defects may not represent organic ones; repeated runs are expensive; document testing needs examples to exist and a sandbox.

**Risks.** Overfitting to the corpus, disputed ground truth, and treating a passed corpus as a certificate. Keep organic findings and real review comments as a held-out set.

## References

[1] [Comments in AI-written codebases](comments-in-ai-written-codebases.md) (this project): the parent report that proposes the comment-review gate and establishes the keep/delete split, staleness risk, and document-testing evidence.

[2] [Deterministic comment quality checks](deterministic-comment-quality-checks.md) (this project): the deterministic counterpart, covering shape rules, prose linters, doc contracts, lifecycle markers, and the tooling this repository already has.

[3] [Adversarial test review by non-deterministic agents](adversarial-test-review-by-non-deterministic-agents.md) (this project): the non-deterministic review evidence this report transfers from tests to comments, including agreement filtering, information barriers, and reviewer calibration.

[4] [`ai/guidelines/code-guidelines.md`](../../ai/guidelines/code-guidelines.md), "File size" and "Modularization" (lines 3-11): comments are excluded from the 200-line limit and removing them to meet it is forbidden, but there is no comment policy.

[5] [`ai/tasks/feature/review-pull-request.md`](../../ai/tasks/feature/review-pull-request.md), "The five dimensions" (line 156): the existing review dimensions, with technical debt covering leftover TODO/FIXME/HACK markers and no comment-quality dimension.

[6] [`ai/tasks/feature/build-a-feature.md`](../../ai/tasks/feature/build-a-feature.md) line 97, [`ai/tasks/work-an-issue.md`](../../ai/tasks/work-an-issue.md) line 77, and [`ai/tasks/feature/work-pull-request-issue.md`](../../ai/tasks/feature/work-pull-request-issue.md) line 91: the "No comments unless the plan specifies them" instruction.

[7] [`agent-lint.config.json`](../../agent-lint.config.json) lines 2-31: the Markdown-only file list and rule severities, including filler-phrase, placeholder-marker, generic-instruction, instruction-override, hardcoded-secret, and duplicate-instruction.

[8] [`eslint.config.mjs`](../../eslint.config.mjs): the project lint configuration; it contains no comment-specific rules.

[9] [`product/specs/subagent.md`](../specs/subagent.md) lines 5 and 87: the `subagent` command and its fresh-workspace isolation, which a read-only reviewer can use.

[10] [`product/backlog/research.md`](../backlog/research.md) line 5: the queued question this report answers.

[11] [Taxonomy of inline code comment smells](https://link.springer.com/article/10.1007/s10664-023-10425-5) (Jabrayilzade, Yurtoğlu, Tüzün, Empirical Software Engineering 2024): eleven inline comment smell types derived from a multivocal literature review and 2,448 labeled comments from Java and Python projects.

[12] [Towards Automated Detection of Inline Code Comment Smells](https://arxiv.org/abs/2504.18956) (Oztas, Torun, Tüzün, EASE 2025): GPT-4 reached 55% accuracy, 0.56 F1, and 0.28 MCC on augmented comment-code pairs, against 69% accuracy and 0.44 MCC for Random Forest, with non-local smells undetected.

[13] [Automated Inline Comment Smell Detection and Repair with Large Language Models](https://semihcaglar.github.io/publications) (Çağlar, Çağlar, Tüzün, ASE 2025): o3-mini with few-shot prompting led detection at 0.41 macro F1, 0.50 MCC, and 0.72 accuracy; zero-shot prompts repaired better, and repair could add new smells.

[14] [Detecting outdated code element references in software repository documentation](https://arxiv.org/abs/2212.01479) (Tan, Wagner, Treude, Empirical Software Engineering 2024): most of over 3,000 analyzed GitHub projects had at least one outdated code-element reference at some point.

[15] [Automating Just-In-Time Comment Updating](https://conf.researchr.org/details/ase-2020/ase-2020-papers/45/Automating-Just-In-Time-Comment-Updating) (Liu et al., ASE 2020): CUP updates comments with code changes and matched developer updates exactly in 16.7% of test samples, seven times the best baseline.

[16] [Just-In-Time Obsolete Comment Detection and Update](https://xin-xia.github.io/publication/tse221.pdf) (Liu et al., IEEE TSE 2023): CUP² separates obsolete-comment detection from updating, trained on over four million code-comment change samples.

[17] [Learning to Update Natural Language Comments Based on Code Changes](https://aclanthology.org/2020.acl-main.168/) (Panthaplackel et al., ACL 2020): learns edit actions that align comments with code changes.

[18] [Identifying Inaccurate Descriptions in LLM-generated Code Comments via Test Execution](https://arxiv.org/html/2406.14836v1) (arXiv 2406.14836): nine consistency, similarity, and LLM inaccuracy detectors showed no statistically significant separation of accurate from inaccurate comments, while executing tests derived from the comment did.

[19] [DocChecker: Bootstrapping Code Large Language Model for Detecting and Resolving Code-Comment Inconsistencies](https://aclanthology.org/2024.eacl-demo.20.pdf) (EACL 2024 demo): a code LLM fine-tuned for inconsistency detection, reporting 72.3% accuracy on the ICCD task.

[20] [Code Comment Inconsistency Detection and Rectification Using a Large Language Model](https://people.cs.umass.edu/~brun/class/2024Fall/CS692P/idllm.pdf) (C4RLLaMA): a fine-tuned CodeLLaMA whose manual evaluation found 65.0% correct just-in-time and 55.9% correct post-hoc comment updates.

[21] [Larger Is Not Always Better: Leveraging Structured Code Diffs for Comment Inconsistency Detection](https://arxiv.org/html/2512.19883) (arXiv 2512.19883): a CodeT5+ approach using ordered diff activities that reports gains over fine-tuned general LLMs on just-in-time inconsistency detection.

[22] ["Go Home Copilot, You're Drunk": Understanding Developer Responses to Agent-Generated Code Review Comments](https://arxiv.org/abs/2607.21997) (Cynthia, Widyasari, Roy, Zhang, Lo, 2026): 54,713 agent review comments across 341 Python repositories, with 71.4% pooled resolution and resolution varying by agent and comment characteristics.

[23] [Characteristics of Useful Code Reviews: An Empirical Study at Microsoft](https://www.microsoft.com/en-us/research/publication/characteristics-of-useful-code-reviews-an-empirical-study-at-microsoft/) (Bosu, Greiler, Bird, MSR 2015): 69% of comments useful or somewhat useful, single-comment threads more often useful than multi-participant ones (88% versus 51%), and a classifier at 89.1% precision and 85.1% recall.

[24] [What Makes a Code Review Useful to OpenDev Developers? An Empirical Investigation](https://arxiv.org/abs/2302.11686) (Turzo, Bosu, 2023): usefulness depends on technical contribution plus linguistic characteristics such as comprehensibility and politeness.

[25] [Studying Quality Improvements Recommended via Manual and Automated Code Review](https://arxiv.org/abs/2602.11925) (Crupi et al., ICPC 2026): ChatGPT-4 Turbo raised about a tenth of the issues human reviewers raised (23% with partial matches) while writing 2.4 times as many comments, around a third of them generic.

[26] [Understanding Dominant Themes in Reviewing Agentic AI-authored Code](https://2026.msrconf.org/details/msr-2026-mining-challenge/6/Understanding-Dominant-Themes-in-Reviewing-Agentic-AI-authored-Code) (MSR 2026 Mining Challenge): 19,450 inline review comments on 3,177 agent-authored PRs, with documentation gaps among the dominant review themes.

[27] [Best practices for writing code comments](https://stackoverflow.blog/2021/12/23/best-practices-for-writing-code-comments) (Ellen Spertus, Stack Overflow blog 2021): nine rules, from not duplicating code to marking incomplete implementations.

[28] [Google C++ Style Guide: Comments](https://google.github.io/styleguide/cppguide.html#Comments) (Google): the comment sections for files, classes, functions, variables, and implementation notes, plus TODO and punctuation guidance.

[29] [PEP 257 - Docstring Conventions](https://peps.python.org/pep-0257/) (Goodger, van Rossum): conventions for one-line and multi-line docstrings, including arguments, returns, side effects, and exceptions.

[30] [TSDoc](https://tsdoc.org/) (Microsoft/Rush Stack): a standardized doc-comment grammar for TypeScript with tags for params, returns, throws, remarks, examples, links, and deprecation.

[31] [SafeLLM4SE: Statistical Evaluation and Reporting for LLM-based Software Engineering Systems](https://arxiv.org/abs/2609.37294) (Ortin): treats LLM outputs as a stochastic process and prescribes confidence intervals, effect sizes, and minimum reporting standards; notes that temperature zero does not guarantee determinism.

[32] [LLM Evaluators Recognize and Favor Their Own Generations](https://arxiv.org/abs/2404.13076) (Panickssery et al.): self-preference bias in LLM evaluators, scaling with self-recognition.

[33] [LLM Critics Help Catch LLM Bugs](https://arxiv.org/abs/2407.00215) (McAleese et al.): trained critics preferred over human critiques in 63% of cases on code with natural LLM errors, with hallucinated findings as a named limitation.

[34] [Mitigating Non-Determinism in LLM-Based Judges through Ensembling](https://arxiv.org/abs/2612.31630) (Garg et al.): strict agreement is the most effective aggregation across 17 LLMs; 3-judge ensembles raise median F1 from 0.57 to 0.80 within families.

[35] [OpenCodeReview: Determinism over Non-Determinism for Cost-Effective Agent-Based Code Review](https://arxiv.org/abs/2608.09290) (Li et al.): rule-guided dispatch, grounded file review, and asymmetric independent reflection, reporting 2.17x SEM-F1 with 5-15x fewer tokens on a 200-PR benchmark.

[36] [Prompt-Residue Comments](https://codebust.pro/en/ai-smells/prompt-residue-comments/) (CodeBust): names agent-specific comment smells such as restated prompts, step narration, chat asides, and elision residue.

[37] [Deep Learning to Detect Redundant Method Comments](https://arxiv.org/abs/1806.04616) (Louis, Dash, Barr, Sutton): defines comment entailment and scores redundancy with a trained model, CRAIC.

[38] [A Decade of Code Comment Quality Assessment: A Systematic Literature Review](https://arxiv.org/abs/2209.08165) (Rani et al., 2022): reviews 47 papers, finds 21 quality attributes with comment-code consistency dominating, and notes the reliance on manual assessment and heuristics.

[39] [Agreement Measurement for Rubric-based LLM Judges: What to Report and Why](https://arxiv.org/html/2606.00093v2) (arXiv 2606.00093): shows protocol choices alone move reported judge accuracy, and proposes a reporting checklist for agreement claims.
