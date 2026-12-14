<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove stale technical debt by updating the agent-lint spec and README warn-rule enumerations to the five-rule root set.

Existing Issue: The spec says the root configuration sets four rules to warn and the README enumerates only four warn rules for the root run, while the root config now sets five including the newly enabled rule. Severity: 2/10

Existing Risk: 3/10 - A reader following the spec or README mispredicts the root lint run's warn output and treats the new rule's genuine hits as unexpected noise or a regression.

Proposal Risk: 1/10 - The documents then agree with the root config, but nothing mechanically pins the enumerations, so the next rule added to the root config can stale them again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2546 "update agent-lint spec and README warn-rule enumerations to five root warn rules". In product/specs/agent-lint.md, change the Configuration file lookup paragraph's count of rules the root configuration sets to warn from four to five, keeping the seven error rules unchanged. In agent-lint/README.md, add the newly enabled rule to the warn hits and root-config warn settings named under "Run it in this repository", add it to the list of warn lines the "--config" form writes under "Use it stand-alone", and add its severity-only entry as the last rules entry of the example config that mirrors the root config, adding the comma the previous last entry now needs. The five warn rules are duplicate-instruction, duplicate-block-across-files, filler-phrase, generic-instruction, and instruction-override, taken from agent-lint.config.json itself rather than from memory. Change no severity, option, or file selection in any config, add no new rule section, and change no code; the package test suite covers no documentation text and must keep passing untouched through the executing task's normal checks.
