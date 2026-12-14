<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add the missing caught-outcome clause for npm scripts to the README opening summary's second enumeration.

Existing Issue: The opening paragraph adds npm scripts to its first enumeration of what the linter reports while its second enumeration of what is caught gains no corresponding outcome for them, breaking the one-to-one parallel structure the two enumerations previously maintained. Severity: 2/10

Existing Risk: 2/10 - A reader relying on the opening summary alone misses that instruction files naming undefined npm scripts are now caught at lint time, so the paragraph understates the new protection in the first explanation a newcomer reads.

Proposal Risk: 1/10 - A wording-only clause in one summary sentence carries almost no behavioural risk, though a clumsy insertion could make an already long sentence harder to parse.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2545 "add the missing caught-outcome clause for npm scripts to the README opening summary". Edit only the opening paragraph of agent-lint/README.md: in the second enumeration, immediately after the clause for instructions naming files that do not exist, insert a parallel clause for instructions naming npm scripts that their package.json does not define, mirroring the wording already added to the first enumeration. Leave the first enumeration, every count and rule list elsewhere in agent-lint/README.md and product/specs/agent-lint.md, and all code and tests unchanged. No existing agent-lint test covers the README opening paragraph, so verify by re-reading the paragraph and confirming both enumerations now carry twelve parallel items in the same order, then run the normal checks the work task prescribes. The missing-package-script rule tests in agent-lint/src/rules/missing-package-script/ must keep passing untouched.

