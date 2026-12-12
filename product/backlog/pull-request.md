<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Test the duplicate-block message counts when one file repeats a block that also appears in another file.

Existing Issue: Every exact-message test for the new rule expects the distinct-file count to equal the occurrence count, so the formatter's distinct-path counting is never observed taking a different value from its flattened occurrence counting. Severity: 3/10

Existing Risk: 3/10 - A future change to variant grouping or message formatting can count files as occurrences or occurrences as files while the whole suite stays green, sending readers to extract a cluster whose stated scope is wrong.

Proposal Risk: 1/10 - Adding one direct whole-run test case only widens coverage around the existing message formatting, so a faulty expectation surfaces immediately as a test failure rather than as silent production behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "test duplicate-block message counts for a block repeated within one file". In agent-lint/src/rules/duplicate-block-across-files.test.ts, add one direct whole-run case reusing the existing synthetic block helpers in which the same block of at least thirty words appears twice in the first file, separated by a blank line, and once in a second file, expecting exactly one report at the first file's first occurrence whose message names two files and three occurrences and lists both occurrences from the first file and the occurrence from the second file at similarity 1.00 with the existing extraction instruction, keeping every existing case untouched. If the expectation fails, fix the counting in agent-lint/src/rules/duplicate-block-across-files.ts so the file total counts distinct paths among merged occurrences while the occurrence total counts every merged occurrence, then rerun that single test file to confirm the new case and all existing exact-message cases pass.
