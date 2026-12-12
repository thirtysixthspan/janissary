<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the README's shared-trigram gate wording to say distinct trigrams, matching the spec and the clustering gate.

Existing Issue: The README's duplicate-block-across-files entry states the merge, band, and not-reported conditions as sharing at least or fewer than 10 word 3-grams without saying distinct, while the spec section and the clustering code count distinct shared 3-grams, so a repeated-word pair sharing 10 trigram occurrences but fewer than 10 distinct trigrams reads as merging under the README and correctly does not merge or list under the code. Severity: 2/10

Existing Risk: 3/10 - A maintainer extending or reimplementing the rule from the README counts trigram occurrences instead of the distinct shared set, diverging from the spec and the pinned tests on exactly the repeated-word blocks the distinct gate exists to exclude.

Proposal Risk: 1/10 - This is a wording-only correction with the spec, code, and tests already stating and pinning the distinct gate, so the residual risk is only another shorthand summary elsewhere repeating the occurrence wording.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "state the distinct shared 3-gram gate in the README". In the duplicate-block-across-files entry of agent-lint/README.md, change the three gate phrases (the merge subject-to phrase, the possibly-related with-at-least phrase, and the does-not-report fewer-than phrase) to distinct shared word 3-grams, matching product/specs/agent-lint.md and the distinct-set count in agent-lint/src/rules/duplicate-block-clustering.ts. Change no code, spec, or tests, and verify under the work invocation that the clustering tests pinning both sub-10-distinct cases pass unchanged.


* Correct the README claim that ignored files are never reported, which does not hold for files named with the file argument.

Existing Issue: The README's duplicate-block-across-files entry lists any file the run's configuration ignores under what the rule does not report, while the README's own file-argument section and the spec state that configuration ignores do not remove files named with that argument, so an ignored file named explicitly is linted and its blocks can be indexed and reported in a cross-file cluster. Severity: 2/10

Existing Risk: 3/10 - A user or agent naming an ignored file explicitly expects silence from this rule, misdiagnoses the unexpected cluster, or wrongly assumes an ignored template file's blocks are unindexed in every run mode rather than only in configuration-selected runs.

Proposal Risk: 1/10 - Qualifying the bullet removes the contradiction while leaving the documented file-argument bypass semantics and all code and configuration unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "qualify the ignored-file bullet for explicitly named files". In the duplicate-block-across-files entry of agent-lint/README.md, reword the does-not-report bullet that ends with any file the run's configuration ignores so it covers only files removed by ignores from the configuration-selected file list, and state that a file named with the file argument is linted even when the configuration ignores it, matching agent-lint/README.md's file-argument section and product/specs/agent-lint.md. Change no code or configuration, and verify under the work invocation that no other rule entry or severity statement changes in the diff.
