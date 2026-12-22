# Comments in AI-written Codebases

Research date: 22 December 2026.

## Question

> evidence pointing to pros/cons of keeping comments in entirely ai written codebases.

## High-level answer

We found no study that directly evaluates comments in a codebase written entirely by AI. The studies that bear on it converge on a conditional answer: comments help when they carry correct information the code does not already express, and they hurt when they are wrong, stale, or a paraphrase of the code. An all-AI codebase amplifies both effects. The comment is often the only durable record of intent, and the next reader is frequently another model that follows comment content closely.

The case for keeping them is real. Expert raters judged AI-generated Javadoc equivalent to or better than the human original in most cases [6]. Correct comment content lifted weaker models' pass@1 by 17.2 points on average, while wrong-topic comments cut it by 20.8 [5]. Human maintainers fixed bugs substantially faster with comments than without [12]. This repository's own rules already treat comments as content: they are excluded from the 200-line limit, and removing them to meet that limit is forbidden [1].

The case against is equally real. Comments generated after the fact from the code added no detectable benefit in 28 task and model settings and rarely repaid their token cost [18]. Outdated comments measurably lowered correctness in exactly the changed regions they described [23]. AI authors also over-produce restatement and narration comments, which practitioners already rank among the most irritating comment problems [10][11].

The evidence supports neither keep-all nor delete-all. It supports keeping comments that encode a decision, an invariant, an external constraint, provenance, or a warning; verifying doc blocks that can drift; and deleting restatement. Proposals 1-3 apply that split at authoring, review, and verification time.

## Research

The evidence below comes from four bodies of work: evaluations of AI-generated comments, human-subject comprehension studies, model-to-model context experiments, and comment-maintenance research. Almost all of it studies human-written code or post-hoc comments on it, so applying it to a fully AI-written codebase is inference, not direct measurement.

### 1. What AI authors actually write

**Volume is a model habit, not a quality signal.** Across 88 models solving LiveCodeBench problems, the share of comment tokens spanned 0.1% to 71.4%, a 700-fold spread, and neither comment frequency nor broad intent (WHY versus WHAT) reliably predicted pass@1 [5]. Two models of similar skill can therefore produce wildly different comment densities, so "more comments" cannot be read as "more documentation".

**Quality is decent for doc comments and variable elsewhere.** A large evaluation of Javadoc generated for 142 classes and 273 methods (415 comments, rated by two experts) found 58.8% equivalent to the original, 27.7% superior, 21.4% needing minor revisions, 17.1% needing significant revisions, and 2.7% entirely incorrect [6]. A separate evaluation that verified comments by executing tests derived from them found that even the best LLM's comments were demonstrably inaccurate roughly a fifth of the time [7]. On legacy code, LLM documentation was readable and factual for MUMPS but much weaker for mainframe assembly, with a measurable hallucination tendency and low inter-rater agreement on the assembly corpus [8]. The practical reading is that AI doc comments are often usable but cannot be trusted unverified.

**Redundancy is the canonical failure.** CRAIC formalizes "comment entailment": when a comment's meaning can be inferred from the code it annotates, the comment carries little information, and comments that merely restate code are widely discouraged [9]. A survey of practitioners found 69% citing missing comments but also 62% citing generic comments, 47% outdated comments, 31% code-comment inconsistency, and 27% redundant comments as frequent problems [10]. A practitioner taxonomy of "prompt residue" names the agent-specific forms: restated prompts, step-by-step narration of obvious operations, chat asides, and elision or placeholder markers [11]. When one model writes both code and comment from the same context, the default comment is exactly this kind of paraphrase, and it is fluent enough that reviewers seldom flag it [25].

### 2. Comments and human comprehension

