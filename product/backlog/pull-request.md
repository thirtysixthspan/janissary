<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the README claim that ignored files are never reported, which does not hold for files named with the file argument.

Existing Issue: The README's duplicate-block-across-files entry lists any file the run's configuration ignores under what the rule does not report, while the README's own file-argument section and the spec state that configuration ignores do not remove files named with that argument, so an ignored file named explicitly is linted and its blocks can be indexed and reported in a cross-file cluster. Severity: 2/10

Existing Risk: 3/10 - A user or agent naming an ignored file explicitly expects silence from this rule, misdiagnoses the unexpected cluster, or wrongly assumes an ignored template file's blocks are unindexed in every run mode rather than only in configuration-selected runs.

Proposal Risk: 1/10 - Qualifying the bullet removes the contradiction while leaving the documented file-argument bypass semantics and all code and configuration unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "qualify the ignored-file bullet for explicitly named files". In the duplicate-block-across-files entry of agent-lint/README.md, reword the does-not-report bullet that ends with any file the run's configuration ignores so it covers only files removed by ignores from the configuration-selected file list, and state that a file named with the file argument is linted even when the configuration ignores it, matching agent-lint/README.md's file-argument section and product/specs/agent-lint.md. Change no code or configuration, and verify under the work invocation that no other rule entry or severity statement changes in the diff.
