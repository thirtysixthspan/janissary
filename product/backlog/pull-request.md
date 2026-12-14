<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the stale built-in default-severity lists that omit the new missing-task-reference rule.

Existing Issue: The agent-lint spec and README describe no-config defaults as the six rules the root configuration sets to error and the four it sets to warn, with any other registered rule running at warn, while the registry now gives missing-task-reference a built-in error default, so both documents misstate the severity and exit behaviour a no-config run applies to the new rule. Severity: 3/10

Existing Risk: 3/10 - A user trusting those lists in no-config mode expects the new rule to warn or not be among the error defaults, and instead gets error-severity findings that fail the run with exit code 1.

Proposal Risk: 1/10 - The lists would match the registry as shipped in this commit, but a later change to which rules the root configuration enables will require the same sentences to be updated again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2540 "correct the stale built-in default-severity enumerations for missing-task-reference". Update only the built-in-default enumerations in product/specs/agent-lint.md and agent-lint/README.md to include missing-task-reference at error alongside the six existing error defaults, and reword the grouping so the defaults are no longer described solely as the rules the root configuration sets to error or warn. Leave every root-configuration enumeration unchanged, because agent-lint.config.json does not list the new rule, and do not add a rule section or enablement change in this work. Verify by searching both files for missing-task-reference to confirm it appears in the default lists and nowhere as a root-configured rule, and by running the agent-lint test suite, whose agent-lint/src/run-cli.test.ts default-severity test pins the registry defaults this text must match.

