<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Refresh stale in-application help and specs that still describe only two question commands and the old native-command counts.

Existing Issue: The commit adds `question choose` to the native vocabulary and to the ask and tell grants and bumps the counts to 27 native / 26 tell, but help/tell.md still says "twenty-five of the twenty-six native commands" and "question ask and approve", help/ask.md still says "ask or approve a question", help/roles.md still says "ask or approve questions", and product/specs/harness.md still says an agent asks by issuing "a `question ask` or `question approve` command". Severity: 5/10

Existing Risk: 4/10 - Readers of the shipped help get a wrong native-command count, and none of those surfaces mentions `question choose`, so a command granted by both default ask and tell roles stays undiscoverable through the very pages that describe what those roles can do.

Proposal Risk: 1/10 - These are prose-only edits with no runtime path; the only residual risk is leaving one of the named files unchanged, which a read-back of each file catches.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2257 "update help and specs left stale by the question choose vocabulary addition". In help/tell.md change "twenty-five of the twenty-six native commands" to "twenty-six of the twenty-seven native commands" and extend "question ask and approve" to "question ask, approve, and choose". In help/ask.md extend "ask or approve a question" to cover choosing a described option with a preselected default via `question choose`. In help/roles.md extend "ask or approve questions" the same way. In product/specs/harness.md extend "by issuing a `question ask` or `question approve` command" to name `question choose` too. Cross-check the grant sets and counts against src/plugins/roles/shared.ts and src/plugins/roles/default-roles.ts so the four prose updates agree with the code. These are documentation-only changes; the existing command-form, native-vocabulary, and role-count tests pin the behavior and must stay green untouched.