**Comments help maintenance tasks, but the effect depends on quality.** In a controlled experiment with 22 undergraduate maintainers, bug-fixing took 34.36 minutes with no comments, 26.36 with the original comments, and 17.14 with the best LLM-generated comments (design-document context); enhancement tasks showed the same ordering (43.32, 35.05, 25.0 minutes) [12]. A larger experiment with 277 participants, mainly professionals, found comments less decisive for small programming tasks than earlier studies suggested: participants rated proper identifiers as more helpful, while still insisting comments matter in some situations [13]. An eye-tracking study with 20 students over 12 Java snippets found the effect varying from a 30% decrease to a 34% increase in performance across snippets, with comments drawing up to 23% of fixations and participants criticizing misleading or redundant ones [14]. A 104-student experiment found comment variants changed perceived readability but not measured comprehension [15].

**Wrong comments are worse than missing ones.** Experienced programmers attended more to comments and were more likely than novices to misreport code output when comments were deliberately misleading [16]. Developers also delete comments they judge redundant, some of which later turn out to have been valuable for comprehension [17].

The consistent conclusion is that comments are navigation and context aids, not comprehension guarantees; their value tracks relevance and accuracy, not presence.

### 3. Comments as context for the next model

This is the closest body of evidence to an all-AI codebase, because the next reader is a model.

**Correct content helps; wrong content hurts.** Prefilling weaker recipient models with comment blocks written by stronger source models raised pass@1 by an average of 17.2 points when the source solution was correct, gave no reliable gain when it described a failed solution, and reduced pass@1 by 20.8 points when the comments described a different problem [5]. Shuffling comment lines preserved 68% of the gain, and style rewrites (paraphrase, compression, hedging) did not change it: the benefit comes from correct solution content, not from comment form. Asking the recipient to write its own comments recovered at most 24% of that gain [5]. Suppressing comments cost up to 14.5% on models that depend on them, while helping others [5].

**Post-hoc comments can fail to pay for themselves.** Tsvetkov and Kipnis generated comments from finished programs and compared code with comments, without comments, and with generic filler, across 28 task and model settings spanning four model families; no setting showed a detectable accuracy gain over either control, and after accounting for the comments' own length, total token use fell in only one of 28 settings and rose in five [18]. On the call-graph task the generated comments averaged a net loss of 107.9 bits, meaning they cost more to encode than they saved. Their score, based on how much a comment reduces a proxy model's surprisal of the code, could distinguish code-specific comments from filler, but it did not predict task gains or which comments to keep [18]. They conclude that comments containing only information inferable from the code rarely repay their token cost, and leave open comments carrying developer knowledge, links, or processed information [18]. The study's own limitation matters: its comments were generated after the code existed, so they could not add information the code lacked [18].

**Comments can also be a productive signal.** Comment-augmented pre-training improved three code-focused LLMs on two benchmarks, using comment density as a measure of programming-language/natural-language alignment [19]. Comment-based prompting improved zero-shot pass@1 (for example WizardCoder-3B from 34.80 to 36.59 with logical-comment prompting) [20], and a contrastive comment-training method raised Pass@10 by 7.52 points on HumanEval for StarCoder-7B and 4.17 on MBPP for WizardCoder-7B [20]. Removing supplementary comments from a fault-aware code editor's input dropped APPS-dev pass@1 after editing from 11.4 to 9.4 [21]. TODO comments can steer in the wrong direction too: 29 of 82 technical debts that Copilot had repaid were reintroduced when the unmodified TODO text was put back in the prompt (35.36%), while preprocessed TODOs repaid 40 additional ones, for 32.11% of 380 comments addressed overall [22].

Taken together: a comment is an instruction and a specification fragment to the next model. Correct and specific content helps, plausible but wrong content is worse than silence, and generic content costs tokens without changing outcomes.

### 4. Staleness and drift: the dominant risk

**Outdated comments mislead wherever they matter.** An empirical study of outdated comments in LLM-based code completion found correctness in changed regions of 0.636 with no comments, 0.619 with outdated comments, and 0.664 with updated comments; outdated comments bias generated code toward historical implementations that look globally plausible but fail exactly where the implementation changed [23]. The effect varied with signature length and task complexity. The authors conclude that comments are strong but unreliable signals, and that richer context is not uniformly beneficial [23].

