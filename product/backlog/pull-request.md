<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle whole-run duplicate-block warnings in the agent-linter warning-fix playbook, whose single-file rerun cannot verify a cross-file fix.

Existing Issue: The warning-fix playbook still states that three rules run at warn severity and verifies every fix by rerunning the violated rule on the single target file, while the new cross-file rule is whole-run, reports nothing on a one-file run by design, and prescribes a remedy that edits every occurrence across files. Severity: 4/10

Existing Risk: 4/10 - An agent following the playbook can record a cross-file warning as fixed from a rerun that is empty for any single file, then churn through occurrence files one at a time without the shared-file extraction the warning message prescribes.

Proposal Risk: 1/10 - The playbook change is prose-only and leaves the leave-alone defaults intact, so a mishandled cross-file warning stays unresolved and visible rather than being edited wrongly, though a future whole-run rule with a different remedy shape would still need its own carve-out.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "handle whole-run duplicate-block-across-files warnings in the warning-fix playbook". In ai/tasks/fix-agent-linter-warnings.md, correct the warn-rule count from three to four, add a recipe for this rule under the by-rule recipes stating that it is a whole-run rule whose message lists every occurrence across files and whose extraction remedy therefore falls under this playbook's leave-alone rule for fixes touching more than one file, and carve whole-run rules out of the rerun-just-the-violated-rule-on-just-the-target-file verification so confirmation runs the rule over every file the message names (each occurrence file passed together, or the full configured run) and checks the cluster message itself rather than an always-empty single-file result, while leaving the existing per-rule recipes and severity handling untouched. Verify by demonstrating with the fixture files in agent-lint/test-fixtures/duplicate-block-across-files/ that a single-file run reports nothing for this rule while a run naming both fixture files reports the cluster, and confirm the unchanged rule tests in agent-lint/src/rules/duplicate-block-across-files.test.ts still pass.


* Test the duplicate-block message counts when one file repeats a block that also appears in another file.

Existing Issue: Every exact-message test for the new rule expects the distinct-file count to equal the occurrence count, so the formatter's distinct-path counting is never observed taking a different value from its flattened occurrence counting. Severity: 3/10

Existing Risk: 3/10 - A future change to variant grouping or message formatting can count files as occurrences or occurrences as files while the whole suite stays green, sending readers to extract a cluster whose stated scope is wrong.

Proposal Risk: 1/10 - Adding one direct whole-run test case only widens coverage around the existing message formatting, so a faulty expectation surfaces immediately as a test failure rather than as silent production behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "test duplicate-block message counts for a block repeated within one file". In agent-lint/src/rules/duplicate-block-across-files.test.ts, add one direct whole-run case reusing the existing synthetic block helpers in which the same block of at least thirty words appears twice in the first file, separated by a blank line, and once in a second file, expecting exactly one report at the first file's first occurrence whose message names two files and three occurrences and lists both occurrences from the first file and the occurrence from the second file at similarity 1.00 with the existing extraction instruction, keeping every existing case untouched. If the expectation fails, fix the counting in agent-lint/src/rules/duplicate-block-across-files.ts so the file total counts distinct paths among merged occurrences while the occurrence total counts every merged occurrence, then rerun that single test file to confirm the new case and all existing exact-message cases pass.