**Inconsistency is a known maintenance problem, and repair is imperfect.** Code-comment inconsistency harms understanding, development, testing, and maintenance, and dedicated detection and repair tools exist because it is common; a state-of-the-art repair approach reached 65.3% successful fixes in human evaluation [24]. Practitioners already rank outdated (47%) and inconsistent (31%) comments among their frequent problems [10].

**AI-written codebases accelerate the drift.** When an agent writes a function and its comment in the same diff, the comment is a paraphrase of the code at write time; the next refactor silently invalidates it, and because the comment is easier to read than the code, readers trust it; one failure mode is "fixing" correct code to match a stale comment [25]. In open-source data from 2018-2021 versus 2022-2025, documentation-focused commits fell 8.3% while commit messages grew 56.8% longer, with documentation commit scope shrinking 84.9% (not statistically significant) [26]. Explanation may be migrating from code comments into commit messages and pull-request descriptions, which at least travel with the change.

**Verification is the strongest mitigation found so far.** "Document testing", meaning generating tests from a comment, running them, and observing pass or fail, showed a robust statistical relationship with comment accuracy, whereas consistency-detection techniques did not [7]. In other words, a comment whose claims are executable can be checked; one that is only prose can drift unnoticed.

### 5. Token and context economics

Comments are not free in an agent-heavy codebase. Every model that reads the file pays for the comment again, and the study above measured 18-39 extra prompt tokens per run for its comments, with negative net savings in nearly every setting [18]. Long repository-level tasks that need long inputs also lose context space to comments [18]. Against that, suppressing comments can cost accuracy on comment-dependent models [5], and some comments are deliberately mandatory: this repository requires a comment to justify an always-on plugin trigger [2].

### 6. What this repository already assumes

The project's own rules treat comments as legitimate content. `ai/guidelines/code-guidelines.md` excludes blank lines and comments from the 200-line file limit and forbids removing comments, compacting code, or deleting spacing to meet it; extraction is the required remedy [1]. `ai/guidelines/plugins.md` requires an always-on trigger to be explained in a comment [2]. `ai/guidelines/developer-documentation.md` directs architectural detail to `product/specs/` rather than duplicating it [3], which implies comments should carry local rationale, not architecture essays. Finally, `eslint.config.mjs` contains no comment-related rules [4], so comment quality is not mechanically enforced at all today; it depends on review and on the authoring model following the guidelines.

## Proposals

### Proposal 1: Adopt a WHY-first comment policy and delete restatement by default

**Value.** This captures the only comment class the evidence consistently supports (non-inferable context: decisions, invariants, constraints, provenance, warnings) while removing the class it consistently condemns (paraphrase). It is the cheapest way to act on the findings: correct and specific comments help models and humans [5][12], restating comments are entailed by the code [9] and are a top practitioner complaint [10], and post-hoc paraphrase rarely pays its token cost [18].

**Implementation complexity.** Low. Add a short "Comments" section to `ai/guidelines/code-guidelines.md` with keep and delete examples, and one checklist line to review-oriented tasks. No tooling changes.

**Pros.** Cheap and immediate; applies at authoring time to every agent run; consistent with the existing line-limit stance [1]; easy to revise; no false positives from tooling.

**Cons.** Unenforced and model-dependent; the WHY/WHAT boundary is subjective; it does not catch stale comments; it relies on reviewer discipline.

**Risks.** Over-deletion of a constraint comment that reads like restatement; guideline fatigue; no way to measure whether it worked.

### Proposal 2: Add an automated comment-review gate

**Value.** Enforcement at the scale agent output creates. Objective patterns (step narration, change history, chat asides, elision markers, unowned TODOs) can be linted, and semantic issues (stale, redundant, load-bearing) can be reviewed in the diff, where rot is cheapest to catch. Evidence: redundancy and staleness are the dominant failure modes [9][10][23], and agents add fluent doc blocks by default [25].

**Implementation complexity.** Medium. Start with a review step or subagent carrying a checklist and a comment-to-code density signal, then promote the objective patterns to lint rules. It needs an owner and tests for the rules.

**Pros.** Consistent across runs; catches rot before merge; measurable density; can require a reason for each suppression; scales better than human review.

**Cons.** Semantic judgments need an LLM judge that shares the paraphrase bias that produced the comment [25]; false positives; added latency and cost; rules can be gamed.

**Risks.** Deleting a load-bearing comment; reviewer fatigue; maintaining the tooling; false confidence from pattern matching.

### Proposal 3: Make load-bearing comments executable and verify docstrings

**Value.** Attack staleness at its root by moving invariants and preconditions into tests or assertions, and by checking docstring claims (parameters, returns, thrown errors) against the code. Evidence: outdated comments reduce correctness [23]; inconsistency is a maintenance problem with imperfect repair [24]; document testing correlates with accuracy where prose review does not [7]; a test is the comment that does not drift [25].

**Implementation complexity.** Medium. When a comment states a precondition or invariant, add the assertion or test; add a mechanical docstring check; keep only non-testable context (external API quirks, reasons for decisions) as prose.

**Pros.** Durable and loudly failing; improves the test suite at the same time; docstrings serve both human and model readers [6][18].

**Cons.** Not all context is executable (external constraints, reasons); tests add maintenance; prose can still drift semantically.

**Risks.** Over-testing implementation details; brittle tests; a false sense of full documentation coverage; docstring checks catch only mechanical drift.

## References

[1] `ai/guidelines/code-guidelines.md`, "File size" (lines 5-7) ([source](../../ai/guidelines/code-guidelines.md)): excludes comments from the 200-line limit and forbids removing them to meet it, so comments are treated as content rather than padding.

[2] `ai/guidelines/plugins.md`, activation guidance (line 36) ([source](../../ai/guidelines/plugins.md)): requires a comment explaining an always-on plugin trigger, showing comments as the home for non-obvious design rationale.

[3] `ai/guidelines/developer-documentation.md`, contributor docs guidance (line 17) ([source](../../ai/guidelines/developer-documentation.md)): sends architectural detail to `product/specs/` rather than duplicating it, implying comments should carry local rationale.

[4] `eslint.config.mjs` ([source](../../eslint.config.mjs)): the project lint configuration; a search for "comment" finds no comment-related rules, so comment quality is not lint-enforced today.

[5] "Talking to Itself While Coding: What Makes Comments Help Code Generation?" (EMNLP 2026 Findings) https://aclanthology.org/2026.findings-emnlp.916/: separates comment form from content and shows correct content, not comment style, drives code-generation gains.

[6] "On the Quality of AI-Generated Source Code Comments: A Comprehensive Evaluation" (AI-SQE '26; arXiv 2408.14007) https://arxiv.org/abs/2408.14007: expert evaluation finds most LLM-generated Javadoc equivalent or superior to human originals.

[7] "Identifying Inaccurate Descriptions in LLM-generated Code Comments via Test Execution" (arXiv 2406.14836) https://arxiv.org/abs/2406.14836: finds roughly a fifth of the best LLM's comments inaccurate and shows document testing tracks accuracy.

[8] "Leveraging LLMs for Legacy Code Modernization: Evaluation of LLM-Generated Documentation" (LLM4Code 2025) https://dl.acm.org/doi/10.1109/LLM4Code66737.2025.00027: SME evaluation finds LLM comments readable and factual on MUMPS but weak on mainframe assembly.

[9] "Deep Learning to Detect Redundant Method Comments" (arXiv 1806.04616) https://arxiv.org/abs/1806.04616: frames comments as entailed by code and builds CRAIC to score redundancy.

[10] "Practitioners' Expectations on Automated Code Comment Generation" (ICSE 2022) https://xin-xia.github.io/publication/icse224.pdf: surveys practitioners, ranking missing, generic, outdated, inconsistent, and redundant comments as the main problems.

[11] "Prompt-Residue Comments" (CodeBust) https://codebust.pro/en/ai-smells/prompt-residue-comments/: names agent-specific comment smells such as restated prompts, step narration, chat asides, and elision residue.

[12] "Leveraging Design-Aware Context in Large Language Models for Code Comment Generation" (ICSE 2026) https://dl.acm.org/doi/10.1145/3786582.3786825: measures maintenance time with no comments, original comments, and generated comments, finding comment-less code slowest.

[13] "Commenting source code: is it worth it for small programming tasks?" (Empirical Software Engineering 2018) https://link.springer.com/article/10.1007/s10664-018-9664-z: a 277-participant experiment finds comments less decisive than earlier studies claimed for small tasks.

[14] "The Effect of Comments on Program Comprehension: An Eye-tracking Study" (Empirical Software Engineering 2026) https://link.springer.com/article/10.1007/s10664-025-10721-2: finds comment effects ranging from harmful to helpful across snippets, tied to comment quality and relevance.

[15] "The Role of Method Chains and Comments in Software Readability and Comprehension - An Experiment" (IEEE TSE 2016) https://doi.org/10.1109/tse.2016.2527791: finds comments change perceived readability but not measured comprehension.

[16] "Do Experienced Programmers put too Much Confidence in Comments?" (SEKE 2020) http://ksiresearch.org/seke/seke20paper/paper063.pdf: eye-tracking shows experienced programmers attend to comments more and are more misled by wrong ones.

[17] "Lost comments support program comprehension" (SANER 2017) https://doi.org/10.1109/saner.2017.7884680: edit-history study shows valuable comments are often deleted as redundant.

[18] Tsvetkov and Kipnis, "Can Code Comments Pay for Themselves?" (Zenodo preprint, 2026) https://zenodo.org/records/24660208: across 28 settings, post-hoc comments beat neither bare code nor filler and rarely repay their token cost.

[19] "Code Needs Comments: Enhancing Code LLMs with Comment Augmentation" (ACL 2024 Findings) https://aclanthology.org/2024.findings-acl.809.pdf: comment-augmented pre-training improves code LLMs, treating comment density as programming-language/natural-language alignment.

[20] "Comments as Natural Logic Pivots: Improve Code Generation via Comment Perspective" (ACL 2024 Findings) https://aclanthology.org/2024.findings-acl.420.pdf: comment-based prompting and contrastive training raise pass rates.

[21] "Self-Edit: Fault-Aware Code Editor for Code Generation" (arXiv 2305.04087) https://arxiv.org/abs/2305.04087: its ablation shows removing supplementary comments from the editor's input substantially lowers pass rates.

[22] "Are Prompt Engineering and TODO Comments Friends or Foes? An Evaluation on GitHub Copilot" (ICSE-Companion 2024) https://doi.org/10.1145/3597503.3639176: shows TODO comment text can cause Copilot to reproduce the technical debt it describes.

[23] "When Comments Mislead: An Empirical Study of Outdated Comments in LLM-Based Code Completion" (ASE 2026) https://dl.acm.org/doi/10.1145/3832783.3834359: outdated comments lower correctness in changed code regions relative to no comments, while updated comments raise it.

[24] "CCISolver: End-to-End Detection and Repair of Method-Level Code-Comment Inconsistency" (arXiv 2506.20558) https://arxiv.org/abs/2506.20558: documents the harm of comment-code inconsistency and reports strong detection with imperfect repair.

[25] "Why AI-Generated Comments Rot Faster Than the Code They Describe" (tianpan.co essay, 2026) https://tianpan.co/blog/2026/04/26/ai-comments-rot-faster-than-code: practitioner argument that agent comments act as a second specification that drifts silently.

[26] "Do Generative AI Tools Change How Developers Comment and Document Code?" (ICAIIC 2026) https://doi.org/10.1109/icaiic68212.2026.11454326: finds documentation-focused commits down 8.3% and commit messages longer in the post-AI era.
